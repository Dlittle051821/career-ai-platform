import { COUNTRY_GUIDANCE, GUIDANCE_CHECKED_ON, STAGE_LABELS, STAGE_ORDER, type ChecklistCountry, type ChecklistStage, type GuidanceItem } from "./data/application-guidance";
import type { Block, DocumentModel } from "./document/model";

/** Application Checklist Generator — personalised from official guidance plus the student's own programme items. */

export const CHECKLIST_TOOL_ID = "application-checklist-generator";

export type ApplicantCategory = "indian" | "non_eu" | "eu";
export type Degree = "bachelors" | "masters" | "phd";

export type ProgrammeItem = { id: string; stage: ChecklistStage; text: string; requirement: "required" | "potential"; sourceUrl: string; verifiedOn: string; due: string };

export type ChecklistInputs = {
  version: 1;
  country: ChecklistCountry;
  degree: Degree;
  category: ApplicantCategory;
  indianQualification: boolean;
  university: string;
  programme: string;
  programmeUrl: string;
  intakeStart: string; // YYYY-MM
  deadline: string; // YYYY-MM-DD, from the programme page
  deadlineSourceUrl: string;
  deadlineVerifiedOn: string;
  stage: ChecklistStage;
  done: string[];
  notes: Record<string, string>;
  /** The student's own date for an item, replacing the suggested one. */
  dueOverrides: Record<string, string>;
  programmeItems: ProgrammeItem[];
};

export const emptyChecklist = (): ChecklistInputs => ({ version: 1, country: "DE", degree: "masters", category: "indian", indianQualification: true, university: "", programme: "", programmeUrl: "", intakeStart: "", deadline: "", deadlineSourceUrl: "", deadlineVerifiedOn: "", stage: "prepare", done: [], notes: {}, dueOverrides: {}, programmeItems: [] });

export type ChecklistRow = {
  id: string;
  stage: ChecklistStage;
  text: string;
  requirement: "required" | "potential";
  origin: "official" | "programme";
  note?: string;
  source?: { label: string; url: string };
  verifiedOn?: string;
  /** Due date the student entered (programme items) or a suggested date (official items), YYYY-MM-DD. */
  due?: string;
  dueKind?: "entered" | "suggested";
  unverified?: boolean;
  done: boolean;
};

const ISO_DATE = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;
const ISO_MONTH = /^\d{4}-(0[1-9]|1[0-2])$/;
export const isHttps = (u: string) => /^https:\/\/[^\s/$.?#].[^\s]*$/i.test(u.trim());

function applies(item: GuidanceItem, i: ChecklistInputs): boolean {
  const w = item.when;
  if (!w) return true;
  if (w.nonEu && i.category === "eu") return false;
  if (w.indianQualification && !i.indianQualification) return false;
  if (w.degree && !w.degree.includes(i.degree)) return false;
  return true;
}

function minusWeeks(iso: string, weeks: number): string {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() - weeks * 7);
  return d.toISOString().slice(0, 10);
}

