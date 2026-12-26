import { add, convert, max0, parseCostOrZero, parseRate, scale, sub, sum, times, zero, type CurrencyCode, type Money, type Rate } from "./money";
import { VISA_FUNDS, type VisaCountry } from "./data/visa-funds";

/**
 * Study Cost Calculator — pure, deterministic budget arithmetic.
 *
 * Every figure is the student's own input (the tool ships no city cost data:
 * it would be an unsupported estimate). The calculator only adds, multiplies
 * and prorates them with exact minor-unit arithmetic (money.ts), so the
 * screen, the saved draft and the PDF always show the same numbers.
 *
 * Rules (also shown to the student):
 * - Programme duration is in months (1–72). "First year" = the first
 *   min(12, duration) months.
 * - Tuition / fees "per semester" count once per started semester of 6 months;
 *   "per year" are prorated by month; "for the whole programme" are counted
 *   once in total and prorated into the first year.
 * - Monthly costs × months. One-time costs fall in the first year.
 * - Contingency = the chosen % of costs (rounded once, half away from zero).
 * - Funding: savings/family/loan are amounts available at the start;
 *   scholarship per month/year is prorated like costs; part-time income is
 *   counted only if the student switches it on (it is uncertain).
 * - The visa proof-of-funds amount is NOT a cost. It is compared with the
 *   student's own first-year living budget and available funds, never added.
 */

export type Period = "semester" | "year" | "programme";
export type FundingPeriod = "month" | "year" | "programme";

export type CostInputs = {
  country: VisaCountry | "OTHER";
  currency: CurrencyCode;
  city: string;
  degreeLevel: "bachelor" | "master" | "phd" | "other";
  universityType: "public" | "private" | "unknown";
  durationMonths: string;
  tuition: string;
  tuitionPeriod: Period;
  fees: string;
  feesPeriod: Period;
  monthly: { accommodation: string; food: string; transport: string; insurance: string; personal: string; other: string };
  oneTime: { visa: string; travel: string; setup: string; other: string };
  funding: { scholarship: string; scholarshipPeriod: FundingPeriod; savings: string; family: string; loan: string; partTimeMonthly: string; countPartTime: boolean };
  contingencyPct: "0" | "5" | "10" | "15";
  /** "1 <currency> = <rate> INR" as decimal text, with its source and date (entered or from the configured provider). */
  inrRate: string;
  inrRateSource: string;
  inrRateDate: string;
  /** Denmark only: does the student pay tuition (then no proof of funds is needed)? */
  paysTuition: boolean;
};

export const EMPTY_COST_INPUTS: CostInputs = {
  country: "DE",
  currency: "EUR",
  city: "",
  degreeLevel: "master",
  universityType: "public",
  durationMonths: "24",
  tuition: "",
  tuitionPeriod: "semester",
  fees: "",
  feesPeriod: "semester",
  monthly: { accommodation: "", food: "", transport: "", insurance: "", personal: "", other: "" },
  oneTime: { visa: "", travel: "", setup: "", other: "" },
  funding: { scholarship: "", scholarshipPeriod: "month", savings: "", family: "", loan: "", partTimeMonthly: "", countPartTime: false },
  contingencyPct: "10",
  inrRate: "",
  inrRateSource: "",
  inrRateDate: "",
  paysTuition: true,
};

export const MONTHLY_LABELS: Record<keyof CostInputs["monthly"], string> = {
  accommodation: "Accommodation (rent, utilities)",
  food: "Food and groceries",
  transport: "Local transport",
  insurance: "Health insurance",
  personal: "Personal (phone, clothes, leisure)",
  other: "Other monthly costs",
};

export const ONE_TIME_LABELS: Record<keyof CostInputs["oneTime"], string> = {
  visa: "Visa, permit and application fees",
  travel: "Travel to the destination",
  setup: "Setting up (deposit, furniture, essentials)",
  other: "Other one-time costs",
};

export type FieldErrors = Partial<Record<string, string>>;

export type CostLine = { group: "tuition" | "living" | "one_time" | "contingency"; label: string; firstYear: Money; total: Money };

