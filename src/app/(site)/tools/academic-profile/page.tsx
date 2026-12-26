import { Suspense } from "react";
import { ToolPage } from "@/components/free-tools/ToolPage";
import { AcademicProfileBuilder } from "@/components/free-tools/academic/AcademicProfileBuilder";
import { requireAvailableTool, toolMetadata } from "@/lib/free-tools/route";

export const metadata = toolMetadata("academic-profile");
/** Availability (NEXTWISE_FREE_TOOLS) is read per request, so this page and /tools always agree. */
export const dynamic = "force-dynamic";

/** Academic Profile Builder (Free Tool 04). Grades stay on their original scale. */
export default function AcademicProfilePage() {
  const tool = requireAvailableTool("academic-profile");
  return (
    <ToolPage tool={tool}>
      <Suspense fallback={<p className="ft-section ft-muted">Loading the Academic Profile Builder…</p>}>
        <AcademicProfileBuilder />
      </Suspense>
    </ToolPage>
  );
}
