import { describe, expect, it } from "vitest";
import { annualCsv, compute, EMPTY_LOAN_INPUTS, instalment, parseLoanInputs, parseLoanScenarios, periodicRate, rootFp, scheduleCsv, SCALE, simulate, validateLoan, type LoanInputs, type LoanResult } from "./loan";

/*
 * Expected values were computed independently with Python's decimal module
 * (60-digit precision), not with this engine:
 *   EMI = P·r·(1+r)^n / ((1+r)^n − 1), rounded half-up to 0.01; per-period
 *   interest rounded half-up; last instalment absorbs the remainder.
 */

const base = (patch: Partial<LoanInputs>): LoanInputs => ({ ...EMPTY_LOAN_INPUTS, startMonth: "2027-01", ...patch });
const m = (s: string) => BigInt(s.replace(".", ""));

function run(i: LoanInputs): LoanResult {
  const out = compute(i);
  expect(out.errors).toEqual({});
  return out.result!;
}

/** Every row satisfies opening + disbursed + fee + interest − payment = closing, and the final balance is zero. */
function reconciles(r: LoanResult) {
  for (const x of r.rows) expect(x.opening + x.disbursed + x.feeAdded + x.interest - x.payment).toBe(x.closing);
  expect(r.rows[r.rows.length - 1].closing).toBe(BigInt(0));
  expect(r.reconciliationGap).toBe(BigInt(0));
  const paid = r.rows.reduce((a, x) => a + x.payment, BigInt(0));
  expect(paid).toBe(r.totalRepayment);
  expect(r.totalRepayment).toBe(r.borrowed + (r.feeFinanced ? r.fee : BigInt(0)) + r.totalInterest);
}

describe("Study Loan Calculator — standard amortisation", () => {
  it("100,000 at 10% nominal over 12 months: EMI 8,791.59, interest 5,499.05, last instalment 8,791.56", () => {
    const r = run(base({ amount: "100000", annualRate: "10", termYears: "1" }));
    expect(r.instalment).toBe(m("8791.59"));
    expect(r.totalInterest).toBe(m("5499.05"));
    expect(r.totalRepayment).toBe(m("105499.05"));
    expect(r.rows[11].payment).toBe(m("8791.56"));
    expect(r.rows).toHaveLength(12);
    expect(r.firstPaymentMonth).toBe("2027-02");
    expect(r.lastPaymentMonth).toBe("2028-01");
    reconciles(r);
  });

  it("2,000,000 INR at 9.5% over 10 years: EMI 25,879.51, interest 1,105,541.49", () => {
    const r = run(base({ amount: "2000000", annualRate: "9.5", termYears: "10" }));
    expect(r.instalment).toBe(m("25879.51"));
    expect(r.totalInterest).toBe(m("1105541.49"));
    expect(r.rows[119].payment).toBe(m("25879.80"));
    reconciles(r);
  });

  it("zero interest repays P / n exactly", () => {
    const r = run(base({ amount: "120000", annualRate: "0", termYears: "1" }));
    expect(r.instalment).toBe(m("10000.00"));
    expect(r.totalInterest).toBe(BigInt(0));
    expect(r.totalRepayment).toBe(m("120000.00"));
    reconciles(r);
    const odd = run(base({ amount: "1000", annualRate: "0", termYears: "0", termMonths: "3" }));
    expect(odd.rows.map((x) => x.payment)).toEqual([m("333.33"), m("333.33"), m("333.34")]);
    reconciles(odd);
  });

  it("very short (1 month) and very long (40 years) terms", () => {
    const one = run(base({ amount: "1000", annualRate: "12", termYears: "0", termMonths: "1" }));
    expect(one.rows[0].payment).toBe(m("1010.00"));
    reconciles(one);
    const long = run(base({ amount: "1000000", annualRate: "7", termYears: "40" }));
    expect(long.instalment).toBe(m("6214.31"));
    expect(long.rows).toHaveLength(480);
    reconciles(long);
  });

  it("quarterly and yearly repayment frequencies", () => {
    const q = run(base({ amount: "500000", annualRate: "8", termYears: "5", frequency: "quarterly" }));
    expect(q.instalment).toBe(m("30578.36"));
    expect(q.rows).toHaveLength(20);
    expect(q.firstPaymentMonth).toBe("2027-04");
    reconciles(q);
    const y = run(base({ amount: "500000", annualRate: "8", termYears: "5", frequency: "annual" }));
    expect(y.instalment).toBe(m("125228.23"));
    reconciles(y);
  });

  it("monthly schedule and the annual report agree", () => {
    const r = run(base({ amount: "100000", annualRate: "10", termYears: "1", startMonth: "2027-06" }));
    expect(r.annual.map((a) => a.year)).toEqual(["2027", "2028"]);
    const sum = (k: "interest" | "payments") => r.annual.reduce((a, x) => a + x[k], BigInt(0));
    expect(sum("interest")).toBe(r.totalInterest);
    expect(sum("payments")).toBe(r.totalRepayment);
    expect(r.annual[r.annual.length - 1].closing).toBe(BigInt(0));
  });
});

