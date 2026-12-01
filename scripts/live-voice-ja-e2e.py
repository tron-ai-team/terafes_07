#!/usr/bin/env python3
"""Japanese voice round-trip: real JA TTS audio -> Japanese STT -> AI turn -> JA TTS.

The Windows host has no Japanese SAPI voice, so the input audio is the application's
own synthesized Japanese speech (Gemini TTS). That is real audio, not a stub: it is
spoken from Japanese text, then transcribed by the configured STT provider through
the interview voice endpoint. Evidence is sanitized (no tokens, no credentials).
"""

from __future__ import annotations

import json
import os
import ssl
import time
import urllib.error
import urllib.request
import uuid
from datetime import datetime, timezone

BASE = "http://127.0.0.1:8080"
OUT = "docs/tron-interview-release/evidence/live-voice-ja-e2e.json"

JAPANESE_ANSWER = (
    "前職ではJavaのバックエンド開発を担当しました。"
    "データベースの移行計画を作成し、チームで協力して安全にリリースしました。"
)
JAPANESE_CHARS = set(range(0x3040, 0x3100)) | set(range(0x4E00, 0x9FFF))


def call(method: str, path: str, token: str | None = None, payload: dict | None = None,
         body: bytes | None = None, content_type: str | None = None,
         timeout: int = 180) -> tuple[int, dict | None, bytes, float]:
    headers = {"Accept": "application/json"}
    if payload is not None:
        body = json.dumps(payload, ensure_ascii=False).encode("utf-8")
        content_type = "application/json"
    if content_type:
        headers["Content-Type"] = content_type
    if token:
        headers["Authorization"] = f"Bearer {token}"
    request = urllib.request.Request(f"{BASE}{path}", data=body, headers=headers, method=method)
    started = time.monotonic()
    try:
        with urllib.request.urlopen(request, timeout=timeout,
                                    context=ssl.create_default_context()) as response:
            raw = response.read()
            elapsed = (time.monotonic() - started) * 1000
            try:
                parsed = json.loads(raw.decode("utf-8", "replace"))
            except json.JSONDecodeError:
                parsed = None
            return response.status, parsed, raw, elapsed
    except urllib.error.HTTPError as error:
        raw = error.read()
        elapsed = (time.monotonic() - started) * 1000
        try:
            parsed = json.loads(raw.decode("utf-8", "replace"))
        except json.JSONDecodeError:
            parsed = None
        return error.code, parsed, raw, elapsed
    except Exception as error:  # noqa: BLE001
        return 0, None, str(error).encode(), (time.monotonic() - started) * 1000


def multipart(audio: bytes, question_index: int = 0, filename: str = "answer.wav") -> tuple[bytes, str]:
    boundary = f"----tron{uuid.uuid4().hex}"
    chunks = [
        f"--{boundary}\r\n".encode(),
        b'Content-Disposition: form-data; name="question_index"\r\n\r\n',
        str(question_index).encode(),
        b"\r\n",
        f"--{boundary}\r\n".encode(),
        f'Content-Disposition: form-data; name="file"; filename="{filename}"\r\n'.encode(),
        b"Content-Type: audio/wav\r\n\r\n",
        audio,
        f"\r\n--{boundary}--\r\n".encode(),
    ]
    return b"".join(chunks), f"multipart/form-data; boundary={boundary}"


def japanese_char_count(text: str) -> int:
    return sum(1 for ch in text if ord(ch) in JAPANESE_CHARS)