export type VisaCheck = {
  country: VisaCountry;
  applies: boolean;
  /** Amount to show for the first year (or the whole first permit), in the destination currency. */
  required: Money | null;
  /** Monthly minimum used by the authority (when it publishes one). */
  monthlyMinimum: Money | null;
  livingFirstYear: Money;
  /** Your monthly living budget is below the authority's monthly assumption. */
  belowAuthorityMonthly: boolean;
  /** Funds available at the start (savings + family support + loan + first-year scholarship) cover the required amount. */
  fundsCoverRequired: boolean;
};

export type CostResult = {
  currency: CurrencyCode;
  months: number;
  firstYearMonths: number;
  semesters: number;
  monthlyLiving: Money;
  tuitionFirstYear: Money;
  tuitionTotal: Money;
  feesFirstYear: Money;
  feesTotal: Money;
  oneTime: Money;
  livingFirstYear: Money;
  livingTotal: Money;
  costsFirstYear: Money;
  costsTotal: Money;
  contingencyFirstYear: Money;
  contingencyTotal: Money;
  plannedFirstYear: Money;
  plannedTotal: Money;
  fundingFirstYear: Money;
  fundingTotal: Money;
  gapFirstYear: Money;
  gapTotal: Money;
  surplusTotal: Money;
  lines: CostLine[];
  visa: VisaCheck | null;
  inr: Rate | null;
};

function periodTotals(amount: Money, period: Period, months: number, firstYearMonths: number): { first: Money; total: Money } {
  if (period === "semester") {
    const semesters = Math.ceil(months / 6);
    const firstSemesters = Math.ceil(firstYearMonths / 6);
    return { first: times(amount, firstSemesters), total: times(amount, semesters) };
  }
  if (period === "year") {
    return { first: scale(amount, BigInt(firstYearMonths), BigInt(12)), total: scale(amount, BigInt(months), BigInt(12)) };
  }
  return { first: scale(amount, BigInt(firstYearMonths), BigInt(months)), total: amount };
}

export function validateCostInputs(i: CostInputs): FieldErrors {
  const errors: FieldErrors = {};
  const m = Number(i.durationMonths);
  if (!/^\d{1,2}$/.test(i.durationMonths.trim()) || m < 1 || m > 72) errors.durationMonths = "Enter the programme length in whole months, from 1 to 72.";
  const money = (key: string, v: string) => {
    if (parseCostOrZero(v, i.currency) === null) errors[key] = "Enter an amount such as 1250 or 1250.50 (no negative numbers, at most two decimals).";
  };
  money("tuition", i.tuition);
  money("fees", i.fees);
  for (const [k, v] of Object.entries(i.monthly)) money(`monthly.${k}`, v);
  for (const [k, v] of Object.entries(i.oneTime)) money(`oneTime.${k}`, v);
  money("funding.scholarship", i.funding.scholarship);
  money("funding.savings", i.funding.savings);
  money("funding.family", i.funding.family);
  money("funding.loan", i.funding.loan);
  money("funding.partTimeMonthly", i.funding.partTimeMonthly);
  if (i.inrRate.trim()) {
    if (!parseRate(i.inrRate)) errors.inrRate = "Enter the rate as a positive number, e.g. 105.5965.";
    else if (!i.inrRateSource.trim()) errors.inrRateSource = "Say where the rate comes from, so the budget shows its source.";
  }
  if (i.city.length > 80) errors.city = "Keep the city name under 80 characters.";
  return errors;
}