describe("nominal versus effective annual rates", () => {
  it("12% effective = 0.948879293458…% a month (k-th root), EMI on 100,000 over 12 months = 8,856.21", () => {
    const r = periodicRate("12", "effective", 12)!;
    expect(r.den).toBe(SCALE);
    expect(r.num.toString().slice(0, 16)).toBe("9488792934582974"); // 0.00948879293458297…
    const res = run(base({ amount: "100000", annualRate: "12", convention: "effective", termYears: "1" }));
    expect(res.instalment).toBe(m("8856.21"));
    expect(res.effectiveAnnualPct).toBe("12.0000");
    reconciles(res);
  });

  it("12% nominal is 1% a month and an effective 12.6825% a year — the two are never mixed", () => {
    const res = run(base({ amount: "100000", annualRate: "12", convention: "nominal", termYears: "1" }));
    expect(res.effectiveAnnualPct).toBe("12.6825");
    const eff = run(base({ amount: "100000", annualRate: "12", convention: "effective", termYears: "1" }));
    expect(eff.totalInterest < res.totalInterest).toBe(true);
  });

  it("rootFp inverts powers exactly enough", () => {
    expect(rootFp(SCALE * BigInt(16), 4)).toBe(SCALE * BigInt(2));
  });
});

describe("processing fees (counted once)", () => {
  it("fee paid up front: not in the balance, included once in the cost of borrowing", () => {
    const r = run(base({ amount: "100000", annualRate: "10", termYears: "1", feeType: "percent", feeValue: "1", feeTreatment: "upfront" }));
    expect(r.fee).toBe(m("1000.00"));
    expect(r.totalInterest).toBe(m("5499.05"));
    expect(r.costOfBorrowing).toBe(m("6499.05"));
    expect(r.totalRepayment).toBe(m("105499.05"));
    reconciles(r);
  });

  it("fee added to the loan: interest accrues on it, still counted once", () => {
    const r = run(base({ amount: "100000", annualRate: "10", termYears: "1", feeType: "fixed", feeValue: "1000", feeTreatment: "financed" }));
    expect(r.rows[0].feeAdded).toBe(m("1000.00"));
    expect(r.instalment).toBe(instalment(m("101000.00"), periodicRate("10", "nominal", 12)!, 12));
    expect(r.costOfBorrowing).toBe(r.totalInterest + m("1000.00"));
    expect(r.totalRepayment).toBe(m("101000.00") + r.totalInterest);
    reconciles(r);
  });
});

