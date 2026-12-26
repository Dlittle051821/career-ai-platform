import { describe, expect, it } from "vitest";
import { buildChecklist, checklistModel, emptyChecklist, parseChecklist, progress, validateChecklist, type ChecklistInputs } from "./checklist";
import { COUNTRY_GUIDANCE } from "./data/application-guidance";
import { modelText } from "./document/model";
import { buildPdf } from "./document/pdf";

const base = (over: Partial<ChecklistInputs> = {}): ChecklistInputs => ({ ...emptyChecklist(), ...over });

describe("Application Checklist — official guidance", () => {
  it("every official item has an https source on an official or institutional domain", () => {
    const allowed = /^(https:\/\/)(www\.)?(aps-india\.de|uni-assist\.de|india\.diplo\.de|auswaertiges-amt\.de|studielink\.nl|studyinnl\.org|ind\.nl|iua\.ie|irishimmigration\.ie|ucd\.ie|dcu\.ie|inde\.campusfrance\.org|justice\.fr|universityadmissions\.se|migrationsverket\.se|optagelse\.dk|studyindenmark\.dk|nyidanmark\.dk)\//;
    for (const c of Object.values(COUNTRY_GUIDANCE)) for (const it of c.items) if (it.source) expect(it.source.url, it.id).toMatch(allowed);
    for (const c of Object.values(COUNTRY_GUIDANCE)) expect(c.items.filter((it) => it.source).length).toBeGreaterThanOrEqual(3);
  });

  it("personalises by nationality, qualification and degree", () => {
    const ids = (i: ChecklistInputs) => buildChecklist(i).map((r) => r.id);
    expect(ids(base({ country: "DE" }))).toContain("DE-aps");
    expect(ids(base({ country: "DE", indianQualification: false, category: "non_eu" }))).not.toContain("DE-aps");
    expect(ids(base({ country: "DE", category: "eu", indianQualification: false })).some((id) => ["DE-visa", "DE-funds"].includes(id))).toBe(false);
    expect(ids(base({ country: "DK", degree: "bachelors" }))).toContain("DK-optagelse");
    expect(ids(base({ country: "DK", degree: "masters" }))).not.toContain("DK-optagelse");
    expect(ids(base({ country: "SE" }))).toContain("SE-fee");
    expect(ids(base({ country: "FR" }))).toContain("FR-eef");
  });

  it("separates required from potentially required items", () => {
    const rows = buildChecklist(base({ country: "DE" }));
    expect(rows.find((r) => r.id === "DE-aps")?.requirement).toBe("required");
    expect(rows.find((r) => r.id === "DE-uniassist")?.requirement).toBe("potential");
    expect(rows.find((r) => r.id === "english")?.requirement).toBe("potential");
  });
});

describe("Application Checklist — dates and programme items", () => {
  it("suggests dates from the deadline and intake, labelled as suggestions", () => {
    const rows = buildChecklist(base({ country: "DE", deadline: "2027-03-15", deadlineSourceUrl: "https://example.edu/apply", deadlineVerifiedOn: "2026-12-24", intakeStart: "2027-10" }));
    const aps = rows.find((r) => r.id === "DE-aps")!;
    expect(aps).toMatchObject({ due: "2026-12-21", dueKind: "suggested" });
    expect(rows.find((r) => r.id === "DE-visa")).toMatchObject({ due: "2027-07-09", dueKind: "suggested" });
    expect(rows.find((r) => r.id === "deadline")).toMatchObject({ due: "2027-03-15", dueKind: "entered", unverified: false });
  });

  it("marks programme requirements without a source and verification date as not verified", () => {
    const rows = buildChecklist(base({ programmeItems: [{ id: "p1", stage: "prepare", text: "GRE score", requirement: "required", sourceUrl: "", verifiedOn: "", due: "" }, { id: "p2", stage: "prepare", text: "Portfolio", requirement: "potential", sourceUrl: "https://uni.example/msc", verifiedOn: "2026-12-20", due: "2027-01-31" }] }));
    expect(rows.find((r) => r.id === "p1")?.unverified).toBe(true);
    expect(rows.find((r) => r.id === "p2")).toMatchObject({ unverified: false, due: "2027-01-31", dueKind: "entered" });
    expect(validateChecklist(base({ deadline: "2027-03-15" })).map((i) => i.field)).toEqual(["deadlineSourceUrl", "deadlineVerifiedOn"]);
    expect(validateChecklist(base({ deadline: "2027-12-01", deadlineSourceUrl: "https://x.example", deadlineVerifiedOn: "2026-12-24", intakeStart: "2027-10" }))[0].message).toMatch(/after the intake/);
  });

  it("counts progress and exports every item with its source", async () => {
    const i = base({ country: "IE", done: ["passport", "IE-visa"] });
    const rows = buildChecklist(i);
    const p = progress(rows);
    expect(p.done).toBe(2);
    const model = checklistModel(i, rows, "24 December 2026");
    const text = modelText(model);
    for (const r of rows) expect(text).toContain(r.text);
    expect(text).toContain("irishimmigration.ie");
    const { pageCount } = await buildPdf(model);
    expect(pageCount).toBeGreaterThanOrEqual(1);
  });

  it("rejects malformed drafts", () => {
    expect(parseChecklist({ version: 1, country: "US", degree: "masters", category: "eu" })).toBeNull();
    expect(parseChecklist(JSON.parse(JSON.stringify(base({ country: "SE" }))))?.country).toBe("SE");
  });
});

describe("Application Checklist — the student's own dates", () => {
  it("replaces a suggested date with the student's date, and ignores invalid ones", () => {
    const i = { ...emptyChecklist(), country: "DE" as const, deadline: "2027-03-15", deadlineSourceUrl: "https://example.edu/a", deadlineVerifiedOn: "2026-12-24", dueOverrides: { "DE-aps": "2026-12-01", passport: "soon" } };
    const rows = buildChecklist(i);
    expect(rows.find((r) => r.id === "DE-aps")).toMatchObject({ due: "2026-12-01", dueKind: "entered" });
    expect(rows.find((r) => r.id === "passport")?.dueKind).toBe("suggested");
    expect(validateChecklist(i).map((x) => x.field)).toContain("passport.override");
    expect(parseChecklist(JSON.parse(JSON.stringify(i)))?.dueOverrides).toEqual({ "DE-aps": "2026-12-01" });
  });
});
