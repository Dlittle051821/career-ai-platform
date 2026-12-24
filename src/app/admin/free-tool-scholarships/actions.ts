"use server";

import { revalidatePath } from "next/cache";
import { requireAdminRole } from "@/lib/supabase/admin-auth";
import { createClient } from "@/lib/supabase/server";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const ACTIONS = ["rechecked", "publish", "archive"] as const;

/**
 * Review a Scholarship Explorer record. Checked three times: here (role),
 * in free_tool_scholarship_review() (role again, server-side) and by RLS.
 * Every call is written to the admin audit log by the function.
 */
export async function reviewScholarshipAction(formData: FormData): Promise<void> {
  await requireAdminRole(["super_admin", "admin"]);
  const id = String(formData.get("id") ?? "");
  const action = String(formData.get("action") ?? "") as (typeof ACTIONS)[number];
  const note = String(formData.get("note") ?? "").replace(/[\u0000-\u001f]/g, " ").trim().slice(0, 300) || null;
  if (!UUID.test(id) || !ACTIONS.includes(action)) throw new Error("Invalid review request.");
  const supabase = await createClient();
  const { error } = await supabase.rpc("free_tool_scholarship_review", { p_id: id, p_action: action, p_note: note });
  if (error) throw new Error("The record could not be updated. Check your role and try again.");
  revalidatePath("/admin/free-tool-scholarships");
  revalidatePath("/tools/scholarships");
}
