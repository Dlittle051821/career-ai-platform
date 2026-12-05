# V1.1 — desktop regression

Chapter rest screenshots at 1440×900, Mobile V1 build vs V1.1 build, with a second V1 run as the noise baseline
(pixels differing by more than 24/255 on any channel).

| Chapter | V1 vs V1.1 | Where | V1 vs V1 re-run |
|---|---|---|---|
| Hero | 7.85 % | drifting question cards + N | 0.08 % |
| Pathways | 0.04 % | N | 0.02 % |
| Career | 0.05 % | N | 0.00 % |
| Study abroad | 0.05 % | N (54×45 px box) | 0.00 % |
| Studio | 0.06 % | N | 0.00 % |
| Trust | 0.04 % | N | 0.00 % |
| Conversion | 0.21 % | closing N (125×99 px box) | 0.00 % |

Hero: the question cards drift continuously; because the opening is about 2.9 s shorter, a screenshot taken at the
same wall-clock time catches them further along their paths. Layout, copy and positions of fixed elements are
unchanged. Chapters 1–6: the only differing region is the N.

Intended desktop changes: the new N everywhere it animates, and the shortened opening (the opening code is shared
between phone and desktop; the brief asked for the faster opening and listed a desktop N video, so it was not
forked — say if desktop should keep the long opening). Not compared: 1280 and 1920 widths, other routes.
