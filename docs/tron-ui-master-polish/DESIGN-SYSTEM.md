# Design system

The existing Tailwind setup exposes tokens from `frontend/src/tron-theme.css`. Light uses white for the canvas, chat, composer, cards, navigation and elevated surfaces. Slate text, light gray borders and blue selection accents distinguish controls. The white chat canvas and subtle chamber artwork on secondary routes retain the original TRON logo and identity. Dark is an opt-in appearance.

| Need | Implementation |
| --- | --- |
| Surfaces and type | Canvas, surface, raised and well tokens. Inter for interface copy, Outfit for headings, and Noto Sans JP for Japanese. |
| Interaction | Consistent controls, semantic success, warning and error colors, focus outlines, and reduced-motion styles. |
| Overlays | Native popover top layer with measured viewport placement and scroll limits. Native dialog top layer with focus restoration, Escape handling, and backdrop dismissal. |
| Theme | Light initializes before React even when the OS prefers dark. Explicit Dark and System persist in the browser and synchronize across tabs. Legacy Light and Dark continue to work. PR #39 automatically persisted `system`, so that ambiguous legacy value resolves to Light until an explicit choice is made. The account settings API stores language and AI pool. |
| Layout | A collapsible sidebar on desktop, a modal drawer on mobile, and a conversation scroll area above the composer. The mobile Chat layout uses the visual viewport when available. |
| Loading | Less-frequent routes load on demand. Chrome reduced-motion mode keeps the landing poster without loading the video on first view. |

The regular landing route preserves the original robot media. CV documents still render using their print-oriented page design.
