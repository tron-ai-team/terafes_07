# Responsive verification

The browser matrix in `frontend/e2e/ui-polish.spec.ts` checks document and content width at 320, 360, 375, 390, 414, 430, 768, 1024, 1280, 1440, 1920 and 2560 CSS pixels. It also checks the AI menu bounds and the navigation dialog in a 667 × 375 landscape viewport. Auth uses a separate guest fixture across the same widths. A second sweep checked 180 route and viewport combinations and reported zero horizontal overflow and zero JavaScript exceptions.

Representative screenshots were captured with Chrome at 1440 × 900, 390 × 844 and 320 × 667. English Light and Japanese Dark samples include the main routes, AI selector, and the account menu. Screens were inspected for alignment, wrapping, menu layering, and legibility. Real Android Chrome and iPhone Safari verification is pending.

The white-first checkpoint was inspected on real Chromium screenshots at 1440 × 900 and 390 × 844 (mobile emulation). Before captures show the production regression on a fresh dark-OS browser. Corrected captures show the white chat, picker, composer, reply and code block. Route captures include Voice, Interview, Settings, Profile, Help, About, Landing, the language and account menus, drawer, exit dialog, Japanese screens and explicit Dark. Playwright writes screenshot evidence to test output outside the release tree.
