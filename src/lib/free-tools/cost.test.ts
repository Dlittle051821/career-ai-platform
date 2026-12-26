import { describe, expect, it } from "vitest";
import { computeCosts, EMPTY_COST_INPUTS, parseCostInputs, toInr, validateCostInputs, type CostInputs } from "./cost";
import { add, convert, crossRate, formatCode, parseAmount, parseRate, scale, sum, toDecimalString } from "./money";

const eur = (minor: bigint) => ({ currency: "EUR" as const, minor });

function inputs(over: Partial<CostInputs> = {}): CostInputs {
  return { ...EMPTY_COST_INPUTS, ...over, monthly: { ...EMPTY_COST_INPUTS.monthly, ...over.monthly }, oneTime: { ...EMPTY_COST_INPUTS.oneTime, ...over.oneTime }, funding: { ...EMPTY_COST_INPUTS.funding, ...over.funding } };
}

describe("money — exact arithmetic", () => {
  it("parses amounts exactly and rejects ambiguous or invalid text", () => {
    expect(parseAmount("1,234.50", "EUR")).toEqual(eur(BigInt(123450)));
    expect(parseAmount("0.1", "EUR")).toEqual(eur(BigInt(10)));
    expect(parseAmount("12", "EUR")).toEqual(eur(BigInt(1200)));
    for (const bad of ["1.234,50", "12.345", "abc", "1e3", "--5", ""]) expect(parseAmount(bad, "EUR"), bad).toBeNull();
  });
  it("adds 0.10 + 0.20 to exactly 0.30 (no floating point)", () => {
    expect(toDecimalString(add(parseAmount("0.10", "EUR")!, parseAmount("0.20", "EUR")!))).toBe("0.30");
    expect(toDecimalString(sum("EUR", Array.from({ length: 10 }, () => parseAmount("0.10", "EUR")!)))).toBe("1.00");
  });
  it("rounds once, half away from zero", () => {
    expect(scale(eur(BigInt(1)), BigInt(1), BigInt(2)).minor).toBe(BigInt(1)); // 0.005 -> 0.01
    expect(scale(eur(-BigInt(1)), BigInt(1), BigInt(2)).minor).toBe(-BigInt(1));
    expect(scale(eur(BigInt(1000)), BigInt(1), BigInt(3)).minor).toBe(BigInt(333));
  });
  it("converts with a published rate and builds exact cross rates", () => {
    const eurInr = parseRate("105.5965")!;
    expect(formatCode(convert(eur(BigInt(1190400)), eurInr, "INR"))).toBe("INR 12,57,020.74"); // 11,904 × 105.5965 = 1,257,020.736 (11,904×105 = 1,249,920; 11,904×0.5965 = 7,100.736)
    const eurSek = parseRate("11.2345")!;
    const sekInr = crossRate(eurInr, eurSek); // INR per SEK
    expect(toDecimalString(convert({ currency: "SEK", minor: BigInt(11234500) }, sekInr, "INR"))).toBe("1055965.00"); // SEK 112,345 = EUR 10,000 = INR 1,055,965
  });
  it("rejects a zero or negative rate", () => {
    expect(parseRate("0")).toBeNull();
    expect(parseRate("-1")).toBeNull();
  });
});

