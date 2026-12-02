# White-first recovery progress

## 2 December 2026

- Recovered `feature/tron-ui-master-polish` at `2bdf1807`. Fetched main at `92658836` (PR #39). PR #40 already tracks the recovery branch. The untracked `tatus` file contains branch output and remains local.
- Verified the production Vercel alias at `92658836`, the successful backend release for that commit, and backend health. Chromium reproduced the unintended dark canvas and AI menu on desktop and mobile with a fresh dark-OS browser.
- Restored white Light Mode surfaces and light code rendering. Legacy Light and Dark selections survive. PR #39 wrote the same `system` value for both defaults and explicit selections. Ambiguous legacy `system` resolves to Light, with explicit System available in Settings.
- Inspected the corrected Chromium screenshots at 1440 × 900 and 390 × 844 before continuing. The initial white-first browser checks passed in both projects.
- Retained the functional PR #39 work and the voice session ID change from `2bdf1807`. The remaining checks cover shared overlays, representative English and Japanese routes, full regressions and the protected release.
- Inspected the second desktop and mobile capture set for Voice, Interview, Settings, Profile, Help, About and Landing, including account and language menus, the mobile drawer, exit dialog, and explicit Dark. Localized remaining hard-coded candidate option labels and the About principles heading.
