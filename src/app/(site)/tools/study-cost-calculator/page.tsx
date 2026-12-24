import { Suspense } from "react";
import { ToolPage } from "@/components/free-tools/ToolPage";
import { CostCalculator } from "@/components/free-tools/cost/CostCalculator";
import { getReferenceRates } from "@/lib/free-tools/fx";
import { requireAvailableTool, toolMetadata } from "@/lib/free-tools/route";

export const metadata = toolMetadata("study-cost-calculator");
/** Availability (NEXTWISE_FREE_TOOLS) is read per request, so this page and /tools always agree. */
export const dynamic = "force-dynamic";

/** Study Cost Calculator (Free Tool 02). Inputs and results run in the browser; only the optional ECB reference rate is read on the server. */
export default async function StudyCostCalculatorPage() {
  const tool = requireAvailableTool("study-cost-calculator");
  const rates = await getReferenceRates();
  return (
    <ToolPage tool={tool} intro="Plan tuition, living and one-time costs, see your funding gap, and check your budget against the official visa proof-of-funds amount.">
      <Suspense fallback={<p className="ft-section ft-muted">Loading the calculator…</p>}>
        <CostCalculator rates={rates ? { label: rates.label, date: rates.date, infoUrl: rates.infoUrl, eurTo: rates.eurTo } : null} />
      </Suspense>
    </ToolPage>
  );
}
