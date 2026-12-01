# Owner Decisions Pending

These values are implemented as **provisional local fixtures**. None of them is approved production policy.

| # | Decision | Current fixture | Why it matters |
|---|---|---|---|
| D1 | Guest reset scope: one trial ever vs daily | `TRIAL_ONCE` | Abuse prevention vs conversion; changing it needs the daily enforcement branch |
| D2 | Registered chat daily cap | `0` = unlimited | Must not be unlimited on public traffic |
| D3 | Platform/pool daily budget | `500` cents (legacy property), **not enforced** | Paid provider spend guard |
| D4 | Interview daily reset timezone | `Asia/Tokyo` midnight | Matches the Japanese student audience; needs confirmation |
| D5 | Interview question/time cap | Existing 15-question maximum | Cost and fairness |
| D6 | Final provider/model per pool | QUICK: Groq fast, Cloudflare fast; BALANCED: Groq smart, OpenRouter, Mistral; DEEP: OpenRouter ultra, Mistral ultra, Gemini ultra | Only the owner can approve model spend/quality trade-offs |
| D7 | OWNER vs ADMIN permissions | Secrets + pool mutations OWNER-only; policy edits ADMIN+OWNER | Sensitive-action matrix |
| D8 | Guest conversation persistence/transfer | Not persisted, `linked_user_id` unused | Privacy and product continuity |
| D9 | CV/AI external processing consent wording | Existing flags unchanged | Privacy disclosure |
| D10 | Go-live of hidden career/agent surfaces | Unchanged | Product scope |

Until D2/D3 are decided, do not enable public guest traffic on a real deployment.
