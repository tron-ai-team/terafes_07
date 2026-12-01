# Production verification

The [production frontend](https://www.tronai.tech/) and backend health endpoint were reachable on the baseline. The Vercel production alias and the GitHub backend deployment both identified PR #38, commit `50729e0cc6f0ddcee50491808d2447e0b6d8cd2c`. [Vercel baseline](https://vercel.com/tron-ai2/tron-ai/9Np44RfD7tRV3nVqUtzqSomracYr) · [Backend baseline](https://github.com/tron-ai-team/terafes_07/actions/runs/46664082354)

The release uses the existing main-branch GitHub Actions, GHCR and backend rollout, plus the Vercel Git deployment. Check the candidate PR's required checks before merging. After the merge, confirm the new commit on both production targets and verify the site through the canonical origin.

[Release pull request and checks](https://github.com/tron-ai-team/terafes_07/pulls?q=is%3Apr+head%3Afeature%2Ftron-ui-master-polish)