export function buildChecklist(i: ChecklistInputs): ChecklistRow[] {
  const deadline = ISO_DATE.test(i.deadline) ? i.deadline : null;
  const intake = ISO_MONTH.test(i.intakeStart) ? `${i.intakeStart}-01` : null;
  const official: ChecklistRow[] = COUNTRY_GUIDANCE[i.country].items.filter((it) => applies(it, i)).map((it) => {
    const anchor = it.suggestWeeksBefore ? (it.suggestWeeksBefore.anchor === "deadline" ? deadline : intake) : null;
    return {
      id: it.id,
      stage: it.stage,
      text: it.text,
      requirement: it.requirement,
      origin: "official",
      note: it.source ? it.note : ["General preparation step — check what your programme asks for.", it.note].filter(Boolean).join(" "),
      source: it.source,
      verifiedOn: it.source ? GUIDANCE_CHECKED_ON : undefined,
      ...(ISO_DATE.test(i.dueOverrides[it.id] ?? "")
        ? { due: i.dueOverrides[it.id], dueKind: "entered" as const }
        : { due: anchor && it.suggestWeeksBefore ? minusWeeks(anchor, it.suggestWeeksBefore.weeks) : undefined, dueKind: anchor ? ("suggested" as const) : undefined }),
      done: i.done.includes(it.id),
    };
  });
  const mine: ChecklistRow[] = i.programmeItems
    .filter((p) => p.text.trim())
    .map((p) => ({
      id: p.id,
      stage: p.stage,
      text: p.text.trim(),
      requirement: p.requirement,
      origin: "programme",
      source: isHttps(p.sourceUrl) ? { label: i.university.trim() || i.programme.trim() || "Programme page", url: p.sourceUrl.trim() } : undefined,
      verifiedOn: ISO_DATE.test(p.verifiedOn) ? p.verifiedOn : undefined,
      unverified: !isHttps(p.sourceUrl) || !ISO_DATE.test(p.verifiedOn),
      due: ISO_DATE.test(p.due) ? p.due : undefined,
      dueKind: ISO_DATE.test(p.due) ? "entered" : undefined,
      done: i.done.includes(p.id),
    }));
  if (deadline) {
    mine.push({
      id: "deadline",
      stage: "apply",
      text: `Submit your application${i.programme.trim() ? ` — ${i.programme.trim()}` : ""}`,
      requirement: "required",
      origin: "programme",
      due: deadline,
      dueKind: "entered",
      source: isHttps(i.deadlineSourceUrl) ? { label: "Deadline source", url: i.deadlineSourceUrl.trim() } : undefined,
      verifiedOn: ISO_DATE.test(i.deadlineVerifiedOn) ? i.deadlineVerifiedOn : undefined,
      unverified: !isHttps(i.deadlineSourceUrl) || !ISO_DATE.test(i.deadlineVerifiedOn),
      done: i.done.includes("deadline"),
    });
  }
  const rows = [...official, ...mine];
  return rows.sort((a, b) => STAGE_ORDER.indexOf(a.stage) - STAGE_ORDER.indexOf(b.stage) || (a.due ?? "9999").localeCompare(b.due ?? "9999"));
}

export function progress(rows: ChecklistRow[]) {
  const required = rows.filter((r) => r.requirement === "required");
  return { done: rows.filter((r) => r.done).length, total: rows.length, requiredDone: required.filter((r) => r.done).length, requiredTotal: required.length };
}

export type ChecklistIssue = { field: string; message: string };
export function validateChecklist(i: ChecklistInputs): ChecklistIssue[] {
  const out: ChecklistIssue[] = [];
  if (i.intakeStart && !ISO_MONTH.test(i.intakeStart)) out.push({ field: "intakeStart", message: "Use year and month, e.g. 2027-10." });
  if (i.deadline && !ISO_DATE.test(i.deadline)) out.push({ field: "deadline", message: "Use a full date, e.g. 2027-03-15." });
  if (i.deadline && !isHttps(i.deadlineSourceUrl)) out.push({ field: "deadlineSourceUrl", message: "Add the https link of the page that states this deadline." });
  if (i.deadline && !ISO_DATE.test(i.deadlineVerifiedOn)) out.push({ field: "deadlineVerifiedOn", message: "Add the date you checked it." });
  if (i.programmeUrl && !isHttps(i.programmeUrl)) out.push({ field: "programmeUrl", message: "Use the https link of the programme page." });
  if (ISO_DATE.test(i.deadline) && ISO_MONTH.test(i.intakeStart) && i.deadline > `${i.intakeStart}-31`) out.push({ field: "deadline", message: "The deadline is after the intake starts — check both dates." });
  for (const [k, v] of Object.entries(i.dueOverrides)) if (v && !ISO_DATE.test(v)) out.push({ field: `${k}.override`, message: "Use a date like 2027-02-01." });
  for (const p of i.programmeItems) {
    if (p.sourceUrl && !isHttps(p.sourceUrl)) out.push({ field: `${p.id}.sourceUrl`, message: "Use an https link." });
    if (p.verifiedOn && !ISO_DATE.test(p.verifiedOn)) out.push({ field: `${p.id}.verifiedOn`, message: "Use a date like 2026-12-24." });
    if (p.due && !ISO_DATE.test(p.due)) out.push({ field: `${p.id}.due`, message: "Use a date like 2027-02-01." });
  }
  return out;
}

const fmt = (iso: string) => {
  const [y, m, d] = iso.split("-").map(Number);
  return new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).format(new Date(Date.UTC(y, m - 1, d)));
};
export const formatDue = fmt;

