# Nextwise Mobile V1 — performance (laboratory only)

No field data. No Lighthouse, Web Vitals library or physical device was available in this environment, so LCP, CLS and
INP were **not measured**. The numbers below come from a per-frame scroll trace in emulated Chromium (390×844, touch),
software rendering.

## Hand-off after the finger lifts (ms)

| Transition | Freeze before | Freeze after | Moving again after — before | — after | Whole transition before | after |
|---|---|---|---|---|---|---|
| hero → pathways | 217 | 0 | 334 | 137 | 1618 | 1454 |
| pathways → career | 233 | 67 | 320 | 103 | 1270 | 1120 |
| career → abroad | 100 | 0 | 174 | 91 | 1324 | 1157 |
| abroad → studio | 133 | 0 | 203 | 130 | 1337 | 1180 |
| studio → trust | 133 | 0 | 146 | 65 | 2062 | 1999 |
| trust → conversion | 217 | 0 | 319 | 146 | 1069 | 930 |

"Freeze" is the longest stretch with no movement between release and arrival. The remaining 67 ms is one slow frame.
The story never moved backwards in any trace (largest back-step 0 px, before and after).

## Not claimed

- 60 fps: not measured. The test browser's frames took 40–60 ms for both builds.
- Peak scroll speed during the move is similar before and after (about 4–10 px/ms).
- Bundle size: one function and two helpers added to an existing module; one 1 KB stylesheet. No dependency added.
