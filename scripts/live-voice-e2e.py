#!/usr/bin/env python3
"""Live voice interview check: real WAV → STT → interview turn → optional TTS.

Records sanitized evidence (no tokens or credentials) to
docs/tron-interview-complete/evidence/live-voice-e2e.json.
"""

from __future__ import annotations

import json
import ssl
import time
import urllib.error
import urllib.request
import uuid
from datetime import datetime, timezone

BASE = "http://127.0.0.1:8080"
WAV = "target/verify/answer.wav"
OUT = "docs/tron-interview-complete/evidence/live-voice-e2e.json"


def call(method: str, path: str, token: str | None = None, payload: dict | None = None,
         body: bytes | None = None, content_type: str | None = None,
         timeout: int = 180) -> tuple[int, dict | None, bytes, float]:
    headers = {"Accept": "application/json"}
    if payload is not None:
        body = json.dumps(payload).encode()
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


def multipart(audio: bytes, filename: str = "answer.wav") -> tuple[bytes, str]:
    boundary = f"----tron{uuid.uuid4().hex}"
    chunks = [
        f"--{boundary}\r\n".encode(),
        b'Content-Disposition: form-data; name="question_index"\r\n\r\n0\r\n',
        f"--{boundary}\r\n".encode(),
        f'Content-Disposition: form-data; name="file"; filename="{filename}"\r\n'.encode(),
        b"Content-Type: audio/wav\r\n\r\n",
        audio,
        f"\r\n--{boundary}--\r\n".encode(),
    ]
    return b"".join(chunks), f"multipart/form-data; boundary={boundary}"


def main() -> int:
    with open(WAV, "rb") as handle:
        audio = handle.read()

    email = f"voice+{uuid.uuid4().hex[:8]}@tron.local"
    status, body, raw, _ = call("POST", "/api/v1/auth/register", payload={
        "email": email, "password": "Temporary-Verify-2026!", "displayName": "Voice Runner"})
    token = (body or {}).get("accessToken") if status == 200 else None
    report: dict = {"generated_at": datetime.now(timezone.utc).isoformat(),
                    "wav_bytes": len(audio), "register_status": status}
    if not token:
        report["fatal"] = raw[:200].decode("utf-8", "replace")
        write(report)
        return 1

    status, body, raw, elapsed = call("POST", "/api/v1/interviews/start", token, {
        "companyName": "TRON AI Labs", "jobPosition": "Backend Engineer",
        "jobDescription": "Cloud-first Java services.",
        "language": "english", "type": "technical", "difficulty": "FRIENDLY",
        "mode": "manual", "questionCount": 5})
    report["start"] = {"status": status, "latency_ms": round(elapsed)}
    if status != 200:
        report["start"]["error"] = raw[:200].decode("utf-8", "replace")
        write(report)
        return 1

    interview_id = body.get("interviewId")
    payload, content_type = multipart(audio)
    status, body, raw, elapsed = call(
        "POST", f"/api/v1/interviews/{interview_id}/voice-answer", token,
        body=payload, content_type=content_type)
    report["voice_answer"] = {"status": status, "latency_ms": round(elapsed)}
    if status == 200 and isinstance(body, dict):
        report["voice_answer"].update({
            "transcript": body.get("transcript"),
            "transcript_chars": len(body.get("transcript") or ""),
            "next_question_chars": len(body.get("nextQuestionText") or ""),
            "audio_url": body.get("audio_url") or body.get("audioUrl") or "",
            "audio_content_type": body.get("audioContentType") or "",
            "latency": body.get("latency_ms") or body.get("latencyMs"),
            "finished": body.get("isFinished"),
        })
        audio_url = body.get("audio_url") or body.get("audioUrl") or ""
        if audio_url:
            status_a, _, audio_bytes, elapsed_a = call("GET", audio_url, token)
            report["tts_audio"] = {"status": status_a, "bytes": len(audio_bytes),
                                   "latency_ms": round(elapsed_a),
                                   "wav_header": audio_bytes[:4] == b"RIFF"}
    else:
        report["voice_answer"]["error"] = raw[:300].decode("utf-8", "replace")

    write(report)
    print(json.dumps({k: v for k, v in report.items() if k != "generated_at"}, indent=2)[:1200])
    return 0


def write(report: dict) -> None:
    with open(OUT, "w", encoding="utf-8") as handle:
        json.dump(report, handle, indent=2)
        handle.write("\n")
    print(f"Wrote {OUT}")


if __name__ == "__main__":
    raise SystemExit(main())
