import { DOCUMENT_LABELS, LEVEL_LABELS, SCALE_LABELS, TEST_LABELS, type AcademicProfile, type GradeScale, type QualificationLevel, type TestKind } from "./academic";
import type { Block, DocumentModel } from "./document/model";

/**
 * Eligibility Pre-Check — compares the student's own evidence with the
 * requirements the student copied from the programme's official page.
 *
 * Four outcomes only: Meets the documented requirement, Does not meet it,
 * Unknown (information missing) and Requires manual assessment (a judgement
 * only the university can make). There are no
 * probabilities, scores or predictions, and no grade conversion: when a
 * requirement is on a different scale from the student's grade, the answer is
 * "Cannot determine". It is not an admission decision and not the paid
 * Nextwise Verified review.
 */

export const ELIGIBILITY_TOOL_ID = "university-eligibility-pre-check";

export type Verdict = "meets" | "not_met" | "unknown" | "manual";
export const VERDICT_LABELS: Record<Verdict, string> = { meets: "Meets documented requirement", not_met: "Does not meet", unknown: "Unknown — information missing", manual: "Requires manual assessment" };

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
  | { id: string; type: "subject"; subject: string; minimum: string; outOf: string; sourceUrl: string; verifiedOn: string }
  | { id: string; type: "document"; document: string; sourceUrl: string; verifiedOn: string }
  | { id: string; type: "other"; text: string; sourceUrl: string; verifiedOn: string };
export type RequirementType = Requirement["type"];

export const REQUIREMENT_LABELS: Record<RequirementType, string> = {
  degree: "Previous degree",
  grade: "Minimum grade",
  test: "Test score (language, GRE, GMAT…)",
  experience: "Work experience",
  backlogs: "Maximum backlogs",
  aps: "APS certificate (Germany)",
  subject: "Subject prerequisite",
  document: "Mandatory document",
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
  /** Subject results, exactly as printed. */
  subjects: { name: string; result: string; outOf: string }[];
  /** Documents the student says they already hold (free text). */
  documents: string[];
  /**
   * NW-FT03: an optional reference estimate from the International Grade
   * Converter, used only for German-scale requirements. The original grade
   * above is never replaced; the estimate always travels with its method.
   */
  convertedGerman: { value: string; original: string; method: string; version: string } | null;
};

export type EligibilityDraft = { version: 1; university: string; programme: string; programmeUrl: string; requirements: Requirement[]; evidence: Evidence };

export const emptyEvidence = (): Evidence => ({ qualificationLevel: "", qualificationTitle: "", gradeScale: "", grade: "", gradeScaleMax: "", backlogs: "", tests: [], experienceMonths: "", hasAps: null, fieldConfirmed: false, subjects: [], documents: [], convertedGerman: null });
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
    case "subject":
      return { ...common, type, subject: "", minimum: "", outOf: "100" };
    case "document":
      return { ...common, type, document: "" };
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
    subjects: p.qualifications.flatMap((q) => q.subjects.filter((x) => x.name.trim()).map((x) => ({ name: x.name.trim(), result: x.result.trim(), outOf: x.outOf.trim() }))),
    documents: p.documents.map((d) => DOCUMENT_LABELS[d]),
    convertedGerman: null,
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
    case "subject":
      return `${r.subject.trim() || "Subject"}${r.minimum.trim() ? `: at least ${r.minimum.trim()}${r.outOf.trim() ? ` out of ${r.outOf.trim()}` : ""}` : " studied"}`;
    case "document":
      return r.document.trim() || "Mandatory document";
    default:
      return r.text.trim() || "Other requirement";
  }
}

