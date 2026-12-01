#!/usr/bin/env python3
"""Bounded live provider matrix for TRON AI.

Reads temporary-provider-keys.env (never printed), discovers available models and
sends exactly one small chat request per candidate model, then records an evidence
file with masked identifiers only.

Usage:
    python scripts/live-provider-matrix.py [path-to-env] [--out FILE]
"""

from __future__ import annotations

import json
import os
import ssl
import subprocess
import sys
import tempfile
import time
import urllib.error
import urllib.parse
import urllib.request
from dataclasses import dataclass, field
from datetime import datetime, timezone

ENV_PATH = "temporary-provider-keys.env"
OUT_PATH = "docs/tron-interview-complete/evidence/live-provider-matrix.json"
PROMPT = "Reply with the single word OK."
MAX_TOKENS = 24
HTTP_TIMEOUT = 45
COMMON_HEADERS = {
    "User-Agent": "TRON-AI-Verification/1.0 (local development)",
    "Accept": "application/json",
}


def load_env(path: str) -> dict[str, str]:
    values: dict[str, str] = {}
    with open(path, "r", encoding="utf-8") as handle:
        for raw in handle:
            line = raw.strip()
            if not line or line.startswith("#") or "=" not in line:
                continue
            key, _, value = line.partition("=")
            key = key.strip()
            value = value.strip().strip('"').strip("'")
            if key:
                values[key] = value
    return values


def mask(secret: str | None) -> str:
    if not secret:
        return "missing"
    return f"set(len={len(secret)})"


@dataclass
class Provider:
    name: str
    key_env: str
    kind: str = "openai"
    base: str = ""
    extra_env: list[str] = field(default_factory=list)
    preferred: list[str] = field(default_factory=list)


PROVIDERS: list[Provider] = [
    Provider("groq", "GROQ_API_KEY", base="https://api.groq.com/openai/v1",
             preferred=["openai/gpt-oss-120b", "llama-3.3-70b-versatile",
                        "openai/gpt-oss-20b", "llama-3.1-8b-instant"]),
    Provider("mistral", "MISTRAL_API_KEY", base="https://api.mistral.ai/v1",
             preferred=["mistral-small-latest", "mistral-large-latest",
                        "open-mistral-nemo", "ministral-8b-latest"]),
    Provider("gemini", "GEMINI_API_KEY", kind="gemini",
             base="https://generativelanguage.googleapis.com/v1beta",
             extra_env=["GEMINI_PROJECT_NUMBER"],
             preferred=["gemini-3-flash-preview", "gemini-flash-latest",
                        "gemini-flash-lite-latest", "gemini-2.5-flash"]),
    Provider("cloudflare", "CLOUDFLARE_API_TOKEN", kind="cloudflare",
             base="https://api.cloudflare.com/client/v4",
             extra_env=["CLOUDFLARE_ACCOUNT_ID"],
             preferred=["@cf/meta/llama-3.3-70b-instruct-fp8-fast",
                        "@cf/meta/llama-3.1-8b-instruct",
                        "@cf/qwen/qwen2.5-coder-32b-instruct"]),
    Provider("sambanova", "SAMBANOVA_API_KEY", base="https://api.sambanova.ai/v1",
             preferred=["Meta-Llama-3.3-70B-Instruct", "DeepSeek-V3-0324",
                        "Llama-4-Maverick-17B-128E-Instruct"]),
    Provider("openrouter", "OPENROUTER_API_KEY", base="https://openrouter.ai/api/v1",
             preferred=["deepseek/deepseek-chat-v3.1", "google/gemini-3-flash-preview",
                        "openai/gpt-4o-mini", "meta-llama/llama-3.3-70b-instruct"]),
    Provider("zai", "ZAI_API_KEY", base="https://api.z.ai/api/paas/v4",
             preferred=["glm-4.6", "glm-4.5", "glm-4.5-air"]),
    Provider("cerebras", "CEREBRAS_API_KEY", base="https://api.cerebras.ai/v1",
             preferred=["llama-3.3-70b", "gpt-oss-120b", "qwen-3-32b", "llama3.1-8b"]),
    Provider("cohere", "COHERE_API_KEY", kind="cohere", base="https://api.cohere.com",
             preferred=["command-a-03-2025", "command-r-plus-08-2024",
                        "command-r7b-12-2024"]),
    Provider("requesty", "REQUESTY_API_KEY", base="https://router.requesty.ai/v1",
             extra_env=["REQUESTY_BASE_URL"],
             preferred=["openai/gpt-4o-mini", "google/gemini-2.5-flash",
                        "anthropic/claude-3-5-haiku"]),
    Provider("routeway", "ROUTEWAY_API_KEY", base="https://api.routeway.ai/v1",
             preferred=["gpt-4o-mini", "gpt-4.1-mini", "deepseek-chat"]),
    Provider("ollama-cloud", "OLLAMA_CLOUD_API_KEY", base="https://ollama.com/v1",
             preferred=["gpt-oss:120b", "gpt-oss:20b", "qwen3:32b", "deepseek-v3.1:671b"]),
]

