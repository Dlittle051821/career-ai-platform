import type { Block, DocumentModel } from "./document/model";

/**
 * Academic Profile Builder — one structured record of a student's
 * qualifications, tests and experience.
 *
 * Grades are kept exactly as they appear on the student's marksheet, on
 * their original scale. Nothing here converts a CGPA or percentage into a
 * German grade, ECTS grade, GPA or any other scale: universities do that
 * with their own formulas, and a silent conversion would be wrong for
 * someone.
 */

export const ACADEMIC_TOOL_ID = "academic-profile-builder";

export type QualificationLevel = "class_10" | "class_12" | "diploma" | "bachelors" | "masters" | "phd" | "other";
export const LEVEL_LABELS: Record<QualificationLevel, string> = {
  class_10: "Class 10 (secondary)",
  class_12: "Class 12 (higher secondary)",
  diploma: "Diploma",
  bachelors: "Bachelor's degree",
  masters: "Master's degree",
  phd: "Doctorate (PhD)",
  other: "Other qualification",
};

export type GradeScale = "percentage" | "cgpa_10" | "cgpa_4" | "cgpa_other" | "class_or_letter" | "other";
export const SCALE_LABELS: Record<GradeScale, string> = {
  percentage: "Percentage (out of 100)",
  cgpa_10: "CGPA out of 10",
  cgpa_4: "GPA out of 4",
  cgpa_other: "Points out of another maximum",
  class_or_letter: "Class or letter grade (e.g. First Class, A)",
  other: "Other (describe)",
};

export type QualificationStatus = "completed" | "ongoing" | "expected";

export type Qualification = {
  id: string;
  level: QualificationLevel;
  title: string;
  institution: string;
  awardingBody: string;
  country: string;
  start: string;
  end: string;
  status: QualificationStatus;
  scale: GradeScale;
  grade: string;
  scaleMax: string;
  gradeNote: string;
  backlogs: string;
  medium: string;
  /** Subject-level results, each exactly as printed (e.g. 95 out of 100, or A1). */
  subjects: SubjectResult[];
};

export type SubjectResult = { id: string; name: string; result: string; outOf: string };

export type TestKind = "ielts_academic" | "toefl_ibt" | "pte_academic" | "duolingo" | "cambridge" | "gre" | "gmat" | "testdaf" | "goethe" | "delf_dalf" | "other";
export const TEST_LABELS: Record<TestKind, string> = {
  ielts_academic: "IELTS Academic",
  toefl_ibt: "TOEFL iBT",
  pte_academic: "PTE Academic",
  duolingo: "Duolingo English Test",
  cambridge: "Cambridge English (C1 Advanced / C2 Proficiency)",
  gre: "GRE General Test",
  gmat: "GMAT",
  testdaf: "TestDaF",
  goethe: "Goethe-Zertifikat",
  delf_dalf: "DELF / DALF",
  other: "Other test",
};

/** Published score ranges of each test's overall score, used only to catch typing errors. */
const TEST_RANGES: Partial<Record<TestKind, { min: number; max: number; step?: number }>> = {
  ielts_academic: { min: 0, max: 9, step: 0.5 },
  toefl_ibt: { min: 0, max: 120, step: 1 },
  pte_academic: { min: 10, max: 90, step: 1 },
  duolingo: { min: 10, max: 160, step: 5 },
  gre: { min: 260, max: 340, step: 1 },
};

export type TestRecord = { id: string; kind: TestKind; name: string; status: "taken" | "booked" | "planned"; date: string; overall: string; parts: string; reference: string };
export type ExperienceRecord = { id: string; kind: "work" | "internship" | "research" | "volunteering"; role: string; organisation: string; start: string; end: string; summary: string };
export type Achievement = { id: string; title: string; year: string; detail: string };

