import type { Block, DocumentModel } from "./document/model";

/**
 * SOP & Motivation Letter Studio — a guided writing tool.
 *
 * The student writes every sentence. The Studio supplies structure, prompts,
 * word counts and checks; it never writes or rewrites content (no AI in V1),
 * so nothing in the exported letter is a claim the student did not make.
 */

export const SOP_TOOL_ID = "sop-motivation-letter-studio";

export type SopKind = "sop" | "motivation" | "personal_statement";
export const SOP_KIND_LABELS: Record<SopKind, string> = {
  sop: "Statement of purpose",
  motivation: "Motivation letter",
  personal_statement: "Personal statement",
};

export type SopSectionKey = "opening" | "background" | "projects" | "experience" | "why_programme" | "why_country" | "goals" | "closing";

export type SopSectionTemplate = { key: SopSectionKey; title: string; prompt: string; questions: string[]; share: number };

const T: Record<SopSectionKey, Omit<SopSectionTemplate, "share">> = {
  opening: { key: "opening", title: "Opening", prompt: "What do you want to study, and what first made you serious about it?", questions: ["Which programme are you applying to?", "What specific problem, moment or question drew you to the field?"] },
  background: { key: "background", title: "Academic background", prompt: "What you studied, what you did well, and what it prepared you for.", questions: ["Which courses or results are most relevant?", "What did you learn that this programme builds on?"] },
  projects: { key: "projects", title: "Projects and research", prompt: "One or two projects in detail: your role, what you did, and what came of it.", questions: ["What was your own contribution?", "What result, finding or skill did it give you?"] },
  experience: { key: "experience", title: "Work and other experience", prompt: "Internships, jobs, volunteering or activities that show relevant skills.", questions: ["What responsibility did you have?", "What did it teach you about the field?"] },
  why_programme: { key: "why_programme", title: "Why this programme", prompt: "Specific reasons this programme and university fit you.", questions: ["Which modules, labs, professors or features matter to you, and why?", "How does it fit what you have done so far?"] },
  why_country: { key: "why_country", title: "Why this country", prompt: "Why you want to study in this country (if your programme asks).", questions: ["What draws you to studying there, beyond the programme?"] },
  goals: { key: "goals", title: "Goals", prompt: "What you plan to do after the programme, and how it gets you there.", questions: ["What role or research do you want next?", "How will this programme help you reach it?"] },
  closing: { key: "closing", title: "Closing", prompt: "A short, confident close that ties your reasons together.", questions: ["What should the reader remember about you?"] },
};

const LAYOUTS: Record<SopKind, [SopSectionKey, number][]> = {
  sop: [["opening", 0.1], ["background", 0.18], ["projects", 0.2], ["experience", 0.12], ["why_programme", 0.18], ["goals", 0.14], ["closing", 0.08]],
  motivation: [["opening", 0.12], ["background", 0.2], ["experience", 0.15], ["why_programme", 0.22], ["why_country", 0.1], ["goals", 0.13], ["closing", 0.08]],
  personal_statement: [["opening", 0.14], ["background", 0.22], ["projects", 0.18], ["experience", 0.14], ["goals", 0.2], ["closing", 0.12]],
};

export function templateFor(kind: SopKind): SopSectionTemplate[] {
  return LAYOUTS[kind].map(([k, share]) => ({ ...T[k], share }));
}

/** A starting point only. The programme's own limit always replaces it. */
export const DEFAULT_TARGET: Record<SopKind, number> = { sop: 900, motivation: 700, personal_statement: 800 };

export type SopSection = { key: SopSectionKey; text: string; enabled: boolean };
export type SopDraft = {
  version: 1;
  kind: SopKind;
  destination: string;
  institution: string;
  programme: string;
  applicantName: string;
  targetWords: string;
  limitSource: "programme" | "default";
  letterFormat: boolean;
  recipient: string;
  showHeadings: boolean;
  sections: SopSection[];
};

export const emptySop = (kind: SopKind = "sop"): SopDraft => ({
  version: 1, kind, destination: "Germany", institution: "", programme: "", applicantName: "", targetWords: String(DEFAULT_TARGET[kind]), limitSource: "default", letterFormat: kind === "motivation", recipient: "", showHeadings: false,
  sections: templateFor(kind).map((t) => ({ key: t.key, text: "", enabled: true })),
});

/** Re-shapes a draft for a new document type, keeping every word the student wrote. */
export function changeKind(d: SopDraft, kind: SopKind): SopDraft {
  const byKey = new Map(d.sections.map((s) => [s.key, s]));
  const next = templateFor(kind).map((t) => byKey.get(t.key) ?? { key: t.key, text: "", enabled: true });
  const kept = new Set(next.map((s) => s.key));
  const extra = d.sections.filter((s) => !kept.has(s.key) && s.text.trim());
  return { ...d, kind, sections: [...next, ...extra], targetWords: d.limitSource === "default" ? String(DEFAULT_TARGET[kind]) : d.targetWords, letterFormat: d.letterFormat || kind === "motivation" };
}

export const wordCount = (t: string) => (t.trim() ? t.trim().split(/\s+/u).filter((w) => /[\p{L}\p{N}]/u.test(w)).length : 0);
const sentences = (t: string) => t.split(/(?<=[.!?])\s+/u).map((x) => x.trim()).filter(Boolean);

export type SopCheck = { level: "error" | "warning" | "tip"; message: string; section?: SopSectionKey };

const PLACEHOLDER = /\[[^\]]{1,40}\]|\bXXX+\b|\b(lorem ipsum|insert (name|university|programme))\b/i;
const CLICHES = ["since my childhood", "since childhood", "from a young age", "ever since i was a child", "i have always been passionate", "in today's fast-paced world", "in this modern era", "dream university"];

