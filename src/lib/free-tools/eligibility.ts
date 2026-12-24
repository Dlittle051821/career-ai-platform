import { LEVEL_LABELS, SCALE_LABELS, TEST_LABELS, type AcademicProfile, type GradeScale, type QualificationLevel, type TestKind } from "./academic";
import type { Block, DocumentModel } from "./document/model";

/**
 * Eligibility Pre-Check — compares the student's own evidence with the
 * requirements the student copied from the programme's official page.
 *
 * Three outcomes only: Meets, Potential gap, Cannot determine. There are no
 * probabilities, scores or predictions, and no grade conversion: when a
 * requirement is on a different scale from the student's grade, the answer is
 * "Cannot determine". It is not an admission decision and not the paid
 * Nextwise Verified review.
 */

export const ELIGIBILITY_TOOL_ID = "university-eligibility-pre-check";

export type Verdict = "meets" | "gap" | "unknown";
export const VERDICT_LABELS: Record<Verdict, string> = { meets: "Meets", gap: "Potential gap", unknown: "Cannot determine" };

export type ReqGradeScale = Exclude<GradeScale, "class_or_letter" | "other"> | "german";
export const REQ_SCALE_LABELS: Record<ReqGradeScale, string> = {
  percentage: "Percentage (out of 100)",
  cgpa_10: "CGPA out of 10",
  cgpa_4: "GPA out of 4",
  cgpa_other: "Points out of another maximum",
  german: "German grade (1.0 best – 4.0 pass)",
};

export type Requirement =
  | { id: string; type: "degree"; level: QualificationLevel; field: string; sourceUrl: string; verifiedOn: string }
  | { id: string; type: "grade"; scale: ReqGradeScale; minimum: string; scaleMax: string; sourceUrl: string; verifiedOn: string }
  | { id: string; type: "test"; test: TestKind; minimum: string; sectionMinimum: string; sourceUrl: string; verifiedOn: string }
  | { id: string; type: "experience"; months: string; sourceUrl: string; verifiedOn: string }
  | { id: string; type: "backlogs"; maximum: string; sourceUrl: string; verifiedOn: string }
  | { id: string; type: "aps"; sourceUrl: string; verifiedOn: string }
  | { id: string; type: "other"; text: string; sourceUrl: string; verifiedOn: string };
export type RequirementType = Requirement["type"];

export const REQUIREMENT_LABELS: Record<RequirementType, string> = {
  degree: "Previous degree",
  grade: "Minimum grade",
  test: "Test score (language, GRE, GMAT…)",
  experience: "Work experience",
  backlogs: "Maximum backlogs",
  aps: "APS certificate (Germany)",
  other: "Other requirement",
};

/** The student's evidence. Filled by hand or copied from their Academic Profile with consent. */
export type Evidence = {
  qualificationLevel: QualificationLevel | "";
  qualificationTitle: string;
  gradeScale: GradeScale | "";
  grade: string;
  gradeScaleMax: string;
  backlogs: string;
  tests: { kind: TestKind; overall: string; lowestSection: string; status: "taken" | "booked" | "planned" }[];
  experienceMonths: string;
  hasAps: boolean | null;
  fieldConfirmed: boolean;
};

export type EligibilityDraft = { version: 1; university: string; programme: string; programmeUrl: string; requirements: Requirement[]; evidence: Evidence };

export const emptyEvidence = (): Evidence => ({ qualificationLevel: "", qualificationTitle: "", gradeScale: "", grade: "", gradeScaleMax: "", backlogs: "", tests: [], experienceMonths: "", hasAps: null, fieldConfirmed: false });
export const emptyEligibility = (): EligibilityDraft => ({ version: 1, university: "", programme: "", programmeUrl: "", requirements: [], evidence: emptyEvidence() });

