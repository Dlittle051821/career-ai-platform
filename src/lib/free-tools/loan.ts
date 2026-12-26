import { isCurrencyCode, parseAmount, parseRate, type CurrencyCode, type Money } from "./money";

/**
 * Study Loan Calculator (Free Tool 09) — a pure, deterministic loan engine.
 *
 * Money is held as BigInt minor units (money.ts); there is no floating point in
 * any amount. Periodic interest rates are exact fractions (nominal rates) or
 * 30-digit fixed-point values (effective rates, which need a k-th root), so a
 * schedule can be checked to the last minor unit.
 *
 * One period-by-period simulation serves both modes:
 *
 *   simple     a standard amortising loan: the whole amount is paid out at the
 *              start, the first instalment falls one period later.
 *   education  disbursements during the course (one-time, per semester or
 *              monthly), a study period and a grace period (moratorium) with
 *              their own interest-payment choices, capitalisation of unpaid
 *              interest, an optional rate change, then amortising repayment.
 *
 * Rules (shown to the student as assumptions):
 * - Interest for a period = balance × periodic rate, rounded once, half away
 *   from zero, to the minor unit.
 * - Nominal annual rate: periodic rate = annual ÷ periods per year.
 *   Effective annual rate: periodic rate = (1 + annual)^(1/periods per year) − 1.
 *   The two are never mixed.
 * - Instalment (EMI) = P·r·(1+r)^n / ((1+r)^n − 1), or P ÷ n at zero interest,
 *   rounded to the minor unit. The last instalment is adjusted so the balance
 *   ends at exactly zero.
 * - Interest that is not paid during study or grace is kept separately and
 *   added to the balance (capitalised) when repayment starts, or monthly or
 *   yearly if the student chooses that rule.
 * - A rate change recalculates the instalment over the remaining scheduled
 *   periods (the term is kept).
 * - Extra repayments reduce the term; the instalment stays the same.
 * - A processing fee is counted once: either paid by the student up front or
 *   added to the loan balance at the first disbursement (then interest accrues
 *   on it).
 */

export const LOAN_TOOL_ID = "study-loan-calculator";
export const LOAN_SCHEMA_VERSION = 1;

export type LoanMode = "simple" | "education";
export type RateConvention = "nominal" | "effective";
export type Frequency = "monthly" | "quarterly" | "annual";
export type FeeType = "none" | "percent" | "fixed";
export type FeeTreatment = "upfront" | "financed";
export type InterestPolicy = "accrue" | "pay_interest" | "pay_fixed";
export type Capitalisation = "at_repayment" | "monthly" | "annually";
export type Disbursement = "one_time" | "semester" | "monthly";

export const PERIODS_PER_YEAR: Record<Frequency, number> = { monthly: 12, quarterly: 4, annual: 1 };
export const FREQUENCY_LABEL: Record<Frequency, string> = { monthly: "Monthly", quarterly: "Quarterly", annual: "Yearly" };

export type LoanInputs = {
  mode: LoanMode;
  label: string;
  currency: CurrencyCode;
  /** YYYY-MM: the month the (first) amount is paid out. */
  startMonth: string;
  annualRate: string;
  convention: RateConvention;
  frequency: Frequency;
  /** simple mode: the amount borrowed */
  amount: string;
  /** repayment duration (simple: whole loan; education: after the grace period) */
  termYears: string;
  termMonths: string;
  feeType: FeeType;
  feeValue: string;
  feeTreatment: FeeTreatment;
  /** education mode */
  totalCost: string;
  contribution: string;
  scholarships: string;
  /** empty = borrow exactly the funding gap */
  requested: string;
  studyMonths: string;
  graceMonths: string;
  disbursement: Disbursement;
  studyInterest: InterestPolicy;
  studyFixed: string;
  graceInterest: InterestPolicy;
  graceFixed: string;
  capitalisation: Capitalisation;
  rateChange: boolean;
  /** months after the first disbursement (education) or periods after the start (simple) */
  rateChangeAfter: string;
  rateChangeTo: string;
  /** optional extra payment every repayment period */
  extraPerPeriod: string;
  /** optional one-off payment in repayment period N */
  lumpSum: string;
  lumpSumPeriod: string;
};

export function currentMonth(d = new Date()): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