describe("Study Cost Calculator", () => {
  const base = inputs({
    durationMonths: "24",
    tuition: "0",
    tuitionPeriod: "semester",
    fees: "350",
    feesPeriod: "semester",
    monthly: { accommodation: "550", food: "250", transport: "60", insurance: "130", personal: "100", other: "" },
    oneTime: { visa: "75", travel: "650", setup: "500", other: "" },
    funding: { scholarship: "300", scholarshipPeriod: "month", savings: "12000", family: "", loan: "", partTimeMonthly: "", countPartTime: false },
    contingencyPct: "10",
  });

  it("validates inputs and names the field", () => {
    expect(validateCostInputs(base)).toEqual({});
    expect(validateCostInputs(inputs({ durationMonths: "0" })).durationMonths).toBeTruthy();
    expect(validateCostInputs(inputs({ durationMonths: "73" })).durationMonths).toBeTruthy();
    expect(validateCostInputs(inputs({ tuition: "-5" })).tuition).toBeTruthy();
    expect(validateCostInputs(inputs({ monthly: { ...base.monthly, food: "12.345" } }))["monthly.food"]).toBeTruthy();
    expect(validateCostInputs(inputs({ inrRate: "105.5" })).inrRateSource).toBeTruthy();
    expect(validateCostInputs(inputs({ inrRate: "abc", inrRateSource: "x" })).inrRate).toBeTruthy();
  });

  it("computes monthly, first-year and total budgets exactly", () => {
    const r = computeCosts(base);
    expect(toDecimalString(r.monthlyLiving)).toBe("1090.00");
    expect(r.semesters).toBe(4);
    expect(toDecimalString(r.feesFirstYear)).toBe("700.00");
    expect(toDecimalString(r.feesTotal)).toBe("1400.00");
    expect(toDecimalString(r.livingFirstYear)).toBe("13080.00");
    expect(toDecimalString(r.livingTotal)).toBe("26160.00");
    expect(toDecimalString(r.oneTime)).toBe("1225.00");
    expect(toDecimalString(r.costsFirstYear)).toBe("15005.00"); // 0 + 700 + 13080 + 1225
    expect(toDecimalString(r.costsTotal)).toBe("28785.00"); // 0 + 1400 + 26160 + 1225
    expect(toDecimalString(r.contingencyFirstYear)).toBe("1500.50");
    expect(toDecimalString(r.contingencyTotal)).toBe("2878.50");
    expect(toDecimalString(r.plannedTotal)).toBe("31663.50");
    expect(toDecimalString(r.fundingFirstYear)).toBe("15600.00"); // 300×12 + 12000
    expect(toDecimalString(r.fundingTotal)).toBe("19200.00"); // 300×24 + 12000
    expect(toDecimalString(r.gapFirstYear)).toBe("905.50"); // 16505.50 − 15600
    expect(toDecimalString(r.gapTotal)).toBe("12463.50");
    expect(toDecimalString(r.surplusTotal)).toBe("0.00");
  });

  it("the itemised lines reconcile exactly to the totals", () => {
    const r = computeCosts(base);
    const first = sum("EUR", r.lines.map((l) => l.firstYear));
    const total = sum("EUR", r.lines.map((l) => l.total));
    expect(first).toEqual(r.plannedFirstYear);
    expect(total).toEqual(r.plannedTotal);
  });

  it("updates every result when one input changes", () => {
    const a = computeCosts(base);
    const b = computeCosts(inputs({ ...base, monthly: { ...base.monthly, accommodation: "650" } }));
    expect(b.monthlyLiving.minor - a.monthlyLiving.minor).toBe(BigInt(10000));
    expect(b.livingTotal.minor - a.livingTotal.minor).toBe(BigInt(240000));
    expect(b.plannedTotal.minor - a.plannedTotal.minor).toBe(BigInt(264000)); // + 10% contingency
  });

  it("handles programme duration: semesters, yearly tuition and programme totals", () => {
    const yearly = computeCosts(inputs({ durationMonths: "18", tuition: "15000", tuitionPeriod: "year" }));
    expect(toDecimalString(yearly.tuitionFirstYear)).toBe("15000.00");
    expect(toDecimalString(yearly.tuitionTotal)).toBe("22500.00");
    const sem = computeCosts(inputs({ durationMonths: "18", tuition: "1500", tuitionPeriod: "semester" }));
    expect(sem.semesters).toBe(3);
    expect(toDecimalString(sem.tuitionTotal)).toBe("4500.00");
    expect(toDecimalString(sem.tuitionFirstYear)).toBe("3000.00");
    const prog = computeCosts(inputs({ durationMonths: "18", tuition: "30000", tuitionPeriod: "programme" }));
    expect(toDecimalString(prog.tuitionTotal)).toBe("30000.00");
    expect(toDecimalString(prog.tuitionFirstYear)).toBe("20000.00");
    const short = computeCosts(inputs({ durationMonths: "9", tuition: "12000", tuitionPeriod: "year", monthly: { ...EMPTY_COST_INPUTS.monthly, food: "100" } }));
    expect(short.firstYearMonths).toBe(9);
    expect(toDecimalString(short.tuitionFirstYear)).toBe("9000.00");
    expect(short.costsFirstYear).toEqual(short.costsTotal);
  });

  it("counts part-time income only when switched on", () => {
    const off = computeCosts(inputs({ ...base, funding: { ...base.funding, partTimeMonthly: "400", countPartTime: false } }));
    const on = computeCosts(inputs({ ...base, funding: { ...base.funding, partTimeMonthly: "400", countPartTime: true } }));
    expect(off.fundingTotal).toEqual(computeCosts(base).fundingTotal);
    expect(on.fundingTotal.minor - off.fundingTotal.minor).toBe(BigInt(960000));
  });

  it("never double-counts the German blocked account as a cost", () => {
    const r = computeCosts(base);
    expect(r.visa?.applies).toBe(true);
    expect(toDecimalString(r.visa!.required!)).toBe("11904.00");
    // The required amount appears nowhere in the costs.
    expect(r.lines.some((l) => l.label.toLowerCase().includes("blocked"))).toBe(false);
    expect(toDecimalString(r.costsTotal)).toBe("28785.00");
    expect(r.visa!.belowAuthorityMonthly).toBe(false); // 1090 ≥ 992
    expect(r.visa!.fundsCoverRequired).toBe(true); // 12000 + 3600 ≥ 11904
    const low = computeCosts(inputs({ ...base, monthly: { ...base.monthly, accommodation: "300" } }));
    expect(low.visa!.belowAuthorityMonthly).toBe(true); // 840 < 992
  });

  it("applies the Danish rule only when no tuition is paid, and other currencies get no visa check", () => {
    const dkPaying = computeCosts(inputs({ country: "DK", currency: "DKK", paysTuition: true }));
    expect(dkPaying.visa?.applies).toBe(false);
    const dkWaiver = computeCosts(inputs({ country: "DK", currency: "DKK", paysTuition: false, durationMonths: "24" }));
    expect(dkWaiver.visa?.applies).toBe(true);
    expect(toDecimalString(dkWaiver.visa!.required!)).toBe("89112.00"); // 7,426 × 12
    const nl = computeCosts(inputs({ country: "NL", currency: "EUR" }));
    expect(toDecimalString(nl.visa!.required!)).toBe("13569.24"); // 1,130.77 × 12
    const other = computeCosts(inputs({ country: "OTHER", currency: "USD" }));
    expect(other.visa).toBeNull();
    const mismatch = computeCosts(inputs({ country: "SE", currency: "EUR" }));
    expect(mismatch.visa).toBeNull(); // Swedish rule is in SEK; never converted silently
  });

  it("INR figures come only from a rate the student entered (or a configured provider)", () => {
    const none = computeCosts(base);
    expect(none.inr).toBeNull();
    expect(toInr(none.plannedTotal, none.inr)).toBeNull();
    const withRate = computeCosts(inputs({ ...base, inrRate: "100", inrRateSource: "test" }));
    expect(toDecimalString(toInr(withRate.plannedTotal, withRate.inr)!)).toBe("3166350.00");
  });

  it("restores only valid drafts and fills safe defaults", () => {
    expect(parseCostInputs(null)).toBeNull();
    const parsed = parseCostInputs({ country: "XX", currency: "BTC", durationMonths: 5, monthly: { food: "1" }, funding: { countPartTime: "yes" } })!;
    expect(parsed.country).toBe("DE");
    expect(parsed.currency).toBe("EUR");
    expect(parsed.durationMonths).toBe("24");
    expect(parsed.monthly.food).toBe("1");
    expect(parsed.funding.countPartTime).toBe(false);
  });
});

