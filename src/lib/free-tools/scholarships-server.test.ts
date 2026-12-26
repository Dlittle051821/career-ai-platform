import { beforeEach, describe, expect, it, vi } from "vitest";

const state: { error: { code: string } | null; throws: boolean } = { error: null, throws: false };
vi.mock("server-only", () => ({}));
vi.mock("next/headers", () => ({ headers: async () => new Map([["x-forwarded-for", `10.0.0.${Math.floor(Math.random() * 250)}`]]) as unknown as Headers }));
vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => {
    if (state.throws) throw new Error("network down");
    const q = { select: () => q, eq: () => q, order: () => q, limit: async () => ({ data: state.error ? null : [], error: state.error }) };
    return { from: () => q };
  },
}));

describe("Scholarship Explorer — database failures", () => {
  beforeEach(() => {
    state.error = null;
    state.throws = false;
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

describe("Scholarship Explorer — network failure on search", () => {
  it("returns unavailable instead of throwing", async () => {
    const m = await import("./scholarships-server");
    state.throws = true;
    expect(await m.loadPublishedScholarships()).toEqual({ ok: false, reason: "unavailable" });
    state.throws = false;
  });
});