export const EMPTY_LOAN_INPUTS: LoanInputs = {
  mode: "simple",
  label: "",
  currency: "INR",
  startMonth: "",
  annualRate: "",
  convention: "nominal",
  frequency: "monthly",
  amount: "",
  termYears: "10",
  termMonths: "0",
  feeType: "none",
  feeValue: "",
  feeTreatment: "upfront",
  totalCost: "",
  contribution: "",
  scholarships: "",
  requested: "",
  studyMonths: "24",
  graceMonths: "6",
  disbursement: "semester",
  studyInterest: "accrue",
  studyFixed: "",
  graceInterest: "accrue",
  graceFixed: "",
  capitalisation: "at_repayment",
  rateChange: false,
  rateChangeAfter: "",
  rateChangeTo: "",
  extraPerPeriod: "",
  lumpSum: "",
  lumpSumPeriod: "",
};

// ---------------------------------------------------------------- fixed-point rate arithmetic

const ZERO = BigInt(0);
const ONE = BigInt(1);
const TWO = BigInt(2);
/** 30 decimal places for (1 + r)^n and k-th roots; error far below one minor unit for any realistic loan. */
export const SCALE = BigInt(10) ** BigInt(30);

/** A periodic rate as an exact fraction num/den (num ≥ 0). */
export type PeriodicRate = { num: bigint; den: bigint };

function divRound(n: bigint, d: bigint): bigint {
  if (d <= ZERO) throw new Error("division by a non-positive number");
  const neg = n < ZERO;
  const abs = neg ? -n : n;
  const q = (abs * TWO + d) / (TWO * d);
  return neg ? -q : q;
}

function mulFp(a: bigint, b: bigint): bigint {
  return divRound(a * b, SCALE);
}

function powFp(base: bigint, n: number): bigint {
  let result = SCALE;
  let b = base;
  let e = n;
  while (e > 0) {
    if (e & 1) result = mulFp(result, b);
    b = mulFp(b, b);
    e >>= 1;
  }
  return result;
}

/** k-th root of a fixed-point value ≥ 1 (Newton's method, converges in a few dozen steps). */
export function rootFp(a: bigint, k: number): bigint {
  if (k === 1) return a;
  const K = BigInt(k);
  let x = a > SCALE ? SCALE + (a - SCALE) / K : SCALE;
  for (let i = 0; i < 200; i++) {
    const xk1 = powFp(x, k - 1);
    const next = ((K - ONE) * x + divRound(a * SCALE, xk1)) / K;
    if (next === x || next - x === ONE || x - next === ONE) return next;
    x = next;
  }
  return x;
}

/** Annual percentage text ("9.25") → the periodic rate for the convention and frequency. */
export function periodicRate(annualPct: string, convention: RateConvention, periodsPerYear: number): PeriodicRate | null {
  const t = annualPct.trim();
  if (t === "") return null;
  if (/^0+(\.0+)?$/.test(t)) return { num: ZERO, den: ONE };
  const r = parseRate(t);
  if (!r) return null;
  const k = BigInt(periodsPerYear);
  if (convention === "nominal") return { num: r.num, den: r.den * BigInt(100) * k };
  // effective: (1 + i)^(1/k) − 1, with i = r/100
  const onePlusI = SCALE + divRound(r.num * SCALE, r.den * BigInt(100));
  return { num: rootFp(onePlusI, periodsPerYear) - SCALE, den: SCALE };
}

/** The effective annual rate implied by a periodic rate, as a percentage with 4 decimals (display only). */
export function effectiveAnnualPct(rate: PeriodicRate, periodsPerYear: number): string {
  const onePlusR = SCALE + divRound(rate.num * SCALE, rate.den);
  const eff = powFp(onePlusR, periodsPerYear) - SCALE;
  const pct = divRound(eff * BigInt(1000000), SCALE); // percentage × 10^4
  return `${pct / BigInt(10000)}.${(pct % BigInt(10000)).toString().padStart(4, "0")}`;
}

function interestOn(balance: bigint, rate: PeriodicRate): bigint {
  if (balance <= ZERO || rate.num === ZERO) return ZERO;
  return divRound(balance * rate.num, rate.den);
}

