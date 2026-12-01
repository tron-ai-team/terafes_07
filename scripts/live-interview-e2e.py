#!/usr/bin/env python3
"""Live interview journey against a running TRON backend.

Covers: register → start (three difficulties, EN/JA) → real AI answers → analysis →
PDF → resume → history → delete → 4th-session quota denial.

Records sanitized evidence only. No tokens, cookies or credentials are written.
"""

from __future__ import annotations

import argparse
import json
import ssl
import sys
import time
import urllib.error
import urllib.request
import uuid
from datetime import datetime, timezone

BASE = "http://127.0.0.1:8080"
OUT = "docs/tron-interview-complete/evidence/live-interview-e2e.json"
OUT_REMAINING = "docs/tron-interview-release/evidence/live-interview-e2e-remaining.json"

EN_ANSWERS = [
    "In my last role I led the migration of a Spring Boot monolith to modular services. "
    "I owned the database migration plan, ran the rollback drills, and we cut p95 latency by 38 percent.",
    "I noticed the release checklist was skipped on hotfixes, so I added a mandatory two-minute "
    "smoke test. Over three months that removed almost all hotfix regressions.",
    "When two teammates disagreed on the API contract I wrote a one-page decision record with the "
    "trade-offs, we agreed in a 20 minute review, and we shipped the same week.",
    "I am weakest at public speaking, so I joined a weekly demo rotation and now present to the "
    "whole engineering group without notes.",
    "I want this role because it combines the distributed systems work I enjoy with direct customer impact.",
]

JA_ANSWERS = [
    "前職ではSpring Bootのモノリスを段階的に分割する移行を担当しました。データベース移行の手順書を作成し、"
    "ロールバック訓練も実施した結果、p95レイテンシを38パーセント改善できました。",
    "リリース手順が緊急対応時に省略されていることに気づき、2分で終わるスモークテストを必須化しました。"
    "その結果、3か月で緊急対応後の不具合がほぼなくなりました。",
    "APIの仕様で意見が分かれた際は、トレードオフを1ページの設計メモにまとめ、20分のレビューで合意して"
    "同じ週にリリースしました。",
    "苦手なのは大人数の前での発表です。週次のデモ登番に参加し、今ではエンジニア全体の前で発表できます。",
    "このポジションを志望した理由は、分散システムの設計と顧客への直接的な価値提供を両立できるからです。",
]

SCENARIOS = [
    {"label": "friendly_en", "difficulty": "FRIENDLY", "language": "english", "answers": EN_ANSWERS,
     "type": "technical"},
    {"label": "professional_ja", "difficulty": "PROFESSIONAL", "language": "japanese", "answers": JA_ANSWERS,
     "type": "behavioral"},
    {"label": "boss_battle_en", "difficulty": "BOSS_BATTLE", "language": "english", "answers": EN_ANSWERS,
     "type": "technical"},
]

# TRON-INTERVIEW-FINAL-GATE-03: the other three difficulty × language combinations.
REMAINING_SCENARIOS = [
    {"label": "friendly_ja", "difficulty": "FRIENDLY", "language": "japanese", "answers": JA_ANSWERS,
     "type": "behavioral"},
    {"label": "professional_en", "difficulty": "PROFESSIONAL", "language": "english", "answers": EN_ANSWERS,
     "type": "behavioral"},
    {"label": "boss_battle_ja", "difficulty": "BOSS_BATTLE", "language": "japanese", "answers": JA_ANSWERS,
     "type": "technical"},
]


def call(method: str, path: str, token: str | None = None, payload: dict | None = None,
         timeout: int = 120) -> tuple[int, dict | None, bytes, float, dict]:
    url = f"{BASE}{path}"
    headers = {"Accept": "application/json"}
    data = None
    if payload is not None:
        data = json.dumps(payload).encode("utf-8")
        headers["Content-Type"] = "application/json"
    if token:
        headers["Authorization"] = f"Bearer {token}"
    request = urllib.request.Request(url, data=data, headers=headers, method=method)
    started = time.monotonic()
    try:
        with urllib.request.urlopen(request, timeout=timeout,
                                    context=ssl.create_default_context()) as response:
            body = response.read()
            elapsed = (time.monotonic() - started) * 1000
            ctype = response.headers.get("Content-Type", "")
            try:
                parsed = json.loads(body.decode("utf-8", "replace"))
            except json.JSONDecodeError:
                parsed = None
            return response.status, parsed, body, elapsed, {"content_type": ctype}
    except urllib.error.HTTPError as error:
        body = error.read()
        elapsed = (time.monotonic() - started) * 1000
        try:
            parsed = json.loads(body.decode("utf-8", "replace"))
        except json.JSONDecodeError:
            parsed = None
        return error.code, parsed, body, elapsed, {"content_type": error.headers.get("Content-Type", "")}
    except Exception as error:  # noqa: BLE001
        return 0, None, b"", (time.monotonic() - started) * 1000, {"error": str(error)}


