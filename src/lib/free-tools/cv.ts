import { CV_CONVENTIONS, type CvCountry } from "./data/cv-conventions";
import type { Block, DocumentModel, DocumentTemplate } from "./document/model";

/**
 * Country-Specific CV Studio — schema, defaults, checks and the document
 * builder. The Studio only ever arranges what the student typed: it never
 * adds a qualification, a skill, a date or a sentence of its own.
 */

export type CvPurpose = "academic" | "internship" | "entry" | "experienced";

export const CV_PURPOSES: { value: CvPurpose; label: string }[] = [
  { value: "academic", label: "University application" },
  { value: "internship", label: "Internship" },
  { value: "entry", label: "Graduate / entry-level job" },
  { value: "experienced", label: "Experienced professional" },
];

export const CV_TEMPLATES: { value: DocumentTemplate; label: string; hint: string }[] = [
  { value: "classic", label: "Classic", hint: "Tabular, ruled headings — suits Germany and formal applications." },
  { value: "modern", label: "Modern", hint: "Lighter headings in ocean blue — suits the Netherlands and Nordic countries." },
  { value: "compact", label: "Compact", hint: "Tighter spacing to fit one page — suits France and early-career CVs." },
];

export type CvSectionKind = "profile" | "education" | "experience" | "projects" | "skills" | "certifications" | "languages" | "publications" | "achievements" | "volunteering" | "interests" | "references";

export const SECTION_LABELS: Record<CvSectionKind, string> = {
  profile: "Profile",
  education: "Education",
  experience: "Work experience",
  projects: "Projects",
  skills: "Skills",
  certifications: "Certifications",
  languages: "Languages",
  publications: "Publications",
  achievements: "Awards and achievements",
  volunteering: "Volunteering",
  interests: "Interests",
  references: "References",
};

/** How a section is edited and printed. */
export const SECTION_SHAPE: Record<CvSectionKind, "text" | "entries" | "list"> = {
  profile: "text",
  education: "entries",
  experience: "entries",
  projects: "entries",
  skills: "list",
  certifications: "entries",
  languages: "list",
  publications: "entries",
  achievements: "entries",
  volunteering: "entries",
  interests: "text",
  references: "text",
};

export type CvEntry = { id: string; title: string; organisation: string; location: string; start: string; end: string; details: string };
export type CvListItem = { id: string; label: string; level: string };
export type CvSection = { id: string; kind: CvSectionKind; heading: string; entries: CvEntry[]; items: CvListItem[]; text: string };

export type CvPersonal = {
  fullName: string;
  headline: string;
  email: string;
  phone: string;
  city: string;
  country: string;
  linkedin: string;
  website: string;
  dateOfBirth: string;
  nationality: string;
  workPermit: string;
};

export type CvData = { version: 1; country: CvCountry; purpose: CvPurpose; template: DocumentTemplate; personal: CvPersonal; sections: CvSection[] };

let seq = 0;
export function newId(prefix = "x"): string {
  seq += 1;
  return `${prefix}${Date.now().toString(36)}${seq.toString(36)}${Math.floor(Math.random() * 1e6).toString(36)}`;
}

export const emptyEntry = (): CvEntry => ({ id: newId("e"), title: "", organisation: "", location: "", start: "", end: "", details: "" });
export const emptyItem = (): CvListItem => ({ id: newId("i"), label: "", level: "" });

export function newSection(kind: CvSectionKind): CvSection {
  const shape = SECTION_SHAPE[kind];
  return { id: newId("s"), kind, heading: SECTION_LABELS[kind], entries: shape === "entries" ? [emptyEntry()] : [], items: shape === "list" ? [emptyItem()] : [], text: "" };
}

/** The usual section order for a country and purpose (the student can reorder, add and remove). */
export function defaultSectionKinds(country: CvCountry, purpose: CvPurpose): CvSectionKind[] {
  const profile = CV_CONVENTIONS[country].profileUsual ? (["profile"] as const) : [];
  if (purpose === "academic") return [...profile, "education", "projects", "experience", "publications", "achievements", "skills", "languages"];
  if (purpose === "experienced") return [...profile, "experience", "education", "skills", "certifications", "languages"];
  return [...profile, "education", "experience", "projects", "skills", "languages"];
}

export function defaultCv(country: CvCountry = "DE", purpose: CvPurpose = "academic"): CvData {
  return {
    version: 1,
    country,
    purpose,
    template: country === "FR" ? "compact" : country === "DE" || country === "IE" ? "classic" : "modern",
    personal: { fullName: "", headline: "", email: "", phone: "", city: "", country: "", linkedin: "", website: "", dateOfBirth: "", nationality: "", workPermit: "" },
    sections: defaultSectionKinds(country, purpose).map(newSection),
  };
}

// ------------------------------------------------------------------ dates
const MONTH = /^(\d{4})-(0[1-9]|1[0-2])$/;
const YEAR = /^\d{4}$/;

