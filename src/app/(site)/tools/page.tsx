import type { Metadata } from "next";
import { WorkspaceHeader } from "@/components/layout/WorkspaceHeader";
import { ToolCatalogue, type CatalogueCard } from "@/components/free-tools/ToolCatalogue";
import { FREE_TOOL_COUNT } from "@/config/upcoming-tools";
import { publicPageMetadata } from "@/config/seo";
import { catalogueWithAvailability } from "@/lib/free-tools/availability";
import { scholarshipsReachable } from "@/lib/free-tools/scholarships-server";
import "@/styles/free-tools.css";

export const dynamic = "force-dynamic";

export function generateMetadata(): Metadata {
  const anyAvailable = catalogueWithAvailability().some((t) => t.available);
  return anyAvailable
    ? publicPageMetadata("/tools", "Free Tools for Students", "Free tools to plan your CV, study costs, loans, applications, grades and career — with no account needed.")
    : publicPageMetadata("/tools", "Free Tools, Coming Soon", "Nextwise is preparing free, practical tools for students planning their studies and careers. See what is planned.");
}

/**
 * /tools — the Free Tools catalogue (NW-FT03: functionality first). A compact
 * heading with the real count, then search, category filters and the cards.
 * Every card's status comes from the server (availability.ts): a tool is shown
 * as available, with an Open Tool link, only when it is released, switched on
 * here and — for a tool that needs data — its data source can be read.
 */
export default async function FreeToolsPage() {
  const listed = catalogueWithAvailability();
  // A tool whose data source cannot be reached is not offered as available.
  const schOk = listed.some((t) => t.slug === "scholarships" && t.available) ? await scholarshipsReachable() : true;
  const catalogue = listed.map((t) => (t.slug === "scholarships" && !schOk ? { ...t, available: false } : t));
  const availableCount = catalogue.filter((t) => t.available).length;
  const cards: CatalogueCard[] = catalogue.map((t) => ({ id: t.id, name: t.name, text: t.available ? t.description : t.plannedDescription, route: t.route, category: t.category, icon: t.icon, outputs: t.outputs, available: t.available }));
  const none = availableCount === 0;

  return (
    <>
      <WorkspaceHeader
        id="free-tools"
        title={none ? "Free Tools, Coming Soon" : "Free Tools"}
        breadcrumbs={[{ label: "Home", href: "/" }, { label: "Free Tools" }]}
        meta={
          none ? (
            <span>{FREE_TOOL_COUNT} tools planned</span>
          ) : (
            <span>
              <b>{availableCount}</b> of {FREE_TOOL_COUNT} available · free, no account needed
            </span>
          )
        }
      />
      <div className="ft">
        <div className="ft-wrap ft-section ft-catalogue">
          <ToolCatalogue cards={cards} />
          {none ? null : (
            <p className="ft-small ft-muted" style={{ marginTop: 18 }}>
              Signed in, you can save your work to your Studio and open it again from any device.
            </p>
          )}
        </div>
      </div>
    </>
  );
}
