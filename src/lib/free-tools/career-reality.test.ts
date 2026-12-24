import { describe, expect, it } from "vitest";
import type { CareerDetail } from "@/types/career";
import { OFFICIAL_EARNINGS_SOURCES, parseSelection, realityModel, toRealityView } from "./career-reality";
import { modelText } from "./document/model";

const career = (over: Partial<CareerDetail> = {}): CareerDetail => ({
  id: "1", careerKey: "data_scientist", familyKey: "tech", familyName: "Technology", title: "Data Scientist", shortTitle: null, slug: "data-scientist",
  summary: "Turns data into decisions.", whatYouDo: "Builds models.", typicalEnvironment: "Offices and remote teams.", careerOutlookSummary: null, typicalEntryLevel: "Bachelor's degree",
  minimumEducationKey: null, scores: { internationalMobility: 4, remoteWork: 4, entrepreneurship: 3, salaryPotential: 5, jobSecurity: 4, creativity: 3, socialImpact: 3, leadershipOpportunity: 3, travel: 2, researchIntensity: 4, technicalDepth: 5 },
  isFeatured: false, dataQualityStatus: "approved", subjects: [{ subjectKey: "mathematics", importance: 5, minimumStrength: null }], interests: [], skills: [{ skillKey: "programming", importance: 5, recommendedLevel: "advanced" }],
  workPreferences: [], careerPriorities: [], educationRoutes: [{ educationLevel: "bachelors", fieldKey: "computer_science", specializationKey: null, relevance: "primary", notes: null }], industries: [], tags: [], aliases: [], ...over,
});

describe("Career Reality Check", () => {
  it("accepts only known slugs, at most three, without repeats", () => {
    const known = new Set(["a", "b", "c", "d"]);
    expect(parseSelection("a,b,a,x,c,d", known)).toEqual(["a", "b", "c"]);
    expect(parseSelection(["d", "<script>"], known)).toEqual(["d"]);
    expect(parseSelection(undefined, known)).toEqual([]);
  });

  it("never shows salary figures or the internal heuristic scores", () => {
    const v = toRealityView(career(), [], "2026-11-02T10:00:00Z");
    expect(v.updatedOn).toBe("2026-11-02");
    const text = modelText(realityModel([v, toRealityView(career({ slug: "nurse", title: "Nurse" }), [], null)], "24 December 2026"));
    expect(text).toContain("Data Scientist vs Nurse");
    expect(text).not.toMatch(/[€$£₹]\s?\d|\d[\d,.]*\s?(EUR|SEK|DKK|INR)|per (year|month)|salaryPotential|5\/5/);
    expect(text).toContain("No salary figures from Nextwise.");
    for (const s of OFFICIAL_EARNINGS_SOURCES) expect(text).toContain(s.url);
  });

  it("links earnings only to national statistics offices", () => {
    for (const s of OFFICIAL_EARNINGS_SOURCES) expect(s.url).toMatch(/^https:\/\/(www\.)?(destatis\.de|cbs\.nl|cso\.ie|insee\.fr|scb\.se|dst\.dk)\//);
  });
});
