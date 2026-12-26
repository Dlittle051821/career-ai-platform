import { describe, expect, it } from "vitest";
import { emptyProfile, newTest } from "./academic";
import { DISCLAIMER, emptyEligibility, emptyEvidence, evidenceFromProfile, newRequirement, parseEligibility, precheckModel, runPrecheck, summarise, type EligibilityDraft, type Requirement } from "./eligibility";
import { modelText } from "./document/model";

const src = { sourceUrl: "https://www.tum.de/en/studies/degree-programs/detail/data-science-master-of-science-msc", verifiedOn: "2026-12-24" };
const draft = (reqs: Requirement[], ev = {}): EligibilityDraft => ({ ...emptyEligibility(), requirements: reqs, evidence: { ...emptyEvidence(), ...ev } });
const req = <T extends Requirement["type"]>(type: T, over: Partial<Extract<Requirement, { type: T }>>) => ({ ...newRequirement(type), ...src, ...over }) as Requirement;

describe("Eligibility Pre-Check — verdicts", () => {
  it("compares test scores, including section minimums", () => {
    const ielts = req("test", { test: "ielts_academic", minimum: "6.5", sectionMinimum: "6.0" });
    expect(runPrecheck(draft([ielts], { tests: [{ kind: "ielts_academic", overall: "7.0", lowestSection: "6.5", status: "taken" }] }))[0].verdict).toBe("meets");
    expect(runPrecheck(draft([ielts], { tests: [{ kind: "ielts_academic", overall: "7.0", lowestSection: "5.5", status: "taken" }] }))[0].verdict).toBe("not_met");
    expect(runPrecheck(draft([ielts], { tests: [{ kind: "ielts_academic", overall: "6.0", lowestSection: "", status: "taken" }] }))[0].verdict).toBe("not_met");
    const other = runPrecheck(draft([ielts], { tests: [{ kind: "toefl_ibt", overall: "100", lowestSection: "", status: "taken" }] }))[0];
    expect(other.verdict).toBe("manual");
    expect(other.missing[0]).toMatch(/accepts your test/);
    expect(runPrecheck(draft([ielts], { tests: [{ kind: "ielts_academic", overall: "", lowestSection: "", status: "booked" }] }))[0].verdict).toBe("unknown");
  });

  it("never converts grades between scales", () => {
    const german = req("grade", { scale: "german", minimum: "2.5" });
    const r = runPrecheck(draft([german], { gradeScale: "cgpa_10", grade: "8.4" }))[0];
    expect(r.verdict).toBe("manual");
    expect(r.reason).toMatch(/does not convert/);
    const same = req("grade", { scale: "cgpa_10", minimum: "7.5" });
    expect(runPrecheck(draft([same], { gradeScale: "cgpa_10", grade: "8.4" }))[0].verdict).toBe("meets");
    expect(runPrecheck(draft([same], { gradeScale: "cgpa_10", grade: "7.0" }))[0].verdict).toBe("not_met");
    expect(runPrecheck(draft([same], { gradeScale: "percentage", grade: "84" }))[0].verdict).toBe("manual");
    expect(runPrecheck(draft([same], {}))[0].verdict).toBe("unknown");
  });

  it("leaves subject relevance to the university unless the student confirms it", () => {
    const deg = req("degree", { level: "bachelors", field: "Computer Science" });
    expect(runPrecheck(draft([deg], { qualificationLevel: "bachelors", qualificationTitle: "B.Tech Mechanical" }))[0].verdict).toBe("manual");
    expect(runPrecheck(draft([deg], { qualificationLevel: "bachelors", fieldConfirmed: true }))[0].verdict).toBe("meets");
    expect(runPrecheck(draft([deg], { qualificationLevel: "class_12" }))[0].verdict).toBe("not_met");
    expect(runPrecheck(draft([req("other", { text: "Strong motivation" })]))[0].verdict).toBe("manual");
    expect(runPrecheck(draft([req("aps", {})], { hasAps: false }))[0].verdict).toBe("not_met");
  });

  it("flags requirements without a source and date as not verified", () => {
    const r = runPrecheck(draft([{ ...newRequirement("experience"), months: "12" } as Requirement], { experienceMonths: "18" }))[0];
    expect(r).toMatchObject({ verdict: "meets", unsourced: true });
  });
});