/** The level instalment that repays `principal` over n periods at `rate`. */
export function instalment(principal: bigint, rate: PeriodicRate, n: number): bigint {
  if (n <= 0) throw new Error("n must be positive");
  if (principal <= ZERO) return ZERO;
  if (rate.num === ZERO) return divRound(principal, BigInt(n));
  const onePlusR = SCALE + divRound(rate.num * SCALE, rate.den);
  const a = powFp(onePlusR, n);
  return divRound(principal * rate.num * a, rate.den * (a - SCALE));
}

// ---------------------------------------------------------------- dates

const MONTH = /^(\d{4})-(0[1-9]|1[0-2])$/;

export function addMonths(ym: string, months: number): string {
  const m = MONTH.exec(ym);
  if (!m) return ym;
  const total = Number(m[1]) * 12 + (Number(m[2]) - 1) + months;
  return `${Math.floor(total / 12)}-${String((total % 12) + 1).padStart(2, "0")}`;
}

const MONTH_NAMES = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export function monthLabel(ym: string): string {
  const m = MONTH.exec(ym);
  return m ? `${MONTH_NAMES[Number(m[2]) - 1]} ${m[1]}` : ym;
}

// ---------------------------------------------------------------- validation

export type LoanErrors = Record<string, string>;

const INT = /^\s*\d{1,4}\s*$/;
const RATE_TEXT = /^\s*\d{1,2}(\.\d{1,4})?\s*$/;
const MAX_MINOR = BigInt("100000000000000"); // 1 000 000 000 000.00

function amountOrError(text: string, currency: CurrencyCode, errors: LoanErrors, key: string, opts: { required?: boolean; positive?: boolean; label: string }): bigint | null {
  if (text.trim() === "") {
    if (opts.required) errors[key] = `Enter ${opts.label}.`;
    return opts.required ? null : ZERO;
  }
  const m = parseAmount(text, currency);
  if (!m) {
    errors[key] = "Enter an amount such as 250000 or 250000.50.";
    return null;
  }
  if (m.minor < ZERO) {
    errors[key] = "The amount cannot be negative.";
    return null;
  }
  if (opts.positive && m.minor === ZERO) {
    errors[key] = `${opts.label[0].toUpperCase()}${opts.label.slice(1)} must be more than zero.`;
    return null;
  }
  if (m.minor > MAX_MINOR) {
    errors[key] = "This amount is too large for the calculator.";
    return null;
  }
  return m.minor;
}

function intOrError(text: string, errors: LoanErrors, key: string, min: number, max: number, label: string): number | null {
  if (!INT.test(text)) {
    errors[key] = `Enter ${label} as a whole number.`;
    return null;
  }
  const n = Number(text.trim());
  if (n < min || n > max) {
    errors[key] = `${label[0].toUpperCase()}${label.slice(1)} must be between ${min} and ${max}.`;
    return null;
  }
  return n;
}

function rateOrError(text: string, errors: LoanErrors, key: string): string | null {
  if (text.trim() === "") {
    errors[key] = "Enter the annual interest rate from your lender's offer (0 is allowed).";
    return null;
  }
  if (!RATE_TEXT.test(text) || Number(text) > 50) {
    errors[key] = "Enter a rate between 0 and 50, with up to 4 decimals (e.g. 9.15).";
    return null;
  }
  return text.trim();
}

/** Everything the simulation needs, validated. */
export type LoanPlan = {
  mode: LoanMode;
  currency: CurrencyCode;
  startMonth: string;
  periodsPerYear: number;
  monthsPerPeriod: number;
  rate: PeriodicRate;
  annualRate: string;
  convention: RateConvention;
  /** disbursements by period index (0 = at the start) */
  disbursements: { period: number; minor: bigint }[];
  sanctioned: bigint;
  fee: bigint;
  feeTreatment: FeeTreatment;
  studyPeriods: number;
  gracePeriods: number;
  repayPeriods: number;
  studyInterest: InterestPolicy;
  studyFixed: bigint;
  graceInterest: InterestPolicy;
  graceFixed: bigint;
  capitalisation: Capitalisation;
  rateStep: { period: number; rate: PeriodicRate; annualRate: string } | null;
  extraPerPeriod: bigint;
  lumpSum: { period: number; minor: bigint } | null;
  /** education mode: the funding gap the loan is meant to cover */
  need: bigint | null;
  notes: string[];
};

