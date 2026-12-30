import Link from "next/link";
import type { V54Card } from "@/lib/home/v54/config";
import { V54IconGlyph } from "./V54Icons";

/** The link's accessible name: the question, what Nextwise offers for it, and where the link goes. */
export function thoughtCardLabel(card: V54Card): string {
  return `${card.lines[0]} ${card.lines[1]} ${card.answer}. Opens ${card.destination}.`;
}

/**
 * One student question. Real HTML text; position, depth, blur, shadow and
 * the moment of focus are written by the ThoughtMotionController
 * (src/lib/home/v54/motion.ts) — this markup only defines the content.
 * Every card shares one blue-and-white treatment; a card in its moment of
 * focus is simply sharper and a little nearer.
 *
 * Homepage Motion V2.1: the whole card is a link to the page that answers
 * the question (a stretched link over the card; the card's own box and its
 * decorative layers never take the pointer). Not prefetched, so the
 * homepage's own load is unchanged.
 */
export function ThoughtCard({ card }: { card: V54Card }) {
  return (
    <li className="v54-card" data-v54-card={card.id} data-pathway={card.pathway}>
      <span className="v54-ic" aria-hidden="true">
        <V54IconGlyph name={card.icon} />
      </span>
      <span className="v54-tx" aria-hidden="true">
        <b>
          <span>{card.lines[0]}</span> <span>{card.lines[1]}</span>
        </b>
      </span>
      <Link className="v54-card-link" href={card.href} prefetch={false} aria-label={thoughtCardLabel(card)} data-v54-card-link={card.id} draggable={false} />
    </li>
  );
}
