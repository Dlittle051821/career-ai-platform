import type { CurrencyCode } from "../money";

/**
 * Official proof-of-funds amounts for a student residence permit / visa, as
 * published by each country's own authority. These are amounts a student must
 * SHOW (or deposit) for the visa — not a measure of what living costs, and not
 * an extra cost on top of living expenses (a German blocked account is the
 * student's own living money, paid back out monthly).
 *
 * Checked by Nextwise on 24 December 2026 against the official pages below.
 * Amounts change (most every January): the tool always shows the year and
 * date checked, and tells the student to confirm with the embassy or
 * immigration service before applying. Maintenance: re-check every January
 * and whenever a source page changes; update `checkedOn` and `validFor`.
 */

export type VisaFundsRule = {
  country: string;
  currency: CurrencyCode;
  /** Monthly amount as published, decimal text (exact). */
  monthly: string | null;
  /** Annual or one-year amount as published, decimal text (exact), when the authority publishes one. */
  annual: string | null;
  /** How the amount applies, in plain words. */
  basis: string;
  /** When the amount does not apply. */
  exemption?: string;
  /** Form the proof usually takes. */
  proofForm: string;
  validFor: string;
  source: { label: string; url: string; publisher: string };
  checkedOn: string;
};

export const VISA_FUNDS_CHECKED_ON = "24 December 2026";

export const VISA_FUNDS: Record<"DE" | "NL" | "IE" | "FR" | "SE" | "DK", VisaFundsRule> = {
  DE: {
    country: "Germany",
    currency: "EUR",
    monthly: "992.00",
    annual: "11904.00",
    basis: "Proof of financial resources for the first year: EUR 11,904 for one year, usually paid into a blocked account (Sperrkonto) from which EUR 992 can be withdrawn each month.",
    proofForm: "Blocked account, a formal obligation letter (Verpflichtungserklärung) or a scholarship.",
    validFor: "Amount in force since 1 January 2025 and still current on the date checked; it can change.",
    source: { label: "Federal Foreign Office — Blocked account (Sperrkonto)", url: "https://www.auswaertiges-amt.de/en/sperrkonto/388600", publisher: "Auswärtiges Amt (Germany)" },
    checkedOn: VISA_FUNDS_CHECKED_ON,
  },
  NL: {
    country: "Netherlands",
    currency: "EUR",
    monthly: "1130.77",
    annual: null,
    basis: "Sufficient means of support for study at a university or university of applied sciences (hbo): EUR 1,130.77 per month in 2026. Tuition fees are not part of this amount.",
    proofForm: "Usually shown to, or deposited with, the university, which applies to the IND on your behalf.",
    validFor: "2026 amount (valid 1 January – 31 December 2026); the IND changes it every January.",
    source: { label: "IND — Required amounts, residence permit for study", url: "https://ind.nl/en/pages/required-amounts-income-requirement.aspx", publisher: "Immigration and Naturalisation Service (Netherlands)" },
    checkedOn: VISA_FUNDS_CHECKED_ON,
  },
  IE: {
    country: "Ireland",
    currency: "EUR",
    monthly: null,
    annual: "10000.00",
    basis: "Immediate access to at least EUR 10,000 for a course of one year, and ready access to the same level of finances for each later year.",
    proofForm: "Bank statements (yours or a sponsor's) or, for degree programmes, an education bond of at least EUR 10,000.",
    validFor: "Amount in force since 30 June 2025 and still current on the date checked.",
    source: { label: "Irish Immigration Service — Information on student finances", url: "https://www.irishimmigration.ie/coming-to-study-in-ireland/what-are-my-study-options/a-fee-paying-private-primary-or-secondary-school/information-on-student-finances/", publisher: "Immigration Service Delivery (Ireland)" },
    checkedOn: VISA_FUNDS_CHECKED_ON,
  },
  FR: {
    country: "France",
    currency: "EUR",
    monthly: "615.00",
    annual: null,
    basis: "Resources of at least EUR 615 per month (the basic monthly allowance of French Government scholarship holders), for the length of the stay.",
    proofForm: "Bank certificate, sponsor's commitment with proof of income, or a scholarship letter.",
    validFor: "Amount set by decision and still current on the date checked.",
    source: { label: "Service-Public — Foreign student in France: long-stay visa", url: "https://www.justice.fr/fiche/etudiant-etranger-france-visa-long-sejour-titre-sejour", publisher: "French administration (Service-Public / Justice.fr)" },
    checkedOn: VISA_FUNDS_CHECKED_ON,
  },
  SE: {
    country: "Sweden",
    currency: "SEK",
    monthly: "10656.00",
    annual: null,
    basis: "At least SEK 10,656 per month if you apply in 2026, for the whole period of the residence permit you apply for.",
    proofForm: "Bank statements in your name, a scholarship or a student loan decision.",
    validFor: "Amount for applications made in 2026 (it was SEK 10,584 for 2025).",
    source: { label: "Migrationsverket — Residence permit for higher education", url: "https://www.migrationsverket.se/en/you-want-to-apply/study/first--or-second-cycle-studies.html", publisher: "Swedish Migration Agency" },
    checkedOn: VISA_FUNDS_CHECKED_ON,
  },
  DK: {
    country: "Denmark",
    currency: "DKK",
    monthly: "7426.00",
    annual: null,
    basis: "Disposable funds of DKK 7,426 per month (2026 level) for each month of study — only if you do not pay tuition (for example, with a tuition waiver).",
    exemption: "If you have paid tuition for a full higher-education programme in Denmark, you do not have to document that you can support yourself.",
    proofForm: "Bank statement in your name, a scholarship or a student loan.",
    validFor: "2026 level; adjusted each year.",
    source: { label: "New to Denmark (SIRI) — Financial self-support on SIRI schemes", url: "https://nyidanmark.dk/en-GB/Words-and-concepts/SIRI/Self-support---SIRI", publisher: "Danish Agency for International Recruitment and Integration" },
    checkedOn: VISA_FUNDS_CHECKED_ON,
  },
};

export type VisaCountry = keyof typeof VISA_FUNDS;

export const COST_COUNTRIES: readonly { code: VisaCountry | "OTHER"; name: string; currency: CurrencyCode | null }[] = [
  { code: "DE", name: "Germany", currency: "EUR" },
  { code: "NL", name: "Netherlands", currency: "EUR" },
  { code: "IE", name: "Ireland", currency: "EUR" },
  { code: "FR", name: "France", currency: "EUR" },
  { code: "SE", name: "Sweden", currency: "SEK" },
  { code: "DK", name: "Denmark", currency: "DKK" },
  { code: "OTHER", name: "Another country", currency: null },
];