export function checklistModel(i: ChecklistInputs, rows: ChecklistRow[], preparedOn: string): DocumentModel {
  const g = COUNTRY_GUIDANCE[i.country];
  const p = progress(rows);
  const blocks: Block[] = [
    { kind: "paragraph", runs: [{ text: g.overview }] },
    { kind: "notice", title: "How to read this list.", text: "Required: official sources say applicants in your situation need it. Potentially required: many programmes or cases need it — check your programme. Suggested dates are planning estimates, not deadlines. Your programme's own page always takes precedence." },
    { kind: "paragraph", runs: [{ text: `Progress: ${p.done} of ${p.total} done (${p.requiredDone} of ${p.requiredTotal} required).`, bold: true }] },
  ];
  for (const stage of STAGE_ORDER) {
    const inStage = rows.filter((r) => r.stage === stage);
    if (!inStage.length) continue;
    blocks.push({ kind: "heading", level: 1, text: STAGE_LABELS[stage] });
    blocks.push({
      kind: "checklist",
      items: inStage.map((r) => ({
        done: r.done,
        text: r.text,
        tag: r.requirement === "required" ? "Required" : "Potentially required",
        due: r.due ? `${fmt(r.due)}${r.dueKind === "suggested" ? " (suggested)" : ""}` : undefined,
        note: [r.note, i.notes[r.id]?.trim() && `My note: ${i.notes[r.id].trim()}`, r.unverified && "Not verified: add the programme link and the date you checked it.", r.source && `Source: ${r.source.label}${r.verifiedOn ? ` (checked ${/^\d{4}-/.test(r.verifiedOn) ? fmt(r.verifiedOn) : r.verifiedOn})` : ""}`].filter(Boolean).join(" · ") || undefined,
      })),
    });
  }
  const seen = new Map<string, string>();
  for (const r of rows) if (r.source) seen.set(r.source.url, r.source.label);
  blocks.push({ kind: "sources", title: "Sources", items: [...seen].map(([url, label]) => ({ url, label, verified: undefined })) });
  return {
    title: `Application checklist — ${g.name.replace(/^the /, "The ")}`,
    subtitleLines: [[i.programme.trim(), i.university.trim()].filter(Boolean).join(", "), i.intakeStart ? `Intake: ${i.intakeStart}` : "", `Prepared ${preparedOn} with the Nextwise Application Checklist Generator. Official guidance checked ${GUIDANCE_CHECKED_ON}.`].filter(Boolean),
    branding: "nextwise",
    template: "classic",
    blocks,
  };
}

const str = (v: unknown, max = 300) => (typeof v === "string" ? v.slice(0, max) : "");
export function parseChecklist(raw: unknown): ChecklistInputs | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  if (r.version !== 1) return null;
  const country = (["DE", "NL", "IE", "FR", "SE", "DK"] as const).find((c) => c === r.country);
  const degree = (["bachelors", "masters", "phd"] as const).find((d) => d === r.degree);
  const category = (["indian", "non_eu", "eu"] as const).find((d) => d === r.category);
  const stage = STAGE_ORDER.find((s) => s === r.stage) ?? "prepare";
  if (!country || !degree || !category) return null;
  const notes: Record<string, string> = {};
  const dueOverrides: Record<string, string> = {};
  if (r.dueOverrides && typeof r.dueOverrides === "object") for (const [k, v] of Object.entries(r.dueOverrides as Record<string, unknown>).slice(0, 200)) if (typeof v === "string" && ISO_DATE.test(v)) dueOverrides[k.slice(0, 60)] = v;
  if (r.notes && typeof r.notes === "object") for (const [k, v] of Object.entries(r.notes as Record<string, unknown>).slice(0, 200)) if (typeof v === "string") notes[k.slice(0, 60)] = v.slice(0, 1000);
  return {
    version: 1, country, degree, category, stage,
    indianQualification: r.indianQualification !== false,
    university: str(r.university, 200), programme: str(r.programme, 200), programmeUrl: str(r.programmeUrl, 500),
    intakeStart: str(r.intakeStart, 7), deadline: str(r.deadline, 10), deadlineSourceUrl: str(r.deadlineSourceUrl, 500), deadlineVerifiedOn: str(r.deadlineVerifiedOn, 10),
    done: Array.isArray(r.done) ? r.done.filter((d): d is string => typeof d === "string").slice(0, 300).map((d) => d.slice(0, 60)) : [],
    notes,
    dueOverrides,
    programmeItems: (Array.isArray(r.programmeItems) ? r.programmeItems : []).slice(0, 60).filter((x) => x && typeof x === "object").map((x) => {
      const y = x as Record<string, unknown>;
      return { id: str(y.id, 60) || `p${Math.random().toString(36).slice(2)}`, stage: STAGE_ORDER.find((s) => s === y.stage) ?? "prepare", text: str(y.text, 300), requirement: y.requirement === "potential" ? "potential" : "required", sourceUrl: str(y.sourceUrl, 500), verifiedOn: str(y.verifiedOn, 10), due: str(y.due, 10) };
    }),
  };
}
