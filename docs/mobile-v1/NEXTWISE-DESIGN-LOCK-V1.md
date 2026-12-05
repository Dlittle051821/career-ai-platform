# Nextwise Design Lock V1.0

Baseline: production commit `f8c362cfd76ec0fc6f2f0aacea206929872fb28d` (`feature/pricing-v31-production-ready`), 5 Dec 2026.

## Locked — desktop (viewports that get the desktop stage or desktop layouts)

Nothing listed here may change without the founder's written approval.

| Area | What is locked | Where it lives |
|---|---|---|
| Homepage | Hero, N geometry and intro, the seven chapters and their order (hero, pathways, career, abroad, studio, trust, conversion), every scene transition, question cards, typography, backgrounds | `src/components/sections/home/v54/*`, `src/components/sections/home/v4/*`, `src/lib/home/v4/*`, `src/lib/home/v54/{engine,motion,config,backdrop,stage,tour}.ts` |
| Chapter timing | 1150 ms per N transition, 650–2000 ms bounds, ease-in-out cubic, wheel and keyboard behaviour | `V54_SCROLL` in `src/lib/home/v54/chapters.ts` |
| Brand | Master logo and N symbol artwork, motion assets | `public/brand/*`, `public/home-v4/*`, `public/home-v5-4/*` |
| Navigation | Desktop header, menus, destinations, footer | `src/config/site.ts`, `src/components/navigation/*`, `src/styles/site-header.css` |
| Tokens | Colours, gradients, fonts | `src/app/globals.css`, `src/lib/fonts.ts` |
| Pages | Career Explorer, Career Intelligence, University Discovery (as deployed), Study Abroad, Parents, Pricing, dashboards, Student Studio | their routes under `src/app` |
| Logic | Pricing and calculations, checkout conditions, entitlements, authentication, database queries, content | unchanged in this release |

## What a mobile release may change

Only rules that cannot match a desktop viewport:
- under `.m`, the portrait stage's own class (the desktop stage is `.d`);
- inside the phone media condition already used by the header: `(max-width: 699.98px), (max-aspect-ratio: 86/100)`;
- behaviour that runs only on touch input.

## How the lock is checked

- Existing byte-level guards: `cc24-ux-and-homepage-guard.test.ts` and `src/config/ui-baseline/v563-baseline.test.ts` hash the locked files. They fail when a locked file changes, on purpose.
- Desktop pixel comparison of every homepage chapter at 1280×800, 1440×900 and 1920×1080 against the baseline build, with a baseline-against-itself run as the noise reference (`NEXTWISE-MOBILE-V1-DESKTOP-REGRESSION.md`).

## Not in production, therefore out of scope

Payment V1 (`feature/payment-v1-upi-production-ready`, `014faa5`) and University Discovery V4.1 (not on the remote). Neither is merged or referenced.
