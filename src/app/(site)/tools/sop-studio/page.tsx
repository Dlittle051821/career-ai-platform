import { Suspense } from "react";
import { ToolPage } from "@/components/free-tools/ToolPage";
import { SopStudio } from "@/components/free-tools/sop/SopStudio";
import { requireAvailableTool, toolMetadata } from "@/lib/free-tools/route";

export const metadata = toolMetadata("sop-studio");
/** Availability (NEXTWISE_FREE_TOOLS) is read per request, so this page and /tools always agree. */
export const dynamic = "force-dynamic";

/** SOP & Motivation Letter Studio (Free Tool 05). Guided writing; no AI generation in V1. */
export default function SopStudioPage() {
  const tool = requireAvailableTool("sop-studio");
  return (
    <ToolPage tool={tool} intro="Plan and write your statement of purpose or motivation letter section by section, with live word counts and checks, then download it as a PDF or Word file.">
      <Suspense fallback={<p className="ft-section ft-muted">Loading the SOP Studio…</p>}>
        <SopStudio />
      </Suspense>
    </ToolPage>
  );
}