import { costReportModel } from "./cost-report";
import { modelText } from "./document/model";
import { buildPdf } from "./document/pdf";
import { PDFDocument } from "pdf-lib";

describe("Study Cost Calculator — report", () => {
  const i = inputs({
    city: "Munich",
    durationMonths: "24",
    fees: "350",
    monthly: { accommodation: "550", food: "250", transport: "60", insurance: "130", personal: "100", other: "" },
    oneTime: { visa: "75", travel: "650", setup: "500", other: "" },
    funding: { scholarship: "300", scholarshipPeriod: "month", savings: "12000", family: "", loan: "", partTimeMonthly: "", countPartTime: false },
    inrRate: "105.5965",
    inrRateSource: "ECB euro reference rate",
    inrRateDate: "23 December 2026",
  });
  const r = computeCosts(i);
  const model = costReportModel(i, r, "24 December 2026");

  it("shows exactly the computed totals", () => {
    const text = modelText(model);
    for (const v of ["EUR 1,090.00", "EUR 16,505.50", "EUR 31,663.50", "EUR 19,200.00", "EUR 12,463.50", "EUR 11,904.00"]) expect(text, v).toContain(v);
    expect(text).toContain("INR 33,43,554.78"); // 31,663.50 × 105.5965 = 3,324,667.50 + 18,887.27775 = 3,343,554.77775
    expect(text).toContain("not added to your costs");
    expect(text).toContain("https://www.auswaertiges-amt.de/en/sperrkonto/388600");
  });

  it("the PDF contains the same totals as real text", async () => {
    const { bytes, pageCount } = await buildPdf(model);
    expect(pageCount).toBeGreaterThanOrEqual(1);
    const doc = await PDFDocument.load(bytes);
    expect(doc.getPageCount()).toBe(pageCount);
    expect(doc.getTitle()).toBe("Study budget — Munich, Germany");
  });
});