export function validateLoan(i: LoanInputs): { errors: LoanErrors; plan: LoanPlan | null } {
  const errors: LoanErrors = {};
  const c = i.currency;
  const education = i.mode === "education";
  const ppy = education ? 12 : PERIODS_PER_YEAR[i.frequency];
  const mpp = 12 / ppy;
  const notes: string[] = [];

  if (!isCurrencyCode(c)) errors.currency = "Choose a currency.";
  if (i.label.length > 40) errors.label = "Use 40 characters or fewer.";
  const startMonth = i.startMonth.trim() === "" ? currentMonth() : i.startMonth.trim();
  if (!MONTH.test(startMonth)) errors.startMonth = "Choose the month the loan is paid out.";

  const rateText = rateOrError(i.annualRate, errors, "annualRate");
  const rate = rateText ? periodicRate(rateText, i.convention, ppy) : null;

  const years = intOrError(i.termYears.trim() === "" ? "0" : i.termYears, errors, "termYears", 0, 40, "the years");
  const months = intOrError(i.termMonths.trim() === "" ? "0" : i.termMonths, errors, "termMonths", 0, 11, "the months");
  let repayPeriods = 0;
  if (years !== null && months !== null) {
    const total = years * 12 + months;
    if (total < 1) errors.termYears = "The repayment duration must be at least one month.";
    else if (total > 480) errors.termYears = "The repayment duration can be at most 40 years.";
    else if (total % mpp !== 0) errors.termMonths = `With ${FREQUENCY_LABEL[i.frequency].toLowerCase()} payments, the duration must be a whole number of ${i.frequency === "quarterly" ? "quarters" : "years"}.`;
    else repayPeriods = total / mpp;
  }

  // amount (simple) or the education funding gap
  let sanctioned: bigint | null = null;
  let need: bigint | null = null;
  let studyPeriods = 0;
  let gracePeriods = 0;
  const disbursements: { period: number; minor: bigint }[] = [];

  if (!education) {
    sanctioned = amountOrError(i.amount, c, errors, "amount", { required: true, positive: true, label: "the loan amount" });
    if (sanctioned !== null) disbursements.push({ period: 0, minor: sanctioned });
  } else {
    const total = amountOrError(i.totalCost, c, errors, "totalCost", { required: true, positive: true, label: "the total education cost" });
    const own = amountOrError(i.contribution, c, errors, "contribution", { label: "your contribution" });
    const sch = amountOrError(i.scholarships, c, errors, "scholarships", { label: "scholarships and grants" });
    if (total !== null && own !== null && sch !== null) {
      need = total - own - sch;
      if (need < ZERO) need = ZERO;
    }
    if (i.requested.trim() !== "") {
      sanctioned = amountOrError(i.requested, c, errors, "requested", { positive: true, label: "the loan amount" });
      if (sanctioned !== null && need !== null && sanctioned > need) notes.push("The loan amount is more than your funding gap. You would pay interest on money you may not need.");
      if (sanctioned !== null && need !== null && sanctioned < need) notes.push("The loan amount is less than your funding gap. The rest must come from other funds.");
    } else if (need !== null) {
      if (need === ZERO) errors.requested = "Your contribution and scholarships already cover the cost, so no loan is needed.";
      else sanctioned = need;
    }
    const sm = intOrError(i.studyMonths, errors, "studyMonths", 1, 96, "the study period in months");
    const gm = intOrError(i.graceMonths.trim() === "" ? "0" : i.graceMonths, errors, "graceMonths", 0, 60, "the grace period in months");
    if (sm !== null) studyPeriods = sm;
    if (gm !== null) gracePeriods = gm;
    if (sanctioned !== null && sanctioned > ZERO && sm !== null) {
      const at: number[] = i.disbursement === "one_time" ? [0] : i.disbursement === "semester" ? Array.from({ length: Math.ceil(sm / 6) }, (_, k) => k * 6) : Array.from({ length: sm }, (_, k) => k);
      const parts = BigInt(at.length);
      const base = sanctioned / parts;
      const rest = sanctioned - base * parts;
      at.forEach((p, k) => disbursements.push({ period: p, minor: base + (k === 0 ? rest : ZERO) }));
    }
  }

  // processing fee
  let fee = ZERO;
  if (i.feeType === "percent") {
    if (!RATE_TEXT.test(i.feeValue) || Number(i.feeValue) > 10) errors.feeValue = "Enter a fee between 0 and 10 percent.";
    else if (sanctioned !== null) {
      const r = /^0+(\.0+)?$/.test(i.feeValue.trim()) ? null : parseRate(i.feeValue.trim());
      fee = r ? divRound(sanctioned * r.num, r.den * BigInt(100)) : ZERO;
    }
  } else if (i.feeType === "fixed") {
    fee = amountOrError(i.feeValue, c, errors, "feeValue", { required: true, label: "the fee" }) ?? ZERO;
  }

  // payments during study / grace
  const studyFixed = education && i.studyInterest === "pay_fixed" ? amountOrError(i.studyFixed, c, errors, "studyFixed", { required: true, positive: true, label: "the monthly payment during study" }) ?? ZERO : ZERO;
  const graceFixed = education && gracePeriods > 0 && i.graceInterest === "pay_fixed" ? amountOrError(i.graceFixed, c, errors, "graceFixed", { required: true, positive: true, label: "the monthly payment during the grace period" }) ?? ZERO : ZERO;

  // variable rate scenario
  let rateStep: LoanPlan["rateStep"] = null;
  if (i.rateChange) {
    const maxAfter = studyPeriods + gracePeriods + repayPeriods - 1;
    const after = intOrError(i.rateChangeAfter, errors, "rateChangeAfter", 1, Math.max(1, maxAfter), education ? "the month of the change" : "the period of the change");
    const to = rateOrError(i.rateChangeTo, errors, "rateChangeTo");
    const r2 = to ? periodicRate(to, i.convention, ppy) : null;
    if (after !== null && r2 && to) rateStep = { period: after + 1, rate: r2, annualRate: to };
  }

  // extra repayments
  const extraPerPeriod = amountOrError(i.extraPerPeriod, c, errors, "extraPerPeriod", { label: "the extra payment" }) ?? ZERO;
  let lumpSum: LoanPlan["lumpSum"] = null;
  const lump = amountOrError(i.lumpSum, c, errors, "lumpSum", { label: "the one-off payment" });
  if (lump !== null && lump > ZERO) {
    const p = intOrError(i.lumpSumPeriod, errors, "lumpSumPeriod", 1, Math.max(1, repayPeriods), "the repayment period of the one-off payment");
    if (p !== null) lumpSum = { period: p, minor: lump };
  }

  if (Object.keys(errors).length || !rate || sanctioned === null || !rateText) return { errors, plan: null };

  if (education && i.disbursement !== "one_time" && studyPeriods > 0) notes.push("Each disbursement is assumed to be paid at the start of its month; interest is charged only on what has been paid out.");
  if (i.feeType !== "none" && fee > ZERO && i.feeTreatment === "financed") notes.push("The processing fee is added to the loan, so interest is charged on it too.");

  return {
    errors,
    plan: {
      mode: i.mode,
      currency: c,
      startMonth,
      periodsPerYear: ppy,
      monthsPerPeriod: mpp,
      rate,
      annualRate: rateText,
      convention: i.convention,
      disbursements,
      sanctioned,
      fee,
      feeTreatment: i.feeTreatment,
      studyPeriods: education ? studyPeriods : 0,
      gracePeriods: education ? gracePeriods : 0,
      repayPeriods,
      studyInterest: i.studyInterest,
      studyFixed,
      graceInterest: i.graceInterest,
      graceFixed,
      capitalisation: education ? i.capitalisation : "at_repayment",
      rateStep,
      extraPerPeriod,
      lumpSum,
      need,
      notes,
    },
  };
}

