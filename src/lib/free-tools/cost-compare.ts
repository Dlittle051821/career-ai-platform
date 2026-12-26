import { computeCosts, parseCostInputs, toInr, validateCostInputs, type CostInputs } from "./cost";
import { costCountryName } from "./cost-report";
import { parseRate, type Money } from "./money";

/**
 * Destination comparison for the Study Cost Calculator: up to three of the
 * student's own saved scenarios side by side. Each is computed exactly as on
 * the main screen; amounts stay in each scenario's own currency, and INR is
 * shown only where the student entered a rate for that scenario. Nothing is
 * converted between destinations with a rate the student did not give.
 */

export const MAX_SCENARIOS = 3;

export type Scenario = { id: string; label: string; inputs: CostInputs };
export type ComparisonRow = {
  id: string;
  label: string;
  currency: string;
  months: number;
  valid: boolean;
  monthlyLiving: Money | null;
  firstYear: Money | null;
  total: Money | null;
  gapTotal: Money | null;
  totalInInr: Money | null;
  inrRateSource: string;
};

export function scenarioLabel(i: CostInputs): string {
  return [i.city.trim(), costCountryName(i)].filter(Boolean).join(", ");
}

export function compareScenarios(list: Scenario[]): ComparisonRow[] {
  return list.slice(0, MAX_SCENARIOS).map((s) => {
    const valid = Object.keys(validateCostInputs(s.inputs)).length === 0;
    if (!valid) return { id: s.id, label: s.label, currency: s.inputs.currency, months: Number(s.inputs.durationMonths) || 0, valid, monthlyLiving: null, firstYear: null, total: null, gapTotal: null, totalInInr: null, inrRateSource: "" };
    const r = computeCosts(s.inputs);
    const rate = parseRate(s.inputs.inrRate);
    return { id: s.id, label: s.label, currency: r.currency, months: r.months, valid, monthlyLiving: r.monthlyLiving, firstYear: r.plannedFirstYear, total: r.plannedTotal, gapTotal: r.gapTotal, totalInInr: toInr(r.plannedTotal, rate), inrRateSource: rate ? s.inputs.inrRateSource.trim() : "" };
  });
}

export function parseScenarios(raw: unknown): Scenario[] | null {
  if (!Array.isArray(raw)) return null;
  const out: Scenario[] = [];
  for (const x of raw.slice(0, MAX_SCENARIOS)) {
    if (!x || typeof x !== "object") continue;
    const y = x as Record<string, unknown>;
    const inputs = parseCostInputs(y.inputs);
    if (!inputs) continue;
    out.push({ id: typeof y.id === "string" ? y.id.slice(0, 40) : `s${out.length}`, label: typeof y.label === "string" ? y.label.slice(0, 120) : scenarioLabel(inputs), inputs });
  }
  return out;
}
