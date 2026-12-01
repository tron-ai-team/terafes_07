# TRON voice audit

**TRON-VOICE-DEEP-AUDIT-01 · 1 December 2026**

The production release contains two independent voice journeys. Both share microphone capture and Spring speech providers. Their turn submission and playback paths differ, so repairing one journey will leave defects in the other.

| Check | Result |
|---|---|
| Standalone voice | Auto has an English and Japanese implementation. Manual strands the session after the first response and offers no next recording in that session. Playback rejection silently resumes listening in Auto. |
| Interview voice | Auto uses the interview's saved language for STT and TTS. Manual sends Japanese to the standalone turn API, then submits the transcript separately. This makes the English Manual path unreliable by design and adds unnecessary AI/TTS work in both languages. |
| Shared capture | Safari-style MP4/AAC fallback can be labelled WAV. Recorder finalization can lose the final chunk and return an empty file. Both defects affect English and Japanese. |
| Production | Frontend Vercel alias and backend deployment record match PR #37. The public API is up and accepted voice preflights from the canonical frontend. The browser bundle targets the API hostname. |
| Provider configuration | Gemini TTS defaults to disabled and production templates omit its opt-in. Local reports record both languages through Groq Whisper and Gemini TTS. The effective production flag, speech credentials and provider execution remain unverified. |
| Scope | 219 tracked files reviewed at targeted depth, including 154 runtime, configuration, test and diagnostic files and 65 evidence/runbook files. Only the eleven audit documents were created. |

**Confirmed** 20 findings, with 0 P0, 9 P1, 9 P2 and 2 P3. **High-confidence suspected** three production manifestations. No evidence establishes a universal loss of voice or of English or Japanese across both modes. See the [bug register](03-BUG-REGISTER.md) and [production evidence](06-PRODUCTION-ROOT-CAUSE.md).

Cursor should start with the provider preflight, the two turn-flow fixes and the shared recorder/player. Release acceptance requires authenticated production HTTPS conversations in both languages and physical Android and iPhone runs. See the [implementation plan](08-CURSOR-IMPLEMENTATION-PLAN.md) and [handover](FINAL-HANDOVER.md).

## හිමිකරු සඳහා කෙටි සාරාංශය

English තෝරාගත් Manual Interview එකේ හඬ තවමත් Japanese ලෙස හඳුනාගැනීමට යවයි. Standalone Manual mode එකේ පළමු පිළිතුරෙන් පසු එම සංවාදය තුළ නැවත පටිගත කළ නොහැක. Auto Interview එක තෝරාගත් භාෂාව භාවිතා කරයි. Production යෙදුම සහ API එක ක්‍රියාත්මකයි. එහි Gemini හඬ සේවාව සක්‍රියද යන්න සහ දුරකථනවල සැබෑ හඬ සංවාද තවමත් තහවුරු කළ යුතුය. යෙදුමේ කේතය වෙනස් කර නැත.