// ---------------------------------------------------------------- simulation

export type Phase = "study" | "grace" | "repayment";

export type ScheduleRow = {
  period: number;
  /** YYYY-MM at the end of the period (when its payment is made) */
  month: string;
  phase: Phase;
  opening: bigint;
  disbursed: bigint;
  /** a processing fee added to the balance (financed fee, first period only) */
  feeAdded: bigint;
  interest: bigint;
  /** unpaid interest added to the balance this period */
  capitalised: bigint;
  payment: bigint;
  principalRepaid: bigint;
  /** balance after the period, including interest not yet capitalised */
  closing: bigint;
};

export type AnnualRow = { year: string; disbursed: bigint; interest: bigint; payments: bigint; principalRepaid: bigint; closing: bigint };

export type LoanResult = {
  currency: CurrencyCode;
  rows: ScheduleRow[];
  annual: AnnualRow[];
  borrowed: bigint;
  fee: bigint;
  feeFinanced: boolean;
  balanceAtGraduation: bigint;
  interestStudy: bigint;
  interestGrace: bigint;
  interestRepayment: bigint;
  paidStudy: bigint;
  paidGrace: bigint;
  balanceAtRepaymentStart: bigint;
  /** the scheduled level instalment at repayment start */
  instalment: bigint;
  /** the instalment after a rate change, if any */
  instalmentAfterChange: bigint | null;
  firstPaymentMonth: string;
  lastPaymentMonth: string;
  repaymentPeriodsUsed: number;
  totalInterest: bigint;
  /** everything paid to the lender, in every phase */
  totalRepayment: bigint;
  /** interest + processing fee (counted once) */
  costOfBorrowing: bigint;
  /** borrowed + financed fee + interest − payments; 0 when the schedule reconciles */
  reconciliationGap: bigint;
  effectiveAnnualPct: string;
};