let seq = 0;
export function newRequirement(type: RequirementType): Requirement {
  const id = `r${Date.now().toString(36)}${(seq += 1).toString(36)}`;
  const common = { id, sourceUrl: "", verifiedOn: "" };
  switch (type) {
    case "degree":
      return { ...common, type, level: "bachelors", field: "" };
    case "grade":
      return { ...common, type, scale: "cgpa_10", minimum: "", scaleMax: "" };
    case "test":
      return { ...common, type, test: "ielts_academic", minimum: "", sectionMinimum: "" };
    case "experience":
      return { ...common, type, months: "" };
    case "backlogs":
      return { ...common, type, maximum: "" };
    case "aps":
      return { ...common, type };
    default:
      return { ...common, type: "other", text: "" };
  }
}

const LEVEL_RANK: Record<QualificationLevel, number> = { class_10: 1, class_12: 2, diploma: 3, bachelors: 4, masters: 5, phd: 6, other: 0 };
const NUM = /^\d+(\.\d+)?$/;
const num = (v: string) => (NUM.test(v.trim()) ? Number(v.trim()) : null);

/** The highest qualification and English tests from an Academic Profile (only after the student shared it). */
export function evidenceFromProfile(p: AcademicProfile): Evidence {
  const best = [...p.qualifications].filter((q) => q.level !== "other").sort((a, b) => LEVEL_RANK[b.level] - LEVEL_RANK[a.level])[0];
  const months = p.experience.reduce((a, e) => {
    const s = /^(\d{4})-(\d{2})/.exec(e.start);
    const f = /^(\d{4})-(\d{2})/.exec(e.end);
    return s && f ? a + Math.max(0, (Number(f[1]) - Number(s[1])) * 12 + Number(f[2]) - Number(s[2])) : a;
  }, 0);
  return {
    qualificationLevel: best?.level ?? "",
    qualificationTitle: best?.title ?? "",
    gradeScale: best?.scale ?? "",
    grade: best?.grade ?? "",
    gradeScaleMax: best?.scaleMax ?? "",
    backlogs: best?.backlogs ?? "",
    tests: p.tests.map((t) => ({ kind: t.kind, overall: t.overall, lowestSection: "", status: t.status })),
    experienceMonths: months ? String(months) : "",
    hasAps: p.documents.includes("aps_certificate") ? true : null,
    fieldConfirmed: false,
  };
}

export type CheckResult = { requirementId: string; requirement: string; evidence: string; verdict: Verdict; reason: string; missing: string[]; nextAction: string; sourceUrl?: string; verifiedOn?: string; unsourced: boolean };

const isHttps = (u: string) => /^https:\/\/\S+\.\S+/i.test(u.trim());
const ISO = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;

function describe(r: Requirement): string {
  switch (r.type) {
    case "degree":
      return `${LEVEL_LABELS[r.level]}${r.field.trim() ? ` in ${r.field.trim()}` : ""}`;
    case "grade":
      return `Minimum grade ${r.minimum.trim() || "?"}${r.scale === "cgpa_other" ? ` / ${r.scaleMax.trim() || "?"}` : ""} (${REQ_SCALE_LABELS[r.scale]})`;
    case "test":
      return `${TEST_LABELS[r.test]}: overall ${r.minimum.trim() || "?"}${r.sectionMinimum.trim() ? `, no section below ${r.sectionMinimum.trim()}` : ""}`;
    case "experience":
      return `At least ${r.months.trim() || "?"} months of relevant work experience`;
    case "backlogs":
      return `No more than ${r.maximum.trim() || "?"} backlogs`;
    case "aps":
      return "APS certificate";
    default:
      return r.text.trim() || "Other requirement";
  }
}