export type DocumentHeld = "transcripts" | "degree_certificate" | "provisional_certificate" | "passport" | "test_report" | "recommendation_letters" | "cv" | "sop" | "aps_certificate";
export const DOCUMENT_LABELS: Record<DocumentHeld, string> = {
  transcripts: "Transcripts / marksheets for every year",
  degree_certificate: "Degree certificate",
  provisional_certificate: "Provisional certificate",
  passport: "Valid passport",
  test_report: "Language test score report",
  recommendation_letters: "Letters of recommendation",
  cv: "CV",
  sop: "Statement of purpose / motivation letter",
  aps_certificate: "APS certificate (Germany)",
};

export type AcademicProfile = {
  version: 1;
  fullName: string;
  targetLevel: "" | "bachelors" | "masters" | "phd";
  targetField: string;
  qualifications: Qualification[];
  tests: TestRecord[];
  experience: ExperienceRecord[];
  achievements: Achievement[];
  /** Technical skills and tools, with the student's own description of their level. */
  skills: { id: string; name: string; level: string }[];
  documents: DocumentHeld[];
  /** The student allows other Free Tools on this device to read this profile. Off by default. */
  shareWithTools: boolean;
};

let n = 0;
const uid = (p: string) => `${p}${Date.now().toString(36)}${(n += 1).toString(36)}${Math.floor(Math.random() * 1e6).toString(36)}`;

export const newQualification = (level: QualificationLevel = "bachelors"): Qualification => ({
  id: uid("q"), level, title: "", institution: "", awardingBody: "", country: "India", start: "", end: "", status: "completed", scale: level === "class_10" || level === "class_12" ? "percentage" : "cgpa_10", grade: "", scaleMax: "", gradeNote: "", backlogs: "", medium: "", subjects: [],
});
export const newSubject = (): SubjectResult => ({ id: uid("s"), name: "", result: "", outOf: "" });
export const newSkill = () => ({ id: uid("k"), name: "", level: "" });
export const newTest = (): TestRecord => ({ id: uid("t"), kind: "ielts_academic", name: "", status: "taken", date: "", overall: "", parts: "", reference: "" });
export const newExperience = (): ExperienceRecord => ({ id: uid("x"), kind: "internship", role: "", organisation: "", start: "", end: "", summary: "" });
export const newAchievement = (): Achievement => ({ id: uid("a"), title: "", year: "", detail: "" });

export const emptyProfile = (): AcademicProfile => ({ version: 1, fullName: "", targetLevel: "", targetField: "", qualifications: [newQualification("class_10"), newQualification("class_12"), newQualification("bachelors")], tests: [], experience: [], achievements: [], skills: [], documents: [], shareWithTools: false });

// ----------------------------------------------------------------- grades
const NUM = /^\d+(\.\d+)?$/;

/** The grade as it should be printed: value and scale, never converted. */
export function gradeText(q: Pick<Qualification, "scale" | "grade" | "scaleMax">): string {
  const g = q.grade.trim();
  if (!g) return "";
  switch (q.scale) {
    case "percentage":
      return `${g}%`;
    case "cgpa_10":
      return `${g} / 10 CGPA`;
    case "cgpa_4":
      return `${g} / 4 GPA`;
    case "cgpa_other":
      return q.scaleMax.trim() ? `${g} / ${q.scaleMax.trim()}` : g;
    default:
      return g;
  }
}

export type Issue = { field: string; message: string };

