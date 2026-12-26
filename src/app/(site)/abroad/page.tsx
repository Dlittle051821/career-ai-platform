import type { Metadata } from "next";
import { publicPageMetadata } from "@/config/seo";
import Link from "next/link";
import { ArrowRight, Globe2, MessageCircle, Scale } from "lucide-react";
import { Badge } from "@/components/ui/Badge";
import { WorkspaceHeader } from "@/components/layout/WorkspaceHeader";
import { ProductSubNav } from "@/components/sections/ProductSubNav";
import { EUROPE_COUNTRIES, type EuropeCountryCode } from "@/data/europe-explorer";
import "@/styles/workspace-pages.css";

// NW04.4 — purely decorative, next to each country's own real name from
// EUROPE_COUNTRIES. Standard Unicode regional-indicator flag emoji for
// each of the six real countries already in that registry — not an
// external image, not fabricated data, just a visual aid.
const FLAG_EMOJI: Record<EuropeCountryCode, string> = {
  DE: "🇩🇪",
  IE: "🇮🇪",
  NL: "🇳🇱",
  FR: "🇫🇷",
  SE: "🇸🇪",
  DK: "🇩🇰",
};

// NW04.4 — the in-product quick-nav row (see ProductSubNav.tsx's own
// docblock). Every href is a real, pre-existing route except the last,
// which anchors to this page's own "destinations" grid below.
const ABROAD_SUBNAV = [
  { label: "Overview", href: "/abroad" },
  { label: "Destinations", href: "/study-europe" },
  { label: "Programs", href: "/courses" },
  { label: "Universities", href: "/universities" },
  { label: "Guidance", href: "/book-counselling" },
  { label: "Resources", href: "/abroad#explore" },
] as const;

/**
 * NW03.2 — Abroad product landing page.
 *
 * Mirrors src/app/(site)/career/page.tsx's approach: additive front door,
 * no new data. The six-country list below is read directly from
 * EUROPE_COUNTRIES (src/data/europe-explorer.ts) — the exact NW02 launch
 * allowlist (Germany, Ireland, Netherlands, France, Sweden, Denmark) —
 * never a re-typed or expanded copy, so this page cannot silently drift
 * from the existing /study-europe allowlist. The country deep dive itself
 * stays on /study-europe; this page only teases the list and links out.
 */
export const metadata: Metadata = publicPageMetadata(
  "/abroad",
  "Study Abroad in Europe: Courses & Guidance",
  "Explore study options in Germany, Ireland, the Netherlands, France, Sweden and Denmark. Compare destinations and plan your next steps with NextWise.",
);

export default function AbroadProductPage() {
  return (
    <>
      <ProductSubNav items={ABROAD_SUBNAV} activeHref="/abroad" />
      <WorkspaceHeader
        id="abroad"
        title="Study abroad"
        breadcrumbs={[{ label: "Home", href: "/" }, { label: "Nextwise Abroad" }]}
        lead="Six destinations with country guides and links to official sources. No career assessment is needed first."
      />

      <section className="ab-dest" aria-labelledby="ab-dest-title">
        <div className="ab-wrap">
          <h2 id="ab-dest-title" className="ab-h2">
            Destinations
          </h2>
          <ul className="ab-grid">
            {EUROPE_COUNTRIES.map((country) => (
              <li key={country.code}>
                <Link href={`/study-europe#${country.slug}`} className="ab-card">
                  <span aria-hidden="true" className="ab-flag">
                    {FLAG_EMOJI[country.code]}
                  </span>
                  <span className="ab-name">{country.name}</span>
                  {country.recommended ? <Badge tone="accent">Popular</Badge> : null}
                  <ArrowRight aria-hidden="true" className="ab-arrow" />
                </Link>
              </li>
            ))}
          </ul>
          <p className="ab-more">
            <Link href="/study-europe">Compare all six countries</Link> — tuition, English-taught programmes, admissions, post-study options and official sources.
          </p>
          <nav className="ab-related" aria-label="Related">
            <Link href="/courses">
              <Globe2 aria-hidden="true" /> Courses &amp; universities
            </Link>
            <Link href="/study-options">
              <Scale aria-hidden="true" /> India vs. abroad
            </Link>
            <Link href="/book-counselling">
              <MessageCircle aria-hidden="true" /> Talk to a counsellor
            </Link>
          </nav>
        </div>
      </section>
    </>
  );
}
