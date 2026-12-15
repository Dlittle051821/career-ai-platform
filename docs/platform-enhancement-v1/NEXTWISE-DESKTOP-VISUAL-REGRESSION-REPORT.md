# Platform Enhancement V1.0 — Desktop Visual Regression Report

## 1. Homepage (Changeset A) — baseline vs release

Production builds of `8e6d896` and the release, reduced motion, 18 scroll positions across the whole story at
1280×800, 1440×900, 1920×1080 and tablet 768×1024 / 1024×768 (90 frames), plus 42 phone frames.

| Result | Frames |
|---|---|
| Pixel-identical | 118 of 132 |
| Differ only because a scene was still transitioning when captured (re-captured after a 3 s settle: 0–489 px, ≤ 0.06 %) | 8 desktop |
| Ambient thought-card motion caught at a different moment (0.001–0.14 %; the baseline differs from itself by the same amount) | 6 phone |

Chip positions checked numerically at the one frame where a difference persisted: same scroll position, same
`left/top/transform` values in both builds. Conclusion: no visual change to the homepage. The N artwork, gradient
and arrowhead files are untouched (hash-pinned files unchanged).

## 2. Document Hub (Changeset B) — approved video vs real application

Approved reference: `NEXTWISE-DOCUMENT-HUB-V1-DESKTOP.mp4` (1440×900). Frames taken at the moments listed below
and compared side by side with the release build at the same state, with a fictional QA account and real database
data. Images: `evidence/visual/compare-*.jpg`.

| Video time | State | Match | Differences (cause) |
|---|---|---|---|
| 0:03 | Studio + "Complete your documents" | layout, ring, copy structure, buttons, sidebar with Documents | count 3/4 instead of 3/5 and the brief's own prompt sentence (database checklist; brief §12 text) |
| 0:09 | Hub header, summary, tabs, cards | composition, ring, tabs with counts, category sections, card style, badges | no counsellor name in the summary (students cannot read the counsellor directory) |
| 0:12 | Checklist dialog | grouped by stage, status ticks, Upload/Re-upload actions | stage names from the database rules |
| 0:18 | Upload dialog | title, drop zone, Browse Files, the three checks, privacy note, buttons | WebP removed (PDF/JPG/PNG only) |
| 0:33 | Preview | title bar, file line, metadata panel, Download/Close, "private link" note | the real file in the browser's PDF viewer instead of a page image |
| 0:50 | Replacement feedback card | warning border, feedback box, Upload new version, history toggle | — |
| 1:06 | Shared by Nextwise | filters, offer-card styling (coral edge and gradient), issuer/shared-by rows, actions | issuer initials from the real issuer name; no "Demo" marks |
| 1:20 | Offer-letter preview | dialog layout, metadata (document, university, programme, offer type, issuer, shared by, date) | real PDF; "Shared by: Nextwise" instead of a team name |

No video frame is embedded in the app and nothing is animated from the video; every screen is a React component
rendering database data.

## 3. Not covered
Pixel-level automated comparison against the video (different data makes it meaningless); WebKit/Firefox rendering.