export function validateQualification(q: Qualification): Issue[] {
  const out: Issue[] = [];
  const g = q.grade.trim();
  const bounded = (max: number) => {
    if (!NUM.test(g)) out.push({ field: `${q.id}.grade`, message: "Enter the number exactly as it appears on your marksheet, e.g. 8.4." });
    else if (Number(g) < 0 || Number(g) > max) out.push({ field: `${q.id}.grade`, message: `On this scale the grade must be between 0 and ${max}.` });
  };
  if (g) {
    if (q.scale === "percentage") bounded(100);
    if (q.scale === "cgpa_10") bounded(10);
    if (q.scale === "cgpa_4") bounded(4);
    if (q.scale === "cgpa_other") {
      const m = q.scaleMax.trim();
      if (!NUM.test(m) || Number(m) <= 0) out.push({ field: `${q.id}.scaleMax`, message: "Give the maximum of the scale, e.g. 7 or 20." });
      else bounded(Number(m));
    }
  }
  const sy = /^\d{4}(-(0[1-9]|1[0-2]))?$/;
  if (q.start.trim() && !sy.test(q.start.trim())) out.push({ field: `${q.id}.start`, message: "Use a year (2021) or year and month (2021-08)." });
  if (q.end.trim() && !sy.test(q.end.trim())) out.push({ field: `${q.id}.end`, message: "Use a year (2025) or year and month (2025-06)." });
  if (sy.test(q.start.trim()) && sy.test(q.end.trim()) && q.end.trim() < q.start.trim()) out.push({ field: `${q.id}.end`, message: "The end is before the start." });
  if (q.backlogs.trim() && !/^\d{1,3}$/.test(q.backlogs.trim())) out.push({ field: `${q.id}.backlogs`, message: "Enter a whole number (0 if none)." });
  return out;
}

export function validateTest(t: TestRecord): Issue[] {
  const out: Issue[] = [];
  const r = TEST_RANGES[t.kind];
  const v = t.overall.trim();
  if (v && r) {
    if (!NUM.test(v)) out.push({ field: `${t.id}.overall`, message: "Enter the overall score as a number." });
    else {
      const x = Number(v);
      if (x < r.min || x > r.max) out.push({ field: `${t.id}.overall`, message: `${TEST_LABELS[t.kind]} overall scores run from ${r.min} to ${r.max}.` });
      else if (r.step && Math.abs(x / r.step - Math.round(x / r.step)) > 1e-9) out.push({ field: `${t.id}.overall`, message: `${TEST_LABELS[t.kind]} overall scores go up in steps of ${r.step}.` });
    }
  }
  if (t.date.trim() && !/^\d{4}-(0[1-9]|1[0-2])(-(0[1-9]|[12]\d|3[01]))?$/.test(t.date.trim())) out.push({ field: `${t.id}.date`, message: "Use a date like 2026-03-14 or 2026-03." });
  return out;
}

export function validateProfile(p: AcademicProfile): Issue[] {
  return [...p.qualifications.flatMap(validateQualification), ...p.tests.flatMap(validateTest)];
}

// ------------------------------------------------------------ completeness
export type SectionCompleteness = { key: string; label: string; done: number; total: number; missing: string[] };

export function completeness(p: AcademicProfile): SectionCompleteness[] {
  const quals = p.qualifications;
  const qMissing: string[] = [];
  let qDone = 0;
  const qTotal = Math.max(quals.length, 1) * 4;
  if (!quals.length) qMissing.push("Add at least one qualification.");
  for (const q of quals) {
    const label = q.title.trim() || LEVEL_LABELS[q.level];
    if (q.institution.trim()) qDone += 1;
    else qMissing.push(`${label}: institution`);
    if (q.grade.trim()) qDone += 1;
    else if (q.status === "completed") qMissing.push(`${label}: grade`);
    else qDone += 1; // an ongoing degree may not have a final grade yet
    if (q.end.trim() || q.status !== "completed") qDone += 1;
    else qMissing.push(`${label}: year completed`);
    if (q.title.trim() || q.level === "class_10" || q.level === "class_12") qDone += 1;
    else qMissing.push(`${label}: name of the degree`);
  }
  const tMissing: string[] = [];
  const takenEnglish = p.tests.filter((t) => ["ielts_academic", "toefl_ibt", "pte_academic", "duolingo", "cambridge"].includes(t.kind));
  if (!takenEnglish.length) tMissing.push("Add an English test (taken, booked or planned).");
  for (const t of p.tests) if (t.status === "taken" && !t.overall.trim()) tMissing.push(`${TEST_LABELS[t.kind]}: overall score`);
  const tDone = (takenEnglish.length ? 1 : 0) + p.tests.filter((t) => t.status !== "taken" || t.overall.trim()).length;
  const tTotal = 1 + p.tests.length;
  const dTotal = 4;
  const core: DocumentHeld[] = ["transcripts", "passport", "cv", "sop"];
  const dDone = core.filter((d) => p.documents.includes(d)).length;
  return [
    { key: "about", label: "About you", done: (p.fullName.trim() ? 1 : 0) + (p.targetLevel ? 1 : 0) + (p.targetField.trim() ? 1 : 0), total: 3, missing: [!p.fullName.trim() && "Your name", !p.targetLevel && "Level you want to study", !p.targetField.trim() && "Field you want to study"].filter(Boolean) as string[] },
    { key: "qualifications", label: "Qualifications", done: qDone, total: qTotal, missing: qMissing },
    { key: "tests", label: "Tests", done: tDone, total: tTotal, missing: tMissing },
    { key: "documents", label: "Documents you hold", done: dDone, total: dTotal, missing: core.filter((d) => !p.documents.includes(d)).map((d) => DOCUMENT_LABELS[d]) },
  ];
}

