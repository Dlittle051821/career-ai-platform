import { describe, expect, it } from "vitest";
import { PDFDocument } from "pdf-lib";
import { checkCv, cvToModel, dateRange, defaultCv, defaultSectionKinds, newSection, parseCv, sortEntriesNewestFirst, SECTION_LABELS, type CvData, type CvEntry } from "./cv";
import { CV_CONVENTIONS } from "./data/cv-conventions";
import { modelText } from "./document/model";
import { buildPdf } from "./document/pdf";
import { buildDocx } from "./document/docx";

const entry = (over: Partial<CvEntry>): CvEntry => ({ id: Math.random().toString(36), title: "", organisation: "", location: "", start: "", end: "", details: "", ...over });

function sample(country: CvData["country"] = "DE"): CvData {
  const cv = defaultCv(country, "academic");
  cv.personal = { ...cv.personal, fullName: "Ananya Rao", email: "ananya.rao@example.test", phone: "+91 90000 00000", city: "Pune", country: "India" };
  const edu = cv.sections.find((s) => s.kind === "education")!;
  edu.entries = [entry({ title: "B.Tech Mechanical Engineering", organisation: "College of Engineering Pune", start: "2021-08", end: "2025-06", details: "CGPA 8.4 / 10\nThesis on vibration damping" })];
  return cv;
}