function judge(r: Requirement, e: Evidence): Omit<CheckResult, "requirementId" | "requirement" | "sourceUrl" | "verifiedOn" | "unsourced"> {
  switch (r.type) {
    case "degree": {
      if (!e.qualificationLevel) return { evidence: "Not given", verdict: "unknown", reason: "Your qualification is missing.", missing: ["Your highest qualification"], nextAction: "Add your highest qualification." };
      const have = `${LEVEL_LABELS[e.qualificationLevel]}${e.qualificationTitle.trim() ? ` — ${e.qualificationTitle.trim()}` : ""}`;
      if (LEVEL_RANK[e.qualificationLevel] < LEVEL_RANK[r.level]) return { evidence: have, verdict: "not_met", reason: "Your highest qualification is below the level asked for.", missing: [], nextAction: "Check whether the programme accepts your qualification, or whether it will be complete before enrolment." };
      if (!r.field.trim()) return { evidence: have, verdict: "meets", reason: "The level matches.", missing: [], nextAction: "No action for this requirement." };
      if (e.fieldConfirmed) return { evidence: `${have} (you confirmed it is in ${r.field.trim()})`, verdict: "meets", reason: "The level matches, and you judged the subject matches.", missing: [], nextAction: "The university decides whether your subject is close enough — check its list of accepted degrees if it has one." };
      return { evidence: have, verdict: "manual", reason: "Whether your subject counts as the field required is the university's judgement.", missing: ["Whether your degree subject matches the required field"], nextAction: "Compare your degree with the programme's accepted degrees, or ask the admissions office." };
    }
    case "grade": {
      const min = num(r.minimum);
      if (min === null) return { evidence: e.grade || "Not given", verdict: "unknown", reason: "The minimum grade is not filled in.", missing: ["The minimum grade from the programme page"], nextAction: "Copy the minimum grade from the programme page." };
      if (!e.grade.trim() || !e.gradeScale) return { evidence: "Not given", verdict: "unknown", reason: "Your grade is missing.", missing: ["Your grade and its scale"], nextAction: "Add your grade exactly as it is on your marksheet." };
      const g = num(e.grade);
      const have = `${e.grade.trim()} (${e.gradeScale === "cgpa_other" ? `out of ${e.gradeScaleMax || "?"}` : SCALE_LABELS[e.gradeScale]})`;
      if (r.scale === "german" && e.convertedGerman) {
        const est = num(e.convertedGerman.value);
        if (est !== null) {
          // German grades: lower is better. A reference estimate is never a confirmed result, so the verdict stays manual.
          const side = est <= min ? "at or better than" : "worse than";
          return {
            evidence: `${have}; reference estimate ${e.convertedGerman.value} (German scale) by ${e.convertedGerman.method}`,
            verdict: "manual",
            reason: `Your reference estimate ${e.convertedGerman.value} is ${side} the minimum ${r.minimum.trim()}. It is an estimate from your original grade ${e.convertedGerman.original}; the university converts your grade officially.`,
            missing: ["The university's official conversion of your grade"],
            nextAction: est <= min ? "Check the programme's conversion rule (or uni-assist's assessment) to confirm." : "Check the programme's conversion rule; if your official grade is also below the minimum, look at programmes with a lower minimum.",
          };
        }
      }
      const sameScale = r.scale === e.gradeScale && (r.scale !== "cgpa_other" || (r.scaleMax.trim() && r.scaleMax.trim() === e.gradeScaleMax.trim()));
      if (!sameScale || g === null) return { evidence: have, verdict: "manual", reason: "The requirement and your grade use different scales. Nextwise does not convert grades — the university uses its own conversion.", missing: ["The university's conversion of your grade"], nextAction: "Look for the university's grade conversion rule or ask the admissions office how it assesses your grade." };
      return g >= min ? { evidence: have, verdict: "meets", reason: "Your grade is at or above the minimum on the same scale.", missing: [], nextAction: "No action for this requirement." } : { evidence: have, verdict: "not_met", reason: "Your grade is below the minimum on the same scale.", missing: [], nextAction: "Check whether the programme considers other factors, or look at programmes with a lower minimum." };
    }
    case "test": {
      const min = num(r.minimum);
      const t = e.tests.find((x) => x.kind === r.test);
      if (min === null) return { evidence: t?.overall || "Not given", verdict: "unknown", reason: "The minimum score is not filled in.", missing: ["The minimum score from the programme page"], nextAction: "Copy the minimum score from the programme page." };
      if (!t) {
        const other = e.tests.filter((x) => x.status === "taken" && x.overall.trim());
        return other.length
          ? { evidence: other.map((x) => `${TEST_LABELS[x.kind]} ${x.overall}`).join(", "), verdict: "manual", reason: `You have a different test. Whether it is accepted, and at what score, is set by the programme.`, missing: [`Whether the programme accepts your test instead of ${TEST_LABELS[r.test]}`], nextAction: "Check the list of accepted tests on the programme page." }
          : { evidence: "No result", verdict: "unknown", reason: "No score yet.", missing: [`Your ${TEST_LABELS[r.test]} score`], nextAction: `Book ${TEST_LABELS[r.test]} (or an accepted alternative) in time for the deadline.` };
      }
      const overall = num(t.overall);
      if (t.status !== "taken" || overall === null) return { evidence: `${TEST_LABELS[r.test]} — ${t.status}`, verdict: "unknown", reason: "No score yet.", missing: ["Your score"], nextAction: "Come back once you have your score." };
      const have = `${TEST_LABELS[r.test]} overall ${t.overall}${t.lowestSection.trim() ? `, lowest section ${t.lowestSection.trim()}` : ""}`;
      if (overall < min) return { evidence: have, verdict: "not_met", reason: "Your overall score is below the minimum.", missing: [], nextAction: "Consider retaking the test before the deadline." };
      const secMin = num(r.sectionMinimum);
      if (secMin !== null) {
        const low = num(t.lowestSection);
        if (low === null) return { evidence: have, verdict: "unknown", reason: "The programme also sets a minimum for each section.", missing: ["Your lowest section score"], nextAction: "Add your lowest section score." };
        if (low < secMin) return { evidence: have, verdict: "not_met", reason: "One section is below the section minimum.", missing: [], nextAction: "Consider retaking the test before the deadline." };
      }
      return { evidence: have, verdict: "meets", reason: "Your score meets the minimum.", missing: [], nextAction: "Check the test result will still be valid on the application date." };
    }
    case "experience": {
      const need = num(r.months);
      const have = num(e.experienceMonths);
      if (need === null) return { evidence: e.experienceMonths || "Not given", verdict: "unknown", reason: "The number of months is not filled in.", missing: ["Months required"], nextAction: "Copy the requirement from the programme page." };
      if (have === null) return { evidence: "Not given", verdict: "unknown", reason: "Your experience is missing.", missing: ["Months of relevant experience"], nextAction: "Add your months of relevant work experience." };
      return have >= need ? { evidence: `${have} months`, verdict: "meets", reason: "You have at least the months required.", missing: [], nextAction: "Make sure the programme counts your experience as relevant." } : { evidence: `${have} months`, verdict: "not_met", reason: "You have fewer months than required.", missing: [], nextAction: "Check when the months are counted to (often the start of the programme)." };
    }
    case "backlogs": {
      const max = num(r.maximum);
      const have = num(e.backlogs);
      if (max === null) return { evidence: e.backlogs || "Not given", verdict: "unknown", reason: "The maximum is not filled in.", missing: ["Maximum backlogs"], nextAction: "Copy the requirement from the programme page." };
      if (have === null) return { evidence: "Not given", verdict: "unknown", reason: "Your backlogs are missing.", missing: ["Number of backlogs"], nextAction: "Add your number of backlogs (0 if none)." };
      return have <= max ? { evidence: String(have), verdict: "meets", reason: "Within the maximum.", missing: [], nextAction: "No action for this requirement." } : { evidence: String(have), verdict: "not_met", reason: "Above the maximum.", missing: [], nextAction: "Ask the admissions office whether cleared backlogs count." };
    }
    case "subject": {
      const want = r.subject.trim().toLowerCase();
      if (!want) return { evidence: "—", verdict: "unknown", reason: "The subject is not filled in.", missing: ["The subject named on the programme page"], nextAction: "Copy the subject requirement from the programme page." };
      const named = e.subjects.filter((x) => x.name.trim());
      const found = named.find((x) => x.name.trim().toLowerCase() === want) ?? named.find((x) => x.name.toLowerCase().includes(want) || want.includes(x.name.trim().toLowerCase()));
      if (!found) return { evidence: e.subjects.length ? "Not among your listed subjects" : "No subjects listed", verdict: "unknown", reason: "We could not find this subject in your details.", missing: [`Your result in ${r.subject.trim()}`], nextAction: "Add the subject and your result, or ask the university whether a related subject counts." };
      const have = `${found.name}: ${found.result}${found.outOf ? ` / ${found.outOf}` : ""}`;
      if (!r.minimum.trim()) return { evidence: have, verdict: "meets", reason: "You studied this subject.", missing: [], nextAction: "No action for this requirement." };
      const min = num(r.minimum);
      const got = num(found.result);
      if (min === null || got === null || !found.outOf || found.outOf !== r.outOf.trim()) return { evidence: have, verdict: "manual", reason: "Your result and the minimum are not on the same stated scale, so they cannot be compared without the university's own conversion.", missing: [], nextAction: "Ask the admissions office how it reads your subject result." };
      return got >= min ? { evidence: have, verdict: "meets", reason: "Your subject result is at or above the minimum on the same scale.", missing: [], nextAction: "No action for this requirement." } : { evidence: have, verdict: "not_met", reason: "Your subject result is below the minimum on the same scale.", missing: [], nextAction: "Check whether the programme accepts a bridging course or other evidence." };
    }
    case "document": {
      const want = r.document.trim().toLowerCase();
      if (!want) return { evidence: "—", verdict: "unknown", reason: "The document is not filled in.", missing: ["The document named on the programme page"], nextAction: "Copy the document from the programme page." };
      const held = e.documents.map((d) => d.trim()).filter(Boolean).find((d) => d.toLowerCase().includes(want) || want.includes(d.toLowerCase()));
      return held ? { evidence: `You have: ${held}`, verdict: "meets", reason: "You said you hold this document.", missing: [], nextAction: "Check it meets the programme's format rules (certified copy, translation, validity)." } : { evidence: "Not in your list", verdict: "unknown", reason: "You have not said you hold this document.", missing: [`Whether you have: ${r.document.trim()}`], nextAction: "Add it to the documents you hold, or start getting it now." };
    }
    case "aps":
      return e.hasAps === true ? { evidence: "You have the APS certificate", verdict: "meets", reason: "You hold it.", missing: [], nextAction: "Keep the original for your application and visa." } : e.hasAps === false ? { evidence: "Not yet", verdict: "not_met", reason: "You do not have it yet.", missing: [], nextAction: "Apply to APS India now — it can take several weeks." } : { evidence: "Not given", verdict: "unknown", reason: "Not stated.", missing: ["Whether you have the APS certificate"], nextAction: "Say whether you have it." };
    default:
      return { evidence: "—", verdict: "manual", reason: "This requirement needs the university's own judgement.", missing: [], nextAction: "Check the programme page or ask the admissions office." };
  }
}

