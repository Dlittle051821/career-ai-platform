import { describe, expect, it } from "vitest";
import { PDFDocument } from "pdf-lib";
import { academicModel, completeness, emptyProfile, fromNextwiseEducation, gradeText, newQualification, newTest, overallPercent, parseAcademicProfile, sharedProfile, validateProfile, validateQualification, validateTest } from "./academic";
import { modelText } from "./document/model";
import { buildPdf } from "./document/pdf";

describe("Academic Profile — grades stay on their original scale", () => {
  it("prints the grade exactly as entered, with its scale and no conversion", () => {
    expect(gradeText({ scale: "cgpa_10", grade: "8.42", scaleMax: "" })).toBe("8.42 / 10 CGPA");
    expect(gradeText({ scale: "percentage", grade: "91.6", scaleMax: "" })).toBe("91.6%");
    expect(gradeText({ scale: "cgpa_other", grade: "5.6", scaleMax: "7" })).toBe("5.6 / 7");
    expect(gradeText({ scale: "class_or_letter", grade: "First Class with Distinction", scaleMax: "" })).toBe("First Class with Distinction");
    const p = emptyProfile();
    p.qualifications[2] = { ...p.qualifications[2], title: "B.Tech Computer Science", institution: "VIT Vellore", grade: "8.42", end: "2025" };
    const text = modelText(academicModel(p, "24 December 2026"));
    expect(text).toContain("8.42 / 10 CGPA");
    for (const forbidden of ["German grade", "ECTS grade", "Bavarian", "equivalent", "converted to"]) expect(text).not.toContain(forbidden);
    expect(text).toContain("has not converted any grade");
  });

  it("rejects grades outside the stated scale but never adjusts them", () => {
    const q = { ...newQualification("bachelors"), grade: "10.4" };
    expect(validateQualification(q).map((i) => i.message)[0]).toMatch(/between 0 and 10/);
    expect(validateQualification({ ...q, scale: "percentage", grade: "101" })[0].message).toMatch(/100/);
    expect(validateQualification({ ...q, scale: "cgpa_other", grade: "5", scaleMax: "" })[0].field).toMatch(/scaleMax/);
    expect(validateQualification({ ...q, scale: "class_or_letter", grade: "Distinction" })).toEqual([]);
    expect(validateQualification({ ...q, grade: "8.4", start: "2025", end: "2021" })[0].message).toMatch(/before the start/);
    expect(q.grade).toBe("10.4");
  });

  it("checks test scores against each test's published range", () => {
    expect(validateTest({ ...newTest(), kind: "ielts_academic", overall: "7.5" })).toEqual([]);
    expect(validateTest({ ...newTest(), kind: "ielts_academic", overall: "7.3" })[0].message).toMatch(/steps of 0.5/);
    expect(validateTest({ ...newTest(), kind: "toefl_ibt", overall: "130" })[0].message).toMatch(/0 to 120/);
    expect(validateTest({ ...newTest(), kind: "pte_academic", overall: "9" })[0].message).toMatch(/10 to 90/);
    expect(validateTest({ ...newTest(), kind: "other", overall: "B2" })).toEqual([]);
  });
});

describe("Academic Profile — completeness and export", () => {
  it("reports what is missing section by section", () => {
    const p = emptyProfile();
    const c = completeness(p);
    expect(c.map((s) => s.key)).toEqual(["about", "qualifications", "tests", "documents"]);
    expect(overallPercent(c)).toBeLessThan(20);
    expect(c.find((s) => s.key === "tests")!.missing[0]).toMatch(/English test/);
    p.fullName = "Ananya Rao";
    p.targetLevel = "masters";
    p.targetField = "Data Science";
    p.qualifications = p.qualifications.map((q) => ({ ...q, title: q.level === "bachelors" ? "B.Tech" : "", institution: "School", grade: q.scale === "percentage" ? "85" : "8.5", end: "2020" }));
    p.tests = [{ ...newTest(), overall: "7.5" }];
    p.documents = ["transcripts", "passport", "cv", "sop"];
    expect(overallPercent(completeness(p))).toBe(100);
    expect(validateProfile(p)).toEqual([]);
  });

  it("exports a branded PDF with the student's figures", async () => {
    const p = emptyProfile();
    p.fullName = "Ananya Rao";
    p.tests = [{ ...newTest(), overall: "7.5", date: "2026-03-14", parts: "L 8.0, R 7.5, W 7.0, S 7.0" }];
    const model = academicModel(p, "24 December 2026");
    expect(model.branding).toBe("nextwise");
    const { bytes } = await buildPdf(model);
    const doc = await PDFDocument.load(bytes);
    expect(doc.getTitle()).toBe("Academic profile — Ananya Rao");
    expect(modelText(model)).toContain("L 8.0, R 7.5, W 7.0, S 7.0");
  });
});

describe("Academic Profile — reuse and import", () => {
  it("shares with other tools only after the student switches sharing on", () => {
    const p = emptyProfile();
    expect(p.shareWithTools).toBe(false);
    expect(sharedProfile(p)).toBeNull();
    expect(sharedProfile({ ...p, shareWithTools: true })?.version).toBe(1);
    expect(parseAcademicProfile({ ...p, shareWithTools: "yes" })?.shareWithTools).toBe(false);
  });

  it("maps Nextwise education records without changing the score or scale", () => {
    const [q] = fromNextwiseEducation([{ educationLevel: "bachelors", institutionName: "COEP", boardOrUniversity: "SPPU", fieldOfStudy: "Mechanical Engineering", specialization: null, startYear: 2021, endYear: 2025, status: "completed", scoreType: "cgpa_10", scoreValue: 8.4, backlogs: 0 }]);
    expect(q).toMatchObject({ level: "bachelors", title: "Mechanical Engineering", institution: "COEP", awardingBody: "SPPU", scale: "cgpa_10", grade: "8.4", backlogs: "0", start: "2021", end: "2025" });
  });

  it("rejects malformed drafts", () => {
    expect(parseAcademicProfile(null)).toBeNull();
    expect(parseAcademicProfile({ version: 2, qualifications: [] })).toBeNull();
    const ok = parseAcademicProfile({ ...emptyProfile(), documents: ["passport", "<script>"] })!;
    expect(ok.documents).toEqual(["passport"]);
  });
});

describe("Academic Profile — subjects and technical skills", () => {
  it("exports subject results exactly as printed and the student's skills", () => {
    const p = emptyProfile();
    p.qualifications[1] = { ...p.qualifications[1], institution: "DPS", subjects: [{ id: "s1", name: "Mathematics", result: "91", outOf: "100" }, { id: "s2", name: "Physics", result: "A1", outOf: "" }] };
    p.skills = [{ id: "k1", name: "Python", level: "final-year project" }];
    const text = modelText(academicModel(p, "26 December 2026"));
    expect(text).toContain("91 / 100");
    expect(text).toContain("A1");
    expect(text).toContain("Python");
    const back = parseAcademicProfile(JSON.parse(JSON.stringify(p)))!;
    expect(back.qualifications[1].subjects).toHaveLength(2);
    expect(back.skills[0].name).toBe("Python");
  });
});
