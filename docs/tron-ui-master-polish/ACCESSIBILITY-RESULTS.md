# Accessibility results

The review targets applicable WCAG 2.2 AA checks. Chrome automation covers keyboard opening and selection of the AI menu, Escape and focus restoration, dialog semantics, navigation, sign-in labels, and Light, Dark and System behaviour. Standalone Voice exposes a transcript log and status announcements. Chat preserves Japanese input composition when Enter is pressed.

The original PR #39 axe pass reported zero automated violations across 26 English Light and Japanese Dark renders, with 24 manual contrast checks flagged. During the recovery, Chromium verified the white canvas and opaque overlays, readable text, Escape and focus restoration. Fenced code is keyboard-scrollable and hides decorative line numbers from assistive technology. About buttons expose selected and expanded states. Physical touch, mobile keyboard and assistive-technology behavior remain pending.
