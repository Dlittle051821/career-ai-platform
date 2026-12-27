import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { TOOL_PRESENTATION, inGalleryOrder, toolArt, type ToolSurface } from "@/config/free-tools-presentation";

/**
 * Free Tools UX V2.0 gallery (server component).
 *
 * The two priority tools come first, then the eight gallery tools, in the
 * approved order; the DOM order is the visual order on every device. Every
 * card has one link, "Open tool", and only when the server says the tool is
 * available (availability.ts, plus the data checks done by the page). When a
 * tool is not available the card says so in words and has no link, so a tool
 * that cannot work never looks as if it does.
 *
 * It imports no tool code, so /tools never loads a tool bundle.
 */
export type CatalogueCard = {
  id: string;
  name: string;
  route: string;
  available: boolean;
  /** Why an unavailable tool is unavailable: not switched on yet, or its data source is down. */
  unavailableReason?: "not_released" | "temporarily_unavailable";
};

/**
 * The cards from the server's availability: a tool that needs data whose source cannot be read right now
 * (Scholarship Explorer) is shown as temporarily unavailable, with no link — never as a working tool.
 */
export function catalogueCards(listed: readonly { id: string; slug: string; name: string; route: string; available: boolean }[], scholarshipsOk: boolean): CatalogueCard[] {
  return listed.map((t) => {
    const down = t.slug === "scholarships" && t.available && !scholarshipsOk;
    return {
      id: t.id,
      name: t.name,
      route: t.route,
      available: t.available && !down,
      unavailableReason: down ? "temporarily_unavailable" : t.available ? undefined : "not_released",
    };
  });
}

const UNAVAILABLE_TEXT = {
  not_released: "Coming soon",
  temporarily_unavailable: "Temporarily unavailable. Please try again later.",
} as const;

function Art({ id, eager }: { id: string; eager: boolean }) {
  const art = toolArt(id);
  if (!art) return null;
  return (
    <picture className="ftg-art">
      <source srcSet={art.avif} type="image/avif" />
      <img src={art.webp} alt="" width={art.width} height={art.height} loading={eager ? "eager" : "lazy"} decoding="async" fetchPriority={eager ? "high" : "auto"} />
    </picture>
  );
}

export function ToolCatalogue({ cards }: { cards: CatalogueCard[] }) {
  const ordered = inGalleryOrder(cards);
  return (
    <ul className="ftg-grid" data-layout="gallery">
      {ordered.map((c, i) => {
        const p = TOOL_PRESENTATION[c.id];
        const surface: ToolSurface = p?.surface ?? "mist";
        const priority = surface.startsWith("priority");
        return (
          <li key={c.id} className="ftg-item" data-priority={priority || undefined}>
            <article className="ftg-card" data-surface={surface} data-available={c.available || undefined} aria-labelledby={`tool-${c.id}`}>
              <Art id={c.id} eager={i < 6} />
              <div className="ftg-body">
                <h2 id={`tool-${c.id}`} className="ftg-title">
                  {c.name}
                </h2>
                {p ? <p className="ftg-text">{p.tagline}</p> : null}
                {c.available ? (
                  <Link className="ftg-cta" href={c.route} aria-label={`Open tool: ${c.name}`}>
                    <span>Open tool</span>
                    <ArrowRight aria-hidden="true" />
                  </Link>
                ) : (
                  <p className="ftg-unavailable" role="note">
                    {UNAVAILABLE_TEXT[c.unavailableReason ?? "not_released"]}
                  </p>
                )}
              </div>
            </article>
          </li>
        );
      })}
    </ul>
  );
}
