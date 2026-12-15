# Platform Enhancement V1.0 — Mobile Responsiveness Report

All results below are from Chrome with mobile emulation (touch, device-pixel ratio 2) on production builds.
No real phones and no WebKit were available in this session; that is stated, not hidden.

## 1. Homepage — Mobile Native Scroll protected (Changeset A)

Changeset A changes the desktop frame loops (cached scroll position, header fade variable on the header, glow by
transform). On phones the homepage runs in native-scroll flow mode, where the sticky stage and the scroll-driven
timeline do not start. Checked on the baseline (`8e6d896`) and the release build with identical scripts:

| Width | Horizontal overflow | Stage position | Native scroll | N present | Errors | Same as baseline |
|---|---|---|---|---|---|---|
| 320 × 568 | 0 | relative (no sticky stage) | yes | yes | 0 | yes |
| 360 × 740 | 0 | relative | yes | yes | 0 | yes |
| 375 × 812 | 0 | relative | yes | yes | 0 | yes |
| 390 × 844 | 0 | relative | yes | yes | 0 | yes |
| 430 × 932 | 0 | relative | yes | yes | 0 | yes |
| 440 × 956 | 0 | relative | yes | yes | 0 | yes |
| 390 × 844, reduced motion | 0 | relative | yes | yes | 0 | yes |

Screenshots at six scroll positions per width: 36 of 42 pixel-identical between baseline and release; the six
that differ are all the 900 px position, by 0.001–0.14 % of pixels — the ambient thought-card motion caught at a
different moment (the baseline differs from itself by the same amount between runs). The page height is identical
at every width (7,936–9,470 px), which rules out layout changes.

The heavy scroll-controlled mobile timeline is not reintroduced: nothing in Changeset A runs on the phone path
that did not run before, and the existing `mobile-native-scroll` test suite passes unchanged.

## 2. Document Hub on phones (Changeset B)

| Check | 320 | 360 | 375 | 390 | 430 | 440 |
|---|---|---|---|---|---|---|
| No horizontal overflow | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| Tabs ≥ 44 px (48 px) | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| No page errors | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| Upload: Files / Photo Library / Camera | ✓ | | | ✓ | | |
| Photo upload → scan → preview | ✓ | | | ✓ | | |
| Preview full screen with Download and Close | ✓ | | | ✓ | | |
| Page scrolls natively after closing the preview (no locked body) | ✓ | | | ✓ | | |

Design choices for phones: single-column cards; tabs fill the width; dialogs become bottom sheets, the preview
becomes full screen with safe-area padding; PDFs open in the phone's own viewer ("Open the full document") so
pinch-zoom works without a custom viewer; no scroll-snap, no cinematic effects; the student form fields are 16 px on phones
so iOS does not zoom; no `user-scalable=no`.

## 3. Not covered

Real iPhone Safari and a low-end Android device; WebKit and Firefox engines; slow-network upload on a phone. These
are listed in the QA checklist (item 23) and roadmap P2-QA-02.
