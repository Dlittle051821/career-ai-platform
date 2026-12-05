# V1.1 release — desktop lock

Production `f8c362c` build vs release build, same machine, headless Chromium, reduced motion (so every frame is
deterministic), PNG screenshots, threshold 8/255 on any channel. 1280×800, 1440×900, 1920×1080.

**Protected routes, full page (header to footer): 27 of 27 identical, 0 pixels differ.**
`/pricing`, `/universities`, `/careers`, `/career`, `/study-europe`, `/tools`, `/login`, `/student` (signed-out
state), `/book-counselling` at all three widths.

**Homepage: the only differing region is the N.**

| State | 1280 | 1440 | 1920 |
|---|---|---|---|
| Hero | N box only (108×86 px) | N box only (122×97) | N box only (147×117) |
| Journey (pathways) | 55 px of animated-scene noise | 2 px | 34 px |
| Career Intelligence | N box only (46×36) | N box only (53×42) | N box only (63×50) |
| Study abroad | N box only | N box only | N box only |
| Student Studio | N box only | N box only | N box only |
| Trust | N box only | N box only | N box only |
| Closing N | N box only (108×86) | N box only (122×97) | N box only (147×117) |
| Free tools / footer | identical | identical | identical (closing N still in view in one frame) |

Journey scene: it has a continuously animated illustration; production compared with itself differs by 326–859
pixels there, more than production vs release.

**Isolation check.** Production code with only the icon files swapped vs the release: 0 pixels differ on every
homepage state except the same Journey noise. So with motion reduced, the release's only desktop pixel change is
the N artwork.

**Expected difference with motion on:** the opening is shorter on desktop too (shared code; listed in the release
brief as an expected difference). Raw comparison files and before/after screenshots are in the package.
