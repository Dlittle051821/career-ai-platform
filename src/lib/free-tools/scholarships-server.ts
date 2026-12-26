import "server-only";
import { headers } from "next/headers";
import { createClient } from "@/lib/supabase/server";
import { createRateLimiter, PUBLIC_COLUMNS, type PublicScholarship } from "./scholarships";

/** 30 searches a minute per client address on each server instance. */
const allow = createRateLimiter(30, 60_000);

export type ScholarshipLoad = { ok: true; rows: PublicScholarship[] } | { ok: false; reason: "rate_limited" | "unavailable" };

async function clientKey(): Promise<string> {
  const h = await headers();
  const fwd = h.get("x-forwarded-for")?.split(",")[0]?.trim();
  return (fwd || h.get("x-real-ip") || "unknown").slice(0, 64);
}

/** Published records only (RLS also limits anon to status = 'published'). verified_by is never selected. */
export async function loadPublishedScholarships(): Promise<ScholarshipLoad> {
  if (!allow(await clientKey())) return { ok: false, reason: "rate_limited" };
  try {
    const supabase = await createClient();
    const { data, error } = await supabase.from("free_tool_scholarships").select(PUBLIC_COLUMNS).eq("status", "published").order("name").limit(500);
    if (error) {
      console.error("[free-tools] scholarships query failed", { code: error.code });
      return { ok: false, reason: "unavailable" };
    }
    return { ok: true, rows: (data ?? []) as unknown as PublicScholarship[] };
  } catch {
    console.error("[free-tools] scholarships query failed", { code: "network" });
    return { ok: false, reason: "unavailable" };
  }
}

/** Whether the reviewed scholarship table can be read here (used so /tools never offers a tool whose data is missing). */
export async function scholarshipsReachable(): Promise<boolean> {
  try {
    const supabase = await createClient();
    const { error } = await supabase.from("free_tool_scholarships").select("id", { head: true, count: "exact" }).eq("status", "published").limit(1);
    return !error;
  } catch {
    return false;
  }
}
