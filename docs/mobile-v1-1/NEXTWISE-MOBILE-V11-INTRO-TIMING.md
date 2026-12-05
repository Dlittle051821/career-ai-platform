# Mobile V1.1 — opening timing report

**What changed.** The opening choreography is unchanged in content; it is played on a faster clock
(`src/lib/home/v54/opening.ts`: starts just before the N forms, runs at 2.5× until the N has settled, eases back to
real time over 200 ms). The portrait, headline, copy, buttons and header were moved earlier on the timeline so they
come in while the N is still forming (`INTRO` in `engine.ts`, three `data-intro` values in `NextwiseV54Hero.tsx`).
Everything after the opening (questions emerging, drifting cards, all scroll scenes) runs at its approved speed.

**Designed durations** (from the moment the animation clock starts; asserted in `mobile-v11.test.ts`)

| Event | V1 | V1.1 |
|---|---|---|
| N starts forming | 650 ms | 100 ms |
| N reveal duration | 1,700 ms | 680 ms |
| Portrait starts | 3,150 ms | 440 ms |
| Headline starts | 3,250 ms | 480 ms |
| Buttons fully in | 4,600 ms | 1,020 ms |
| N at its resting place | 4,150 ms | 1,240 ms |
| Scroll released | 4,200 ms | 1,240 ms |

**Measured** — milliseconds from navigation start, median of 3 loads, sampled every animation frame from the live
page. Headless Chromium with software rendering on a local production build (`next start`), phone emulation
390×844 and desktop 1440×900. These are emulation figures, not real-device figures; they include page load and
hydration (about 0.6–0.7 s here before the animation clock starts), which V1.1 does not change.

| Event | V1 phone | V1.1 phone | V1 desktop | V1.1 desktop |
|---|---|---|---|---|
| N starts forming | 1,225 | 695 | 1,365 | 896 |
| First hero copy starts | 4,026 | 1,133 | 4,142 | 1,289 |
| N fully drawn | 2,796 | 1,313 | 2,894 | 1,360 |
| Buttons fully in | 4,822 | 1,469 | 4,866 | 1,543 |
| N at its resting place | 4,654 | 1,777 | 4,767 | 1,823 |

Raw runs: see `opening-measure.txt` in the package. Not measured: real iPhone/Android, Safari, slow networks,
Core Web Vitals, frame rate.

Reduced motion: unchanged code path (both controllers short-circuit on `reduced`); not re-recorded for V1.1.
The opening still plays once per browser session, starts on its own, and early scroll still fast-forwards it.