/** Computes the budget. Call only when validateCostInputs() returned no errors. */
export function computeCosts(i: CostInputs): CostResult {
  const c = i.currency;
  const months = Number(i.durationMonths);
  const firstYearMonths = Math.min(12, months);
  const amt = (v: string) => parseCostOrZero(v, c) ?? zero(c);

  const tuition = periodTotals(amt(i.tuition), i.tuitionPeriod, months, firstYearMonths);
  const fees = periodTotals(amt(i.fees), i.feesPeriod, months, firstYearMonths);

  const lines: CostLine[] = [
    { group: "tuition", label: "Tuition", firstYear: tuition.first, total: tuition.total },
    { group: "tuition", label: "Academic and semester fees", firstYear: fees.first, total: fees.total },
  ];
  const monthlyItems = (Object.keys(i.monthly) as (keyof CostInputs["monthly"])[]).map((k) => ({ k, m: amt(i.monthly[k]) }));
  for (const { k, m } of monthlyItems) lines.push({ group: "living", label: MONTHLY_LABELS[k], firstYear: times(m, firstYearMonths), total: times(m, months) });
  const oneTimeItems = (Object.keys(i.oneTime) as (keyof CostInputs["oneTime"])[]).map((k) => ({ k, m: amt(i.oneTime[k]) }));
  for (const { k, m } of oneTimeItems) lines.push({ group: "one_time", label: ONE_TIME_LABELS[k], firstYear: m, total: m });

  const monthlyLiving = sum(c, monthlyItems.map((x) => x.m));
  const livingFirstYear = times(monthlyLiving, firstYearMonths);
  const livingTotal = times(monthlyLiving, months);
  const oneTime = sum(c, oneTimeItems.map((x) => x.m));

  const costsFirstYear = sum(c, [tuition.first, fees.first, livingFirstYear, oneTime]);
  const costsTotal = sum(c, [tuition.total, fees.total, livingTotal, oneTime]);
  const pct = BigInt(Number(i.contingencyPct));
  const contingencyFirstYear = scale(costsFirstYear, pct, BigInt(100));
  const contingencyTotal = scale(costsTotal, pct, BigInt(100));
  if (pct > BigInt(0)) lines.push({ group: "contingency", label: `Contingency (${i.contingencyPct}%)`, firstYear: contingencyFirstYear, total: contingencyTotal });

  const plannedFirstYear = add(costsFirstYear, contingencyFirstYear);
  const plannedTotal = add(costsTotal, contingencyTotal);

  const sch = amt(i.funding.scholarship);
  const schFirst = i.funding.scholarshipPeriod === "month" ? times(sch, firstYearMonths) : i.funding.scholarshipPeriod === "year" ? scale(sch, BigInt(firstYearMonths), BigInt(12)) : scale(sch, BigInt(firstYearMonths), BigInt(months));
  const schTotal = i.funding.scholarshipPeriod === "month" ? times(sch, months) : i.funding.scholarshipPeriod === "year" ? scale(sch, BigInt(months), BigInt(12)) : sch;
  const upfront = sum(c, [amt(i.funding.savings), amt(i.funding.family), amt(i.funding.loan)]);
  const pt = i.funding.countPartTime ? amt(i.funding.partTimeMonthly) : zero(c);
  const fundingFirstYear = sum(c, [schFirst, upfront, times(pt, firstYearMonths)]);
  const fundingTotal = sum(c, [schTotal, upfront, times(pt, months)]);

  const gapFirstYear = max0(sub(plannedFirstYear, fundingFirstYear));
  const gapTotal = max0(sub(plannedTotal, fundingTotal));
  const surplusTotal = max0(sub(fundingTotal, plannedTotal));

  let visa: VisaCheck | null = null;
  if (i.country !== "OTHER") {
    const rule = VISA_FUNDS[i.country];
    if (rule.currency === c) {
      const monthlyMinimum = rule.monthly ? parseCostOrZero(rule.monthly, c) : null;
      let required: Money | null;
      if (rule.annual) required = parseCostOrZero(rule.annual, c);
      else required = monthlyMinimum ? times(monthlyMinimum, firstYearMonths) : null;
      const applies = !(i.country === "DK" && i.paysTuition);
      const belowAuthorityMonthly = monthlyMinimum
        ? monthlyLiving.minor < monthlyMinimum.minor
        : rule.annual
          ? scale(monthlyLiving, BigInt(12), BigInt(1)).minor < (parseCostOrZero(rule.annual, c)?.minor ?? BigInt(0))
          : false;
      const fundsAtStart = add(upfront, schFirst);
      visa = { country: i.country, applies, required, monthlyMinimum, livingFirstYear, belowAuthorityMonthly, fundsCoverRequired: required ? fundsAtStart.minor >= required.minor : false };
    }
  }

  const inr = i.inrRate.trim() && i.currency !== "INR" ? parseRate(i.inrRate) : null;

  return {
    currency: c,
    months,
    firstYearMonths,
    semesters: Math.ceil(months / 6),
    monthlyLiving,
    tuitionFirstYear: tuition.first,
    tuitionTotal: tuition.total,
    feesFirstYear: fees.first,
    feesTotal: fees.total,
    oneTime,
    livingFirstYear,
    livingTotal,
    costsFirstYear,
    costsTotal,
    contingencyFirstYear,
    contingencyTotal,
    plannedFirstYear,
    plannedTotal,
    fundingFirstYear,
    fundingTotal,
    gapFirstYear,
    gapTotal,
    surplusTotal,
    lines,
    visa,
    inr,
  };
}

