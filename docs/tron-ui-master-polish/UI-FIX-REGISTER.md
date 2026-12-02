# UI fix register

| Issue | Change |
| --- | --- |
| Legacy and duplicate AI selectors | Shared Quick, Balanced and Deep picker. The selected preference applies to the next chat or voice session. Existing active sessions preserve their pool. |
| Busy app surfaces | Added theme tokens and reduced decorative glass effects in the shared shell, routed pages, and forms. |
| Chat filler and history | Removed sample content, starter suggestions and static token claims. Conversations now load saved messages from the existing detail endpoint. |
| Interview promotion | Replaced cards and the embedded composer with start, resume, recent sessions, and daily allowance. CV Builder has its own navigation link. |
| Account JLPT label | Replaced the sidebar label with authoritative interview allowance and added an account usage view. JLPT stays in candidate profile fields. |
| Stale settings | Added persistent appearance, default voice mode, and account-synced language and AI preferences using the existing settings API. |
| Narrow layout and focus | Added viewport-aware popovers, shared dialogs, a responsive drawer, and a mobile profile section control. |
| Copy and information | Updated Help, Interview history, results, About and auth copy for current product behaviour. Locales are restricted to English and Japanese at the UI entry points. |
| White-first regression | Restored the white canvas and opaque white menus, dialogs, cards, composer and code blocks. Light initializes with a fresh profile on a dark OS. Kept explicit appearance preferences and the recovered voice session ID behavior. |
| Remaining mixed-language copy | Localized candidate select labels without migrating persisted values. Removed repeated About slogans and exposed selected and expanded states on its controls. |
| Interview setup and results | Removed the unavailable company-analysis creation link and sample CV claim. Made CV selection keyboard-operable. The result retry dialog now opens the existing interview practice flow and supports Escape and focus restoration. |
