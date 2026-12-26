import { describe, expect, it } from "vitest";
import { BAVARIAN, convertAll, convertFor, DESTINATIONS, EMPTY_GRADE_INPUTS, fromAcademicQualification, handoffFrom, normalise, parseGradeInputs, parseHandoff, parseQ, resultText, roundQ, truncQ, weightedMean, type GradeInputs } from "./grades";

/*
 * Expected values are hand-computed from the published formula
 *   X = 1 + 3 × (Nmax − Nd) / (Nmax − Nmin)   (KMK, Anlage)
 * and KMK §3(1): one decimal, not rounded.
 */

const g = (patch: Partial<GradeInputs>): GradeInputs => ({ ...EMPTY_GRADE_INPUTS, ...patch });
const de = (patch: Partial<GradeInputs>) => convertFor("DE", g(patch))[0];

describe("modified Bavarian formula (Germany)", () => {
  it("brief's acceptance test: max 10, min pass 4, achieved 7.88 → exactly 2.06; KMK one decimal → 2.0", () => {
    const r = de({ system: "cgpa_10", achieved: "7.88", lowestPass: "4" });
    expect(r.status).toBe("published_method");
    expect(r.exact).toBe("2.06");
    expect(r.value).toBe("2.0");
    expect(r.methodId).toBe(BAVARIAN.id);
    expect(r.methodVersion).toBe("kmk-1991-2013.1");
    expect(r.sources.map((s) => s.url)).toContain("https://www.kmk.org/fileadmin/Dateien/pdf/ZAB/Hochschulzugang_Beschluesse_der_KMK/GesNot05.pdf");
  });

  it("best achievable grade → 1.0; lowest passing grade → 4.0", () => {
    expect(de({ achieved: "10", lowestPass: "4" }).value).toBe("1.0");
    expect(de({ achieved: "4", lowestPass: "4" }).value).toBe("4.0");
  });

  it("midpoint → 2.5", () => {
    expect(de({ achieved: "7", lowestPass: "4" }).value).toBe("2.5");
  });

  it("truncation, not rounding: 8.1 / 10, pass 5 → 1 + 3 × 1.9/5 = 2.14 → 2.1; 6.7 → 2.98 → 2.9", () => {
    expect(de({ achieved: "8.1", lowestPass: "5" }).exact).toBe("2.14");
    expect(de({ achieved: "8.1", lowestPass: "5" }).value).toBe("2.1");
    const r = de({ achieved: "6.7", lowestPass: "5" });
    expect(r.exact).toBe("2.98");
    expect(r.value).toBe("2.9");
  });

  it("4-point GPA: 3.2 / 4.0, pass 2.0 → 1 + 3 × 0.8/2 = 2.2", () => {
    expect(de({ system: "gpa_4", achieved: "3.2", lowestPass: "2" }).value).toBe("2.2");
  });

  it("percentage: 72% with a 40% pass mark → 1 + 3 × 28/60 = 2.4", () => {
    expect(de({ system: "percentage", achieved: "72", lowestPass: "40" }).value).toBe("2.4");
  });

  it("non-default passing threshold changes the result: 72% with a 50% pass mark → 1 + 3 × 28/50 = 2.68 → 2.6", () => {
    const r = de({ system: "percentage", achieved: "72", lowestPass: "50" });
    expect(r.exact).toBe("2.68");
    expect(r.value).toBe("2.6");
  });

  it("raw marks: 612 / 800 with 280 to pass → 1 + 3 × 188/520 = 2.0846… → 2.0", () => {
    const r = de({ system: "marks", achieved: "612", maxMarks: "800", passMarks: "280" });
    expect(r.exact).toBe("2.08");
    expect(r.value).toBe("2.0");
    expect(r.original).toBe("612 / 800 marks");
  });

  it("descending scale (lower is better): best 1, pass 3, achieved 1.5 → 1 + 3 × (−0.5)/(−2) = 1.75 → 1.7", () => {
    const r = de({ system: "gpa_other", direction: "lower_better", best: "1", lowestPass: "3", achieved: "1.5" });
    expect(r.exact).toBe("1.75");
    expect(r.value).toBe("1.7");
  });

  it("letter grades use the institution's own scale (A=1 … D=5 as TUM describes)", () => {
    const letterScale = [
      { id: "1", letter: "A", value: "1" },
      { id: "2", letter: "B", value: "2" },
      { id: "3", letter: "C", value: "3" },
      { id: "4", letter: "D", value: "5" },
    ];
    const r = de({ system: "letter", direction: "lower_better", letterScale, letterAchieved: "B", best: "1", lowestPass: "5" });
    expect(r.value).toBe("1.7"); // 1 + 3 × 1/4 = 1.75
  });

  it("a failing grade is never converted into a passing German grade", () => {
    const r = de({ achieved: "3.9", lowestPass: "4" });
    expect(r.status).toBe("official_required");
    expect(r.value).toBeNull();
    expect(r.needed.join(" ")).toMatch(/not converted into a passing grade/);
  });

  it("a missing passing threshold is never assumed", () => {
    const r = de({ achieved: "7.88", lowestPass: "" });
    expect(r.status).toBe("insufficient");
    expect(r.needed.join(" ")).toMatch(/never assumed/);
  });

  it("invalid grades are rejected", () => {
    expect(de({ achieved: "11", lowestPass: "4" }).status).toBe("insufficient");
    expect(de({ achieved: "abc", lowestPass: "4" }).needed.join(" ")).toMatch(/must be a number/);
    expect(de({ achieved: "7", best: "4", lowestPass: "4" }).needed.join(" ")).toMatch(/cannot be the same/);
    expect(de({ achieved: "7", direction: "lower_better", best: "10", lowestPass: "4" }).needed.join(" ")).toMatch(/lower is better/);
  });

  it("a degree classification alone cannot be converted", () => {
    const r = de({ system: "classification", classification: "First Class with Distinction" });
    expect(r.status).toBe("insufficient");
    expect(r.needed[0]).toMatch(/not a number on a scale/);
  });
});