export function simulate(p: LoanPlan, opts: { withExtras?: boolean } = {}): LoanResult {
  const withExtras = opts.withExtras ?? true;
  const S = p.studyPeriods;
  const G = p.gracePeriods;
  const N = p.repayPeriods;
  const dis = new Map<number, bigint>();
  for (const d of p.disbursements) dis.set(d.period, (dis.get(d.period) ?? ZERO) + d.minor);

  let principal = ZERO;
  let accrued = ZERO;
  let rate = p.rate;
  const rows: ScheduleRow[] = [];
  let interestStudy = ZERO, interestGrace = ZERO, interestRepayment = ZERO, paidStudy = ZERO, paidGrace = ZERO, totalPaid = ZERO, borrowed = ZERO;
  let balanceAtGraduation = ZERO;
  let balanceAtRepaymentStart = ZERO;
  let emi = ZERO;
  let emiStart = ZERO;
  let emiAfterChange: bigint | null = null;
  let repaymentPeriodsUsed = 0;
  const feeFinanced = p.fee > ZERO && p.feeTreatment === "financed";

  const maxPeriods = S + G + N;
  for (let t = 1; t <= maxPeriods; t++) {
    const phase: Phase = t <= S ? "study" : t <= S + G ? "grace" : "repayment";
    if (p.rateStep && t === p.rateStep.period) rate = p.rateStep.rate;

    const opening = principal + accrued;
    // disbursement at the start of the period (period index t-1)
    const d = dis.get(t - 1) ?? ZERO;
    let feeAdded = ZERO;
    if (d > ZERO) {
      principal += d;
      borrowed += d;
    }
    if (feeFinanced && t === 1) {
      principal += p.fee;
      feeAdded = p.fee;
    }

    // repayment starts: capitalise everything unpaid, set the instalment
    const k = t - S - G; // 1-based repayment period number
    let capitalised = ZERO;
    if (phase === "repayment" && k === 1) {
      principal += accrued;
      capitalised = accrued;
      accrued = ZERO;
      balanceAtRepaymentStart = principal;
      emi = instalment(principal, rate, N);
      emiStart = emi;
    } else if (phase === "repayment" && p.rateStep && t === p.rateStep.period) {
      emiAfterChange = instalment(principal, rate, N - k + 1);
      emi = emiAfterChange;
    }

    let interest: bigint;
    let payment = ZERO;
    let principalRepaid = ZERO;

    if (phase !== "repayment") {
      const base = p.capitalisation === "monthly" ? principal + accrued : principal;
      interest = interestOn(base, rate);
      const policy = phase === "study" ? p.studyInterest : p.graceInterest;
      const fixed = phase === "study" ? p.studyFixed : p.graceFixed;
      const due = accrued + interest;
      // "pay interest" pays this period's interest as it is charged (earlier unpaid interest stays accrued);
      // a fixed payment goes first to this period's interest, then to earlier unpaid interest, never to principal.
      if (policy === "pay_interest") payment = interest;
      else if (policy === "pay_fixed") payment = fixed < due ? fixed : due;
      accrued = due - payment;
      if (p.capitalisation === "monthly" || (p.capitalisation === "annually" && t % 12 === 0)) {
        capitalised += accrued;
        principal += accrued;
        accrued = ZERO;
      }
      if (phase === "study") {
        interestStudy += interest;
        paidStudy += payment;
      } else {
        interestGrace += interest;
        paidGrace += payment;
      }
    } else {
      interest = interestOn(principal, rate);
      const owed = principal + interest;
      let pay = emi;
      if (withExtras) {
        pay += p.extraPerPeriod;
        if (p.lumpSum && p.lumpSum.period === k) pay += p.lumpSum.minor;
      }
      if (k === N || pay >= owed) pay = owed; // last scheduled period, or paid off early
      payment = pay;
      principalRepaid = payment - interest;
      principal -= principalRepaid;
      interestRepayment += interest;
      repaymentPeriodsUsed = k;
    }
    totalPaid += payment;

    rows.push({ period: t, month: addMonths(p.startMonth, t * p.monthsPerPeriod), phase, opening, disbursed: d, feeAdded, interest, capitalised, payment, principalRepaid, closing: principal + accrued });
    if (t === S) balanceAtGraduation = principal + accrued;
    if (phase === "repayment" && principal === ZERO) break;
  }
  if (S === 0) balanceAtGraduation = borrowed + (feeFinanced ? p.fee : ZERO);

  const totalInterest = interestStudy + interestGrace + interestRepayment;
  const financed = feeFinanced ? p.fee : ZERO;
  const firstRepay = rows.find((r) => r.phase === "repayment");
  const last = rows[rows.length - 1];

  // annual cash flow by calendar year of the payment month
  const annual: AnnualRow[] = [];
  for (const r of rows) {
    const y = r.month.slice(0, 4);
    let a = annual[annual.length - 1];
    if (!a || a.year !== y) {
      a = { year: y, disbursed: ZERO, interest: ZERO, payments: ZERO, principalRepaid: ZERO, closing: ZERO };
      annual.push(a);
    }
    a.disbursed += r.disbursed;
    a.interest += r.interest;
    a.payments += r.payment;
    a.principalRepaid += r.principalRepaid;
    a.closing = r.closing;
  }

  return {
    currency: p.currency,
    rows,
    annual,
    borrowed,
    fee: p.fee,
    feeFinanced,
    balanceAtGraduation,
    interestStudy,
    interestGrace,
    interestRepayment,
    paidStudy,
    paidGrace,
    balanceAtRepaymentStart,
    instalment: emiStart,
    instalmentAfterChange: emiAfterChange,
    firstPaymentMonth: firstRepay?.month ?? "",
    lastPaymentMonth: last?.month ?? "",
    repaymentPeriodsUsed,
    totalInterest,
    totalRepayment: totalPaid,
    costOfBorrowing: totalInterest + p.fee,
    reconciliationGap: borrowed + financed + totalInterest - totalPaid - (last ? last.closing : ZERO),
    effectiveAnnualPct: effectiveAnnualPct(p.rate, p.periodsPerYear),
  };
}

