#!/usr/bin/env python3
"""Bounded live probe: reproduce Groq's json_validate_failed 400, then prove the fix.

Reads GROQ_API_KEY from temporary-provider-keys.env without printing it.
Two small requests only (max 200 completion tokens each).
"""

from __future__ import annotations

import json
import os
import ssl
import time
import urllib.error
import urllib.request
from datetime import datetime, timezone

OUT = "docs/tron-interview-release/evidence/live-groq-json-mode.json"
MODEL = "openai/gpt-oss-120b"
PROMPT = "List three backend interview questions for a Java engineer."


def api_key() -> str | None:
    path = "temporary-provider-keys.env"
    if not os.path.exists(path):
        return None
    with open(path, "r", encoding="utf-8", errors="replace") as handle:
        for raw in handle:
            line = raw.strip().lstrip("\ufeff")
            if not line or line.startswith("#") or "=" not in line:
                continue
            name, value = line.split("=", 1)
            if name.strip() == "GROQ_API_KEY":
                value = value.strip().strip("'").strip('"')
                return value or None
    return None


def post(key: str, messages: list[dict], json_mode: bool) -> dict:
    body = {"model": MODEL, "messages": messages, "temperature": 0.2, "max_tokens": 200}
    if json_mode:
        body["response_format"] = {"type": "json_object"}
    request = urllib.request.Request(
        "https://api.groq.com/openai/v1/chat/completions",
        data=json.dumps(body).encode(),
        headers={"Authorization": f"Bearer {key}", "Content-Type": "application/json",
                 "Accept": "application/json", "User-Agent": "tron-release-gate/1.0"},
        method="POST")
    started = time.monotonic()
    try:
        with urllib.request.urlopen(request, timeout=60,
                                    context=ssl.create_default_context()) as response:
            raw = response.read()
            return {"status": response.status, "latency_ms": round((time.monotonic() - started) * 1000),
                    "body": sanitize(raw)}
    except urllib.error.HTTPError as error:
        raw = error.read()
        return {"status": error.code, "latency_ms": round((time.monotonic() - started) * 1000),
                "body": sanitize(raw)}
    except Exception as error:  # noqa: BLE001
        return {"status": 0, "latency_ms": round((time.monotonic() - started) * 1000),
                "body": {"error": str(error)}}


def sanitize(raw: bytes) -> dict:
    try:
        parsed = json.loads(raw.decode("utf-8", "replace"))
    except json.JSONDecodeError:
        return {"raw": raw[:200].decode("utf-8", "replace")}
    error = parsed.get("error")
    if isinstance(error, dict):
        return {"error": {k: error.get(k) for k in ("message", "type", "code") if k in error}}
    text = ""
    choices = parsed.get("choices") or []
    if choices:
        text = ((choices[0].get("message") or {}).get("content") or "")
    return {"text_head": text[:160], "text_chars": len(text)}


def main() -> int:
    key = api_key()
    report: dict = {"generated_at": datetime.now(timezone.utc).isoformat(), "model": MODEL,
                    "key_present": bool(key)}
    if not key:
        report["fatal"] = "GROQ_API_KEY is not present in the temporary keys file"
        write(report)
        return 1

    # 1. Current TRON shape before the fix: JSON mode, prompt never says JSON.
    report["before_fix"] = post(key, [{"role": "user", "content": PROMPT}], True)
    # 2. Provider shim: a system instruction that names JSON and demands one object.
    report["after_fix"] = post(key, [
        {"role": "system",
         "content": "Return only a single valid JSON object. Do not wrap it in Markdown "
                    "and do not add commentary."},
        {"role": "user", "content": PROMPT},
    ], True)

    report["root_cause_confirmed"] = report["before_fix"].get("status") == 400
    report["fix_confirmed"] = report["after_fix"].get("status") == 200
    write(report)
    print(json.dumps(report, indent=2))
    return 0 if report["fix_confirmed"] else 1


def write(report: dict) -> None:
    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    with open(OUT, "w", encoding="utf-8") as handle:
        json.dump(report, handle, indent=2)
        handle.write("\n")


if __name__ == "__main__":
    raise SystemExit(main())
