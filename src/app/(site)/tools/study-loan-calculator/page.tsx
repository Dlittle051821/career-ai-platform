import { Suspense } from "react";
import { ToolPage } from "@/components/free-tools/ToolPage";
import { LoanCalculator } from "@/components/free-tools/loan/LoanCalculator";
import { requireAvailableTool, toolMetadata } from "@/lib/free-tools/route";

export const metadata = toolMetadata("study-loan-calculator");
/** Availability (NEXTWISE_FREE_TOOLS) is read per request, so this page and /tools always agree. */
export const dynamic = "force-dynamic";

/** Study Loan Calculator (Free Tool 09). Every calculation runs in the browser (lib/free-tools/loan.ts); nothing is sent to a server. */
export default function StudyLoanCalculatorPage() {
  const tool = requireAvailableTool("study-loan-calculator");
  return (
    <ToolPage tool={tool}>
      <Suspense fallback={<p className="ft-section ft-muted">Loading the calculator…</p>}>
        <LoanCalculator />
      </Suspense>
    </ToolPage>
  );
}
