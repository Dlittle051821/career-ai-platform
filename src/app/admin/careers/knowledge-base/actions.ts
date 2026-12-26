"use server";

import { revalidatePath } from "next/cache";
import { requireAdminRole } from "@/lib/supabase/admin-auth";
import { createClient } from "@/lib/supabase/server";

/**
 * NW-GCKB-V1 — admin operations on the Global Career Knowledge Base. Each is
 * checked three times: here (role), inside the database function (role, via
 * gckb_can_publish) and by RLS. Publication never touches a curated career.
 */
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function refresh() {
  revalidatePath("/admin/careers/knowledge-base");
  revalidatePath("/careers");
}

export async function publishReadyOccupationsAction(formData: FormData): Promise<void> {
  await requireAdminRole(["super_admin", "admin"]);
  const batch = Math.min(2000, Math.max(1, Number.parseInt(String(formData.get("batch") ?? "500"), 10) || 500));
  const supabase = await createClient();
  const { error } = await supabase.rpc("publish_occupations", { p_limit: batch });
  if (error) throw new Error("Publication failed. Check your role and that migration 0031 is applied.");
  refresh();
}

export async function applyAcceptedMatchesAction(): Promise<void> {
  await requireAdminRole(["super_admin", "admin"]);
  const supabase = await createClient();
  const { error } = await supabase.rpc("apply_accepted_occupation_matches");
  if (error) throw new Error("Linking failed. Check your role and that migration 0031 is applied.");
  refresh();
}

export async function reviewMatchAction(formData: FormData): Promise<void> {
  const admin = await requireAdminRole(["super_admin", "admin"]);
  const occupationId = String(formData.get("occupation_id") ?? "");
  const careerId = String(formData.get("career_id") ?? "");
  const decision = String(formData.get("decision") ?? "");
  if (!UUID.test(occupationId) || !UUID.test(careerId) || !["accepted", "rejected"].includes(decision)) throw new Error("Invalid review request.");
  const supabase = await createClient();
  const { error } = await supabase
    .from("occupation_match_candidates")
    .update({ status: decision as "accepted" | "rejected", reviewed_by: admin.userId, reviewed_at: new Date().toISOString() })
    .eq("occupation_id", occupationId)
    .eq("career_id", careerId);
  if (error) throw new Error("The match could not be updated.");
  refresh();
}

export async function hideImportedCareersAction(): Promise<void> {
  await requireAdminRole(["super_admin"]);
  const supabase = await createClient();
  const { error } = await supabase.rpc("unpublish_occupations", { p_keys: null });
  if (error) throw new Error("Hiding imported careers failed.");
  refresh();
}