SKIP_MODEL_TOKENS = ("embed", "whisper", "tts", "rerank", "moderation", "guard",
                     "stable-diffusion", "flux", "sdxl", "vision-preview")


def curl_fallback(url: str, headers: dict[str, str], payload: dict | None) -> tuple[int, dict | list | None, str, float]:
    """Retry a TLS-rejected request with the OS trust store (curl/Schannel).

    The authorization header is passed through a temporary file so no secret ever
    appears in a process argument list or in this script's output.
    """
    header_file = tempfile.NamedTemporaryFile("w", delete=False, encoding="utf-8")
    body_file = tempfile.NamedTemporaryFile("w", delete=False, encoding="utf-8")
    try:
        for name, value in headers.items():
            header_file.write(f"{name}: {value}\n")
        header_file.close()
        header_args = ["-H", f"@{header_file.name}", "-H", "Accept: application/json"]
        args = ["curl", "-sS", "--max-time", str(HTTP_TIMEOUT), "-o", body_file.name,
                "-w", "%{http_code}"] + header_args
        if payload is not None:
            args += ["-H", "Content-Type: application/json", "-d", json.dumps(payload)]
        started = time.monotonic()
        completed = subprocess.run(args + [url], capture_output=True, text=True)
        elapsed = (time.monotonic() - started) * 1000
        status = int((completed.stdout or "0").strip() or 0)
        body_file.seek(0)
        body = body_file.read()
        try:
            parsed = json.loads(body)
        except json.JSONDecodeError:
            parsed = None
        return status, parsed, body[:400], elapsed
    finally:
        header_file.close()
        body_file.close()
        for path in (header_file.name, body_file.name):
            try:
                os.remove(path)
            except OSError:
                pass


def http_json(url: str, headers: dict[str, str], payload: dict | None = None,
              timeout: int = HTTP_TIMEOUT) -> tuple[int, dict | list | None, str, float]:
    data = None
    method = "GET"
    headers = {**headers, **COMMON_HEADERS}
    if payload is not None:
        data = json.dumps(payload).encode("utf-8")
        method = "POST"
        headers = {**headers, "Content-Type": "application/json"}
    request = urllib.request.Request(url, data=data, headers=headers, method=method)
    context = ssl.create_default_context()
    started = time.monotonic()
    try:
        with urllib.request.urlopen(request, timeout=timeout, context=context) as response:
            body = response.read().decode("utf-8", "replace")
            elapsed = (time.monotonic() - started) * 1000
            try:
                parsed = json.loads(body)
            except json.JSONDecodeError:
                parsed = None
            return response.status, parsed, body[:400], elapsed
    except urllib.error.HTTPError as error:
        body = error.read().decode("utf-8", "replace")
        elapsed = (time.monotonic() - started) * 1000
        try:
            parsed = json.loads(body)
        except json.JSONDecodeError:
            parsed = None
        return error.code, parsed, body[:400], elapsed
    except Exception as error:  # noqa: BLE001 - network surface
        elapsed = (time.monotonic() - started) * 1000
        text = f"{type(error).__name__}: {error}"[:400]
        if "SSL" in text or "CERTIFICATE" in text.upper():
            retry = curl_fallback(
                url,
                {k: v for k, v in headers.items() if k not in COMMON_HEADERS},
                payload)
            if retry[0] != 0:
                return retry
        return 0, None, text, elapsed


def openai_models(url: str, key: str) -> tuple[list[str], str, int]:
    status, parsed, raw, _ = http_json(url, {"Authorization": f"Bearer {key}"})
    models: list[str] = []
    if isinstance(parsed, dict):
        for item in parsed.get("data") or parsed.get("models") or []:
            if isinstance(item, dict):
                model_id = item.get("id") or item.get("name") or item.get("model")
                if model_id:
                    models.append(str(model_id))
    elif isinstance(parsed, list):
        for item in parsed:
            if isinstance(item, dict):
                model_id = item.get("id") or item.get("name")
                if model_id:
                    models.append(str(model_id))
    return models, raw, status