export type ExtraEffect = { interestSaved: bigint; periodsSaved: number; withoutExtras: LoanResult };

/** The effect of the extra repayments: the same plan simulated without them. */
export function extraEffect(p: LoanPlan, withExtras: LoanResult): ExtraEffect | null {
  if (p.extraPerPeriod === ZERO && !p.lumpSum) return null;
  const base = simulate(p, { withExtras: false });
  return { interestSaved: base.totalInterest - withExtras.totalInterest, periodsSaved: base.repaymentPeriodsUsed - withExtras.repaymentPeriodsUsed, withoutExtras: base };
}

export function compute(i: LoanInputs): { errors: LoanErrors; plan: LoanPlan | null; result: LoanResult | null; extra: ExtraEffect | null } {
  const { errors, plan } = validateLoan(i);
  if (!plan) return { errors, plan, result: null, extra: null };
  const result = simulate(plan);
  return { errors, plan, result, extra: extraEffect(plan, result) };
}

// ---------------------------------------------------------------- scenarios, drafts, CSV

export const MAX_LOAN_SCENARIOS = 3;

const STR_KEYS = [
  "label", "startMonth", "annualRate", "amount", "termYears", "termMonths", "feeValue", "totalCost", "contribution", "scholarships", "requested", "studyMonths", "graceMonths",
  "studyFixed", "graceFixed", "rateChangeAfter", "rateChangeTo", "extraPerPeriod", "lumpSum", "lumpSumPeriod",
] as const satisfies readonly (keyof LoanInputs)[];