export function overallPercent(sections: SectionCompleteness[]): number {
  const done = sections.reduce((a, s) => a + Math.min(s.done, s.total), 0);
  const total = sections.reduce((a, s) => a + s.total, 0);
  return total ? Math.round((done / total) * 100) : 0;
}

// --------------------------------------------------------------- document
const LEVEL_ORDER: QualificationLevel[] = ["phd", "masters", "bachelors", "diploma", "class_12", "class_10", "other"];

export function academicModel(p: AcademicProfile, preparedOn: string): DocumentModel {
  const blocks: Block[] = [];
  const target = [p.targetLevel ? LEVEL_LABELS[p.targetLevel] : "", p.targetField.trim()].filter(Boolean).join(" — ");
  blocks.push({
    kind: "notice",
    title: "Grades are shown on their original scale.",
    text: "Nextwise has not converted any grade. Universities convert grades with their own rules.",
  });
  const quals = [...p.qualifications].filter((q) => q.title.trim() || q.institution.trim() || q.grade.trim() || q.subjects.some((x) => x.name.trim())).sort((a, b) => LEVEL_ORDER.indexOf(a.level) - LEVEL_ORDER.indexOf(b.level));
  if (quals.length) {
    blocks.push({ kind: "heading", level: 1, text: "Qualifications" });
    for (const q of quals) {
      const rows: [string, string][] = [];
      if (q.awardingBody.trim()) rows.push(["Board / university", q.awardingBody.trim()]);
      if (q.country.trim()) rows.push(["Country", q.country.trim()]);
      rows.push(["Status", q.status === "completed" ? "Completed" : q.status === "ongoing" ? "In progress" : "Expected"]);
      if (gradeText(q)) rows.push(["Grade (as awarded)", gradeText(q)]);
      if (q.gradeNote.trim()) rows.push(["Classification", q.gradeNote.trim()]);
      if (q.backlogs.trim()) rows.push(["Backlogs", q.backlogs.trim()]);
      if (q.medium.trim()) rows.push(["Medium of instruction", q.medium.trim()]);
      blocks.push({ kind: "entry", when: [q.start.trim(), q.end.trim()].filter(Boolean).join(" – "), title: q.title.trim() || LEVEL_LABELS[q.level], subtitle: q.institution.trim() || undefined, bullets: [] });
      blocks.push({ kind: "keyValue", rows });
      const subj = q.subjects.filter((x) => x.name.trim());
      if (subj.length)
        blocks.push({
          kind: "table",
          columns: [
            { label: "Subject", width: 4 },
            { label: "Result (as printed)", width: 2, align: "right" },
          ],
          rows: subj.map((x) => [x.name.trim(), [x.result.trim(), x.outOf.trim() && `/ ${x.outOf.trim()}`].filter(Boolean).join(" ")]),
        });
    }
  }
  const tests = p.tests.filter((t) => t.overall.trim() || t.status !== "taken");
  if (tests.length) {
    blocks.push({ kind: "heading", level: 1, text: "Tests" });
    blocks.push({
      kind: "table",
      columns: [
        { label: "Test", width: 3 },
        { label: "Status", width: 1.4 },
        { label: "Date", width: 1.6 },
        { label: "Overall", width: 1.2, align: "right" },
        { label: "Section scores", width: 3 },
      ],
      rows: tests.map((t) => [t.kind === "other" ? t.name.trim() || "Other test" : TEST_LABELS[t.kind], t.status === "taken" ? "Taken" : t.status === "booked" ? "Booked" : "Planned", t.date.trim(), t.overall.trim(), t.parts.trim()]),
    });
  }
  const exp = p.experience.filter((e) => e.role.trim() || e.organisation.trim());
  if (exp.length) {
    blocks.push({ kind: "heading", level: 1, text: "Experience" });
    for (const e of exp) blocks.push({ kind: "entry", when: [e.start.trim(), e.end.trim()].filter(Boolean).join(" – "), title: e.role.trim() || e.organisation.trim(), subtitle: e.role.trim() ? e.organisation.trim() || undefined : undefined, bullets: e.summary.split("\n").map((s) => s.trim()).filter(Boolean) });
  }
  const ach = p.achievements.filter((a) => a.title.trim());
  if (ach.length) {
    blocks.push({ kind: "heading", level: 1, text: "Achievements" });
    blocks.push({ kind: "bullets", items: ach.map((a) => [{ text: [a.title.trim(), a.year.trim() && `(${a.year.trim()})`, a.detail.trim() && `— ${a.detail.trim()}`].filter(Boolean).join(" ") }]) });
  }
  const sk = p.skills.filter((k) => k.name.trim());
  if (sk.length) {
    blocks.push({ kind: "heading", level: 1, text: "Technical skills" });
    blocks.push({ kind: "keyValue", rows: sk.map((k) => [k.name.trim(), k.level.trim()] as const) });
  }
  blocks.push({ kind: "heading", level: 1, text: "Documents" });
  blocks.push({ kind: "checklist", items: (Object.keys(DOCUMENT_LABELS) as DocumentHeld[]).map((d) => ({ text: DOCUMENT_LABELS[d], done: p.documents.includes(d) })) });

  return {
    title: p.fullName.trim() ? `Academic profile — ${p.fullName.trim()}` : "Academic profile",
    subtitleLines: [target && `Planning: ${target}`, `Prepared ${preparedOn} with the Nextwise Academic Profile Builder from details entered by the student. Not verified by Nextwise.`].filter(Boolean),
    branding: "nextwise",
    template: "classic",
    blocks,
  };
}

