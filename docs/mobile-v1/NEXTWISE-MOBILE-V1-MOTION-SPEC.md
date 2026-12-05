# Nextwise Mobile V1 — homepage motion specification

Animation system: the existing one. No library added. Scene rendering is a pure function of scroll position
(`engine.ts`, `motion.ts`); the chapter controller (`chapters.ts`) is the only code that moves the scroll position.

## Types

| Type | Where | Trigger |
|---|---|---|
| A — automatic entrance | N opening and hero reveal | Page load. Unchanged. |
| B — viewport entrance | "Start where you are" and footer below the story | Normal page flow. Unchanged. |
| C — scroll progress | The seven chapters | Scroll position; completed by the controller. |
| D — interaction | Menus, tabs, country chips, the sign-up prompt | Tap. Unchanged. |

## Chapter sequence (same as desktop)

hero → pathways → career → abroad → studio → trust → conversion → page below.

## Touch hand-off (new in Mobile V1)

| | Before | Mobile V1 |
|---|---|---|
| While the finger is down | Page scrolls natively; scenes follow the finger | Same |
| Finger lifts after a committed swipe | Wait until scrolling has been idle 160 ms, then play the transition from standstill (ease-in-out) | Play the rest of the transition **at once**, starting at the speed the page was moving |
| Curve | `easeInOutCubic` | `easeFromVelocity(t, lead)`: cubic Hermite from slope `lead` to rest. `lead` = release speed ÷ average speed of the move, capped at 2.4 (monotonic up to 3, so it never runs backwards) |
| Commit rule | Swipe moved ≥ 0.12 viewport heights | Same threshold, applied to distance moved + 140 ms of coasting at the release speed, so a short quick flick counts |
| Duration | Remaining distance × 1150 ms per transition, 650–2000 ms | Same |
| Too-small swipe | Returns to its chapter after 160 ms idle | Same |
| Last chapter, swiping on | Page continues to the content below | Same |
| Swipe during a transition | Finger takes over | Same |

Release speed is read from the page's own last 100 ms of scroll positions. The controller still does not listen to
`touchmove` and never calls `preventDefault` on touch, so native scrolling is never blocked.

Wheel, trackpad, keyboard, scene links, the "Watch how it works" tour and scrollbar drags do not pass a velocity and
get exactly the approved ease-in-out.

## Reduced motion

Unchanged: chapters change instantly, the hand-off is skipped, the page is complete and usable.

## Performance notes

Only the scroll position is animated, as before. One extra array of at most 12 numbers is kept while a finger is down.
No new listeners, no layout reads in the frame loop, nothing runs when idle.
