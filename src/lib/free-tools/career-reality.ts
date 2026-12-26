import type { CareerDetail, CareerSummary } from "@/types/career";
import { RELEVANCE_LABELS, SKILL_LEVEL_LABELS, educationLevelLabel, fieldLabel, skillLabel, subjectLabel } from "@/lib/careers/labels";
import type { Block, DocumentModel } from "./document/model";

/**
 * Career Reality Check — a plain, sourced view of one or more careers from
 * the Nextwise career directory, side by side.
 *
 * Salary: Nextwise publishes no salary figures (the directory holds none it
 * could stand behind). Instead each destination links to its national
 * statistics office, which publishes earnings data — the student reads the
 * figures at the source, with its own date and definitions.
 */

export const CAREER_REALITY_TOOL_ID = "career-reality-check";
export const MAX_REALITY_CAREERS = 3;
export const OFFICIAL_EARNINGS_CHECKED_ON = "24 December 2026";

export type EarningsSource = { country: string; publisher: string; label: string; url: string; covers: string };

/** National statistics offices' earnings pages (checked 24 December 2026). */
export const OFFICIAL_EARNINGS_SOURCES: EarningsSource[] = [
  { country: "Germany", publisher: "Destatis (Federal Statistical Office)", label: "Earnings by economic branch and occupation", url: "https://destatis.de/EN/Themes/Labour/Earnings/Branch-Occupation/_node.html", covers: "By branch and occupation" },
  { country: "Netherlands", publisher: "CBS (Statistics Netherlands)", label: "Employment, jobs, wages and working hours — key figures", url: "https://www.cbs.nl/en-gb/figures/detail/81431ENG", covers: "By industry, not by occupation" },
  { country: "Ireland", publisher: "CSO (Central Statistics Office)", label: "Earnings and Labour Costs", url: "https://www.cso.ie/en/statistics/earnings/earningsandlabourcosts", covers: "By economic sector, not by occupation" },
  { country: "France", publisher: "Insee", label: "Salaires dans le secteur privé (in French)", url: "https://www.insee.fr/fr/statistiques/8733089", covers: "By socio-professional category" },
  { country: "Sweden", publisher: "SCB (Statistics Sweden)", label: "Salary search — how much do they earn?", url: "https://www.scb.se/en/finding-statistics/sverige-i-siffror/lonesok/", covers: "By occupation" },
  { country: "Denmark", publisher: "Statistics Denmark", label: "Earnings", url: "https://www.dst.dk/en/Statistik/emner/arbejde-og-indkomst/indkomst-og-loen/loen", covers: "By occupation (StatBank table LONS20)" },
];

/** Questions the directory cannot answer for a student; they are listed as unknowns, not guessed. */
export const OPEN_QUESTIONS = [
  "Typical pay for this role in your destination — read it at the official source above.",
  "Whether the role is regulated in your destination (some professions need a licence or recognised qualification).",
  "The language level employers expect locally.",
  "How many openings there are for international graduates right now.",
];

/** Topics the directory does not record. Shown as "not recorded", never filled in. */
export const NOT_RECORDED = ["Typical working hours", "Career progression and seniority levels", "Common professional challenges"];

/** Practical next steps, all free. */
export const NEXT_STEPS: { label: string; href: string }[] = [
  { label: "Read the full profile in Career Explorer", href: "/careers" },
  { label: "Check pay for your destination at the official statistics office (links below)", href: "#cr-salary" },
  { label: "Write a CV in the format your destination expects", href: "/tools/cv-studio" },
  { label: "Cost the degree that leads to this career", href: "/tools/study-cost-calculator" },
  { label: "Talk your options through in a free counselling session", href: "/book-counselling" },
];

export type RealityView = {
  slug: string;
  title: string;
  family: string;
  summary: string;
  responsibilities: string;
  environment: string;
  entryLevel: string;
  outlook: string | null;
  education: { label: string; relevance: string; notes: string | null }[];
  skills: { label: string; level: string }[];
  subjects: string[];
  industries: string[];
  related: { slug: string; title: string }[];
  reviewStatus: string;
  updatedOn: string | null;
};

const REVIEW_LABEL: Record<string, string> = { approved: "Reviewed and approved by Nextwise", reviewed: "Reviewed by Nextwise", draft: "Draft" };