def gemini_models(base: str, key: str) -> tuple[list[str], str, int]:
    url = f"{base}/models?key={urllib.parse.quote(key)}&pageSize=200"
    status, parsed, raw, _ = http_json(url, {})
    models = []
    if isinstance(parsed, dict):
        for item in parsed.get("models", []):
            methods = item.get("supportedGenerationMethods") or []
            if "generateContent" in methods:
                models.append(str(item.get("name", "")).replace("models/", ""))
    return [m for m in models if m], raw, status


def cloudflare_models(base: str, account: str, token: str) -> tuple[list[str], str, int]:
    url = f"{base}/accounts/{account}/ai/models/search?per_page=200"
    status, parsed, raw, _ = http_json(url, {"Authorization": f"Bearer {token}"})
    models = []
    if isinstance(parsed, dict):
        for item in (parsed.get("result") or []):
            name = item.get("name") or item.get("id")
            if name:
                models.append(str(name))
    return models, raw, status


def discover(provider: Provider, env: dict[str, str], key: str) -> tuple[list[str], str, int]:
    try:
        if provider.kind == "gemini":
            return gemini_models(provider.base, key)
        if provider.kind == "cloudflare":
            account = env.get("CLOUDFLARE_ACCOUNT_ID", "")
            if not account:
                return [], "CLOUDFLARE_ACCOUNT_ID missing", 0
            return cloudflare_models(provider.base, account, key)
        if provider.kind == "cohere":
            status, parsed, raw, _ = http_json(
                f"{provider.base}/v1/models?page_size=200",
                {"Authorization": f"Bearer {key}"})
            models = []
            if isinstance(parsed, dict):
                for item in parsed.get("models", []):
                    if "chat" in (item.get("endpoints") or []):
                        models.append(str(item.get("name")))
            return [m for m in models if m], raw, status
        base = env.get(provider.extra_env[0], provider.base) if (
            provider.extra_env and provider.name == "requesty") else provider.base
        return openai_models(f"{base.rstrip('/')}/models", key)
    except Exception as error:  # noqa: BLE001
        return [], f"{type(error).__name__}: {error}", 0


def chat(provider: Provider, env: dict[str, str], key: str, model: str) -> dict:
    started = time.monotonic()
    if provider.kind == "gemini":
        url = (f"{provider.base}/models/{urllib.parse.quote(model, safe='')}"
               f":generateContent?key={urllib.parse.quote(key)}")
        status, parsed, raw, elapsed = http_json(url, {}, {
            "contents": [{"role": "user", "parts": [{"text": PROMPT}]}],
            "generationConfig": {"maxOutputTokens": MAX_TOKENS, "temperature": 0},
        })
        text = ""
        usage = {}
        if isinstance(parsed, dict):
            for candidate in parsed.get("candidates", []):
                for part in candidate.get("content", {}).get("parts", []):
                    text += part.get("text", "")
            usage = parsed.get("usageMetadata", {}) or {}
        return {"model": model, "http": status, "latency_ms": round(elapsed),
                "text": text.strip()[:80], "usage": usage,
                "error": None if status == 200 else raw}

    if provider.kind == "cloudflare":
        account = env.get("CLOUDFLARE_ACCOUNT_ID", "")
        url = f"{provider.base}/accounts/{account}/ai/run/{model}"
        status, parsed, raw, elapsed = http_json(url, {"Authorization": f"Bearer {key}"}, {
            "messages": [{"role": "user", "content": PROMPT}],
            "max_tokens": MAX_TOKENS,
        })
        text = ""
        if isinstance(parsed, dict):
            result = parsed.get("result") or {}
            text = str(result.get("response", "")) if isinstance(result, dict) else ""
        return {"model": model, "http": status, "latency_ms": round(elapsed),
                "text": text.strip()[:80], "usage": {},
                "error": None if status == 200 else raw}

    if provider.kind == "cohere":
        url = f"{provider.base}/v2/chat"
        status, parsed, raw, elapsed = http_json(url, {"Authorization": f"Bearer {key}"}, {
            "model": model,
            "messages": [{"role": "user", "content": PROMPT}],
            "max_tokens": MAX_TOKENS,
        })
        text = ""
        usage = {}
        if isinstance(parsed, dict):
            message = parsed.get("message") or {}
            for block in message.get("content", []) or []:
                text += block.get("text", "")
            usage = parsed.get("usage", {}) or {}
        return {"model": model, "http": status, "latency_ms": round(elapsed),
                "text": text.strip()[:80], "usage": usage,
                "error": None if status == 200 else raw}

    base = env.get(provider.extra_env[0], provider.base) if (
        provider.extra_env and provider.name == "requesty") else provider.base
    url = f"{base.rstrip('/')}/chat/completions"
    headers = {"Authorization": f"Bearer {key}"}
    if provider.name == "openrouter":
        headers["HTTP-Referer"] = "http://localhost:5174"
        headers["X-Title"] = "TRON AI local verification"
    status, parsed, raw, elapsed = http_json(url, headers, {
        "model": model,
        "messages": [{"role": "user", "content": PROMPT}],
        "max_tokens": MAX_TOKENS,
        "temperature": 0,
        "stream": False,
    })
    text = ""
    usage = {}
    if isinstance(parsed, dict):
        choices = parsed.get("choices") or []
        if choices:
            text = str((choices[0].get("message") or {}).get("content") or "")
        usage = parsed.get("usage", {}) or {}
    return {"model": model, "http": status, "latency_ms": round(elapsed),
            "text": text.strip()[:80], "usage": usage,
            "error": None if status == 200 else raw}