export function runPrecheck(d: EligibilityDraft): CheckResult[] {
  return d.requirements.map((r) => {
    const sourced = isHttps(r.sourceUrl) && ISO.test(r.verifiedOn);
    return { requirementId: r.id, requirement: describe(r), ...judge(r, d.evidence), sourceUrl: isHttps(r.sourceUrl) ? r.sourceUrl.trim() : undefined, verifiedOn: ISO.test(r.verifiedOn) ? r.verifiedOn : undefined, unsourced: !sourced };
  });
}

export function summarise(results: CheckResult[]) {
  const n = (v: Verdict) => results.filter((r) => r.verdict === v).length;
  return { meets: n("meets"), not_met: n("not_met"), unknown: n("unknown"), manual: n("manual") };
}

export function summaryLine(s: ReturnType<typeof summarise>): string {
  return `${s.meets} meet · ${s.not_met} not met · ${s.unknown} unknown · ${s.manual} need manual assessment`;
}

export const DISCLAIMER = "This pre-check compares the details you entered with the requirements you copied from the programme page. It is not an admission decision, it does not predict your chances, and it is not the Nextwise Verified review. The university decides.";

export function precheckModel(d: EligibilityDraft, results: CheckResult[], preparedOn: string): DocumentModel {
  const s = summarise(results);
  const blocks: Block[] = [
    { kind: "notice", title: "Not an admission decision.", text: DISCLAIMER },
    { kind: "paragraph", runs: [{ text: summaryLine(s), bold: true }] },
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
    subjects: (Array.isArray(e.subjects) ? e.subjects : []).slice(0, 60).flatMap((x) => {
      const z = (x ?? {}) as Record<string, unknown>;
      return typeof z.name === "string" ? [{ name: str(z.name, 120), result: str(z.result, 20), outOf: str(z.outOf, 10) }] : [];
    }),
    documents: (Array.isArray(e.documents) ? e.documents : []).filter((d): d is string => typeof d === "string").slice(0, 40).map((d) => d.slice(0, 200)),
    convertedGerman: (() => {
      const z = (e.convertedGerman ?? null) as Record<string, unknown> | null;
      if (!z || typeof z.value !== "string" || !/^[1-4]\.\d$/.test(z.value)) return null;
      return { value: z.value, original: str(z.original, 200), method: str(z.method, 120), version: str(z.version, 40) };
    })(),
    tests: (Array.isArray(e.tests) ? e.tests : []).slice(0, 10).flatMap((t) => {
      const z = (t ?? {}) as Record<string, unknown>;
      return String(z.kind) in TEST_LABELS ? [{ kind: z.kind as TestKind, overall: str(z.overall, 10), lowestSection: str(z.lowestSection, 10), status: z.status === "booked" || z.status === "planned" ? z.status : "taken" }] : [];
    }),
  };
  return { version: 1, university: str(r.university, 200), programme: str(r.programme, 200), programmeUrl: str(r.programmeUrl, 500), requirements, evidence: ev };
}
