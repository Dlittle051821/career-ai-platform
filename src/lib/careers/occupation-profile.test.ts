import { describe, expect, it } from "vitest";
import { occupationJsonLd, parseOccupationProfile } from "./occupation-profile";

const good = {
  version: 1, summary: "Designs hulls.", description: "Designs hulls of ships.", altTitles: ["Ship structures engineer"], isco: { code: "2144", label: "Mechanical engineers" },
  escoCode: "2144.1", kind: "occupation", parent: null, regulated: "unregulated", activities: [{ label: "Assess structure", uri: "https://evil.example/skill" }],
  knowledge: [], optionalSkills: [], tasks: [{ text: "Prepare drawings." }], technology: [{ name: "AutoCAD", category: "CAD" }],
  education: { iscoSkillLevel: 4, summary: "Typical skill level 4", text: "Usually a degree." }, related: [{ key: "esco_x", slug: "x", title: "X", reason: "same ISCO-08 group" }],
  sources: [{ id: "esco", title: "ESCO", url: "https://esco.ec.europa.eu/x" }, { id: "evil", title: "bad", url: "javascript:alert(1)" }], missing: ["salary"], verified: "2026-12-26",
};

describe("NW-GCKB-V1 occupation profile parser", () => {
  it("accepts the published shape and drops anything unsafe", () => {
    const p = parseOccupationProfile(good)!;
    expect(p.sources).toHaveLength(1);
    expect(p.isco?.code).toBe("2144");
    expect(p.education?.iscoSkillLevel).toBe(4);
    expect(p.activities[0].uri).toBeUndefined(); // not an ESCO concept URI
  });
  it("rejects junk", () => {
    expect(parseOccupationProfile(null)).toBeNull();
    expect(parseOccupationProfile({ ...good, version: 2 })).toBeNull();
    expect(parseOccupationProfile({ ...good, description: "" })).toBeNull();
    expect(parseOccupationProfile({ ...good, isco: { code: "<b>" } })!.isco).toBeNull();
  });
  it("structured data uses only sourced fields", () => {
    const ld = occupationJsonLd(parseOccupationProfile(good)!, "Hull structural engineer", "/careers/x");
    expect(ld).toMatchObject({ "@type": "Occupation", name: "Hull structural engineer", occupationalCategory: { codeValue: "2144", inCodeSet: "ISCO-08" } });
    expect(JSON.stringify(ld)).not.toMatch(/salary|baseSalary/i);
  });
});
