import { Suspense } from "react";
import { ToolPage } from "@/components/free-tools/ToolPage";
import { EligibilityPrecheck } from "@/components/free-tools/eligibility/EligibilityPrecheck";
import { requireAvailableTool, toolMetadata } from "@/lib/free-tools/route";

export const metadata = toolMetadata("eligibility-precheck");
/** Availability (NEXTWISE_FREE_TOOLS) is read per request, so this page and /tools always agree. */
export const dynamic = "force-dynamic";

/** University Eligibility Pre-Check (Free Tool 07). Meets / Potential gap / Cannot determine — never a probability. */
export default function EligibilityPrecheckPage() {
  const tool = requireAvailableTool("eligibility-precheck");
  return (
    <ToolPage tool={tool} intro="Compare your grades, tests and experience with the requirements on a programme's official page, and see what meets, what may be a gap and what only the university can decide.">
      <Suspense fallback={<p className="ft-section ft-muted">Loading the pre-check…</p>}>
        <EligibilityPrecheck />
      </Suspense>
    </ToolPage>
  );
}
