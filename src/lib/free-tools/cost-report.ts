import { formatCode, type Money } from "./money";
import { toInr, type CostInputs, type CostResult } from "./cost";
import { VISA_FUNDS } from "./data/visa-funds";
import type { Block, DocumentModel } from "./document/model";

const DEGREE: Record<CostInputs["degreeLevel"], string> = { bachelor: "Bachelor's", master: "Master's", phd: "Doctorate", other: "Other programme" };
const UNI: Record<CostInputs["universityType"], string> = { public: "Public university", private: "Private university", unknown: "University type not set" };

export function costCountryName(i: CostInputs): string {
  return i.country === "OTHER" ? "Another country" : VISA_FUNDS[i.country].country;
}

/**
 * The budget as a document — built from the SAME CostResult the screen shows,
 * so the PDF reconciles exactly with the displayed totals.
 */
export function costReportModel(i: CostInputs, r: CostResult, preparedOn: string): DocumentModel {
  const f = (m: Money) => formatCode(m);
  const inr = (m: Money) => {
    const v = toInr(m, r.inr);
    return v ? formatCode(v) : "—";
  };
  const place = [i.city.trim(), costCountryName(i)].filter(Boolean).join(", ");
  const blocks: Block[] = [
    { kind: "notice", title: "Your plan, not a quote.", text: "Every amount below is a figure you entered. Nextwise has only added and prorated them. Check costs with your university and the official sources listed at the end." },
    { kind: "heading", level: 1, text: "Summary" },
    {
      kind: "keyValue",
      rows: [
        ["Monthly living budget", f(r.monthlyLiving)],
        [`First year (${r.firstYearMonths} months)`, f(r.plannedFirstYear)],
        [`Whole programme (${r.months} months)`, f(r.plannedTotal)],
        ["Funding you entered (whole programme)", f(r.fundingTotal)],
        [r.surplusTotal.minor > BigInt(0) ? "Funding left over" : "Remaining funding gap", r.surplusTotal.minor > BigInt(0) ? f(r.surplusTotal) : f(r.gapTotal)],
        ["Funding gap in the first year", f(r.gapFirstYear)],
      ],
    },
    { kind: "heading", level: 1, text: "Costs by item" },
    {
      kind: "table",
      columns: [
        { label: "Item", width: 3.2 },
        { label: "First year", width: 1.5, align: "right" },
        { label: "Whole programme", width: 1.7, align: "right" },
      ],
      rows: r.lines.map((l) => [l.label, f(l.firstYear), f(l.total)]),
      total: ["Total planned", f(r.plannedFirstYear), f(r.plannedTotal)],
    },
    { kind: "heading", level: 1, text: "Funding" },
    {
      kind: "table",
      columns: [
        { label: "Source", width: 3.2 },
        { label: "First year", width: 1.5, align: "right" },
        { label: "Whole programme", width: 1.7, align: "right" },
      ],
      rows: [["All funding you entered" + (i.funding.countPartTime ? " (includes expected part-time income)" : ""), f(r.fundingFirstYear), f(r.fundingTotal)]],
      total: ["Gap (planned minus funding, not below zero)", f(r.gapFirstYear), f(r.gapTotal)],
    },
  ];

  if (r.visa) {
    const rule = VISA_FUNDS[r.visa.country];
    blocks.push({ kind: "heading", level: 1, text: "Visa proof of funds (not an extra cost)" });
    if (!r.visa.applies) {
      blocks.push({ kind: "paragraph", runs: [{ text: rule.exemption ?? "This requirement does not apply to the situation you entered." }] });
    } else {
      blocks.push({
        kind: "keyValue",
        rows: [
          ["Amount to show for the first year", r.visa.required ? f(r.visa.required) : "See official source"],
          ["Your first-year living budget", f(r.visa.livingFirstYear)],
          ["Form of proof", rule.proofForm],
        ],
      });
      blocks.push({
        kind: "paragraph",
        runs: [
          {
            text: `${rule.basis} This money is part of your living budget — it is not added to your costs. ${r.visa.belowAuthorityMonthly ? "Your monthly living budget is lower than the amount the authority assumes; check it is realistic." : ""}`.trim(),
          },
        ],
      });
    }
    blocks.push({ kind: "paragraph", tone: "small", runs: [{ text: `${rule.validFor} Checked by Nextwise on ${rule.checkedOn}. Always confirm with the embassy or immigration service before you apply.` }] });
  }

  if (r.inr) {
    blocks.push({ kind: "heading", level: 1, text: "In Indian rupees" });
    blocks.push({
      kind: "table",
      columns: [
        { label: "Figure", width: 3 },
        { label: r.currency, width: 1.6, align: "right" },
        { label: "INR", width: 1.8, align: "right" },
      ],
      rows: [
        ["Monthly living budget", f(r.monthlyLiving), inr(r.monthlyLiving)],
        ["First year", f(r.plannedFirstYear), inr(r.plannedFirstYear)],
        ["Whole programme", f(r.plannedTotal), inr(r.plannedTotal)],
        ["Remaining funding gap", f(r.gapTotal), inr(r.gapTotal)],
      ],
    });
    blocks.push({ kind: "paragraph", tone: "small", runs: [{ text: `Rate used: 1 ${r.currency} = ${i.inrRate.trim()} INR — ${i.inrRateSource.trim()}${i.inrRateDate.trim() ? `, ${i.inrRateDate.trim()}` : ""}. Exchange rates change daily; your bank's rate will differ.` }] });
  }

  blocks.push({ kind: "heading", level: 1, text: "Assumptions" });
  blocks.push({
    kind: "bullets",
    items: [
      [{ text: `${DEGREE[i.degreeLevel]}, ${UNI[i.universityType]}, ${r.months} months (${r.semesters} semester${r.semesters === 1 ? "" : "s"} of up to 6 months).` }],
      [{ text: `Tuition entered per ${i.tuitionPeriod === "programme" ? "whole programme" : i.tuitionPeriod}; academic fees per ${i.feesPeriod === "programme" ? "whole programme" : i.feesPeriod}.` }],
      [{ text: `Monthly costs × months; one-time costs counted once, in the first year; contingency ${i.contingencyPct}% of costs.` }],
      [{ text: i.funding.countPartTime ? "Expected part-time income is counted as funding. It is not guaranteed and visa rules may limit working hours." : "Part-time income is not counted." }],
    ],
  });

  if (r.visa) {
    const rule = VISA_FUNDS[r.visa.country];
    blocks.push({ kind: "sources", title: "Official source", items: [{ label: rule.source.label, url: rule.source.url, verified: `${rule.source.publisher}; checked ${rule.checkedOn}` }] });
  }

  return {
    title: `Study budget${place ? ` — ${place}` : ""}`,
    subtitleLines: [`Amounts in ${r.currency}${r.inr ? ", with INR conversions" : ""}`],
    branding: "nextwise",
    template: "classic",
    footerNote: `Prepared with the Nextwise Study Cost Calculator on ${preparedOn}. An estimate from your inputs, not financial advice.`,
    blocks,
  };
}
