# Design system

The existing Tailwind setup exposes tokens from `frontend/src/tron-theme.css`. Light uses a blue-grey canvas and opaque surfaces. Dark uses navy surfaces and brighter accents. The chamber background sits behind the app at low opacity. Existing TRON art, logo, and team photography provide the visual identity.

| Need | Implementation |
| --- | --- |
| Surfaces and type | Canvas, surface, raised and well tokens. Inter for interface copy, Outfit for headings, and Noto Sans JP for Japanese. |
| Interaction | Consistent controls, semantic success, warning and error colors, focus outlines, and reduced-motion styles. |
| Overlays | Native popover top layer with measured viewport placement and scroll limits. Native dialog top layer with focus restoration, Escape handling, and backdrop dismissal. |
| Theme | A pre-render script reads Light, Dark or System. App state follows the system setting and synchronizes browser tabs. The existing account settings API stores language and AI pool. Appearance and the standalone voice default are stored on the current browser. |
| Layout | A collapsible sidebar on desktop, a modal drawer on mobile, and a conversation scroll area above the composer. The mobile Chat layout uses the visual viewport when available. |
| Loading | Less-frequent routes load on demand. Chrome reduced-motion mode keeps the landing poster without loading the video on first view. |

The regular landing route preserves the original robot media. CV documents still render using their print-oriented page design.
