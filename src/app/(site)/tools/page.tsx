import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, Check } from "lucide-react";
import { PageHero } from "@/components/sections/PageHero";
import { ToolCatalogue, type CatalogueCard } from "@/components/free-tools/ToolCatalogue";
import { DISCOVERY_SESSION_CTA } from "@/config/site";
import { publicPageMetadata } from "@/config/seo";
import { catalogueWithAvailability } from "@/lib/free-tools/availability";
import { scholarshipsReachable } from "@/lib/free-tools/scholarships-server";
import "@/styles/free-tools.css";

export const dynamic = "force-dynamic";

export function generateMetadata(): Metadata {
  const anyAvailable = catalogueWithAvailability().some((t) => t.available);
  return anyAvailable
    ? publicPageMetadata("/tools", "Free tools for your next big decision", "Practical tools to plan your career, study budget and university applications — at your own pace.")
    : publicPageMetadata("/tools", "Free Tools, Coming Soon", "Nextwise is preparing free, practical tools for students planning their studies and careers. See what is planned.");
}

/**
 * /tools — the Free Tools catalogue. Every card's status comes from the
 * server (availability.ts): a tool is shown as available, with an Open Tool
 * link, only when it is released and switched on here. With nothing switched
 * on (the production default) this is the approved Coming Soon catalogue.
 */
export default async function FreeToolsPage() {
  const listed = catalogueWithAvailability();
  // A tool whose data source cannot be reached is not offered as available.
  const schOk = listed.some((t) => t.slug === "scholarships" && t.available) ? await scholarshipsReachable() : true;
  const catalogue = listed.map((t) => (t.slug === "scholarships" && !schOk ? { ...t, available: false } : t));
  const available = catalogue.filter((t) => t.available);
  const featured = available[0] ?? null;
  const cards: CatalogueCard[] = catalogue.map((t) => ({ id: t.id, name: t.name, text: t.available ? t.description : t.plannedDescription, route: t.route, category: t.category, icon: t.icon, outputs: t.outputs, available: t.available }));
  const none = available.length === 0;

  return (
    <>
      <PageHero
        eyebrow="Free Tools"
        title={none ? "Free Tools, Coming Soon" : "Free tools for your next big decision."}
        description={
          none
            ? "Nextwise is preparing practical resources for students planning what to study and where. These eight tools are planned, and we will add each one here when it is ready."
            : "Practical tools to plan your career, study budget and university applications — at your own pace."
        }
        breadcrumbs={[{ label: "Home", href: "/" }, { label: "Free Tools" }]}
        size="compact"
      >
        {none ? null : (
          <ul className="ft-trust" aria-label="About these tools">
            <li>Free to use</li>
            <li>Practical outputs</li>
            <li>Built for students</li>
          </ul>
        )}
      </PageHero>
      <div className="ft">
        <div className="ft-wrap ft-section">
          {featured ? (
            <section className="ft-featured" aria-labelledby="ft-featured-title">
              <div>
                <p className="ft-small ft-muted" style={{ fontWeight: 700, letterSpacing: ".08em", textTransform: "uppercase" }}>
                  Featured tool
                </p>
                <h2 id="ft-featured-title" style={{ marginTop: 6 }}>
                  {featured.name}
                </h2>
                <p>{featured.description}</p>
                <ul>
                  {featured.outputs.map((o) => (
                    <li key={o}>
                      <Check aria-hidden="true" />
                      {o}
                    </li>
                  ))}
                </ul>
              </div>
              <div className="ft-actions" style={{ justifyContent: "flex-start" }}>
                <Link className="ft-btn" data-variant="primary" href={featured.route}>
                  Open {featured.name}
                  <ArrowRight aria-hidden="true" />
                </Link>
              </div>
            </section>
          ) : null}

          <section aria-labelledby="ft-all" style={{ marginTop: featured ? 36 : 0 }}>
            <h2 id="ft-all" style={{ fontSize: 22 }}>
              {none ? "Planned tools" : "All tools"}
            </h2>
            <ToolCatalogue cards={cards} />
          </section>

          {none ? null : (
            <p className="ft-small ft-muted" style={{ marginTop: 18 }}>
              Tools work without an account. Signed in, you can save your work to your Studio and open it again from any device.
            </p>
          )}

          <aside className="ft-counsel" aria-labelledby="ft-counsel-title">
            <div>
              <h2 id="ft-counsel-title">Want a second opinion on your plan?</h2>
              <p>A Nextwise counsellor can go through your results with you in a free first conversation.</p>
            </div>
            <Link className="ft-btn" data-variant="outline" href={DISCOVERY_SESSION_CTA.href}>
              {DISCOVERY_SESSION_CTA.label}
            </Link>
          </aside>
        </div>
      </div>
    </>
  );
}