// ------------------------------------------------------- Nextwise import
export type NextwiseEducation = { educationLevel: QualificationLevel; institutionName: string | null; boardOrUniversity: string | null; fieldOfStudy: string | null; specialization: string | null; startYear: number | null; endYear: number | null; status: "ongoing" | "completed" | "discontinued"; scoreType: "percentage" | "cgpa_10" | "cgpa_4" | "grade" | "other" | null; scoreValue: number | null; backlogs: number | null };

/** Maps the student's own Nextwise education records into profile entries. The originals are never changed. */
export function fromNextwiseEducation(rows: NextwiseEducation[]): Qualification[] {
  return rows.map((r) => ({
    ...newQualification(r.educationLevel),
    title: [r.fieldOfStudy, r.specialization].filter(Boolean).join(" — "),
    institution: r.institutionName ?? "",
    awardingBody: r.boardOrUniversity ?? "",
    start: r.startYear ? String(r.startYear) : "",
    end: r.endYear ? String(r.endYear) : "",
    status: r.status === "completed" ? "completed" : "ongoing",
    scale: r.scoreType === "grade" ? "class_or_letter" : r.scoreType === "other" ? "other" : r.scoreType ?? "percentage",
    grade: r.scoreValue === null ? "" : String(r.scoreValue),
    backlogs: r.backlogs === null ? "" : String(r.backlogs),
    gradeNote: r.status === "discontinued" ? "Discontinued" : "",
  }));
}

