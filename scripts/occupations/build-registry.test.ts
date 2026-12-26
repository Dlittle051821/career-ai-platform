import { describe, expect, it } from "vitest";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

/*
 * NW-GCKB-V1 — the occupation pipeline on a small fixture (5 ESCO occupations,
 * one O*NET occupation, one crosswalk row, two curated careers). The full
 * production-scale run (2,938 ESCO occupations) is recorded in the release QA.
 */
const FIX = path.resolve(import.meta.dirname, "__fixtures__");
function build(): string {
  const out = mkdtempSync(path.join(tmpdir(), "gckb-"));
  execFileSync(process.execPath, [path.resolve(import.meta.dirname, "build-registry.mjs"), "--esco", path.join(FIX, "esco"), "--onet", path.join(FIX, "onet"), "--crosswalk", path.join(FIX, "crosswalk.csv"), "--curated", path.join(FIX, "curated.json"), "--out", out, "--verified", "2026-12-26"], { stdio: "pipe" });
  return out;
}
const read = (dir: string, f: string) => readFileSync(path.join(dir, f), "utf8");
type Rec = { id: string; occupationKey: string; slug: string; title: string; status: string; familyKey: string; seoIndexable: boolean; kind: string; profile: { tasks: unknown[]; education: { iscoSkillLevel: number; onetJobZone?: unknown } | null; related: { key: string; reason: string }[]; sources: { id: string }[]; missing: string[] }; quality: { failures: string[]; reasons: string[] }; codes: { scheme: string; matchType: string }[] };
const registry = (dir: string): Rec[] => read(dir, "registry.jsonl").trim().split("\n").map((l) => JSON.parse(l));

describe("NW-GCKB-V1 occupation pipeline", () => {
  const a = build();
  const b = build();
  const reg = registry(a);
  const by = (title: string) => reg.find((r) => r.title === title)!;

  it("is deterministic: two runs produce identical SQL and registry", () => {
    expect(read(a, "sql/MANIFEST.txt")).toBe(read(b, "sql/MANIFEST.txt"));
    expect(read(a, "registry.jsonl")).toBe(read(b, "registry.jsonl"));
  });

  it("gives stable ids (UUID v5 of the ESCO URI) and stable keys", () => {
    const h = by("Hull structural engineer");
    expect(h.id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-5[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
    expect(h.occupationKey).toBe("esco_1111111111114111");
    expect(h.slug).toBe("hull-structural-engineer");
  });

  it("links an exact curated title (never publishes a duplicate) and holds alternative-title matches for review", () => {
    expect(by("Marine engineer").status).toBe("linked");
    expect(by("Naval engineer").status).toBe("review");
    expect(by("Naval engineer").quality.reasons.join(" ")).toMatch(/held for review/);
    const cands = JSON.parse(read(a, "match-candidates.json"));
    expect(cands).toEqual(expect.arrayContaining([expect.objectContaining({ careerKey: "marine_engineer", status: "accepted" }), expect.objectContaining({ careerKey: "marine_engineer", status: "pending" })]));
  });

  it("applies the quality gate field by field and never publishes thin records", () => {
    const w = by("Welder");
    expect(w.status).toBe("review");
    expect(w.quality.failures).toEqual(expect.arrayContaining(["description", "responsibilities", "skills"]));
    expect(w.seoIndexable).toBe(false);
    expect(by("Hull structural engineer").status).toBe("ready");
  });

  it("adds O*NET tasks only through an exact or close crosswalk match, with its source", () => {
    const h = by("Hull structural engineer");
    expect(h.profile.tasks).toHaveLength(7);
    expect(h.profile.sources.map((s) => s.id)).toEqual(["esco", "isco08", "onet"]);
    expect(h.codes).toEqual(expect.arrayContaining([expect.objectContaining({ scheme: "onet_soc", matchType: "exact" }), expect.objectContaining({ scheme: "isco08" })]));
    expect(by("3d hull modeller").profile.tasks).toHaveLength(0);
    expect(by("3d hull modeller").profile.missing).toContain("tasks");
  });

  it("maps ISCO to the Nextwise taxonomy and the ILO skill level, and marks specialisations", () => {
    expect(by("Hull structural engineer").familyKey).toBe("engineering");
    expect(by("Hull structural engineer").profile.education?.iscoSkillLevel).toBe(4);
    expect(by("Welder").familyKey).toBe("skilled_trades");
    expect(by("Welder").profile.education?.iscoSkillLevel).toBe(2);
    const m = by("3d hull modeller");
    expect(m.kind).toBe("specialisation");
    expect(m.profile.related[0]).toMatchObject({ key: "esco_1111111111114111", reason: "broader occupation" });
  });

  it("states what the sources do not cover instead of inventing it", () => {
    for (const r of reg) expect(r.profile.missing).toEqual(expect.arrayContaining(["deliverables", "progression", "environment", "salary"]));
  });

  it("writes idempotent SQL that never downgrades a published or linked record and never targets curated careers", () => {
    const sql = read(a, "sql/001_occupations.sql");
    expect(sql).toContain("on conflict (id) do update");
    expect(sql).toContain("when public.occupations.status in ('published', 'linked', 'rejected', 'held_duplicate') then public.occupations.status");
    expect(sql).not.toMatch(/update public\.careers|insert into public\.careers/);
    expect(read(a, "sql/910_match_candidates.sql")).toContain("c.origin = 'curated'");
    expect(read(a, "sql/990_publish.sql").indexOf("apply_accepted")).toBeLessThan(read(a, "sql/990_publish.sql").indexOf("publish_occupations"));
  });

  it("reports source, canonical and status counts honestly", () => {
    const r = JSON.parse(read(a, "report.json"));
    expect(r.canonicalOccupations).toBe(5);
    expect(r.sources.esco.normalised).toBe(5);
    expect(r.recommendationReady).toBe(0);
    expect(r.byStatus).toMatchObject({ ready: 2, linked: 1, review: 2 });
  });
});

describe("NW-GCKB-V1 migration 0031 safety rules (static)", () => {
  const sql = readFileSync(path.resolve(import.meta.dirname, "../../supabase/migrations-proposed/nw-gckb-v1/0031_global_career_knowledge_base.sql"), "utf8");
  it("search and counts run with the caller's rights (RLS applies); publication is admin-gated", () => {
    expect(sql).toMatch(/function public\.search_careers[\s\S]*?security invoker/);
    expect(sql).toMatch(/function public\.career_family_counts[\s\S]*?security invoker/);
    expect(sql).toMatch(/publish_occupations[\s\S]*?if not public\.gckb_can_publish\(\) then raise exception/);
    expect(sql).toContain("coalesce(current_setting('request.jwt.claims', true), '') in ('', '{}')");
  });
  it("never writes a curated career's content and keeps imported careers out of recommendations", () => {
    expect(sql).toContain("where public.careers.origin = 'imported'");
    expect(sql).toContain("check (origin = 'curated' or recommendation_ready = false)");
    expect(sql).toMatch(/update public\.careers set occupation_id = m\.occupation_id where id = m\.career_id and origin = 'curated'/);
  });
  it("is additive: existing careers keep their defaults", () => {
    expect(sql).toContain("add column if not exists origin text not null default 'curated'");
    expect(sql).toContain("add column if not exists recommendation_ready boolean not null default true");
    expect(sql).not.toMatch(/drop table|drop column/i);
  });
});
