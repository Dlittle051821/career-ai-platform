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
    expect(runPrecheck(draft([ielts], { tests: [{ kind: "ielts_academic", overall: "7.0", lowestSection: "5.5", status: "taken" }] }))[0].verdict).toBe("gap");
    expect(runPrecheck(draft([ielts], { tests: [{ kind: "ielts_academic", overall: "6.0", lowestSection: "", status: "taken" }] }))[0].verdict).toBe("gap");
    const other = runPrecheck(draft([ielts], { tests: [{ kind: "toefl_ibt", overall: "100", lowestSection: "", status: "taken" }] }))[0];
    expect(other.verdict).toBe("unknown");
    expect(other.missing[0]).toMatch(/accepts your test/);
    expect(runPrecheck(draft([ielts], { tests: [{ kind: "ielts_academic", overall: "", lowestSection: "", status: "booked" }] }))[0].verdict).toBe("unknown");
  });

  it("never converts grades between scales", () => {
    const german = req("grade", { scale: "german", minimum: "2.5" });
    const r = runPrecheck(draft([german], { gradeScale: "cgpa_10", grade: "8.4" }))[0];
    expect(r.verdict).toBe("unknown");
    expect(r.reason).toMatch(/does not convert/);
    const same = req("grade", { scale: "cgpa_10", minimum: "7.5" });
    expect(runPrecheck(draft([same], { gradeScale: "cgpa_10", grade: "8.4" }))[0].verdict).toBe("meets");
    expect(runPrecheck(draft([same], { gradeScale: "cgpa_10", grade: "7.0" }))[0].verdict).toBe("gap");
    expect(runPrecheck(draft([same], { gradeScale: "percentage", grade: "84" }))[0].verdict).toBe("unknown");
  });

  it("leaves subject relevance to the university unless the student confirms it", () => {
    const deg = req("degree", { level: "bachelors", field: "Computer Science" });
    expect(runPrecheck(draft([deg], { qualificationLevel: "bachelors", qualificationTitle: "B.Tech Mechanical" }))[0].verdict).toBe("unknown");
    expect(runPrecheck(draft([deg], { qualificationLevel: "bachelors", fieldConfirmed: true }))[0].verdict).toBe("meets");
    expect(runPrecheck(draft([deg], { qualificationLevel: "class_12" }))[0].verdict).toBe("gap");
    expect(runPrecheck(draft([req("other", { text: "Strong motivation" })]))[0].verdict).toBe("unknown");
    expect(runPrecheck(draft([req("aps", {})], { hasAps: false }))[0].verdict).toBe("gap");
  });

  it("flags requirements without a source and date as not verified", () => {
    const r = runPrecheck(draft([{ ...newRequirement("experience"), months: "12" } as Requirement], { experienceMonths: "18" }))[0];
    expect(r).toMatchObject({ verdict: "meets", unsourced: true });
  });
});

describe("Eligibility Pre-Check — output", () => {
  it("lists every required field per result and contains no probabilities", () => {
    const d = draft([req("test", { test: "ielts_academic", minimum: "6.5" }), req("grade", { scale: "german", minimum: "2.5" })], { tests: [{ kind: "ielts_academic", overall: "7", lowestSection: "", status: "taken" }], gradeScale: "cgpa_10", grade: "8.4" });
    const results = runPrecheck(d);
    for (const r of results) for (const k of ["requirement", "evidence", "verdict", "nextAction"] as const) expect(r[k]).toBeTruthy();
    expect(summarise(results)).toEqual({ meets: 1, gap: 0, unknown: 1 });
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
    const e = evidenceFromProfile(p);
    expect(e).toMatchObject({ qualificationLevel: "bachelors", grade: "8.4", gradeScale: "cgpa_10", experienceMonths: "18", hasAps: true });
    expect(e.tests[0]).toMatchObject({ kind: "ielts_academic", overall: "7.5" });
  });

  it("restores drafts safely", () => {
    const d = draft([req("grade", { scale: "cgpa_10", minimum: "7" })]);
    expect(parseEligibility(JSON.parse(JSON.stringify(d)))?.requirements[0]).toMatchObject({ type: "grade", minimum: "7" });
    expect(parseEligibility({ version: 1, requirements: [{ type: "hack" }] })?.requirements).toEqual([]);
  });
});
