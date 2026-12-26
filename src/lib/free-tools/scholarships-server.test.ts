import { beforeEach, describe, expect, it, vi } from "vitest";

const state: { error: { code: string } | null; throws: boolean; rows: unknown[] | null } = { error: null, throws: false, rows: [{ id: "x" }] };
vi.mock("server-only", () => ({}));
vi.mock("next/headers", () => ({ headers: async () => new Map([["x-forwarded-for", `10.0.0.${Math.floor(Math.random() * 250)}`]]) as unknown as Headers }));
vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => {
    if (state.throws) throw new Error("network down");
    const q = { select: () => q, eq: () => q, order: () => q, limit: async () => ({ data: state.error ? null : state.rows, error: state.error }) };
    return { from: () => q };
  },
}));

describe("Scholarship Explorer — database failures", () => {
  beforeEach(() => {
    state.error = null;
    state.throws = false;
    state.rows = [{ id: "x" }];
  });
  it("reports unavailable (never empty results) when the table cannot be read", async () => {
    const m = await import("./scholarships-server");
    state.error = { code: "42P01" };
    expect(await m.loadPublishedScholarships()).toEqual({ ok: false, reason: "unavailable" });
    expect(await m.scholarshipsReachable()).toBe(false);
  });
  it("treats a network failure as unreachable, so /tools does not offer the tool", async () => {
    const m = await import("./scholarships-server");
    state.throws = true;
    expect(await m.scholarshipsReachable()).toBe(false);
    state.throws = false;
    expect(await m.scholarshipsReachable()).toBe(true);
  });
});

describe("Scholarship Explorer — NW-FT03 reachability regression", () => {
  it("a response with no error but no rows (what postgrest-js returns for a HEAD request to a missing table, or an empty table) is not reachable", async () => {
    const m = await import("./scholarships-server");
    state.error = null;
    state.throws = false;
    state.rows = null;
    expect(await m.scholarshipsReachable()).toBe(false);
    state.rows = [];
    expect(await m.scholarshipsReachable()).toBe(false);
    state.rows = [{ id: "x" }];
    expect(await m.scholarshipsReachable()).toBe(true);
  });
  it("never uses a HEAD request for the check", async () => {
    const { readFileSync } = await import("node:fs");
    const src = readFileSync(new URL("./scholarships-server.ts", import.meta.url), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
    expect(src).not.toMatch(/head:\s*true/);
  });
});

describe("Scholarship Explorer — network failure on search", () => {
  it("returns unavailable instead of throwing", async () => {
    const m = await import("./scholarships-server");
    state.throws = true;
    expect(await m.loadPublishedScholarships()).toEqual({ ok: false, reason: "unavailable" });
    state.throws = false;
  });
});
