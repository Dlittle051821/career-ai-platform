import type { Metadata } from "next";
import { ToolCatalogue, catalogueCards } from "@/components/free-tools/ToolCatalogue";
import { publicPageMetadata } from "@/config/seo";
import { catalogueWithAvailability } from "@/lib/free-tools/availability";
import { scholarshipsReachable } from "@/lib/free-tools/scholarships-server";
import "@/styles/free-tools.css";
import "@/styles/free-tools-gallery.css";

export const dynamic = "force-dynamic";

export function generateMetadata(): Metadata {
  const anyAvailable = catalogueWithAvailability().some((t) => t.available);
  return anyAvailable
    ? publicPageMetadata("/tools", "Free Tools for Students", "Free tools to plan your CV, study costs, loans, applications, grades and career — with no account needed.")
    : publicPageMetadata("/tools", "Free Tools, Coming Soon", "Nextwise is preparing free, practical tools for students planning their studies and careers. See what is planned.");
}

/**
 * /tools — the Free Tools gallery (UX V2.0). A compact title, then the ten
 * tools. Every card's link comes from the server (availability.ts): a tool is
 * offered, with its Open tool link, only when it is released, switched on here
 * and — for a tool that needs data — its data source can be read right now.
 */
export default async function FreeToolsPage() {
  const listed = catalogueWithAvailability();
  // A tool whose data source cannot be reached is not offered as available.
  const schOk = listed.some((t) => t.slug === "scholarships" && t.available) ? await scholarshipsReachable() : true;
  const cards = catalogueCards(listed, schOk);
  const none = cards.every((c) => !c.available);

  return (
    <div className="ft ftg">
      <div className="ftg-wrap">
        <h1 className="ftg-h1" id="free-tools-title">
          {none ? "Free Tools, Coming Soon" : "Free Tools"}
        </h1>
        <ToolCatalogue cards={cards} />
      </div>
    </div>
  );
}
