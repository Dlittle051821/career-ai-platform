import { describe, expect, it } from "vitest";
import { changeKind, checkSop, emptySop, parseSop, sectionTargets, sopModel, templateFor, wordCount, type SopDraft } from "./sop";
import { modelText } from "./document/model";
import { buildDocx } from "./document/docx";
import { buildPdf } from "./document/pdf";

const filled = (over: Partial<SopDraft> = {}): SopDraft => {
  const d = { ...emptySop("sop"), programme: "MSc Data Science", institution: "TU Munich", applicantName: "Ananya Rao", ...over };
  d.sections = d.sections.map((s) => ({ ...s, text: `My work for the MSc Data Science at TU Munich, part ${s.key}. ` + "word ".repeat(80) }));
  return d;
};

describe("SOP Studio — structure and counts", () => {
  it("counts words, ignoring stray punctuation", () => {
    expect(wordCount("  Hello, world — this is   five words ")).toBe(6);
    expect(wordCount("")).toBe(0);
  });

  it("offers a guided structure per document type with shares summing to 1", () => {
    for (const k of ["sop", "motivation", "personal_statement"] as const) {
      const t = templateFor(k);
      expect(Math.round(t.reduce((a, x) => a + x.share, 0) * 100)).toBe(100);
      for (const s of t) expect(s.questions.length).toBeGreaterThan(0);
    }
    expect(templateFor("motivation").map((s) => s.key)).toContain("why_country");
    const targets = sectionTargets({ ...emptySop("sop"), targetWords: "1000" });
    expect(Object.values(targets).reduce((a, b) => a + b, 0)).toBeGreaterThanOrEqual(998);
  });

  it("keeps every word when switching document type", () => {
    const d = filled();
    const m = changeKind(d, "personal_statement");
    const words = (x: SopDraft) => x.sections.reduce((a, s) => a + wordCount(s.text), 0);
    expect(words(m)).toBe(words(d));
  });
});

describe("SOP Studio — checks", () => {
  it("flags going over the limit, placeholders and wrong names", () => {
    const d = filled({ targetWords: "300", limitSource: "programme" });
    d.sections[0].text += " I want to join [University].";
    d.sections[1].text = "I am applying to the University of Amsterdam. " + d.sections[1].text.replace(/TU Munich/g, "");
    const msgs = checkSop(d).map((c) => c.message);
    expect(msgs.some((m) => m.includes("over the 300-word limit"))).toBe(true);
    expect(msgs.some((m) => m.includes("placeholder"))).toBe(true);
    const wrong = filled({ institution: "Leiden University", limitSource: "programme", targetWords: "2000" });
    expect(checkSop(wrong).some((c) => c.message.includes('"Leiden University" does not appear'))).toBe(true);
  });

  it("passes a complete draft within the limit, with only tips", () => {
    const d = filled({ targetWords: "700", limitSource: "programme" });
    expect(checkSop(d).filter((c) => c.level !== "tip")).toEqual([]);
  });

  it("never adds content to the exported letter", async () => {
    const d = filled({ letterFormat: true, recipient: "Admissions Office\nTU Munich" });
    const model = sopModel(d, "24 December 2026");
    const text = modelText(model);
    for (const s of d.sections) expect(text).toContain(s.text.trim().slice(0, 40));
    const own = new Set((JSON.stringify(d) + " Re 24 December 2026 Statement of purpose").toLowerCase().split(/[^\p{L}\p{N}]+/u));
    expect(text.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter((w) => w && !own.has(w))).toEqual([]);
    const { pageCount } = await buildPdf(model);
    expect(pageCount).toBeGreaterThanOrEqual(1);
    expect(buildDocx(model).byteLength).toBeGreaterThan(1000);
  });

  it("restores drafts and rejects malformed ones", () => {
    expect(parseSop(JSON.parse(JSON.stringify(filled())))?.programme).toBe("MSc Data Science");
    expect(parseSop({ version: 1, kind: "essay", sections: [] })).toBeNull();
  });
});