function judge(r: Requirement, e: Evidence): Omit<CheckResult, "requirementId" | "requirement" | "sourceUrl" | "verifiedOn" | "unsourced"> {
  switch (r.type) {
    case "degree": {
      if (!e.qualificationLevel) return { evidence: "Not given", verdict: "unknown", reason: "Your qualification is missing.", missing: ["Your highest qualification"], nextAction: "Add your highest qualification." };
      const have = `${LEVEL_LABELS[e.qualificationLevel]}${e.qualificationTitle.trim() ? ` — ${e.qualificationTitle.trim()}` : ""}`;
      if (LEVEL_RANK[e.qualificationLevel] < LEVEL_RANK[r.level]) return { evidence: have, verdict: "gap", reason: "Your highest qualification is below the level asked for.", missing: [], nextAction: "Check whether the programme accepts your qualification, or whether it will be complete before enrolment." };
      if (!r.field.trim()) return { evidence: have, verdict: "meets", reason: "The level matches.", missing: [], nextAction: "No action for this requirement." };
      if (e.fieldConfirmed) return { evidence: `${have} (you confirmed it is in ${r.field.trim()})`, verdict: "meets", reason: "The level matches, and you judged the subject matches.", missing: [], nextAction: "The university decides whether your subject is close enough — check its list of accepted degrees if it has one." };
      return { evidence: have, verdict: "unknown", reason: "Whether your subject counts as the field required is the university's judgement.", missing: ["Whether your degree subject matches the required field"], nextAction: "Compare your degree with the programme's accepted degrees, or ask the admissions office." };
    }
    case "grade": {
      const min = num(r.minimum);
      if (min === null) return { evidence: e.grade || "Not given", verdict: "unknown", reason: "The minimum grade is not filled in.", missing: ["The minimum grade from the programme page"], nextAction: "Copy the minimum grade from the programme page." };
      if (!e.grade.trim() || !e.gradeScale) return { evidence: "Not given", verdict: "unknown", reason: "Your grade is missing.", missing: ["Your grade and its scale"], nextAction: "Add your grade exactly as it is on your marksheet." };
      const g = num(e.grade);
      const have = `${e.grade.trim()} (${e.gradeScale === "cgpa_other" ? `out of ${e.gradeScaleMax || "?"}` : SCALE_LABELS[e.gradeScale]})`;
      const sameScale = r.scale === e.gradeScale && (r.scale !== "cgpa_other" || (r.scaleMax.trim() && r.scaleMax.trim() === e.gradeScaleMax.trim()));
      if (!sameScale || g === null) return { evidence: have, verdict: "unknown", reason: "The requirement and your grade use different scales. Nextwise does not convert grades — the university uses its own conversion.", missing: ["The university's conversion of your grade"], nextAction: "Look for the university's grade conversion rule or ask the admissions office how it assesses your grade." };
      return g >= min ? { evidence: have, verdict: "meets", reason: "Your grade is at or above the minimum on the same scale.", missing: [], nextAction: "No action for this requirement." } : { evidence: have, verdict: "gap", reason: "Your grade is below the minimum on the same scale.", missing: [], nextAction: "Check whether the programme considers other factors, or look at programmes with a lower minimum." };
    }
    case "test": {
      const min = num(r.minimum);
      const t = e.tests.find((x) => x.kind === r.test);
      if (min === null) return { evidence: t?.overall || "Not given", verdict: "unknown", reason: "The minimum score is not filled in.", missing: ["The minimum score from the programme page"], nextAction: "Copy the minimum score from the programme page." };
      if (!t) {
        const other = e.tests.filter((x) => x.status === "taken" && x.overall.trim());
        return other.length
          ? { evidence: other.map((x) => `${TEST_LABELS[x.kind]} ${x.overall}`).join(", "), verdict: "unknown", reason: `You have a different test. Whether it is accepted, and at what score, is set by the programme.`, missing: [`Whether the programme accepts your test instead of ${TEST_LABELS[r.test]}`], nextAction: "Check the list of accepted tests on the programme page." }
          : { evidence: "No result", verdict: "unknown", reason: "No score yet.", missing: [`Your ${TEST_LABELS[r.test]} score`], nextAction: `Book ${TEST_LABELS[r.test]} (or an accepted alternative) in time for the deadline.` };
      }
      const overall = num(t.overall);
      if (t.status !== "taken" || overall === null) return { evidence: `${TEST_LABELS[r.test]} — ${t.status}`, verdict: "unknown", reason: "No score yet.", missing: ["Your score"], nextAction: "Come back once you have your score." };
      const have = `${TEST_LABELS[r.test]} overall ${t.overall}${t.lowestSection.trim() ? `, lowest section ${t.lowestSection.trim()}` : ""}`;
      if (overall < min) return { evidence: have, verdict: "gap", reason: "Your overall score is below the minimum.", missing: [], nextAction: "Consider retaking the test before the deadline." };
      const secMin = num(r.sectionMinimum);
      if (secMin !== null) {
        const low = num(t.lowestSection);
        if (low === null) return { evidence: have, verdict: "unknown", reason: "The programme also sets a minimum for each section.", missing: ["Your lowest section score"], nextAction: "Add your lowest section score." };
        if (low < secMin) return { evidence: have, verdict: "gap", reason: "One section is below the section minimum.", missing: [], nextAction: "Consider retaking the test before the deadline." };
      }
      return { evidence: have, verdict: "meets", reason: "Your score meets the minimum.", missing: [], nextAction: "Check the test result will still be valid on the application date." };
    }
    case "experience": {
      const need = num(r.months);
      const have = num(e.experienceMonths);
      if (need === null) return { evidence: e.experienceMonths || "Not given", verdict: "unknown", reason: "The number of months is not filled in.", missing: ["Months required"], nextAction: "Copy the requirement from the programme page." };
      if (have === null) return { evidence: "Not given", verdict: "unknown", reason: "Your experience is missing.", missing: ["Months of relevant experience"], nextAction: "Add your months of relevant work experience." };
      return have >= need ? { evidence: `${have} months`, verdict: "meets", reason: "You have at least the months required.", missing: [], nextAction: "Make sure the programme counts your experience as relevant." } : { evidence: `${have} months`, verdict: "gap", reason: "You have fewer months than required.", missing: [], nextAction: "Check when the months are counted to (often the start of the programme)." };
    }
    case "backlogs": {
      const max = num(r.maximum);
      const have = num(e.backlogs);
      if (max === null) return { evidence: e.backlogs || "Not given", verdict: "unknown", reason: "The maximum is not filled in.", missing: ["Maximum backlogs"], nextAction: "Copy the requirement from the programme page." };
      if (have === null) return { evidence: "Not given", verdict: "unknown", reason: "Your backlogs are missing.", missing: ["Number of backlogs"], nextAction: "Add your number of backlogs (0 if none)." };
      return have <= max ? { evidence: String(have), verdict: "meets", reason: "Within the maximum.", missing: [], nextAction: "No action for this requirement." } : { evidence: String(have), verdict: "gap", reason: "Above the maximum.", missing: [], nextAction: "Ask the admissions office whether cleared backlogs count." };
    }
    case "aps":
      return e.hasAps === true ? { evidence: "You have the APS certificate", verdict: "meets", reason: "You hold it.", missing: [], nextAction: "Keep the original for your application and visa." } : e.hasAps === false ? { evidence: "Not yet", verdict: "gap", reason: "You do not have it yet.", missing: [], nextAction: "Apply to APS India now — it can take several weeks." } : { evidence: "Not given", verdict: "unknown", reason: "Not stated.", missing: ["Whether you have the APS certificate"], nextAction: "Say whether you have it." };
    default:
      return { evidence: "—", verdict: "unknown", reason: "This requirement needs the university's own judgement.", missing: [], nextAction: "Check the programme page or ask the admissions office." };
  }
}