/** "2024-09" -> "09/2024"; "2024" -> "2024"; "present" -> "Present". */
export function formatCvDate(v: string): string {
  const t = v.trim();
  if (!t) return "";
  if (t.toLowerCase() === "present") return "Present";
  const m = MONTH.exec(t);
  if (m) return `${m[2]}/${m[1]}`;
  return t;
}

function sortKey(v: string): number {
  const t = v.trim().toLowerCase();
  if (t === "present") return 999999;
  const m = MONTH.exec(t);
  if (m) return Number(m[1]) * 12 + Number(m[2]);
  if (YEAR.test(t)) return Number(t) * 12 + 1;
  return -1;
}

export function dateRange(e: Pick<CvEntry, "start" | "end">): string {
  const s = formatCvDate(e.start);
  const en = formatCvDate(e.end);
  if (s && en) return `${s} – ${en}`;
  return s || en;
}

/** Newest first, by end date then start date (Present first). Entries without dates keep their order at the end. */
export function sortEntriesNewestFirst(entries: CvEntry[]): CvEntry[] {
  return entries
    .map((e, i) => ({ e, i, end: sortKey(e.end || e.start), start: sortKey(e.start) }))
    .sort((a, b) => (a.end < 0 && b.end < 0 ? a.i - b.i : a.end < 0 ? 1 : b.end < 0 ? -1 : b.end - a.end || b.start - a.start || a.i - b.i))
    .map((x) => x.e);
}

