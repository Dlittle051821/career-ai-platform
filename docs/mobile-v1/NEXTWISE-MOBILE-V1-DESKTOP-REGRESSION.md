# Nextwise Mobile V1 — desktop regression (homepage)

Both builds ran side by side: baseline `f8c362c` and this branch. Each homepage chapter was brought to rest with the
keyboard and captured in Chromium at three sizes. A pixel counts as different when any channel differs by more than
24/255. The right-hand column compares two separate runs of the **baseline with itself**: that is the noise floor
(the hero's question cards drift continuously).

| Viewport | Chapter | New vs baseline | Baseline vs baseline |
|---|---|---|---|
| 1280×800 | hero | 1.267% | 0.982% |
| 1280×800 | pathways | 0.028% | 0.005% |
| 1280×800 | career | 0.001% | 0.001% |
| 1280×800 | abroad, studio, trust, conversion | 0.000% | 0.000% |
| 1440×900 | hero | 0.731% | 0.056% |
| 1440×900 | pathways | 0.030% | 0.006% |
| 1440×900 | career | 0.006% | 0.006% |
| 1440×900 | abroad, studio, trust, conversion | 0.000% | 0.000% |
| 1920×1080 | hero | 0.807% | 1.338% |
| 1920×1080 | pathways | 0.003% | 0.037% |
| 1920×1080 | career | 0.000% | 0.024% |
| 1920×1080 | abroad, studio, trust, conversion | 0.000% | 0.000% |

Reading: four chapters are pixel-identical. Hero, pathways and career differ by amounts in the same range as two runs
of the baseline itself; those scenes contain drifting cards and floating objects. No layout difference was found.

Why desktop cannot be affected by construction: the CSS added is either under `.m` (portrait stage) or inside the phone
media condition; the controller change runs only in `touchend`. Wheel timings were traced before and after and are in
the same range (transition 1.16–1.9 s).

Not covered: pages other than the homepage (no code outside the homepage was changed), hover states, and Safari.
No masks were used.
