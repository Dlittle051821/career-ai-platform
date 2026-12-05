/**
 * NW Mobile V1.1 — keeps the selected tab visible inside a horizontally
 * scrollable tab row (the "Study in Europe" country chips on phones).
 *
 * Only the row's own scrollLeft is changed: the page is never scrolled, so a
 * selection can't move the story. Layout units (offsetLeft / clientWidth) are
 * used throughout, so the scaled stage needs no correction.
 */

/** The scrollLeft that brings an item fully into view with `margin` px of the neighbours showing. */
export function revealScrollLeft(scrollLeft: number, viewWidth: number, itemLeft: number, itemWidth: number, maxScroll: number, margin = 28): number {
  let next = scrollLeft;
  if (itemLeft - margin < scrollLeft) next = itemLeft - margin;
  else if (itemLeft + itemWidth + margin > scrollLeft + viewWidth) next = itemLeft + itemWidth + margin - viewWidth;
  return Math.max(0, Math.min(maxScroll, next));
}

/** Scrolls `item`'s horizontal scroller (its parent) so the item is visible. No-op when the row doesn't overflow. */
export function revealInRow(item: HTMLElement, smooth: boolean): void {
  const row = item.parentElement;
  if (!row) return;
  const max = row.scrollWidth - row.clientWidth;
  if (max <= 0) return;
  const left = revealScrollLeft(row.scrollLeft, row.clientWidth, item.offsetLeft - row.offsetLeft, item.offsetWidth, max);
  if (Math.abs(left - row.scrollLeft) < 1) return;
  if (smooth && typeof row.scrollTo === "function") row.scrollTo({ left, behavior: "smooth" });
  else row.scrollLeft = left;
}
