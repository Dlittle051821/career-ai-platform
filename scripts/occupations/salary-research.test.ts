import { describe, expect, it } from "vitest";
// @ts-expect-error plain ESM script without types
import { buildQueue, checkResults, parseCsv } from "./salary-research.mjs";

const queue = [{ career_key: "esco_a", slug: "a", title: "A", isco: "2512", origin: "imported" }];
const good = {
  career_key: "esco_a", country: "DE", status: "found", currency: "EUR", period: "month", statistic: "median",
  low: null, mid: 5327, high: null, reference_year: 2025, source_kind: "official_statistics",
  source_url: "https://example.org/entgeltatlas", source_publisher: "Bundesagentur für Arbeit", source_occupation: "Softwareentwickler/in",
};
const run = (rows: object[]) => checkResults(rows.map((r) => JSON.stringify(r)), queue, 2026);

describe("salary research handoff", () => {
  it("queues curated careers and only ready imported occupations", () => {
    const q = buildQueue(
      [{ occupationKey: "esco_a", slug: "a", title: "A", isco: "1", status: "ready" }, { occupationKey: "esco_b", slug: "b", title: "B", status: "review" }],
      [{ careerKey: "c1", slug: "c", title: "C" }],
    );
    expect(q.map((r: { career_key: string }) => r.career_key)).toEqual(["c1", "esco_a"]);
  });

  it("accepts a cited, consistent figure", () => {
    expect(run([good])).toMatchObject({ accepted: 1, rejected: 0, careersWithAFigure: 1 });
  });

  it("rejects figures without a source or with the wrong currency", () => {
    const r = run([{ ...good, source_url: "" }, { ...good, country: "GB", currency: "EUR" }]);
    expect(r.rejected).toBe(2);
    expect(r.rejections[0].errors.join()).toMatch(/source_url/);
    expect(r.rejections[1].errors.join()).toMatch(/GBP/);
  });

  it("rejects inconsistent, stale, invented-looking or unknown rows", () => {
    const r = run([
      { ...good, low: 6000, mid: 5000, high: 7000, statistic: "range" },
      { ...good, reference_year: 2015 },
      { ...good, low: 40000, mid: 50000, high: 60000, statistic: "range", period: "year" },
      { ...good, career_key: "esco_zzz" },
    ]);
    expect(r.rejected).toBe(4);
  });

  it("allows an honest not_found, but not one with numbers", () => {
    const nf = { career_key: "esco_a", country: "IN", status: "not_found", note: "No PLFS or NCS figure for this title" };
    expect(run([nf]).accepted).toBe(1);
    expect(run([{ ...nf, mid: 1 }]).rejected).toBe(1);
  });

  it("parses the queue CSV including quoted cells", () => {
    expect(parseCsv('a,b\n"x, y",2\n')).toEqual([{ a: "x, y", b: "2" }]);
  });
});
