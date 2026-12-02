# TRON AI UI polish handover

The release consolidates the app shell, theme, overlays and public AI picker. It cleans up Chat and Interview, modernizes Settings, restores saved chat messages and surfaces interview usage from the backend. English and Japanese remain the public interface languages.

The white-first recovery uses white for main surfaces and overlays, including the original reported AI popup. It preserves the logo, blue accents, Quick, Balanced and Deep routing, and the unique voice session IDs from `2bdf1807`. Chromium captures document the corrected Light Mode on desktop and mobile emulation with a dark OS preference. [PR #40 and release checks](https://github.com/tron-ai-team/terafes_07/pull/40) · [Production frontend](https://www.tronai.tech/)

The account menu and dashboard share the authenticated interview quota. The response includes its configured timezone and next reset timestamp. Signed-in Chat has no daily allowance cap in the active request path. Its usage route reports Unlimited while the existing burst limits still apply.

[UI audit](UI-AUDIT.md) · [Design system](DESIGN-SYSTEM.md) · [Fix register](UI-FIX-REGISTER.md) · [Responsive verification](RESPONSIVE-VERIFICATION.md) · [Accessibility results](ACCESSIBILITY-RESULTS.md) · [Functional regression results](FUNCTIONAL-REGRESSION-RESULTS.md) · [Production verification](PRODUCTION-VERIFICATION.md)

Physical Android Chrome and iPhone Safari checks remain pending. Appearance and default standalone voice mode are browser preferences.

## සිංහල සාරාංශය

TRON AI හි මුල් සුදු අතුරුමුහුණත යළි ස්ථාපිත කර ඇත. උපාංගයේ අඳුරු තේමාව සක්‍රිය වුවද, පළමු පිවිසුමේදී සුදු තේමාව පෙන්වයි. චැට්, හඬ සහ සම්මුඛ පරීක්ෂණ ක්‍රියාකාරීත්වය රඳවා ඇත. ඩෙස්ක්ටොප් සහ ජංගම බ්‍රව්සර අනුකරණයේ තිර රූ පරීක්ෂා කර ඇත. සැබෑ Android සහ iPhone උපාංගවල පරීක්ෂාව තවම ඉතිරිව ඇත.
