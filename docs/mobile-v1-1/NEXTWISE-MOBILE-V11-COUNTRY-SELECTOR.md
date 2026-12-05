# Mobile V1.1 — "Study in Europe" country selector report

**Cause.** `.nw4 .dchips{display:flex;gap:6px;overflow:hidden}` with six `flex:none` chips. On the phone stage the
row is 370 px wide and the chips need about 547 px, so Sweden (x 377–456) and Denmark (462–547) were clipped
with no way to scroll. It was a CSS overflow defect, not a data or JavaScript one.

**Fix** (phone stage only, `mobile-v1.css`): the row is a native horizontal scroller (`overflow-x:auto`,
`overscroll-behavior-x:contain`, hidden scrollbar, 20 px end padding). Chip side padding 13 → 11 px so the fifth
chip shows about 29 px at rest as the cue. Selecting a chip scrolls only the row to bring it into view
(`chip-scroll.ts`, called from `setSw` in `engine.ts`); the page is never scrolled. No `touch-action` override,
no JavaScript touch handling, no new library. Country facts come from the existing `V4_DESTINATIONS` data.

**Verified with real touch input in emulation** (CDP touch events, 320×693, 390×844, 430×932)

| Check | Result |
|---|---|
| At rest | Germany, Ireland, Netherlands, France whole; Sweden partly visible; Denmark off-screen |
| One swipe left | row scrolls to its end (153 px); Sweden and Denmark fully visible; page position unchanged |
| Tap Sweden / Denmark | chip becomes selected; summary card changes to that country |
| Tap Ireland, Netherlands, France, Germany | each selects and updates the card |
| Vertical swipe starting in the section | still moves to the next chapter (no scroll trap) |
| Keyboard | existing arrow / Home / End tab navigation unchanged; the focused chip is scrolled into view |

Desktop uses the list on the left (`.dlist`), not the chips; unchanged. Not tested: real devices, Safari.
