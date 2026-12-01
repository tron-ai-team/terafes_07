# TRON Production Release 04 — Final Handover

## State

| Item | Value |
|---|---|
| Branch | `feature/tron-next-upgrade` |
| Commit | `465457d8ce73d14e9524ac5a71aa52785c71d599` |
| Remote | `origin/feature/tron-next-upgrade` (pushed) |
| PR | not created |
| Deployment | not performed |
| Production URLs | unchanged (previous revision) |

## Completed

1. **AI experience selector fixed** — only Quick / Balanced / Deep, opaque, correct
   z-index, scrolling, mobile width and light/dark contrast.
2. **Selectors synchronized** — one shared state drives the top navigation and the
   chat composer.
3. **Legacy names removed from the public UI** — no provider, model, API-key or GPU
   names on the selectors, chat header, landing page or advanced settings.
4. **All three options wired to the three-pool backend** — chat requests that select a
   pool are executed by `AiPoolExecutor` instead of the legacy router.
5. **Interview Practice untouched** — difficulty → pool mapping, quota, history,
   resume, delete and PDF paths were not rebuilt.
6. **Production security config in code** — Springdoc disabled, health details
   `never`.
7. **Local verification** — frontend production build PASS; backend JDK 21 compile
   PASS; 517-test suite 0 failures; 40 focused pool/chat/interview tests PASS; secret
   scan clean.

## Blocked by the owner

### 1. Authenticate GitHub CLI

```bash
gh auth login
```

Needed to create the PR, read required checks, merge through protection and dispatch
the backend production workflow. Git push already works via the Windows credential
manager.

### 2. Decide the authoritative `main`

`origin/main` was force-updated to `b27abbd9` (PR #36 "Opu"), a parallel lineage.
The old base `07ede197` is not an ancestor, `main` has 22 migrations (V1–V22) and this
branch has 25 (V1–V25). A trial merge produces 123 conflicts.

Options:

- **A (recommended):** treat `feature/tron-next-upgrade` as authoritative, merge it
  into `main` with a merge commit and reconcile the 123 conflicts deliberately — this
  preserves both lineages but needs a careful review.
- **B:** restore `main` to the `07ede197` lineage first (revert PR #36), then merge
  this branch normally.
- **C:** open the PR anyway and resolve conflicts in the GitHub UI — same work as A,
  slower.

No option was taken by the agent because any of them can discard another
contributor's work.

## After unblocking

1. `gh pr create --base main --head feature/tron-next-upgrade`.
2. Wait for `Deployment recovery tests`, `Frontend build`, `Backend Maven tests`,
   `Security checks`, `Docker image build (no push)`.
3. Merge with a merge commit (never squash — the CI lineage check needs ancestry).
4. Backend: the push to protected `main` runs `backend-production.yml` when
   `TRON_BACKEND_CD_ENABLED=true`; otherwise dispatch it with `mode=release`.
5. Frontend: the existing Git integration builds `main`; confirm the deployed bundle
   SHA matches.
6. Run `PRODUCTION-VERIFICATION.md`, then hand `OWNER-MOBILE-TEST-CHECKLIST.md` to the
   owner.

## Known limitations

- Four CV/PDF visual tests assert against a hard-coded local path
  (`c:/Users/engrm/...`) and only run when Gotenberg is up locally; they are
  pre-existing and unrelated to this change.
- No browser or device verification of the new selector was possible before
  deployment.
- Live provider failover has not been re-exercised in this session; pool ordering is
  unchanged from the previously verified mission.