def register() -> tuple[str | None, dict]:
    email = f"verify+{uuid.uuid4().hex[:10]}@tron.local"
    status, body, raw, elapsed, meta = call("POST", "/api/v1/auth/register", payload={
        "email": email, "password": "Temporary-Verify-2026!", "displayName": "Verification Runner"})
    token = None
    if isinstance(body, dict):
        token = body.get("accessToken") or body.get("access_token") or body.get("token")
    return token, {"status": status, "latency_ms": round(elapsed),
                   "keys": sorted(body.keys()) if isinstance(body, dict) else [],
                   "error": None if status == 200 else raw[:200].decode("utf-8", "replace")}


def run_scenario(token: str, scenario: dict, interview_count: int = 5) -> dict:
    result = {"label": scenario["label"], "difficulty": scenario["difficulty"],
              "language": scenario["language"], "answers": [], "questions": [],
              "ai_unavailable_flags": []}
    config = {
        "companyName": "TRON AI Labs",
        "jobPosition": "Backend Engineer",
        "jobDescription": "Design and operate cloud-first Java services with measurable reliability targets.",
        "industry": "Software",
        "language": scenario["language"],
        "type": scenario["type"],
        "difficulty": scenario["difficulty"],
        "mode": "auto",
        "questionCount": interview_count,
    }
    status, body, raw, elapsed, _ = call("POST", "/api/v1/interviews/start", token, config)
    result["start"] = {"status": status, "latency_ms": round(elapsed),
                       "quota_remaining": (body or {}).get("remainingSessions"),
                       "daily_limit": (body or {}).get("dailyLimit"),
                       "error": None if status == 200 else raw[:300].decode("utf-8", "replace")}
    if status != 200 or not isinstance(body, dict):
        return result

    interview_id = body.get("interviewId")
    result["interview_id"] = interview_id
    questions = body.get("questions") or []
    if questions:
        result["questions"].append(questions[0].get("text") if isinstance(questions[0], dict) else str(questions[0]))

    for index, answer in enumerate(scenario["answers"]):
        status, body2, raw2, answer_elapsed, _ = call(
            "POST", f"/api/v1/interviews/{interview_id}/answers", token,
            {"questionIndex": index, "answerText": answer})
        entry = {"index": index, "status": status, "latency_ms": round(answer_elapsed)}
        if status != 200:
            entry["error"] = raw2[:300].decode("utf-8", "replace")
            result["answers"].append(entry)
            break
        payload = body2 or {}
        follow_up = payload.get("aiFollowUpMessage") or {}
        next_text = follow_up.get("text") if isinstance(follow_up, dict) else str(follow_up)
        entry["finished"] = payload.get("finished")
        entry["next_question"] = (next_text or "")[:220]
        entry["ai_unavailable"] = payload.get("aiUnavailable")
        result["ai_unavailable_flags"].append(payload.get("aiUnavailable"))
        if next_text:
            result["questions"].append(next_text[:220])
        result["answers"].append(entry)
        if index == 1:
            # Resume must work while the session is still in progress (LV-06).
            status_r, body_r, _, latency_r, _ = call(
                "GET", f"/api/v1/interviews/{interview_id}/resume", token)
            transcript = (body_r or {}).get("transcript") if isinstance(body_r, dict) else None
            result["resume_in_progress"] = {
                "status": status_r,
                "latency_ms": round(latency_r),
                "transcript_messages": len(transcript) if isinstance(transcript, list) else 0,
                "current_question_index": (body_r or {}).get("currentQuestionIndex") if isinstance(body_r, dict) else None,
            }
        if payload.get("finished"):
            break

    status, body3, raw3, analysis_elapsed, _ = call(
        "GET", f"/api/v1/interviews/{interview_id}/analysis", token)
    result["analysis"] = {"status": status, "latency_ms": round(analysis_elapsed)}
    if isinstance(body3, dict):
        result["analysis"]["keys"] = sorted(body3.keys())
        for key in ("overallScore", "communicationScore", "technicalScore", "confidenceScore"):
            if key in body3:
                result["analysis"][key] = body3.get(key)
        suggestions = body3.get("improvementSuggestions")
        examples = body3.get("improvedAnswerExamples")
        result["analysis"]["suggestions_count"] = len(suggestions) if isinstance(suggestions, list) else 0
        result["analysis"]["examples_count"] = len(examples) if isinstance(examples, list) else 0
        result["analysis"]["evidence_categories"] = len(
            body3.get("evidenceCategories") or body3.get("categories") or [])
    else:
        result["analysis"]["error"] = raw3[:300].decode("utf-8", "replace")

    status, _, raw4, pdf_elapsed, meta4 = call(
        "GET", f"/api/v1/interviews/{interview_id}/report.pdf", token)
    result["pdf"] = {"status": status, "latency_ms": round(pdf_elapsed), "bytes": len(raw4),
                     "content_type": meta4.get("content_type"),
                     "has_pdf_header": raw4[:5] == b"%PDF-"}
    if status != 200:
        result["pdf"]["error"] = raw4[:300].decode("utf-8", "replace")

    status, body5, _, resume_elapsed, _ = call(
        "GET", f"/api/v1/interviews/{interview_id}/resume", token)
    result["resume"] = {"status": status, "latency_ms": round(resume_elapsed)}
    if isinstance(body5, dict):
        transcript = body5.get("transcript") or []
        result["resume"]["transcript_messages"] = len(transcript)
        result["resume"]["question_count"] = len(body5.get("questions") or [])
    return result