describe("credit weighting and SGPA", () => {
  it("credit-weighted subject grades: (9×4 + 7×2 + 8×3)/9 = 74/9 = 8.2222…", () => {
    const w = weightedMean([{ value: "9", credits: "4" }, { value: "7", credits: "2" }, { value: "8", credits: "3" }], "Subject");
    expect(w.ok).toBe(true);
    if (w.ok) expect(roundQ(w.mean, 4)).toBe("8.2222");
    const r = de({ basis: "subjects", subjects: [{ id: "a", name: "Maths", grade: "9", credits: "4" }, { id: "b", name: "Physics", grade: "7", credits: "2" }, { id: "c", name: "Lab", grade: "8", credits: "3" }], lowestPass: "4" });
    // 1 + 3 × (10 − 74/9)/6 = 1 + (16/9)/2 = 1.8888… → 1.8
    expect(r.value).toBe("1.8");
    expect(r.exact).toBe("1.89");
  });

  it("several SGPAs are combined by credits, not by a plain average", () => {
    const n = normalise(g({ system: "sgpa", lowestPass: "4", semesters: [{ id: "1", label: "S1", sgpa: "9", credits: "20" }, { id: "2", label: "S2", sgpa: "6", credits: "10" }] }));
    expect(n.ok).toBe(true);
    if (n.ok) expect(roundQ(n.grade.nd, 4)).toBe("8.0000"); // (180 + 60)/30, a plain mean would be 7.5
  });

  it("a single SGPA without credits is treated as one semester's result", () => {
    const n = normalise(g({ system: "sgpa", lowestPass: "4", semesters: [{ id: "1", label: "S1", sgpa: "8.5", credits: "" }] }));
    expect(n.ok).toBe(true);
    if (n.ok) expect(n.grade.steps.join(" ")).toMatch(/that semester's result only/);
  });

  it("missing credits are reported", () => {
    const r = de({ system: "sgpa", lowestPass: "4", semesters: [{ id: "1", label: "", sgpa: "8", credits: "20" }, { id: "2", label: "", sgpa: "7", credits: "" }] });
    expect(r.status).toBe("insufficient");
    expect(r.needed.join(" ")).toMatch(/credits/);
  });
});

describe("institutions with different rules (India)", () => {
  it("CBSE CGPA → indicative percentage 9.5 × CGPA, only for CBSE", () => {
    const cbse = convertFor("IN", g({ board: "cbse", level: "secondary", achieved: "8.6", lowestPass: "4" }));
    expect(cbse[0].value).toBe("81.70%");
    expect(cbse[0].status).toBe("published_method");
    const uni = convertFor("IN", g({ board: "other", level: "bachelor", achieved: "8.6", lowestPass: "5" }));
    expect(uni[0].status).toBe("official_required");
    expect(uni.some((c) => c.value?.includes("86"))).toBe(false); // never CGPA × 10 by default
  });

  it("a university's own published formula, entered by the student: (CGPA − 0.75) × 10 = 10 × CGPA − 7.5", () => {
    const r = convertFor("IN", g({ achieved: "8.6", lowestPass: "5", institution: "Example University", institutionFormula: { a: "10", b: "-7.5", sourceUrl: "https://example.edu/regulations" } }));
    const inst = r.find((c) => c.methodId === "custom")!;
    expect(inst.value).toBe("78.50");
    expect(inst.status).toBe("institution_specific");
    const noUrl = convertFor("IN", g({ achieved: "8.6", lowestPass: "5", institutionFormula: { a: "9.5", b: "0", sourceUrl: "" } }));
    expect(noUrl.find((c) => c.methodId === "custom")!.status).toBe("user_custom");
  });
});

describe("destinations without a national formula", () => {
  it("US, UK, Canada and others: official assessment required, never a generic 10→4 conversion", () => {
    for (const code of ["US", "GB", "CA", "AU", "NL", "FR", "SE", "DK", "IE", "NZ"]) {
      const r = convertFor(code, g({ achieved: "8", lowestPass: "4" }));
      expect(r).toHaveLength(1);
      expect(r[0].status).toBe("official_required");
      expect(r[0].value).toBeNull();
    }
  });

  it("unsupported pair in the extensible registry: no method is invented", () => {
    const r = convertFor("JP", g({ achieved: "8", lowestPass: "4" }));
    expect(r[0].status).toBe("official_required");
    expect(DESTINATIONS.find((d) => d.code === "JP")!.methods).toEqual([]);
  });

  it("an institution table entered by the student (UK example)", () => {
    const custom = [{ id: "c", destination: "GB", kind: "table" as const, a: "", b: "", table: [{ id: "1", from: "60", to: "2:1" }, { id: "2", from: "50", to: "2:2" }], targetScale: "UK degree class", institution: "Example UK University", sourceUrl: "https://example.ac.uk/india" }];
    const r = convertFor("GB", g({ system: "percentage", achieved: "63", lowestPass: "40", custom }));
    expect(r[0].value).toBe("2:1");
    expect(r[0].status).toBe("institution_specific");
    expect(convertFor("GB", g({ system: "percentage", achieved: "45", lowestPass: "40", custom }))[0].status).toBe("insufficient");
  });

  it("multi-destination comparison keeps the same original grade everywhere", () => {
    const list = convertAll(g({ achieved: "7.88", lowestPass: "4", destinations: ["DE", "US", "GB"] }));
    expect(list.map((c) => c.destination)).toEqual(["DE", "US", "GB"]);
    expect(new Set(list.map((c) => c.original)).size).toBe(1);
    expect(resultText(list)).toMatch(/Germany: 2\.0/);
  });
});

describe("rounding helpers, drafts and integrations", () => {
  it("exact rationals: truncation and half-up rounding", () => {
    const x = parseQ("2.0649")!;
    expect(truncQ(x, 1)).toBe("2.0");
    expect(roundQ(x, 2)).toBe("2.06");
    expect(roundQ(parseQ("2.065")!, 2)).toBe("2.07");
    expect(parseQ("7,88")).toEqual(parseQ("7.88"));
    expect(parseQ("-1")).toBeNull();
  });

  it("Academic Profile import keeps the original grade and never assumes a passing grade", () => {
    const i = fromAcademicQualification({ title: "B.Tech", institution: "VIT", country: "India", level: "bachelors", scale: "cgpa_10", grade: "8.12", scaleMax: "" }, EMPTY_GRADE_INPUTS);
    expect(i.achieved).toBe("8.12");
    expect(i.lowestPass).toBe("");
    expect(i.system).toBe("cgpa_10");
    expect(i.level).toBe("bachelor");
  });

  it("Eligibility hand-off carries the original grade and the method; junk is rejected", () => {
    const c = de({ achieved: "7.88", lowestPass: "4" });
    const h = handoffFrom(c, "26 December 2026")!;
    expect(h).toMatchObject({ scale: "german", value: "2.0", exact: "2.06", methodId: BAVARIAN.id });
    expect(h.original).toContain("7.88");
    expect(parseHandoff(JSON.parse(JSON.stringify(h)))).toEqual(h);
    expect(parseHandoff({ ...h, value: "0.5" })).toBeNull();
    expect(parseHandoff({ ...h, methodId: "made-up" })).toBeNull();
    expect(handoffFrom(convertFor("US", g({ achieved: "8", lowestPass: "4" }))[0], "x")).toBeNull();
  });

  it("drafts round-trip and junk is cleaned", () => {
    const i = g({ achieved: "7.88", lowestPass: "4", destinations: ["DE", "US"] });
    expect(parseGradeInputs(JSON.parse(JSON.stringify(i)))).toEqual(i);
    const junk = parseGradeInputs({ system: "evil", destinations: ["XX", "DE", "DE"], country: "ZZ" })!;
    expect(junk.system).toBe("cgpa_10");
    expect(junk.destinations).toEqual(["DE"]);
    expect(junk.country).toBe("IN");
  });

  it("every method declares its source, version, rounding and limitations", () => {
    for (const m of [BAVARIAN]) {
      expect(m.sources.length).toBeGreaterThan(0);
      for (const s of m.sources) expect(s.url).toMatch(/^https:\/\//);
      expect(m.version).toBeTruthy();
      expect(m.rounding).toBeTruthy();
      expect(m.limitations.length).toBeGreaterThan(0);
    }
  });
});
