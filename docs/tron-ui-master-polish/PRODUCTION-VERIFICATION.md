# Production verification

Before the white-first recovery, the production frontend alias and successful backend release identified PR #39, commit `9265883690b2e30c1cf4cc3cf382a7d83f1a69db`. The backend health endpoint returned `UP`. [Frontend baseline](https://vercel.com/tron-ai2/tron-ai/B2ppE5zmBGjQvwGh8WdZhjgNGgp7) · [Backend baseline](https://github.com/tron-ai-team/terafes_07/actions/runs/46691308273)

The release uses the existing main-branch GitHub Actions, GHCR and backend rollout, plus the Vercel Git deployment. Check the candidate PR's required checks before merging. After the merge, confirm the new commit on both production targets and verify the site through the canonical origin.

[PR #40, protected checks and merge revision](https://github.com/tron-ai-team/terafes_07/pull/40) · [Main deployment runs](https://github.com/tron-ai-team/terafes_07/actions/workflows/backend-production.yml?query=branch%3Amain) · [Production frontend](https://www.tronai.tech/)
