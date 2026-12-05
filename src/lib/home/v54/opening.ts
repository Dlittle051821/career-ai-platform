/**
 * NW Mobile V1.1 — the shortened homepage opening.
 *
 * The opening choreography (N reveal, portrait, hero copy, header) is authored
 * on a timeline in milliseconds. V1.1 keeps that choreography and plays its
 * opening part faster: the timeline starts just before the N begins to form
 * (no blank lead-in) and runs at `rate`× until the N has settled, then eases
 * back to real time so everything after the opening (the questions emerging,
 * the drifting cards, every scroll scene) plays at exactly its approved speed.
 *
 * Pure function of elapsed time: same input, same frame.
 */
export const V54_OPENING = {
  /** timeline position at real time 0 — the N starts forming 250 timeline-ms later */
  lead: 400,
  /** playback rate of the opening */
  rate: 2.5,
  /** timeline position where the opening ends (the N has reached its resting place) */
  until: 3500,
  /** real ms over which the rate eases from `rate` back to 1 */
  ease: 200,
} as const;

/** Real ms at which the fast part ends. */
export const V54_OPENING_FAST_MS = (V54_OPENING.until - V54_OPENING.lead) / V54_OPENING.rate;
/** Real ms at which the clock is back to real time. */
export const V54_OPENING_REAL_MS = V54_OPENING_FAST_MS + V54_OPENING.ease;

/** Timeline ms for a given real elapsed ms. Monotonic, continuous, slope 1 after the opening. */
export function openingClock(realMs: number): number {
  const { lead, rate, until, ease } = V54_OPENING;
  if (!(realMs > 0)) return lead;
  if (realMs <= V54_OPENING_FAST_MS) return lead + realMs * rate;
  const t = realMs - V54_OPENING_FAST_MS;
  if (t <= ease) return until + rate * t - ((rate - 1) * t * t) / (2 * ease);
  return until + ((rate + 1) * ease) / 2 + (t - ease);
}

/** Real ms at which the timeline reaches `timelineMs` (inverse of openingClock) — used by reports and tests. */
export function openingRealMs(timelineMs: number): number {
  const { lead, rate, until, ease } = V54_OPENING;
  if (timelineMs <= lead) return 0;
  if (timelineMs <= until) return (timelineMs - lead) / rate;
  const endEase = until + ((rate + 1) * ease) / 2;
  if (timelineMs >= endEase) return V54_OPENING_REAL_MS + (timelineMs - endEase);
  const a = (rate - 1) / (2 * ease);
  const t = (rate - Math.sqrt(rate * rate - 4 * a * (timelineMs - until))) / (2 * a);
  return V54_OPENING_FAST_MS + t;
}
