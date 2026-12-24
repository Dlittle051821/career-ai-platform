import { describe, expect, it } from "vitest";
import { createRateLimiter, deriveStatus, filterScholarships, isStale, parseFilters, SCHOLARSHIP_SEED, seedSql, type PublicScholarship } from "./scholarships";

const today = "2026-12-24";
const pub = (): PublicScholarship[] => SCHOLARSHIP_SEED.map((s, i) => ({ ...s, id: String(i) }));

describe("Scholarship Explorer — records", () => {
  it("every seed record has official https sources, a verification date and no invented amounts", () => {
    for (const s of SCHOLARSHIP_SEED) {
      expect(s.official_url).toMatch(/^https:\/\//);
      expect(s.source_url).toMatch(/^https:\/\//);
      expect(s.last_verified_at).toBe("2026-12-24");
      expect(s.funding_details.length).toBeGreaterThan(10);
      expect(s.status).toBe("published");
    }
    // Swedish Institute: India's eligibility could not be confirmed on the official page, so it says "check".
    expect(SCHOLARSHIP_SEED.find((s) => s.slug === "si-scholarship-global-professionals")?.open_to_indian_nationals).toBe("check");
    expect(new Set(SCHOLARSHIP_SEED.map((s) => s.slug)).size).toBe(SCHOLARSHIP_SEED.length);
  });

  it("produces a seed statement that escapes quotes and covers every record", () => {
    const sql = seedSql();
    expect(sql.match(/^\s+\('/gm)?.length).toBe(SCHOLARSHIP_SEED.length);
    expect(sql).toContain("institution''s own deadline");
    expect(sql).toContain("on conflict (slug) do nothing");
  });
});

describe("Scholarship Explorer — status", () => {
  it("never shows an expired record as open, and needs a closing date to say open", () => {
    expect(deriveStatus({ opens_on: null, closes_on: "2026-12-23" }, today)).toBe("closed");
    expect(deriveStatus({ opens_on: null, closes_on: "2026-12-24" }, today)).toBe("open");
    expect(deriveStatus({ opens_on: "2027-01-10", closes_on: "2027-02-01" }, today)).toBe("upcoming");
    expect(deriveStatus({ opens_on: null, closes_on: null }, today)).toBe("check");
    expect(deriveStatus({ opens_on: "2026-10-01", closes_on: null }, today)).toBe("check");
    const eiffel = pub().find((s) => s.slug === "france-excellence-eiffel")!;
    expect(deriveStatus(eiffel, "2027-01-07")).toBe("closed");
  });

  it("marks records not re-checked within 120 days as stale", () => {
    expect(isStale("2026-08-26", today)).toBe(false);
    expect(isStale("2026-08-25", today)).toBe(true);
  });
});

describe("Scholarship Explorer — search", () => {
  it("filters by country (EU-wide programmes included), degree, nationality, funding and status", () => {
    const rows = pub();
    const fr = filterScholarships(rows, { ...parseFilters({ country: "FR" }) }, today).map((r) => r.slug);
    expect(fr).toEqual(expect.arrayContaining(["france-excellence-eiffel", "charpak-masters", "erasmus-mundus-joint-masters"]));
    expect(fr).not.toContain("deutschlandstipendium");
    expect(filterScholarships(rows, parseFilters({ degree: "bachelor" }), today).every((r) => r.degree_levels.includes("bachelor"))).toBe(true);
    expect(filterScholarships(rows, parseFilters({ status: "open" }), today).map((r) => r.slug)).toEqual(["france-excellence-eiffel"]);
    expect(filterScholarships(rows, parseFilters({ status: "open" }), "2027-02-01")).toEqual([]);
    expect(filterScholarships(rows, parseFilters({ funding: "one_off" }), today).map((r) => r.slug)).toEqual(["nl-scholarship"]);
    expect(filterScholarships(rows, parseFilters({ q: "charpak" }), today)).toHaveLength(1);
  });

  it("sanitises query parameters", () => {
    expect(parseFilters({ country: "XX", degree: "postdoc", status: "maybe", q: "<script>alert(1)</script>" })).toMatchObject({ country: "", degree: "", status: "", q: "scriptalert1script" });
    expect(parseFilters({ country: ["de", "fr"], indian: "1" })).toMatchObject({ country: "DE", indian: true });
  });

  it("rate-limits searches per client", () => {
    const allow = createRateLimiter(3, 60_000);
    expect([allow("a", 0), allow("a", 1), allow("a", 2), allow("a", 3), allow("b", 3)]).toEqual([true, true, true, false, true]);
    expect(allow("a", 60_001)).toBe(true);
  });
});
