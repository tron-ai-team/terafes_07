# Functional regression results

| Check | Evidence |
| --- | --- |
| Frontend contracts | AI mode migration, return paths, core routes, Chat errors and voice contracts pass as part of the production build. |
| Backend | The recovery's JDK 21 Maven suite ran 514 tests with zero failures and three skips. The branch retains the PR #39 quota and configured-timezone reset coverage. |
| Browser | All 16 PR #38 voice checks passed, covering English and Japanese standalone and interview voice. White-first checks cover first paint, old theme preferences, cross-tab synchronization, route surfaces, Light and Dark popup backgrounds, and English and Japanese fixtures. The existing app tests cover history hydration, pool locking, quota exhaustion, navigation and focus restoration. |
| Live dependencies | The older scored-interview browser suite requires a running local backend with provider credentials and a proxy-enabled frontend. Signed-in production and physical-device behavior are separate from the mocked browser suite. |

Screenshot output for the concurrent browser projects is isolated per test so runs preserve historical evidence and avoid writing the same image from two workers.

The recovered branch's Vite entry measured 109.76 kB gzip before the white-first recovery and 109.70 kB gzip during the recovery build. The entry CSS measured 20.11 kB and 20.05 kB gzip, respectively. These are build sizes.