export function runPrecheck(d: EligibilityDraft): CheckResult[] {
  return d.requirements.map((r) => {
    const sourced = isHttps(r.sourceUrl) && ISO.test(r.verifiedOn);
    return { requirementId: r.id, requirement: describe(r), ...judge(r, d.evidence), sourceUrl: isHttps(r.sourceUrl) ? r.sourceUrl.trim() : undefined, verifiedOn: ISO.test(r.verifiedOn) ? r.verifiedOn : undefined, unsourced: !sourced };
  });
}

export function summarise(results: CheckResult[]) {
  return { meets: results.filter((r) => r.verdict === "meets").length, gap: results.filter((r) => r.verdict === "gap").length, unknown: results.filter((r) => r.verdict === "unknown").length };
}

export const DISCLAIMER = "This pre-check compares the details you entered with the requirements you copied from the programme page. It is not an admission decision, it does not predict your chances, and it is not the Nextwise Verified review. The university decides.";

export function precheckModel(d: EligibilityDraft, results: CheckResult[], preparedOn: string): DocumentModel {
  const s = summarise(results);
  const blocks: Block[] = [
    { kind: "notice", title: "Not an admission decision.", text: DISCLAIMER },
    { kind: "paragraph", runs: [{ text: `${s.meets} meets · ${s.gap} potential ${s.gap === 1 ? "gap" : "gaps"} · ${s.unknown} cannot be determined`, bold: true }] },
  ];
  for (const r of results) {
    blocks.push({ kind: "heading", level: 2, text: `${VERDICT_LABELS[r.verdict]} — ${r.requirement}` });
    const rows: [string, string][] = [["Your evidence", r.evidence], ["Why", r.reason]];
    if (r.missing.length) rows.push(["Missing information", r.missing.join("; ")]);
    rows.push(["Next step", r.nextAction]);
    rows.push(["Source", r.sourceUrl ? `${r.sourceUrl}${r.verifiedOn ? ` (checked ${r.verifiedOn})` : ""}` : "Not given — not verified"]);
    blocks.push({ kind: "keyValue", rows });
  }
  return {
    title: "Eligibility pre-check",
    subtitleLines: [[d.programme.trim(), d.university.trim()].filter(Boolean).join(", "), d.programmeUrl.trim(), `Prepared ${preparedOn} with the Nextwise Eligibility Pre-Check from details entered by the student.`].filter(Boolean),
    branding: "nextwise",
    template: "classic",
    blocks,
  };
}