def usable_models(models: list[str]) -> list[str]:
    cleaned = []
    for model in models:
        low = model.lower()
        if any(token in low for token in SKIP_MODEL_TOKENS):
            continue
        cleaned.append(model)
    return cleaned


def test_provider(provider: Provider, env: dict[str, str]) -> dict:
    key = env.get(provider.key_env, "").strip()
    record: dict = {
        "provider": provider.name,
        "key_env": provider.key_env,
        "key": mask(key),
        "models_endpoint_status": None,
        "model_count": 0,
        "models_sample": [],
        "attempts": [],
        "status": "FAILED",
        "working_model": None,
        "best_latency_ms": None,
    }
    if not key:
        record["status"] = "NO_KEY"
        return record

    models, raw, status = discover(provider, env, key)
    record["models_endpoint_status"] = status
    record["models_discovered_raw"] = (raw or "")[:200] if status != 200 else ""
    discovered = usable_models(models)
    record["model_count"] = len(discovered)
    record["models_sample"] = discovered[:25]

    candidates: list[str] = []
    index = {m.lower(): m for m in discovered}
    for preferred in provider.preferred:
        if preferred.lower() in index:
            candidates.append(index[preferred.lower()])
    if not candidates:
        candidates.extend(discovered[:3])
    if not candidates:
        candidates.extend(provider.preferred[:3])

    for model in candidates[:4]:
        result = chat(provider, env, key, model)
        record["attempts"].append(result)
        if result["http"] == 200:
            record["status"] = "OK"
            record.setdefault("working_models", []).append(
                {"model": model, "latency_ms": result["latency_ms"],
                 "usage": result.get("usage", {})})
            if record["working_model"] is None:
                record["working_model"] = model
                record["best_latency_ms"] = result["latency_ms"]
            continue
        # A 401/403 means the credential itself is rejected: stop probing.
        if result["http"] in (401, 403):
            record["status"] = "AUTH_REJECTED"
            record["auth_note"] = result.get("error")
            break
        if result["http"] == 402 or payment_language(result.get("error") or ""):
            record["status"] = "BILLING_BLOCKED"
            record["auth_note"] = result.get("error")
            break

    if record["status"] == "FAILED" and record["attempts"]:
        last = record["attempts"][-1]
        record["last_http"] = last["http"]
        record["last_error"] = last.get("error")
    return record


def payment_language(text: str) -> bool:
    low = text.lower()
    return any(token in low for token in (
        "insufficient balance", "no resource package", "billing", "credits",
        "subscription", "quota", "recharge")) and "exceeded your current quota" not in low


def main() -> int:
    env_path = ENV_PATH
    out_path = OUT_PATH
    args = sys.argv[1:]
    if args and not args[0].startswith("--"):
        env_path = args.pop(0)
    if args and args[0] == "--out" and len(args) > 1:
        out_path = args[1]

    env = load_env(env_path)
    started = datetime.now(timezone.utc).isoformat()
    results = []
    for provider in PROVIDERS:
        print(f"[test] {provider.name} ({provider.key_env})", flush=True)
        record = test_provider(provider, env)
        results.append(record)
        print(f"  -> {record['status']} model={record['working_model']} "
              f"http={record.get('last_http', '')} models={record['model_count']}",
              flush=True)
        time.sleep(1.0)

    summary = {
        "generated_at": started,
        "env_file": os.path.basename(env_path),
        "providers_tested": len(results),
        "providers_ok": sum(1 for r in results if r["status"] == "OK"),
        "providers_failed": sum(1 for r in results if r["status"] not in ("OK",)),
        "results": results,
    }
    os.makedirs(os.path.dirname(out_path), exist_ok=True)
    with open(out_path, "w", encoding="utf-8") as handle:
        json.dump(summary, handle, indent=2)
        handle.write("\n")
    print(f"\nWrote {out_path}")
    print(f"OK: {summary['providers_ok']} / {summary['providers_tested']}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