// ---------------------------------------------------------------- restore
const s = (v: unknown, max = 400) => (typeof v === "string" ? v.slice(0, max) : "");
const pick = <T extends string>(v: unknown, allowed: readonly T[], fallback: T): T => (allowed.includes(v as T) ? (v as T) : fallback);
const arr = (v: unknown, max: number): Record<string, unknown>[] => (Array.isArray(v) ? v.slice(0, max).filter((x) => x && typeof x === "object") : []);

export function parseAcademicProfile(raw: unknown): AcademicProfile | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  if (r.version !== 1 || !Array.isArray(r.qualifications)) return null;
  const levels = Object.keys(LEVEL_LABELS) as QualificationLevel[];
  const scales = Object.keys(SCALE_LABELS) as GradeScale[];
  const kinds = Object.keys(TEST_LABELS) as TestKind[];
  return {
    version: 1,
    fullName: s(r.fullName, 120),
    targetLevel: pick(r.targetLevel, ["", "bachelors", "masters", "phd"] as const, ""),
    targetField: s(r.targetField, 160),
    qualifications: arr(r.qualifications, 15).map((q) => ({ id: s(q.id, 60) || uid("q"), level: pick(q.level, levels, "other"), title: s(q.title, 200), institution: s(q.institution, 200), awardingBody: s(q.awardingBody, 200), country: s(q.country, 80), start: s(q.start, 10), end: s(q.end, 10), status: pick(q.status, ["completed", "ongoing", "expected"] as const, "completed"), scale: pick(q.scale, scales, "other"), grade: s(q.grade, 60), scaleMax: s(q.scaleMax, 10), gradeNote: s(q.gradeNote, 200), backlogs: s(q.backlogs, 5), medium: s(q.medium, 80), subjects: arr(q.subjects, 30).map((x) => ({ id: s(x.id, 60) || uid("s"), name: s(x.name, 120), result: s(x.result, 20), outOf: s(x.outOf, 10) })) })),
    tests: arr(r.tests, 15).map((t) => ({ id: s(t.id, 60) || uid("t"), kind: pick(t.kind, kinds, "other"), name: s(t.name, 120), status: pick(t.status, ["taken", "booked", "planned"] as const, "taken"), date: s(t.date, 10), overall: s(t.overall, 20), parts: s(t.parts, 200), reference: s(t.reference, 60) })),
    experience: arr(r.experience, 20).map((e) => ({ id: s(e.id, 60) || uid("x"), kind: pick(e.kind, ["work", "internship", "research", "volunteering"] as const, "work"), role: s(e.role, 200), organisation: s(e.organisation, 200), start: s(e.start, 10), end: s(e.end, 10), summary: s(e.summary, 2000) })),
    achievements: arr(r.achievements, 30).map((a) => ({ id: s(a.id, 60) || uid("a"), title: s(a.title, 200), year: s(a.year, 10), detail: s(a.detail, 400) })),
    skills: arr(r.skills, 40).map((k) => ({ id: s(k.id, 60) || uid("k"), name: s(k.name, 120), level: s(k.level, 120) })),
    documents: Array.isArray(r.documents) ? (r.documents.filter((d) => typeof d === "string" && d in DOCUMENT_LABELS) as DocumentHeld[]) : [],
    shareWithTools: r.shareWithTools === true,
  };
}

/** What other Free Tools may read — only when the student switched sharing on. */
export function sharedProfile(p: AcademicProfile | null): AcademicProfile | null {
  return p && p.shareWithTools ? p : null;
}