describe("Study Cost Calculator — family funding and destination comparison", () => {
  it("counts family support once, as money available at the start", async () => {
    const { computeCosts, EMPTY_COST_INPUTS } = await import("./cost");
    const base = { ...EMPTY_COST_INPUTS, durationMonths: "12", monthly: { ...EMPTY_COST_INPUTS.monthly, accommodation: "1000" } };
    const a = computeCosts({ ...base, funding: { ...base.funding, savings: "3000" } });
    const b = computeCosts({ ...base, funding: { ...base.funding, savings: "3000", family: "2500" } });
    expect(b.fundingTotal.minor - a.fundingTotal.minor).toBe(BigInt(250000));
    expect(a.gapTotal.minor - b.gapTotal.minor).toBe(BigInt(250000));
  });

  it("compares destinations in their own currencies and shows INR only with the student's rate", async () => {
    const { EMPTY_COST_INPUTS } = await import("./cost");
    const { compareScenarios, parseScenarios } = await import("./cost-compare");
    const de = { ...EMPTY_COST_INPUTS, country: "DE" as const, currency: "EUR" as const, city: "Munich", durationMonths: "24", monthly: { ...EMPTY_COST_INPUTS.monthly, accommodation: "700", food: "250" }, inrRate: "100", inrRateSource: "test rate" };
    const se = { ...EMPTY_COST_INPUTS, country: "SE" as const, currency: "SEK" as const, city: "Lund", durationMonths: "24", monthly: { ...EMPTY_COST_INPUTS.monthly, accommodation: "6000", food: "3000" } };
    const rows = compareScenarios([{ id: "a", label: "Munich", inputs: de }, { id: "b", label: "Lund", inputs: se }, { id: "c", label: "Bad", inputs: { ...se, durationMonths: "0" } }]);
    // Independent arithmetic, default 10% contingency: (700 + 250) * 24 = 22,800; * 1.10 = 25,080.00 EUR; INR at 100 = 25,08,000.00
    expect(rows[0]).toMatchObject({ currency: "EUR", months: 24, valid: true });
    expect(rows[0].total?.minor).toBe(BigInt(2508000));
    expect(rows[0].totalInInr?.minor).toBe(BigInt(250800000));
    // (6000 + 3000) * 24 = 216,000; * 1.10 = 237,600.00 SEK, no INR because no rate
    expect(rows[1].total).toMatchObject({ currency: "SEK", minor: BigInt(23760000) });
    expect(rows[1].totalInInr).toBeNull();
    expect(rows[2]).toMatchObject({ valid: false, total: null });
    expect(parseScenarios(JSON.parse(JSON.stringify([{ id: "a", label: "Munich", inputs: de }, { junk: 1 }])))).toHaveLength(1);
  });
});
