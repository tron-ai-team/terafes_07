# 13 — UI / UX Audit

**Method:** source review of routes, navigation, copy, i18n and component behaviour. **No page was opened in a browser and no screenshot was taken during this audit**, so visual layout, spacing and colour are unverified. Only the production build and public HTTP responses were checked.

---

## 1. Information architecture as shipped

```
Public:   /  /features  /models  /pricing  /about  /help  /auth  /auth/callback
          /connect-device  /devices/connect/:id  /404
App:      /chat [/chat/:id]   /voice
          /career  /career/profile  /career/interview[/setup|/room|/feedback]
          /career/cv  /career/cv-builder  /career/history
          /profile  /settings  /admin

Hidden (FeatureUnavailablePage):
          /workspace*  /agent  /mentor  /career/jobs
          /career/company-analysis  /career/interview-agent
```

**UX consequence:** the landing page markets AI modes, desktop agent, job finder and career intelligence (`DesktopAgentSection`, `AiModelsSection`, `PricingSection`), but several of those destinations end in a "This feature is not published yet" card. The promise/availability mismatch is the most significant UX issue in the product.

---

## 2. Promise vs availability matrix

| Marketing/landing element | Destination | Actual experience |
|---|---|---|
| AI Chat | `/chat` | Works (auth required) |
| AI Voice | `/voice` | Works if STT/TTS reachable |
| Interview Practice | `/career/interview` | Works |
| AI CV Builder | `/career/cv-builder` | Works; PDF needs Gotenberg |
| Desktop Agent section | `/workspace/agent` | **FeatureUnavailablePage** |
| Job Finder / career intelligence | `/career/jobs` | **FeatureUnavailablePage** |
| AI Mentor | `/mentor` | **FeatureUnavailablePage** |
| Pricing | `/pricing` | "Plans coming soon" placeholder |
| Company analysis | `/career/company-analysis` | **FeatureUnavailablePage** |

This is **intentional hiding**, but the landing copy was not reduced to match. Either publish the features or soften the landing claims.

---

## 3. Navigation and discoverability

- Sidebar covers core surfaces only; hidden routes have no nav entry (consistent).
- `/career` is a launcher of four cards, not a dashboard — users get no status, progress or history summary there.
- No breadcrumb or back navigation inside `/career/interview/room`; leaving mid-interview relies on browser back.
- `/admin` appears in the sidebar only for ADMIN/OWNER, but the route itself is not auth-guarded.

---

## 4. Loading, empty, error states

| Surface | Loading | Empty | Error |
|---|---|---|---|
| Chat | typing indicator | welcome sample session | honest 401/429/503/timeout labels |
| History | skeleton/spinner | "no interviews" | toast |
| CV Builder | spinner + draft bootstrap | create-first-draft | toasts with API detail |
| Candidate profile | spinner | form | toasts; photo fallback |
| Feedback | spinner | "no analysis" state | toast |
| Admin | spinner | n/a | guest prompt + toast |
| Voice | recording state + latency panel | n/a | fallback to browser speech |

Generally **good**: the app avoids fake success. The notable exceptions are the client-only delete operations (chat/CV), which show a success toast without persisting.

---

## 5. Internationalization

- Locales: `en`, `ja`, `bn`, `ne`, `my`; `aboutTranslations` separate.
- **No Sinhala pack** although types mention `si`; Sinhala users fall back to English.
- Mixed-language strings exist inside components (English `aria-label`s, Japanese in some toasts) rather than in locale packs.
- `uiLanguage` is separate from `aiLanguage` (`languageResolver`), which is a good design for Japanese interviews answered in another UI language.
- The UI presents both Japanese and English copy in several places (e.g. FeatureUnavailablePage), which is helpful for the target audience.

---

## 6. Accessibility

| Check | Result |
|---|---|
| Semantic headings | Present on audited pages (`h1` per page) |
| Decorative icons hidden | `aria-hidden` used in auth/feature cards |
| Focus management | Not implemented for modals (no focus trap found in `UltraLimitModal`, `CvMagicFillModal`) |
| Keyboard operability | Several clickable `div`s (AI mode chips, job cards) lack `role`/`tabIndex`/key handlers |
| Form labels | Present in profile/CV forms; some icon-only buttons rely on `title` |
| Colour contrast | Not measurable without rendering; design uses light blue/slate palette |
| Reduced motion | `framer-motion` animations have no `prefers-reduced-motion` guard found |
| Language attribute | `<html lang>` set at build, not updated on locale change (needs verification) |

No automated accessibility suite exists.

---

## 7. Responsive behaviour

- Tailwind responsive utilities are used widely; layout has `sm:`/`md:`/`lg:` breakpoints.
- The dedicated mobile UI (PR #30) was merged and then **reverted** (PR #33). Current mobile experience is the pre-mobile layout, which the reverted branch was created to replace — i.e. known mobile weaknesses likely still exist.
- No mobile-specific route or PWA manifest found.

---

## 8. Copy and trust

**Strengths**
- Honest error copy ("No silent fallback — please choose another mode explicitly").
- Welcome chat message explicitly says it is not a model reply.
- CV Management refuses to fake AI revision.
- FeatureUnavailablePage redirects users to working features.

**Weaknesses**
- "Ultra Pro Max" branding with 5 daily credits is presented before the user knows the cost model.
- AI mode chips show hardware names (GTX 1070, RTX 4060), which is meaningful for the exhibition but confusing for general users.
- Landing "verified cloud providers" claims are not linked to live provider status.

---

## 9. UX recommendations (not implemented)

| Priority | Recommendation |
|---|---|
| P1 | Reconcile landing claims with the 9 hidden routes |
| P1 | Show live `/ai/modes` availability with a loading state instead of static defaults |
| P2 | Add a real career dashboard (backend already exists) or remove the promise |
| P2 | Persist delete actions (chat/CV) or change the toast to "removed from this view" |
| P2 | Add focus traps and keyboard handlers to modals and clickable cards |
| P3 | Add Sinhala locale pack |
| P3 | Respect `prefers-reduced-motion` for hero animations |