describe("education loans", () => {
  const edu = (patch: Partial<LoanInputs>) =>
    base({ mode: "education", currency: "INR", annualRate: "10", totalCost: "1500000", contribution: "200000", scholarships: "100000", studyMonths: "24", graceMonths: "6", disbursement: "semester", termYears: "10", ...patch });

  it("four semester disbursements, simple interest accrued, capitalised at repayment start (independent check)", () => {
    const r = run(edu({}));
    expect(r.borrowed).toBe(m("1200000.00"));
    expect(r.rows.filter((x) => x.disbursed > BigInt(0)).map((x) => x.period)).toEqual([1, 7, 13, 19]);
    expect(r.balanceAtGraduation).toBe(m("1350000.00"));
    expect(r.interestStudy).toBe(m("150000.00"));
    expect(r.interestGrace).toBe(m("60000.00"));
    expect(r.balanceAtRepaymentStart).toBe(m("1410000.00"));
    expect(r.instalment).toBe(m("18633.25"));
    expect(r.interestRepayment).toBe(m("825990.79"));
    expect(r.totalRepayment).toBe(m("2235990.79"));
    expect(r.firstPaymentMonth).toBe("2029-08");
    reconciles(r);
  });

  it("paying interest during study and grace keeps the balance at the amount borrowed", () => {
    const r = run(edu({ studyInterest: "pay_interest", graceInterest: "pay_interest" }));
    expect(r.paidStudy).toBe(r.interestStudy);
    expect(r.paidGrace).toBe(r.interestGrace);
    expect(r.balanceAtRepaymentStart).toBe(m("1200000.00"));
    reconciles(r);
  });

  it("grace period with and without interest payments", () => {
    const without = run(edu({ graceInterest: "accrue" }));
    const withPay = run(edu({ graceInterest: "pay_interest" }));
    expect(withPay.balanceAtRepaymentStart).toBe(without.balanceAtRepaymentStart - without.interestGrace);
    const noGrace = run(edu({ graceMonths: "0" }));
    expect(noGrace.interestGrace).toBe(BigInt(0));
    expect(noGrace.firstPaymentMonth).toBe("2029-02");
    reconciles(noGrace);
  });

  it("a fixed partial payment during study pays part of the interest; the rest accrues", () => {
    const r = run(edu({ studyInterest: "pay_fixed", studyFixed: "2000" }));
    expect(r.paidStudy).toBe(m("48000.00"));
    expect(r.balanceAtGraduation).toBe(m("1350000.00") - m("48000.00"));
    reconciles(r);
  });

  it("monthly capitalisation compounds (more interest than simple accrual)", () => {
    const simple = run(edu({}));
    const monthly = run(edu({ capitalisation: "monthly" }));
    const yearly = run(edu({ capitalisation: "annually" }));
    expect(monthly.interestStudy > simple.interestStudy).toBe(true);
    expect(yearly.interestStudy > simple.interestStudy).toBe(true);
    expect(monthly.interestStudy > yearly.interestStudy).toBe(true);
    reconciles(monthly);
    reconciles(yearly);
  });

  it("one-time and monthly disbursements", () => {
    const one = run(edu({ disbursement: "one_time" }));
    expect(one.rows[0].disbursed).toBe(m("1200000.00"));
    expect(one.interestStudy).toBe(m("240000.00"));
    const monthly = run(edu({ disbursement: "monthly" }));
    expect(monthly.rows.filter((x) => x.disbursed > BigInt(0))).toHaveLength(24);
    expect(monthly.borrowed).toBe(m("1200000.00"));
    reconciles(monthly);
  });

  it("borrows exactly the funding gap unless another amount is entered, and says so", () => {
    const v = validateLoan(edu({ requested: "1500000" }));
    expect(v.plan!.sanctioned).toBe(m("1500000.00"));
    expect(v.plan!.notes.join(" ")).toMatch(/more than your funding gap/);
    const none = validateLoan(edu({ contribution: "1500000" }));
    expect(none.errors.requested).toMatch(/no loan is needed/);
  });

  it("a rate change recalculates the instalment over the remaining term", () => {
    const r = run(edu({ rateChange: true, rateChangeAfter: "42", rateChangeTo: "12" }));
    expect(r.instalmentAfterChange).not.toBeNull();
    expect(r.instalmentAfterChange! > r.instalment).toBe(true);
    reconciles(r);
  });
});

