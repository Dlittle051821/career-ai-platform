import { Suspense } from "react";
import { ToolPage } from "@/components/free-tools/ToolPage";
import { GradeConverter } from "@/components/free-tools/grades/GradeConverter";
import { requireAvailableTool, toolMetadata } from "@/lib/free-tools/route";

export const metadata = toolMetadata("international-grade-converter");
/** Availability (NEXTWISE_FREE_TOOLS) is read per request, so this page and /tools always agree. */
export const dynamic = "force-dynamic";

/** International Grade Converter (Free Tool 10). Deterministic, source-backed methods run in the browser (lib/free-tools/grades.ts). */
export default function InternationalGradeConverterPage() {
  const tool = requireAvailableTool("international-grade-converter");
  return (
    <ToolPage tool={tool}>
      <Suspense fallback={<p className="ft-section ft-muted">Loading the converter…</p>}>
        <GradeConverter />
      </Suspense>
    </ToolPage>
  );
}