export function checkSop(d: SopDraft): SopCheck[] {
  const out: SopCheck[] = [];
  const active = d.sections.filter((s) => s.enabled);
  const all = active.map((s) => s.text).join("\n\n");
  const total = wordCount(all);
  const target = Number(d.targetWords);
  if (!Number.isFinite(target) || target < 100 || target > 3000) out.push({ level: "error", message: "Set a word limit between 100 and 3,000 (use your programme's limit)." });
  else if (total > target) out.push({ level: "error", message: `${total.toLocaleString("en-GB")} words — ${(total - target).toLocaleString("en-GB")} over the ${target.toLocaleString("en-GB")}-word limit.` });
  else if (total && total < target * 0.75) out.push({ level: "warning", message: `${total.toLocaleString("en-GB")} words — well under the ${target.toLocaleString("en-GB")}-word limit. Check whether the programme expects more.` });
  if (d.limitSource === "default") out.push({ level: "tip", message: "The word limit is a starting point. Replace it with the limit on your programme's page." });
  for (const s of active) if (!s.text.trim()) out.push({ level: "warning", section: s.key, message: `${T[s.key].title}: not written yet (or switch the section off).` });
  if (PLACEHOLDER.test(all)) out.push({ level: "error", message: "A placeholder such as [University] is still in the text." });
  const lower = all.toLowerCase();
  if (d.programme.trim() && all.trim() && !lower.includes(d.programme.trim().toLowerCase())) out.push({ level: "warning", message: `The programme name "${d.programme.trim()}" does not appear in the text.` });
  if (d.institution.trim() && all.trim() && !lower.includes(d.institution.trim().toLowerCase())) out.push({ level: "warning", message: `"${d.institution.trim()}" does not appear in the text. If you reuse a letter, check every name.` });
  for (const c of CLICHES) if (lower.includes(c)) out.push({ level: "tip", message: `"${c}" is a very common opening — a specific moment or result is more convincing.` });
  const long = sentences(all).filter((x) => wordCount(x) > 45).length;
  if (long) out.push({ level: "tip", message: `${long} ${long === 1 ? "sentence is" : "sentences are"} over 45 words — consider splitting.` });
  const paras = active.flatMap((s) => s.text.split(/\n{2,}/).map((p) => p.trim().toLowerCase()).filter((p) => p.length > 60));
  if (new Set(paras).size < paras.length) out.push({ level: "warning", message: "The same paragraph appears twice." });
  return out;
}

export function sectionTargets(d: SopDraft): Record<string, number> {
  const target = Number(d.targetWords) || 0;
  const t = templateFor(d.kind);
  const enabled = t.filter((x) => d.sections.find((s) => s.key === x.key)?.enabled !== false);
  const sum = enabled.reduce((a, x) => a + x.share, 0) || 1;
  return Object.fromEntries(enabled.map((x) => [x.key, Math.round((target * x.share) / sum)]));
}

export function sopModel(d: SopDraft, dateLine: string): DocumentModel {
  const blocks: Block[] = [];
  const active = d.sections.filter((s) => s.enabled && s.text.trim());
  if (d.letterFormat) {
    blocks.push({ kind: "paragraph", runs: [{ text: dateLine }], tone: "muted" });
    if (d.recipient.trim()) for (const line of d.recipient.split("\n").map((l) => l.trim()).filter(Boolean)) blocks.push({ kind: "paragraph", runs: [{ text: line }] });
    blocks.push({ kind: "paragraph", runs: [{ text: `Re: ${[d.programme.trim(), d.institution.trim()].filter(Boolean).join(", ") || "Application"}`, bold: true }] });
  }
  for (const s of active) {
    if (d.showHeadings) blocks.push({ kind: "heading", level: 2, text: T[s.key]?.title ?? "Section" });
    for (const p of s.text.split(/\n{2,}/).map((x) => x.replace(/\n/g, " ").trim()).filter(Boolean)) blocks.push({ kind: "paragraph", runs: [{ text: p }] });
  }
  if (d.letterFormat && d.applicantName.trim()) blocks.push({ kind: "paragraph", runs: [{ text: d.applicantName.trim() }] });
  const title = SOP_KIND_LABELS[d.kind];
  return {
    title: d.letterFormat ? d.applicantName.trim() || title : title,
    subtitleLines: d.letterFormat ? [] : [[d.applicantName.trim(), [d.programme.trim(), d.institution.trim()].filter(Boolean).join(", ")].filter(Boolean).join(" — ")].filter(Boolean),
    branding: "personal",
    template: "modern",
    blocks,
  };
}

const str = (v: unknown, max: number) => (typeof v === "string" ? v.slice(0, max) : "");
export function parseSop(raw: unknown): SopDraft | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  const kind = (Object.keys(SOP_KIND_LABELS) as SopKind[]).find((k) => k === r.kind);
  if (r.version !== 1 || !kind || !Array.isArray(r.sections)) return null;
  const keys = Object.keys(T) as SopSectionKey[];
  return {
    version: 1, kind,
    destination: str(r.destination, 80), institution: str(r.institution, 200), programme: str(r.programme, 200), applicantName: str(r.applicantName, 120),
    targetWords: str(r.targetWords, 5), limitSource: r.limitSource === "programme" ? "programme" : "default", letterFormat: r.letterFormat === true, recipient: str(r.recipient, 400), showHeadings: r.showHeadings === true,
    sections: r.sections.slice(0, 12).flatMap((s) => {
      const x = (s ?? {}) as Record<string, unknown>;
      const key = keys.find((k) => k === x.key);
      return key ? [{ key, text: str(x.text, 20000), enabled: x.enabled !== false }] : [];
    }),
  };
}

export { T as SOP_SECTION_TEMPLATES };