export function toRealityView(c: CareerDetail, related: CareerSummary[], updatedAt: string | null): RealityView {
  return {
    slug: c.slug,
    title: c.title,
    family: c.familyName,
    summary: c.summary,
    responsibilities: c.whatYouDo,
    environment: c.typicalEnvironment,
    entryLevel: c.typicalEntryLevel,
    outlook: c.careerOutlookSummary,
    education: c.educationRoutes.map((r) => ({
      label: `${educationLevelLabel(r.educationLevel)} — ${fieldLabel(r.fieldKey)}${r.specializationKey ? ` (${fieldLabel(r.specializationKey)})` : ""}`,
      relevance: RELEVANCE_LABELS[r.relevance] ?? r.relevance,
      notes: r.notes,
    })),
    skills: [...c.skills].sort((a, b) => b.importance - a.importance).slice(0, 10).map((s) => ({ label: skillLabel(s.skillKey), level: SKILL_LEVEL_LABELS[s.recommendedLevel] ?? s.recommendedLevel })),
    subjects: [...c.subjects].sort((a, b) => b.importance - a.importance).slice(0, 6).map((s) => subjectLabel(s.subjectKey)),
    industries: c.industries.map((i) => i.name),
    related: related.slice(0, 4).map((r) => ({ slug: r.slug, title: r.title })),
    reviewStatus: REVIEW_LABEL[c.dataQualityStatus] ?? c.dataQualityStatus,
    updatedOn: updatedAt ? updatedAt.slice(0, 10) : null,
  };
}

/** Only real slugs, at most three, no repeats, in the order given. */
export function parseSelection(raw: string | string[] | undefined, known: ReadonlySet<string>): string[] {
  const list = (Array.isArray(raw) ? raw : (raw ?? "").split(",")).map((s) => s.trim().toLowerCase()).filter((s) => /^[a-z0-9-]{1,120}$/.test(s) && known.has(s));
  return [...new Set(list)].slice(0, MAX_REALITY_CAREERS);
}

export function realityModel(views: RealityView[], preparedOn: string): DocumentModel {
  const blocks: Block[] = [];
  for (const v of views) {
    blocks.push({ kind: "heading", level: 1, text: v.title });
    blocks.push({ kind: "paragraph", runs: [{ text: v.summary }] });
    blocks.push({ kind: "keyValue", rows: [["Career family", v.family], ["Typical entry level", v.entryLevel], ["Directory status", `${v.reviewStatus}${v.updatedOn ? `, last updated ${v.updatedOn}` : ""}`]] });
    blocks.push({ kind: "heading", level: 2, text: "What you do" });
    blocks.push({ kind: "paragraph", runs: [{ text: v.responsibilities }] });
    blocks.push({ kind: "heading", level: 2, text: "Where you work" });
    blocks.push({ kind: "paragraph", runs: [{ text: v.environment }] });
    if (v.outlook) {
      blocks.push({ kind: "heading", level: 2, text: "Outlook (Nextwise summary)" });
      blocks.push({ kind: "paragraph", runs: [{ text: v.outlook }] });
    }
    if (v.education.length) {
      blocks.push({ kind: "heading", level: 2, text: "Education pathways" });
      blocks.push({ kind: "bullets", items: v.education.map((e) => [{ text: `${e.label} — ${e.relevance}${e.notes ? `. ${e.notes}` : ""}` }]) });
    }
    if (v.skills.length) {
      blocks.push({ kind: "heading", level: 2, text: "Key skills" });
      blocks.push({ kind: "keyValue", rows: v.skills.map((s) => [s.label, s.level] as const) });
    }
    if (v.industries.length) blocks.push({ kind: "paragraph", runs: [{ text: "Industries: ", bold: true }, { text: v.industries.join(", ") }] });
  }
  blocks.push({ kind: "heading", level: 1, text: "Salary" });
  blocks.push({ kind: "notice", title: "No salary figures from Nextwise.", text: "Read earnings at the national statistics offices below — each states its own year, definitions and coverage." });
  blocks.push({ kind: "sources", title: `Official earnings statistics (checked ${OFFICIAL_EARNINGS_CHECKED_ON})`, items: OFFICIAL_EARNINGS_SOURCES.map((s) => ({ label: `${s.country} — ${s.publisher}: ${s.label} (${s.covers})`, url: s.url })) });
  blocks.push({ kind: "heading", level: 1, text: "Not recorded in the Nextwise directory" });
  blocks.push({ kind: "bullets", items: NOT_RECORDED.map((q) => [{ text: q }]) });
  blocks.push({ kind: "heading", level: 1, text: "Next steps" });
  blocks.push({ kind: "bullets", items: NEXT_STEPS.filter((n) => !n.href.startsWith("#")).map((n) => [{ text: n.label }]) });
  blocks.push({ kind: "heading", level: 1, text: "Still to find out" });
  blocks.push({ kind: "bullets", items: OPEN_QUESTIONS.map((q) => [{ text: q }]) });
  return {
    title: views.length > 1 ? `Career reality check — ${views.map((v) => v.title).join(" vs ")}` : `Career reality check — ${views[0]?.title ?? ""}`,
    subtitleLines: [`Prepared ${preparedOn} from the Nextwise career directory. Career descriptions are general and not specific to one country.`],
    branding: "nextwise",
    template: "classic",
    blocks,
  };
}
