"use server";

import { createClient } from "@/lib/supabase/server";
import { FREE_TOOL_IDS } from "@/config/upcoming-tools";
import { isPublicMarketingMode } from "@/lib/launch/launch-mode";
import type { Json } from "@/types/database";
import { getStudentProfileSnapshot } from "@/lib/supabase/student-profile";
import type { NextwiseEducation } from "@/lib/free-tools/academic";

/**
 * Save to Studio — the optional, signed-in extension of the Free Tools.
 *
 * Every call re-derives the user from the session cookie on the server
 * (supabase.auth.getUser()), validates the input, and goes through RLS on
 * public.free_tool_drafts (owner-only; user_id stamped by trigger). A guest
 * never reaches the database: these actions return "sign_in" before any query.
 */

export type DraftSummary = { id: string; toolId: string; title: string; updatedAt: string };
export type DraftResult<T> = { ok: true; value: T } | { ok: false; reason: "sign_in" | "invalid" | "limit" | "not_found" | "unavailable"; message: string };

const MAX_PAYLOAD_CHARS = 200_000;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function session() {
  if (isPublicMarketingMode()) return null;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  return user ? { supabase, user } : null;
}

function validTool(toolId: unknown): toolId is string {
  return typeof toolId === "string" && FREE_TOOL_IDS.includes(toolId);
}

function cleanTitle(title: unknown): string | null {
  if (typeof title !== "string") return null;
  const t = title.replace(/[\u0000-\u001f]/g, " ").trim().slice(0, 120);
  return t.length ? t : null;
}

export async function saveFreeToolDraft(input: { toolId: string; title: string; payload: unknown; id?: string | null; schemaVersion?: number }): Promise<DraftResult<DraftSummary>> {
  const s = await session();
  if (!s) return { ok: false, reason: "sign_in", message: "Sign in to save this to your Studio." };
  if (!validTool(input.toolId)) return { ok: false, reason: "invalid", message: "Unknown tool." };
  const title = cleanTitle(input.title);
  if (!title) return { ok: false, reason: "invalid", message: "Give it a name first." };
  if (typeof input.payload !== "object" || input.payload === null || Array.isArray(input.payload)) return { ok: false, reason: "invalid", message: "Nothing to save." };
  let json: string;
  try {
    json = JSON.stringify(input.payload);
  } catch {
    return { ok: false, reason: "invalid", message: "This could not be saved." };
  }
  if (json.length > MAX_PAYLOAD_CHARS) return { ok: false, reason: "invalid", message: "This is too large to save. Shorten some sections and try again." };
  const payload = JSON.parse(json) as Json;
  const schemaVersion = Number.isInteger(input.schemaVersion) && (input.schemaVersion as number) >= 1 && (input.schemaVersion as number) <= 100 ? (input.schemaVersion as number) : 1;

  if (input.id) {
    if (!UUID.test(input.id)) return { ok: false, reason: "invalid", message: "Unknown saved item." };
    const { data, error } = await s.supabase
      .from("free_tool_drafts")
      .update({ title, payload, schema_version: schemaVersion })
      .eq("id", input.id)
      .eq("tool_id", input.toolId)
      .select("id, tool_id, title, updated_at")
      .maybeSingle();
    if (error) return { ok: false, reason: "unavailable", message: "Saving is not available right now. Your work is still kept in this browser." };
    if (!data) return { ok: false, reason: "not_found", message: "That saved item no longer exists. Save it as a new item." };
    return { ok: true, value: { id: data.id, toolId: data.tool_id, title: data.title, updatedAt: data.updated_at } };
  }

  const { data, error } = await s.supabase
    .from("free_tool_drafts")
    .insert({ tool_id: input.toolId, title, payload, schema_version: schemaVersion, user_id: s.user.id })
    .select("id, tool_id, title, updated_at")
    .single();
  if (error) {
    if (error.code === "54000") return { ok: false, reason: "limit", message: "You can keep up to 25 saved items per tool. Delete one in your Studio first." };
    return { ok: false, reason: "unavailable", message: "Saving is not available right now. Your work is still kept in this browser." };
  }
  return { ok: true, value: { id: data.id, toolId: data.tool_id, title: data.title, updatedAt: data.updated_at } };
}