const ENUMS: { [K in keyof LoanInputs]?: readonly string[] } = {
  mode: ["simple", "education"],
  convention: ["nominal", "effective"],
  frequency: ["monthly", "quarterly", "annual"],
  feeType: ["none", "percent", "fixed"],
  feeTreatment: ["upfront", "financed"],
  disbursement: ["one_time", "semester", "monthly"],
  studyInterest: ["accrue", "pay_interest", "pay_fixed"],
  graceInterest: ["accrue", "pay_interest", "pay_fixed"],
  capitalisation: ["at_repayment", "monthly", "annually"],
};

export function parseLoanInputs(raw: unknown): LoanInputs | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const r = raw as Record<string, unknown>;
  const out: LoanInputs = { ...EMPTY_LOAN_INPUTS };
  for (const k of STR_KEYS) if (typeof r[k] === "string") (out as Record<string, unknown>)[k] = (r[k] as string).slice(0, 40);
  for (const [k, allowed] of Object.entries(ENUMS)) if (typeof r[k] === "string" && allowed!.includes(r[k] as string)) (out as Record<string, unknown>)[k] = r[k];
  if (isCurrencyCode(r.currency)) out.currency = r.currency;
  out.rateChange = r.rateChange === true;
  return out;
}

export type LoanScenarios = { active: number; scenarios: LoanInputs[] };

export function parseLoanScenarios(raw: unknown): LoanScenarios | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  if (!Array.isArray(r.scenarios)) return null;
  const scenarios = r.scenarios.slice(0, MAX_LOAN_SCENARIOS).map(parseLoanInputs).filter((s): s is LoanInputs => s !== null);
  if (!scenarios.length) return null;
  const active = typeof r.active === "number" && r.active >= 0 && r.active < scenarios.length ? Math.trunc(r.active) : 0;
  return { active, scenarios };
}

/** Plain decimal text for CSV and inputs. */
export function dec(minor: bigint): string {
  const neg = minor < ZERO;
  const abs = neg ? -minor : minor;
  return `${neg ? "-" : ""}${abs / BigInt(100)}.${(abs % BigInt(100)).toString().padStart(2, "0")}`;
}

export const toMoney = (currency: CurrencyCode, minor: bigint): Money => ({ currency, minor });

const PHASE_LABEL: Record<Phase, string> = { study: "Study", grace: "Grace period", repayment: "Repayment" };
export { PHASE_LABEL };

function csvCell(s: string): string {
  // neutralise spreadsheet formulas and quote
  const safe = /^[=+\-@\t\r]/.test(s) && !/^-?\d/.test(s) ? `'${s}` : s;
  return /[",\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

export function scheduleCsv(r: LoanResult): string {
  const head = ["Period", "Month", "Phase", `Opening balance (${r.currency})`, `Disbursed (${r.currency})`, `Fee added to loan (${r.currency})`, `Interest (${r.currency})`, `Interest added to balance (${r.currency})`, `Payment (${r.currency})`, `Principal repaid (${r.currency})`, `Closing balance (${r.currency})`];
  const lines = [head.map(csvCell).join(",")];
  for (const x of r.rows) lines.push([String(x.period), x.month, PHASE_LABEL[x.phase], dec(x.opening), dec(x.disbursed), dec(x.feeAdded), dec(x.interest), dec(x.capitalised), dec(x.payment), dec(x.principalRepaid), dec(x.closing)].map(csvCell).join(","));
  lines.push(["Total", "", "", "", dec(r.borrowed), r.feeFinanced ? dec(r.fee) : "0.00", dec(r.totalInterest), "", dec(r.totalRepayment), "", ""].map(csvCell).join(","));
  return lines.join("\r\n") + "\r\n";
}

export function annualCsv(r: LoanResult): string {
  const head = ["Year", `Disbursed (${r.currency})`, `Interest (${r.currency})`, `Payments (${r.currency})`, `Principal repaid (${r.currency})`, `Balance at year end (${r.currency})`];
  const lines = [head.map(csvCell).join(",")];
  for (const a of r.annual) lines.push([a.year, dec(a.disbursed), dec(a.interest), dec(a.payments), dec(a.principalRepaid), dec(a.closing)].map(csvCell).join(","));
  return lines.join("\r\n") + "\r\n";
}