describe("extra repayments", () => {
  it("a one-off and a monthly extra payment shorten the term and save interest", () => {
    const i = base({ amount: "2000000", annualRate: "9.5", termYears: "10", extraPerPeriod: "5000", lumpSum: "200000", lumpSumPeriod: "12" });
    const out = compute(i);
    expect(out.errors).toEqual({});
    const r = out.result!;
    reconciles(r);
    expect(out.extra!.periodsSaved).toBeGreaterThan(30);
    expect(out.extra!.interestSaved > BigInt(0)).toBe(true);
    expect(out.extra!.withoutExtras.totalInterest).toBe(m("1105541.49"));
    expect(r.totalInterest + out.extra!.interestSaved).toBe(m("1105541.49"));
  });

  it("an extra payment larger than the balance closes the loan without overpaying", () => {
    const r = run(base({ amount: "10000", annualRate: "10", termYears: "1", lumpSum: "50000", lumpSumPeriod: "1" }));
    expect(r.rows).toHaveLength(1);
    expect(r.rows[0].payment).toBe(m("10083.33"));
    reconciles(r);
  });
});

describe("validation", () => {
  it("rejects invalid, negative and out-of-range inputs", () => {
    const e = validateLoan(base({ amount: "-5", annualRate: "abc", termYears: "41" })).errors;
    expect(e.amount).toMatch(/negative/);
    expect(e.annualRate).toBeTruthy();
    expect(e.termYears).toBeTruthy();
    expect(validateLoan(base({ amount: "0", annualRate: "5" })).errors.amount).toMatch(/more than zero/);
    expect(validateLoan(base({ amount: "1000", annualRate: "51" })).errors.annualRate).toBeTruthy();
    expect(validateLoan(base({ amount: "1000.555", annualRate: "5" })).errors.amount).toBeTruthy();
    expect(validateLoan(base({ amount: "1000", annualRate: "5", frequency: "quarterly", termYears: "1", termMonths: "1" })).errors.termMonths).toMatch(/quarters/);
    expect(validateLoan(base({ amount: "1000", annualRate: "5", termYears: "0", termMonths: "0" })).errors.termYears).toBeTruthy();
    expect(validateLoan(base({ amount: "1000", annualRate: "5", feeType: "percent", feeValue: "20" })).errors.feeValue).toBeTruthy();
  });
});

describe("currency, rounding and exports", () => {
  it("every currency uses exact minor units; totals reconcile in EUR, USD and GBP", () => {
    for (const currency of ["EUR", "USD", "GBP"] as const) {
      const r = run(base({ currency, amount: "45678.91", annualRate: "6.75", termYears: "7", termMonths: "5" }));
      expect(r.currency).toBe(currency);
      reconciles(r);
    }
  });

  it("CSV schedule has one row per period plus a total, and reconciles", () => {
    const r = run(base({ amount: "100000", annualRate: "10", termYears: "1" }));
    const lines = scheduleCsv(r).trim().split("\r\n");
    expect(lines).toHaveLength(14);
    expect(lines[0]).toContain("Opening balance (INR)");
    expect(lines[13]).toContain("105499.05");
    expect(annualCsv(r).trim().split("\r\n")).toHaveLength(3);
  });

  it("drafts and scenarios round-trip and reject junk", () => {
    const i = base({ amount: "100000", annualRate: "10", mode: "education", capitalisation: "monthly" });
    expect(parseLoanInputs(JSON.parse(JSON.stringify(i)))).toEqual(i);
    expect(parseLoanInputs({ mode: "<script>", currency: "XXX", amount: 5 })).toEqual({ ...EMPTY_LOAN_INPUTS });
    expect(parseLoanScenarios({ active: 9, scenarios: [i, i, i, i] })!.scenarios).toHaveLength(3);
    expect(parseLoanScenarios({ active: 9, scenarios: [i] })!.active).toBe(0);
    expect(parseLoanScenarios("x")).toBeNull();
  });

  it("simulate never runs past the scheduled term", () => {
    const v = validateLoan(base({ amount: "1", annualRate: "50", termYears: "40" }));
    const r = simulate(v.plan!);
    expect(r.rows.length).toBeLessThanOrEqual(480);
    reconciles(r);
  });
});
