# Responsive verification

The browser matrix in `frontend/e2e/ui-polish.spec.ts` checks document and content width at 320, 360, 375, 390, 414, 430, 768, 1024, 1280, 1440, 1920 and 2560 CSS pixels. It also checks the AI menu bounds and the navigation dialog in a 667 × 375 landscape viewport. Auth uses a separate guest fixture across the same widths. A second sweep checked 180 route and viewport combinations and reported zero horizontal overflow and zero JavaScript exceptions.

Representative screenshots were captured with Chrome at 1440 × 900, 390 × 844 and 320 × 667. English Light and Japanese Dark samples include the main routes, AI selector, and the account menu. Screens were inspected for alignment, wrapping, menu layering, and legibility. Real Android Chrome and iPhone Safari verification is pending.

The baseline and candidate are kept in separate worktrees for visual comparison. Screenshots and Playwright output are stored outside the release tree.
