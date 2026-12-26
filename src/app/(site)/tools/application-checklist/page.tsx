import { Suspense } from "react";
import { ToolPage } from "@/components/free-tools/ToolPage";
import { ChecklistGenerator } from "@/components/free-tools/checklist/ChecklistGenerator";
import { requireAvailableTool, toolMetadata } from "@/lib/free-tools/route";

export const metadata = toolMetadata("application-checklist");
/** Availability (NEXTWISE_FREE_TOOLS) is read per request, so this page and /tools always agree. */
export const dynamic = "force-dynamic";

/** Application Checklist Generator (Free Tool 03). Official guidance with sources, plus the student's own programme requirements. */
export default function ApplicationChecklistPage() {
  const tool = requireAvailableTool("application-checklist");
  return (
    <ToolPage tool={tool}>
      <Suspense fallback={<p className="ft-section ft-muted">Loading the checklist…</p>}>
        <ChecklistGenerator />
      </Suspense>
    </ToolPage>
  );
}