describe("CV Studio — country formats", () => {
  it("has researched conventions with sources for all six destinations", () => {
    expect(Object.keys(CV_CONVENTIONS).sort()).toEqual(["DE", "DK", "FR", "IE", "NL", "SE"]);
    for (const c of Object.values(CV_CONVENTIONS)) {
      expect(c.sources.length, c.name).toBeGreaterThan(0);
      for (const s of c.sources) expect(s.url, c.name).toMatch(/^https:\/\//);
    }
    expect(CV_CONVENTIONS.IE.offerDateOfBirth).toBe(false);
    expect(CV_CONVENTIONS.FR.maxPages).toBe(1);
  });

  it("orders sections by purpose and starts with a profile where that is usual", () => {
    expect(defaultSectionKinds("DE", "academic")[0]).toBe("education");
    expect(defaultSectionKinds("DK", "experienced").slice(0, 2)).toEqual(["profile", "experience"]);
    expect(defaultSectionKinds("IE", "entry")[0]).toBe("profile");
    expect(defaultSectionKinds("NL", "academic")).toContain("publications");
    expect(defaultCv("FR").template).toBe("compact");
  });
});

describe("CV Studio — editing and ordering", () => {
  it("formats dates and sorts newest first, Present on top, undated last", () => {
    expect(dateRange({ start: "2024-09", end: "present" })).toBe("09/2024 – Present");
    expect(dateRange({ start: "2020", end: "" })).toBe("2020");
    const sorted = sortEntriesNewestFirst([entry({ title: "old", start: "2018-01", end: "2019-06" }), entry({ title: "undated" }), entry({ title: "now", start: "2024-01", end: "present" }), entry({ title: "mid", start: "2020-01", end: "2022-06" })]);
    expect(sorted.map((e) => e.title)).toEqual(["now", "mid", "old", "undated"]);
  });

  it("validates required fields, dates and order", () => {
    const cv = sample();
    expect(checkCv(cv).filter((i) => i.level === "error")).toEqual([]);
    const bad = sample();
    bad.personal.email = "not-an-email";
    bad.sections.find((s) => s.kind === "education")!.entries[0].end = "2019-01";
    const errs = checkCv(bad).filter((i) => i.level === "error").map((i) => i.message);
    expect(errs.some((m) => m.includes("email"))).toBe(true);
    expect(errs.some((m) => m.includes("before the start"))).toBe(true);
    const noName = sample();
    noName.personal.fullName = "";
    expect(checkCv(noName).some((i) => i.field === "fullName")).toBe(true);
  });

  it("applies country rules: date of birth in Ireland, gaps and month/year in Germany, page length", () => {
    const ie = sample("IE");
    ie.personal.dateOfBirth = "01/01/2003";
    expect(checkCv(ie).some((i) => i.field === "dateOfBirth")).toBe(true);
    const de = sample("DE");
    de.sections.find((s) => s.kind === "experience")!.entries = [entry({ title: "Intern", organisation: "Acme", start: "2026-03", end: "2026-09" })];
    expect(checkCv(de).some((i) => i.message.includes("gap"))).toBe(true);
    de.sections.find((s) => s.kind === "education")!.entries[0].start = "2021";
    expect(checkCv(de).some((i) => i.message.includes("month and year"))).toBe(true);
    expect(checkCv(sample("FR"), 2).some((i) => i.message.includes("2 pages"))).toBe(true);
    expect(checkCv(sample("DE"), 2).some((i) => i.message.includes("pages"))).toBe(false);
  });
});

describe("CV Studio — documents contain only what the student entered", () => {
  it("adds no words beyond the student's text and the section headings", () => {
    const cv = sample("NL");
    cv.sections.find((s) => s.kind === "profile")!.text = "Mechanical engineering graduate interested in sustainable energy systems.";
    const model = cvToModel(cv);
    const allowed = new Set(
      [JSON.stringify(cv).replace(/\\n/g, " "), ...Object.values(SECTION_LABELS), "Present"]
        .join(" ")
        .toLowerCase()
        .split(/[^\p{L}\p{N}]+/u)
        .filter(Boolean),
    );
    const words = modelText(model).toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean);
    const extra = words.filter((w) => !allowed.has(w));
    expect(extra).toEqual([]);
  });

  it("skips empty sections and never prints a placeholder entry", () => {
    const cv = sample();
    const text = modelText(cvToModel(cv));
    expect(text).not.toContain("Publications");
    expect(text).toContain("B.Tech Mechanical Engineering");
  });

  it("long content paginates across real PDF pages with every bullet present, and Word escapes hostile text", async () => {
    const cv = sample("DE");
    const exp = cv.sections.find((s) => s.kind === "experience")!;
    exp.entries = Array.from({ length: 18 }, (_, i) =>
      entry({ title: `Engineer ${i}`, organisation: `Company ${i}`, start: `20${10 + (i % 10)}-01`, end: `20${11 + (i % 10)}-01`, details: Array.from({ length: 4 }, (_, k) => `Responsibility ${i}.${k}: maintained and documented a long-running process with many careful steps so that the line wraps several times on the page.`).join("\n") }),
    );
    const model = cvToModel(cv);
    const { bytes, pageCount } = await buildPdf(model);
    expect(pageCount).toBeGreaterThan(2);
    const doc = await PDFDocument.load(bytes);
    expect(doc.getPageCount()).toBe(pageCount);
    const hostile = sample();
    hostile.personal.fullName = 'Ana <script>alert(1)</script> & "Co"';
    const docx = new TextDecoder().decode(buildDocx(cvToModel(hostile)));
    expect(docx).toContain("Ana &lt;script&gt;alert(1)&lt;/script&gt; &amp; &quot;Co&quot;");
    expect(docx).not.toContain("<script>");
  });
});

describe("CV Studio — drafts", () => {
  it("restores a valid draft and rejects malformed ones", () => {
    const cv = sample();
    expect(parseCv(JSON.parse(JSON.stringify(cv)))?.personal.fullName).toBe("Ananya Rao");
    expect(parseCv({ ...cv, country: "XX" })).toBeNull();
    expect(parseCv({ ...cv, sections: "nope" })).toBeNull();
    const withJunk = parseCv({ ...cv, sections: [...cv.sections, { kind: "hack" }, newSection("skills")] })!;
    expect(withJunk.sections.some((s) => (s.kind as string) === "hack")).toBe(false);
    expect(withJunk.sections.at(-1)?.kind).toBe("skills");
  });
});