export function toInr(m: Money, rate: Rate | null): Money | null {
  return rate ? convert(m, rate, "INR") : null;
}

/** Validates a draft read back from storage or Studio; returns null when it does not match. */
export function parseCostInputs(raw: unknown): CostInputs | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Partial<CostInputs>;
  const str = (v: unknown, d: string) => (typeof v === "string" ? v.slice(0, 200) : d);
  const pick = <T extends string>(v: unknown, allowed: readonly T[], d: T): T => (typeof v === "string" && (allowed as readonly string[]).includes(v) ? (v as T) : d);
  const e = EMPTY_COST_INPUTS;
  const mo = (r.monthly ?? {}) as Partial<CostInputs["monthly"]>;
  const ot = (r.oneTime ?? {}) as Partial<CostInputs["oneTime"]>;
  const fu = (r.funding ?? {}) as Partial<CostInputs["funding"]>;
  return {
    country: pick(r.country, ["DE", "NL", "IE", "FR", "SE", "DK", "OTHER"] as const, e.country),
    currency: pick(r.currency, ["EUR", "SEK", "DKK", "INR", "GBP", "USD", "CAD", "AUD", "CHF", "NOK", "PLN", "CZK"] as const, e.currency),
    city: str(r.city, ""),
    degreeLevel: pick(r.degreeLevel, ["bachelor", "master", "phd", "other"] as const, e.degreeLevel),
    universityType: pick(r.universityType, ["public", "private", "unknown"] as const, e.universityType),
    durationMonths: str(r.durationMonths, e.durationMonths),
    tuition: str(r.tuition, ""),
    tuitionPeriod: pick(r.tuitionPeriod, ["semester", "year", "programme"] as const, e.tuitionPeriod),
    fees: str(r.fees, ""),
    feesPeriod: pick(r.feesPeriod, ["semester", "year", "programme"] as const, e.feesPeriod),
    monthly: { accommodation: str(mo.accommodation, ""), food: str(mo.food, ""), transport: str(mo.transport, ""), insurance: str(mo.insurance, ""), personal: str(mo.personal, ""), other: str(mo.other, "") },
    oneTime: { visa: str(ot.visa, ""), travel: str(ot.travel, ""), setup: str(ot.setup, ""), other: str(ot.other, "") },
    funding: {
      scholarship: str(fu.scholarship, ""),
      scholarshipPeriod: pick(fu.scholarshipPeriod, ["month", "year", "programme"] as const, "month"),
      savings: str(fu.savings, ""),
      family: str(fu.family, ""),
      loan: str(fu.loan, ""),
      partTimeMonthly: str(fu.partTimeMonthly, ""),
      countPartTime: fu.countPartTime === true,
    },
    contingencyPct: pick(r.contingencyPct, ["0", "5", "10", "15"] as const, e.contingencyPct),
    inrRate: str(r.inrRate, ""),
    inrRateSource: str(r.inrRateSource, ""),
    inrRateDate: str(r.inrRateDate, ""),
    paysTuition: r.paysTuition !== false,
  };
}
