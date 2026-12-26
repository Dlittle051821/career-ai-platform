import Link from "next/link";
import type { Metadata } from "next";
import { publicPageMetadata } from "@/config/seo";
import { Section } from "@/components/layout/Section";
import { SectionHeading } from "@/components/ui/SectionHeading";
import { EuropeCountryCards } from "@/components/sections/europe-explorer/EuropeCountryCards";
import { WorkspaceHeader } from "@/components/layout/WorkspaceHeader";
import { EuropeComparisonSection } from "@/components/sections/europe-explorer/EuropeComparisonSection";
import { EuropeOfficialSourcesSection } from "@/components/sections/europe-explorer/EuropeOfficialSourcesSection";

/**
 * UX10-EU01 "Europe Country Explorer" — new public route.
 *
 * ROUTE DECISION (see UX10-EU01_REFERENCE_AUDIT.md section "Route
 * Decision" for the full reasoning): the brief's own first-preference
 * route, `/study-options`, already exists as the public India-vs-abroad
 * decision page, but it is a broad pathway-comparison page (cost
 * categories, ROI honesty notes, a course-selection checklist), not a
 * country-by-country destination explorer. Appending this milestone's
 * 6-section flagship explorer onto that page would roughly triple its
 * length and blur its existing "compare pathways honestly" purpose.
 * `/study-europe` is a new, dedicated route — the brief's own documented
 * fallback ("a new /study-europe or /europe route if cleaner and safer").
 * `/study-options`'s own "Europe" pathway card, and UX10-HW01's dual-
 * pathway "Explore Europe options" CTA, now point here instead of
 * `/study-options#europe` — both minimal, documented nav updates; no
 * route was removed or broken.
 *
 * ARCHITECTURE: this page is intentionally static/presentational, like
 * UX10-HW01's `/how-it-works` — no Supabase queries, no new database
 * dependency. See `src/data/europe-explorer.ts` and
 * `EuropeOfficialSourcesSection.tsx` for why country official-source
 * links are plain, verified external links rather than routed through the
 * DB-backed M20 `/go/course-search/**` redirect.
 */
export const metadata: Metadata = publicPageMetadata(
  "/study-europe",
  "Study in Europe: Compare Six Destinations",
  "Compare Germany, Ireland, the Netherlands, France, Sweden and Denmark. Explore tuition, admissions and study options through trusted official sources.",
);

export default function StudyEuropePage() {
  return (
    <>
      <WorkspaceHeader
        id="study-europe"
        title="Study in Europe"
        breadcrumbs={[
          { label: "Home", href: "/" },
          { label: "Nextwise Abroad", href: "/abroad" },
          { label: "Study in Europe" },
        ]}
        lead="Germany, Ireland, the Netherlands, France, Sweden and Denmark — key facts and the official sources for each."
      />

      <Section tone="surface" className="pt-6 sm:pt-6 lg:pt-8">
        <EuropeCountryCards />
      </Section>

      <Section tone="muted">
        <SectionHeading title="Key factors at a glance" titleClassName="font-sans text-text" className="max-w-2xl" />
        <div className="mt-6">
          <EuropeComparisonSection />
        </div>
      </Section>

      <Section tone="surface">
        <SectionHeading
          title="Official sources"
          description="Government and education portals for accurate, up-to-date information."
          titleClassName="font-sans text-text"
          className="max-w-2xl"
        />
        <div className="mt-6">
          <EuropeOfficialSourcesSection />
        </div>
        <p className="mt-8 text-sm text-muted">
          Want help choosing? <Link className="font-semibold text-link underline underline-offset-2" href="/book-counselling">Book a free Discovery Session</Link>.
        </p>
      </Section>
    </>
  );
}