def main() -> int:
    parser = argparse.ArgumentParser(description="Live interview journey")
    parser.add_argument("--set", choices=["main", "remaining"], default="main",
                        help="main = the three verified combinations; remaining = the other three")
    parser.add_argument("--out", default=None, help="Evidence JSON path override")
    args = parser.parse_args()
    global SCENARIOS
    if args.set == "remaining":
        SCENARIOS = REMAINING_SCENARIOS
    out = args.out or (OUT if args.set == "main" else OUT_REMAINING)

    token, registration = register()
    report: dict = {"generated_at": datetime.now(timezone.utc).isoformat(),
                    "scenario_set": args.set,
                    "registration": registration, "scenarios": [], "quota": {}, "history": {},
                    "delete": {}, "fourth_start": {}}
    if not token:
        report["fatal"] = "registration did not return an access token"
        write(report)
        return 1

    status, quota_before, _, _, _ = call("GET", "/api/v1/interviews/quota", token)
    report["quota"]["before"] = quota_before

    for scenario in SCENARIOS:
        print(f"[scenario] {scenario['label']}", flush=True)
        result = run_scenario(token, scenario, 5)
        report["scenarios"].append(result)
        print(f"  start={result['start']['status']} answers="
              f"{[a['status'] for a in result['answers']]} analysis="
              f"{result.get('analysis', {}).get('status')} pdf="
              f"{result.get('pdf', {}).get('status')}", flush=True)

    status, quota_after, _, _, _ = call("GET", "/api/v1/interviews/quota", token)
    report["quota"]["after_three"] = quota_after

    status, body, raw, _, _ = call("POST", "/api/v1/interviews/start", token, {
        "companyName": "TRON AI Labs", "jobPosition": "Backend Engineer",
        "language": "english", "difficulty": "PROFESSIONAL", "type": "technical",
        "mode": "auto", "questionCount": 5})
    report["fourth_start"] = {"status": status,
                              "body": body if isinstance(body, dict) else None,
                              "raw": None if status == 200 else raw[:300].decode("utf-8", "replace")}

    status, listing, _, _, _ = call("GET", "/api/v1/interviews", token)
    report["history"]["list_status"] = status
    report["history"]["count"] = len(listing) if isinstance(listing, list) else None

    if report["scenarios"]:
        delete_id = report["scenarios"][0].get("interview_id")
        status, body, raw, _, _ = call("DELETE", f"/api/v1/interviews/{delete_id}", token)
        report["delete"]["delete_status"] = status
        status2, _, _, _, _ = call("GET", f"/api/v1/interviews/{delete_id}", token)
        report["delete"]["get_after_delete_status"] = status2
        status3, listing2, _, _, _ = call("GET", "/api/v1/interviews", token)
        report["delete"]["list_status_after_delete"] = status3
        report["delete"]["count_after_delete"] = len(listing2) if isinstance(listing2, list) else None

    write(report, out)
    summary = {"scenario_set": args.set,
        "registration": registration["status"],
        "scenarios": len(report["scenarios"]),
        "quota_before": (report["quota"].get("before") or {}).get("remainingSessions"),
        "quota_after": (report["quota"].get("after_three") or {}).get("remainingSessions"),
        "fourth_start": report["fourth_start"]["status"],
        "deleted": report["delete"].get("delete_status"),
        "get_after_delete": report["delete"].get("get_after_delete_status"),
    }
    print(json.dumps(summary, indent=2))
    return 0


def write(report: dict, out: str = OUT) -> None:
    import os
    os.makedirs(os.path.dirname(out), exist_ok=True)
    with open(out, "w", encoding="utf-8") as handle:
        json.dump(report, handle, indent=2)
        handle.write("\n")
    print(f"Wrote {out}")


if __name__ == "__main__":
    raise SystemExit(main())
