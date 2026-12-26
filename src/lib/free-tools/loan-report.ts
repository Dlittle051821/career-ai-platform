import type { DocumentModel, Block } from "./document/model";
import { dec, FREQUENCY_LABEL, monthLabel, PHASE_LABEL, type ExtraEffect, type LoanPlan, type LoanResult } from "./loan";
import { formatCode } from "./money";

const money = (r: LoanResult, minor: bigint) => formatCode({ currency: r.currency, minor });

export function loanAssumptions(p: LoanPlan): string[] {
  const out = [
    `Annual interest rate ${p.annualRate}% (${p.convention === "nominal" ? `nominal, divided by ${p.periodsPerYear} for each period` : "effective annual rate, converted to an equivalent periodic rate"}).`,
    "Interest for each period = balance × periodic rate, rounded to the nearest minor unit (0.01).",
    `Instalment = P·r·(1+r)^n / ((1+r)^n − 1)${p.rate.num === BigInt(0) ? ", or P ÷ n at zero interest" : ""}, rounded to 0.01; the last instalment is adjusted so the balance ends at exactly zero.`,
  ];
  if (p.mode === "education") {
    out.push("Each disbursement is paid at the start of its month; interest is charged only on amounts already paid out.");
    out.push(
      p.capitalisation === "at_repayment"
        ? "Unpaid interest during study and the grace period is added to the balance once, when repayment starts (simple interest until then)."
        : p.capitalisation === "monthly"
          ? "Unpaid interest is added to the balance every month (compound interest) during study and the grace period."
          : "Unpaid interest is added to the balance every 12 months during study and the grace period, and any remainder when repayment starts.",
    );
  }
  if (p.fee > BigInt(0)) out.push(p.feeTreatment === "financed" ? "The processing fee is added to the loan at the first disbursement and counted once in the cost of borrowing." : "The processing fee is paid separately up front and counted once in the cost of borrowing.");
  if (p.rateStep) out.push(`The rate changes to ${p.rateStep.annualRate}% from period ${p.rateStep.period}; the instalment is recalculated over the remaining term.`);
  if (p.extraPerPeriod > BigInt(0) || p.lumpSum) out.push("Extra repayments reduce the term; the instalment stays the same.");
  out.push("Lenders may round instalments differently, charge other fees, or use day-count rules; their figures can differ slightly. This is a planning estimate, not a loan offer.");
  return out;
}

/** The PDF model: summary, assumptions, annual cash flow and the full schedule. */
export function loanReportModel(p: LoanPlan, r: LoanResult, extra: ExtraEffect | null, title: string, preparedOn: string): DocumentModel {
  const rows: (readonly [string, string])[] = [
    ["Amount borrowed", money(r, r.borrowed)],
    ...(p.fee > BigInt(0) ? [[`Processing fee (${p.feeTreatment === "financed" ? "added to the loan" : "paid up front"})`, money(r, p.fee)] as const] : []),
    ...(p.mode === "education"
      ? ([
          ["Balance at the end of study", money(r, r.balanceAtGraduation)],
          ["Interest during study", money(r, r.interestStudy)],
          ["Interest during the grace period", money(r, r.interestGrace)],
          ["Balance when repayment starts", money(r, r.balanceAtRepaymentStart)],
        ] as const)
      : []),
    [`${p.periodsPerYear === 12 ? "Monthly" : FREQUENCY_LABEL[p.periodsPerYear === 4 ? "quarterly" : "annual"]} instalment`, money(r, r.instalment)],
    ...(r.instalmentAfterChange !== null ? [["Instalment after the rate change", money(r, r.instalmentAfterChange)] as const] : []),
    ["Total interest", money(r, r.totalInterest)],
    ["Total repaid to the lender", money(r, r.totalRepayment)],
    ["Cost of borrowing (interest + fee)", money(r, r.costOfBorrowing)],
    ["First repayment", monthLabel(r.firstPaymentMonth)],
    ["Last repayment", monthLabel(r.lastPaymentMonth)],
    ["Effective annual rate", `${r.effectiveAnnualPct}%`],
  ];
  const blocks: Block[] = [
    { kind: "keyValue", rows },
    ...(extra ? [{ kind: "notice" as const, title: "Effect of the extra repayments", text: `They save ${money(r, extra.interestSaved)} in interest and end the loan ${extra.periodsSaved} ${extra.periodsSaved === 1 ? "period" : "periods"} earlier.` }] : []),
    { kind: "heading", text: "Assumptions", level: 2 },
    { kind: "bullets", items: loanAssumptions(p).map((t) => [{ text: t }]) },
    ...(p.notes.length ? [{ kind: "bullets" as const, items: p.notes.map((t) => [{ text: t }]) }] : []),
    { kind: "heading", text: "Annual cash flow", level: 2 },
    {
      kind: "table",
      columns: [
        { label: "Year", width: 1 },
        { label: "Disbursed", align: "right", width: 2 },
        { label: "Interest", align: "right", width: 2 },
        { label: "Payments", align: "right", width: 2 },
        { label: "Balance at year end", align: "right", width: 2 },
      ],
      rows: r.annual.map((a) => [a.year, dec(a.disbursed), dec(a.interest), dec(a.payments), dec(a.closing)]),
      total: ["Total", dec(r.borrowed), dec(r.totalInterest), dec(r.totalRepayment), ""],
    },
    { kind: "heading", text: `Repayment schedule (${r.currency})`, level: 2 },
    {
      kind: "table",
      columns: [
        { label: "#", width: 0.6 },
        { label: "Month", width: 1.3 },
        { label: "Phase", width: 1.4 },
        { label: "Interest", align: "right", width: 1.6 },
        { label: "Payment", align: "right", width: 1.6 },
        { label: "Principal", align: "right", width: 1.6 },
        { label: "Balance", align: "right", width: 1.8 },
      ],
      rows: r.rows.map((x) => [String(x.period), monthLabel(x.month), PHASE_LABEL[x.phase], dec(x.interest), dec(x.payment), dec(x.principalRepaid), dec(x.closing)]),
    },
    { kind: "paragraph", tone: "small", runs: [{ text: "Prepared with the Nextwise Study Loan Calculator from the figures you entered. It is a calculation, not a loan offer, an eligibility decision or a lender recommendation." }] },
  ];
  return { title: title || "Study loan plan", subtitleLines: [p.mode === "education" ? "Education loan" : "Loan repayment plan"], branding: "nextwise", template: "classic", footerNote: `Prepared on ${preparedOn}`, blocks };
}