describe("Eligibility Pre-Check — subjects and documents", () => {
  it("compares subject prerequisites only on the same stated scale", () => {
    const maths = req("subject", { subject: "Mathematics", minimum: "60", outOf: "100" });
    expect(runPrecheck(draft([maths], { subjects: [{ name: "Mathematics", result: "78", outOf: "100" }] }))[0].verdict).toBe("meets");
    expect(runPrecheck(draft([maths], { subjects: [{ name: "Mathematics", result: "52", outOf: "100" }] }))[0].verdict).toBe("not_met");
    expect(runPrecheck(draft([maths], { subjects: [{ name: "Mathematics", result: "A1", outOf: "" }] }))[0].verdict).toBe("manual");
    expect(runPrecheck(draft([maths], { subjects: [{ name: "Physics", result: "90", outOf: "100" }, { name: "", result: "", outOf: "" }] }))[0].verdict).toBe("unknown");
    expect(runPrecheck(draft([req("subject", { subject: "Physics", minimum: "" })], { subjects: [{ name: "Physics", result: "90", outOf: "100" }] }))[0].verdict).toBe("meets");
  });

  it("checks mandatory documents against what the student holds, ignoring blank lines", () => {
    const lor = req("document", { document: "Letter of recommendation" });
    expect(runPrecheck(draft([lor], { documents: ["Passport", "Letter of recommendation (2)"] }))[0].verdict).toBe("meets");
    expect(runPrecheck(draft([lor], { documents: ["", " "] }))[0].verdict).toBe("unknown");
  });
});

describe("Eligibility Pre-Check — output", () => {
  it("lists every required field per result and contains no probabilities", () => {
    const d = draft([req("test", { test: "ielts_academic", minimum: "6.5" }), req("grade", { scale: "german", minimum: "2.5" })], { tests: [{ kind: "ielts_academic", overall: "7", lowestSection: "", status: "taken" }], gradeScale: "cgpa_10", grade: "8.4" });
    const results = runPrecheck(d);
    for (const r of results) for (const k of ["requirement", "evidence", "verdict", "nextAction"] as const) expect(r[k]).toBeTruthy();
    expect(summarise(results)).toEqual({ meets: 1, not_met: 0, unknown: 0, manual: 1 });
    const text = modelText(precheckModel(d, results, "24 December 2026"));
    expect(text).toContain(DISCLAIMER);
    expect(text).not.toMatch(/\d+\s?%|chance of|likely to be admitted|probability/i);
  });

  it("reads evidence from a shared Academic Profile", () => {
    const p = emptyProfile();
    p.qualifications[2] = { ...p.qualifications[2], title: "B.Tech", grade: "8.4", backlogs: "0" };
    p.tests = [{ ...newTest(), overall: "7.5" }];
    p.experience = [{ id: "x", kind: "work", role: "Engineer", organisation: "Acme", start: "2024-01", end: "2025-07", summary: "" }];
    p.documents = ["aps_certificate"];
    p.qualifications[1] = { ...p.qualifications[1], subjects: [{ id: "s1", name: "Mathematics", result: "91", outOf: "100" }] };
    const e = evidenceFromProfile(p);
    expect(e.subjects).toEqual([{ name: "Mathematics", result: "91", outOf: "100" }]);
    expect(e.documents).toContain("APS certificate (Germany)");
    expect(e).toMatchObject({ qualificationLevel: "bachelors", grade: "8.4", gradeScale: "cgpa_10", experienceMonths: "18", hasAps: true });
    expect(e.tests[0]).toMatchObject({ kind: "ielts_academic", overall: "7.5" });
  });

  it("restores drafts safely", () => {
    const d = draft([req("grade", { scale: "cgpa_10", minimum: "7" })]);
    expect(parseEligibility(JSON.parse(JSON.stringify(d)))?.requirements[0]).toMatchObject({ type: "grade", minimum: "7" });
    expect(parseEligibility({ version: 1, requirements: [{ type: "hack" }] })?.requirements).toEqual([]);
  });
});

describe("NW-FT03 — converted German grade from the Grade Converter", () => {
  it("is used only for German-scale requirements, keeps the original, and stays a manual verdict", async () => {
    const { runPrecheck, newRequirement, emptyEvidence } = await import("./eligibility");
    const req = { ...newRequirement("grade"), scale: "german", minimum: "2.5" } as Parameters<typeof runPrecheck>[0]["requirements"][number];
    const evidence = { ...emptyEvidence(), gradeScale: "cgpa_10" as const, grade: "7.88", convertedGerman: { value: "2.0", original: "7.88 / 10 (CGPA)", method: "Modified Bavarian formula (KMK)", version: "kmk-1991-2013.1" } };
    const [r] = runPrecheck({ version: 1, university: "", programme: "", programmeUrl: "", requirements: [req], evidence });
    expect(r.verdict).toBe("manual");
    expect(r.reason).toMatch(/2\.0 is at or better than the minimum 2\.5/);
    expect(r.reason).toMatch(/7\.88 \/ 10/);
    expect(r.evidence).toMatch(/^7\.88/);
    const other = { ...newRequirement("grade"), scale: "percentage", minimum: "60" } as typeof req;
    expect(runPrecheck({ version: 1, university: "", programme: "", programmeUrl: "", requirements: [other], evidence })[0].reason).toMatch(/different scales/);
  });
});
