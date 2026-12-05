# Nextwise Mobile V1 — homepage audit (5 Dec 2026)

Method: the production commit built and run locally; Chromium with phone emulation (390×844, DPR 2, touch); real touch
input through the browser's input pipeline; scroll position sampled every frame; screenshots and screen recordings.
No physical iPhone or Android device and no Safari/WebKit were available. Emulation does not replace them.

## What was already right

The mobile homepage is not a cut-down page. It has its own portrait composition (390×844 stage), the N opening plays
by itself on load, and all seven chapters play in the desktop order with the same N-led transitions.

## Why it felt worse than desktop — measured

| # | Finding | Evidence | Status |
|---|---|---|---|
| 1 | **The story froze when the finger lifted.** After a swipe the page sat still for 100–233 ms, then the transition restarted from standstill. On desktop one wheel notch starts the move with no visible freeze. | Per-frame trace, six transitions: longest freeze 217, 233, 100, 133, 133, 217 ms; movement resumed 146–334 ms after release. | **Fixed** |
| 2 | **A card flashed before the N.** On first paint a fragment of the Career Intelligence card ("Robotics & Autonomous Systems Engineer") showed on the blank page for the first frames, before the opening began. | First 12 frames of the baseline recording; the panel sets `visibility: visible` inside a hidden stage. | **Fixed on phones.** The same flash exists on desktop (panel at 722,248 on 1440×900) and was left alone because desktop is locked — see "Decisions". |
| 3 | **Study Abroad: text ran off its card.** The country summary's content was 22 px wider than the white card, so the "Orientation summary" tag and line ends sat on the photograph. | `scrollWidth` 352 vs width 330. | **Fixed** |
| 4 | **Short screens shrink the whole stage.** The portrait stage is scaled to fit the viewport height. At 390×664 (a 390×844 phone with browser bars showing) it is 79% size with ~40 px side gutters and 8 px body text; at 320×568 it is 67% with text down to 6.7 px, and the pathways scene is cut off at the bottom. | Rendered font sizes: minimum 10 px at 390×844, 7.4–7.9 px at 390×664, 6.7 px at 320×568. | **Not fixed.** Needs a compact layout for each chapter, which is a design change per scene. Proposed as the next increment. |
| 5 | A sign-up prompt ("Explore Freely. Save Your Future.") opens over the page while scrolling below the story. | Appears in the recording at about 45 s. | Existing behaviour, unchanged. It is closed with a tap in the video. |

Frame rate could not be judged here: the test browser renders in software (about 40–60 ms per frame for baseline and
new build alike). No frame-rate claim is made.

## Decisions for the founder

1. Finding 2 on desktop: the same one-rule fix would remove the flash there too. It changes desktop's first frames only.
2. Finding 4: approve compact short-screen layouts as the next increment, or accept the scaled stage.

## Routes not yet audited

This increment covers the homepage only, as instructed. Career Explorer, Career Intelligence, Universities, Study
Abroad, Parents, Pricing, login/registration, Student Studio, booking and detail pages follow once the homepage video
is approved.