const str = (v: unknown, max = 300) => (typeof v === "string" ? v.slice(0, max) : "");
export function parseEligibility(raw: unknown): EligibilityDraft | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  if (r.version !== 1 || !Array.isArray(r.requirements)) return null;
  const types = Object.keys(REQUIREMENT_LABELS) as RequirementType[];
  const requirements: Requirement[] = [];
  for (const x of r.requirements.slice(0, 30)) {
    if (!x || typeof x !== "object") continue;
    const y = x as Record<string, unknown>;
    const type = types.find((t) => t === y.type);
    if (!type) continue;
    const base = newRequirement(type) as Record<string, unknown>;
    for (const k of Object.keys(base)) if (k !== "type" && typeof y[k] === "string") base[k] = str(y[k], 500);
    if (type === "degree" && !(String(base.level) in LEVEL_LABELS)) base.level = "bachelors";
    if (type === "grade" && !(String(base.scale) in REQ_SCALE_LABELS)) base.scale = "cgpa_10";
    if (type === "test" && !(String(base.test) in TEST_LABELS)) base.test = "other";
    requirements.push(base as Requirement);
  }
  const e = (r.evidence ?? {}) as Record<string, unknown>;
  const ev: Evidence = {
    ...emptyEvidence(),
    qualificationLevel: String(e.qualificationLevel) in LEVEL_LABELS ? (e.qualificationLevel as QualificationLevel) : "",
    qualificationTitle: str(e.qualificationTitle, 200),
    gradeScale: ["percentage", "cgpa_10", "cgpa_4", "cgpa_other", "class_or_letter", "other"].includes(String(e.gradeScale)) ? (e.gradeScale as GradeScale) : "",
    grade: str(e.grade, 20), gradeScaleMax: str(e.gradeScaleMax, 10), backlogs: str(e.backlogs, 5), experienceMonths: str(e.experienceMonths, 5),
    hasAps: e.hasAps === true ? true : e.hasAps === false ? false : null,
    fieldConfirmed: e.fieldConfirmed === true,
    tests: (Array.isArray(e.tests) ? e.tests : []).slice(0, 10).flatMap((t) => {
      const z = (t ?? {}) as Record<string, unknown>;
      return String(z.kind) in TEST_LABELS ? [{ kind: z.kind as TestKind, overall: str(z.overall, 10), lowestSection: str(z.lowestSection, 10), status: z.status === "booked" || z.status === "planned" ? z.status : "taken" }] : [];
    }),
  };
  return { version: 1, university: str(r.university, 200), programme: str(r.programme, 200), programmeUrl: str(r.programmeUrl, 500), requirements, evidence: ev };
}