// ----------------------------------------------------------- validation
export type CvIssue = { level: "error" | "warning" | "tip"; field?: string; message: string };

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export function checkCv(cv: CvData, pageCount?: number | null): CvIssue[] {
  const conv = CV_CONVENTIONS[cv.country];
  const issues: CvIssue[] = [];
  const p = cv.personal;
  if (!p.fullName.trim()) issues.push({ level: "error", field: "fullName", message: "Add your full name." });
  if (!p.email.trim()) issues.push({ level: "error", field: "email", message: "Add an email address employers or universities can reach you at." });
  else if (!EMAIL.test(p.email.trim())) issues.push({ level: "error", field: "email", message: "Check the email address." });
  if (p.linkedin.trim() && !/^(https?:\/\/)?([a-z]{2,3}\.)?linkedin\.com\//i.test(p.linkedin.trim())) issues.push({ level: "warning", field: "linkedin", message: "The LinkedIn link should look like linkedin.com/in/your-name." });
  if (conv.discourageDateOfBirth && p.dateOfBirth.trim()) issues.push({ level: "warning", field: "dateOfBirth", message: `In ${conv.name}, leave your date of birth off the CV unless the job asks for it.` });

  for (const s of cv.sections) {
    if (SECTION_SHAPE[s.kind] === "entries") {
      s.entries.forEach((e, idx) => {
        const label = `${s.heading} — entry ${idx + 1}`;
        const empty = !e.title.trim() && !e.organisation.trim() && !e.details.trim();
        if (empty) return;
        if (!e.title.trim()) issues.push({ level: "error", field: `${e.id}.title`, message: `${label}: add a title (degree, role or project name).` });
        const ks = sortKey(e.start);
        const ke = sortKey(e.end);
        if (e.start.trim() && ks < 0) issues.push({ level: "error", field: `${e.id}.start`, message: `${label}: use a date like 2024-09 or 2024.` });
        if (e.end.trim() && ke < 0) issues.push({ level: "error", field: `${e.id}.end`, message: `${label}: use a date like 2025-06, 2025 or "present".` });
        if (ks > 0 && ke > 0 && ke < ks) issues.push({ level: "error", field: `${e.id}.end`, message: `${label}: the end date is before the start date.` });
        if (cv.country === "DE" && (s.kind === "education" || s.kind === "experience") && e.start.trim() && !MONTH.test(e.start.trim())) issues.push({ level: "tip", field: `${e.id}.start`, message: `${label}: German CVs usually give month and year (e.g. 2024-09).` });
        for (const line of e.details.split("\n")) if (line.trim().length > 320) issues.push({ level: "warning", field: `${e.id}.details`, message: `${label}: one bullet is very long — split it into shorter points.` });
      });
    }
    if (s.kind === "profile" && s.text.trim().split(/\s+/).filter(Boolean).length > 120) issues.push({ level: "warning", message: "The profile is long — recruiters expect four to six lines." });
  }

  if (cv.country === "DE") {
    const timeline = cv.sections
      .filter((s) => s.kind === "education" || s.kind === "experience")
      .flatMap((s) => s.entries)
      .map((e) => ({ s: sortKey(e.start), e: e.end.trim() ? sortKey(e.end) : sortKey(e.start) }))
      .filter((x) => x.s > 0 && x.e > 0)
      .sort((a, b) => a.s - b.s);
    let reach = -1;
    for (const t of timeline) {
      if (reach > 0 && t.s - reach > 6) {
        issues.push({ level: "tip", message: "There is a gap of more than six months in your education and work history. German CVs usually explain gaps (e.g. language course, job search)." });
        break;
      }
      reach = Math.max(reach, t.e);
    }
  }

  if (pageCount && pageCount > conv.maxPages) issues.push({ level: "warning", message: `Your CV is ${pageCount} pages. In ${conv.name} the usual length is: ${conv.length}` });
  return issues;
}

// ------------------------------------------------------- document model
export function cvToModel(cv: CvData): DocumentModel {
  const p = cv.personal;
  const contact = [p.city && p.country ? `${p.city}, ${p.country}` : p.city || p.country, p.email, p.phone].map((x) => x.trim()).filter(Boolean).join(" · ");
  const links = [p.linkedin, p.website].map((x) => x.trim()).filter(Boolean).join(" · ");
  const personalExtra = [p.dateOfBirth.trim() ? `Date of birth: ${p.dateOfBirth.trim()}` : "", p.nationality.trim() ? `Nationality: ${p.nationality.trim()}` : "", p.workPermit.trim() ? `Work permit: ${p.workPermit.trim()}` : ""].filter(Boolean).join(" · ");

  const blocks: Block[] = [];
  for (const s of cv.sections) {
    const shape = SECTION_SHAPE[s.kind];
    const heading: Block = { kind: "heading", level: 1, text: s.heading.trim() || SECTION_LABELS[s.kind] };
    if (shape === "text") {
      const paragraphs = s.text.split(/\n{2,}/).map((t) => t.replace(/\n/g, " ").trim()).filter(Boolean);
      if (!paragraphs.length) continue;
      blocks.push(heading, ...paragraphs.map((t): Block => ({ kind: "paragraph", runs: [{ text: t }] })));
    } else if (shape === "list") {
      const items = s.items.filter((i) => i.label.trim());
      if (!items.length) continue;
      blocks.push(heading, { kind: "keyValue", rows: items.map((i) => [i.label.trim(), i.level.trim()] as const) });
    } else {
      const entries = s.entries.filter((e) => e.title.trim() || e.organisation.trim() || e.details.trim());
      if (!entries.length) continue;
      blocks.push(heading);
      for (const e of entries) {
        const lines = e.details.split("\n").map((l) => l.replace(/^\s*[-•*]\s*/, "").trim()).filter(Boolean);
        blocks.push({
          kind: "entry",
          when: dateRange(e),
          title: e.title.trim() || e.organisation.trim(),
          subtitle: [e.title.trim() ? e.organisation.trim() : "", e.location.trim()].filter(Boolean).join(", ") || undefined,
          bullets: lines,
        });
      }
    }
  }

  return {
    title: p.fullName.trim() || "Your name",
    subtitleLines: [p.headline.trim(), contact, links, personalExtra].filter(Boolean),
    branding: "personal",
    template: cv.template,
    blocks,
  };
}

// ------------------------------------------------------------- restore
const str = (v: unknown, max = 2000) => (typeof v === "string" ? v.slice(0, max) : "");

export function parseCv(raw: unknown): CvData | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Partial<CvData>;
  const country = (["DE", "NL", "IE", "FR", "SE", "DK"] as const).find((c) => c === r.country);
  const purpose = CV_PURPOSES.find((x) => x.value === r.purpose)?.value;
  const template = CV_TEMPLATES.find((x) => x.value === r.template)?.value;
  if (!country || !purpose || !template || !Array.isArray(r.sections)) return null;
  const pr = (r.personal ?? {}) as Partial<CvPersonal>;
  const personal: CvPersonal = {
    fullName: str(pr.fullName, 120),
    headline: str(pr.headline, 160),
    email: str(pr.email, 160),
    phone: str(pr.phone, 60),
    city: str(pr.city, 80),
    country: str(pr.country, 80),
    linkedin: str(pr.linkedin, 200),
    website: str(pr.website, 200),
    dateOfBirth: str(pr.dateOfBirth, 40),
    nationality: str(pr.nationality, 80),
    workPermit: str(pr.workPermit, 160),
  };
  const sections: CvSection[] = [];
  for (const s of r.sections.slice(0, 20)) {
    if (!s || typeof s !== "object") continue;
    const kind = (Object.keys(SECTION_LABELS) as CvSectionKind[]).find((k) => k === (s as CvSection).kind);
    if (!kind) continue;
    const x = s as Partial<CvSection>;
    sections.push({
      id: str(x.id, 60) || newId("s"),
      kind,
      heading: str(x.heading, 80) || SECTION_LABELS[kind],
      text: str(x.text, 3000),
      entries: (Array.isArray(x.entries) ? x.entries : []).slice(0, 40).map((e) => {
        const y = (e ?? {}) as Partial<CvEntry>;
        return { id: str(y.id, 60) || newId("e"), title: str(y.title, 200), organisation: str(y.organisation, 200), location: str(y.location, 120), start: str(y.start, 20), end: str(y.end, 20), details: str(y.details, 3000) };
      }),
      items: (Array.isArray(x.items) ? x.items : []).slice(0, 60).map((i) => {
        const y = (i ?? {}) as Partial<CvListItem>;
        return { id: str(y.id, 60) || newId("i"), label: str(y.label, 120), level: str(y.level, 120) };
      }),
    });
  }
  return { version: 1, country, purpose, template, personal, sections };
}