def main() -> int:
    report: dict = {"generated_at": datetime.now(timezone.utc).isoformat(),
                    "language": "japanese", "input_source": "app Gemini TTS (real WAV)"}

    email = f"voiceja+{uuid.uuid4().hex[:8]}@tron.local"
    status, body, raw, _ = call("POST", "/api/v1/auth/register", payload={
        "email": email, "password": "Temporary-Verify-2026!", "displayName": "JA Voice Runner"})
    token = (body or {}).get("accessToken") if status == 200 else None
    report["register_status"] = status
    if not token:
        report["fatal"] = raw[:200].decode("utf-8", "replace")
        write(report)
        return 1

    # 1. Real Japanese speech synthesized by the app.
    status, _, spoken, elapsed = call("POST", "/demo/voice/speak", token,
                                      {"text": JAPANESE_ANSWER, "language": "japanese"})
    report["tts_input"] = {"status": status, "bytes": len(spoken), "latency_ms": round(elapsed),
                           "riff_header": spoken[:4] == b"RIFF"}
    if status != 200 or len(spoken) < 10_000:
        report["tts_input"]["error"] = spoken[:200].decode("utf-8", "replace")
        write(report)
        return 1

    # 2. Japanese interview session (voice answers are language-locked to the session).
    status, body, raw, elapsed = call("POST", "/api/v1/interviews/start", token, {
        "companyName": "TRON AI Labs", "jobPosition": "バックエンドエンジニア",
        "jobDescription": "JavaとSpring Bootで信頼性の高いサービスを設計・運用する。",
        "industry": "Software", "language": "japanese", "type": "technical",
        "difficulty": "FRIENDLY", "mode": "manual", "questionCount": 5})
    report["start"] = {"status": status, "latency_ms": round(elapsed)}
    if status != 200:
        report["start"]["error"] = raw[:300].decode("utf-8", "replace")
        write(report)
        return 1
    interview_id = body.get("interviewId")
    questions = body.get("questions") or []
    opening = questions[0].get("text") if questions else ""
    report["opening_question"] = (opening or "")[:200]

    # 3. Japanese STT through the interview voice endpoint.
    payload, content_type = multipart(spoken)
    status, body, raw, elapsed = call(
        "POST", f"/api/v1/interviews/{interview_id}/voice-answer", token,
        body=payload, content_type=content_type)
    report["voice_answer"] = {"status": status, "latency_ms": round(elapsed)}
    if status != 200 or not isinstance(body, dict):
        report["voice_answer"]["error"] = raw[:300].decode("utf-8", "replace")
        write(report)
        return 1

    transcript = body.get("transcript") or ""
    latency = body.get("latency_ms") or body.get("latencyMs") or {}
    report["voice_answer"].update({
        "transcript": transcript,
        "transcript_chars": len(transcript),
        "japanese_chars": japanese_char_count(transcript),
        "stt_ms": latency.get("stt") if isinstance(latency, dict) else None,
        "llm_ms": latency.get("llm") if isinstance(latency, dict) else None,
        "tts_ms": latency.get("tts") if isinstance(latency, dict) else None,
        "total_ms": latency.get("total") if isinstance(latency, dict) else None,
        "next_question_japanese_chars": japanese_char_count(body.get("nextQuestionText") or ""),
        "audio_url_present": bool(body.get("audio_url") or body.get("audioUrl")),
    })

    # 4. Japanese TTS audio returned by the app.
    audio_url = body.get("audio_url") or body.get("audioUrl") or ""
    if audio_url:
        status_a, _, audio, elapsed_a = call("GET", audio_url, token)
        report["tts_output"] = {"status": status_a, "bytes": len(audio),
                                "latency_ms": round(elapsed_a),
                                "riff_header": audio[:4] == b"RIFF"}
        if status_a == 200 and len(audio) > 10_000:
            with open("target/verify/answer-ja.wav", "wb") as handle:
                handle.write(audio)
    else:
        report["tts_output"] = {"status": 0, "error": "no audio_url returned"}

    report["pass"] = (
        report["voice_answer"]["status"] == 200
        and report["voice_answer"]["japanese_chars"] >= 5
        and report.get("tts_output", {}).get("riff_header") is True
    )
    write(report)
    print(json.dumps({k: v for k, v in report.items() if k != "generated_at"}, indent=2,
                     ensure_ascii=False)[:2000])
    return 0 if report["pass"] else 1


def write(report: dict) -> None:
    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    with open(OUT, "w", encoding="utf-8") as handle:
        json.dump(report, handle, indent=2, ensure_ascii=False)
        handle.write("\n")
    print(f"Wrote {OUT}")


if __name__ == "__main__":
    raise SystemExit(main())