export async function listFreeToolDrafts(toolId?: string): Promise<DraftResult<DraftSummary[]>> {
  const s = await session();
  if (!s) return { ok: false, reason: "sign_in", message: "Sign in to see your saved work." };
  let q = s.supabase.from("free_tool_drafts").select("id, tool_id, title, updated_at").order("updated_at", { ascending: false }).limit(100);
  if (toolId !== undefined) {
    if (!validTool(toolId)) return { ok: false, reason: "invalid", message: "Unknown tool." };
    q = q.eq("tool_id", toolId);
  }
  const { data, error } = await q;
  if (error) return { ok: false, reason: "unavailable", message: "Your saved work could not be loaded right now." };
  return { ok: true, value: (data ?? []).map((d) => ({ id: d.id, toolId: d.tool_id, title: d.title, updatedAt: d.updated_at })) };
}

export async function openFreeToolDraft(id: string, toolId: string): Promise<DraftResult<{ title: string; payload: unknown; schemaVersion: number }>> {
  const s = await session();
  if (!s) return { ok: false, reason: "sign_in", message: "Sign in to open your saved work." };
  if (!UUID.test(id) || !validTool(toolId)) return { ok: false, reason: "invalid", message: "Unknown saved item." };
  const { data, error } = await s.supabase.from("free_tool_drafts").select("title, payload, schema_version").eq("id", id).eq("tool_id", toolId).maybeSingle();
  if (error) return { ok: false, reason: "unavailable", message: "Your saved work could not be loaded right now." };
  if (!data) return { ok: false, reason: "not_found", message: "That saved item was not found." };
  return { ok: true, value: { title: data.title, payload: data.payload, schemaVersion: data.schema_version } };
}

export async function deleteFreeToolDraft(id: string): Promise<DraftResult<null>> {
  const s = await session();
  if (!s) return { ok: false, reason: "sign_in", message: "Sign in first." };
  if (!UUID.test(id)) return { ok: false, reason: "invalid", message: "Unknown saved item." };
  const { error, count } = await s.supabase.from("free_tool_drafts").delete({ count: "exact" }).eq("id", id);
  if (error) return { ok: false, reason: "unavailable", message: "This could not be deleted right now." };
  if (!count) return { ok: false, reason: "not_found", message: "That saved item was not found." };
  return { ok: true, value: null };
}

/**
 * Academic Profile Builder: read the signed-in student's own education
 * records (RLS: owner only) so they can choose to copy them into the tool.
 * Read-only — nothing is written back to the student's Nextwise profile.
 */
export async function readMyNextwiseEducation(): Promise<DraftResult<NextwiseEducation[]>> {
  const s = await session();
  if (!s) return { ok: false, reason: "sign_in", message: "Sign in to bring in the education details from your Nextwise profile." };
  const snapshot = await getStudentProfileSnapshot();
  if (!snapshot) return { ok: false, reason: "sign_in", message: "Sign in again to continue." };
  return {
    ok: true,
    value: snapshot.education.map((e) => ({
      educationLevel: e.educationLevel,
      institutionName: e.institutionName,
      boardOrUniversity: e.boardOrUniversity,
      fieldOfStudy: e.fieldOfStudy,
      specialization: e.specialization,
      startYear: e.startYear,
      endYear: e.endYear,
      status: e.status,
      scoreType: e.scoreType,
      scoreValue: e.scoreValue === null ? null : Number(e.scoreValue),
      backlogs: e.backlogs,
    })),
  };
}

/**
 * NW-FT03 — whether Save to Studio can work in this environment for the
 * signed-in student: the drafts table must exist (migration 0028). A missing
 * table (PGRST205 / 42P01) means "unavailable", so the tool does not offer a
 * save button that can only fail. RLS still decides every row.
 */
export async function studioSavingStatus(): Promise<"available" | "unavailable" | "sign_in"> {
  try {
    const s = await session();
    if (!s) return "sign_in";
    const { error } = await s.supabase.from("free_tool_drafts").select("id").limit(1);
    return error ? "unavailable" : "available";
  } catch {
    return "unavailable";
  }
}
