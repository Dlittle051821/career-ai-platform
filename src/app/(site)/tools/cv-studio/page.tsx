import { Suspense } from "react";
import { ToolPage } from "@/components/free-tools/ToolPage";
import { CvStudio } from "@/components/free-tools/cv/CvStudio";
import { requireAvailableTool, toolMetadata } from "@/lib/free-tools/route";

export const metadata = toolMetadata("cv-studio");
/** Availability (NEXTWISE_FREE_TOOLS) is read per request, so this page and /tools always agree. */
export const dynamic = "force-dynamic";

/** Country-Specific CV Studio (Free Tool 01). Editing, preview and PDF/Word export all run in the browser. */
export default function CvStudioPage() {
  const tool = requireAvailableTool("cv-studio");
  return (
    <ToolPage tool={tool} intro="Write your CV once, see it in the format that is usual in your destination country, and download it as a PDF or an editable Word file.">
      <Suspense fallback={<p className="ft-section ft-muted">Loading the CV Studio…</p>}>
        <CvStudio />
      </Suspense>
    </ToolPage>
  );
}
