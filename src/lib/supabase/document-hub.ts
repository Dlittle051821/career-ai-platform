import "server-only";
import { createClient } from "./server";
import type { HubSnapshot } from "@/lib/document-hub/types";

/**
 * Document Hub V1.0 — server-side access. Every call runs with the signed-in user's own session (never the service
 * role) through the SECURITY DEFINER functions of 0027, which derive identity from auth.uid() and re-check access.
 */
export const DOCUMENT_LINK_SECONDS = 120;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const isUuid = (v: unknown): v is string => typeof v === "string" && UUID.test(v);

/** The 0027 functions raise short, user-safe messages with these codes; anything else is shown generically. */
const SAFE_CODES = new Set(["22023", "42501", "P0002", "55000", "54000", "40001"]);
export function hubError(error: { code?: string; message?: string } | null | undefined, fallback = "Something went wrong. Please try again."): string {
  if (error?.code && SAFE_CODES.has(error.code) && error.message && error.message.length < 200) return error.message;
  return fallback;
}

export type HubResult<T> = { ok: true; data: T } | { ok: false; error: string; code?: string };

export async function getMyDocumentHub(): Promise<HubResult<HubSnapshot>> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("document_hub_get_mine");
  if (error || !data) return { ok: false, error: hubError(error, "Your documents could not be loaded."), code: error?.code };
  return { ok: true, data: data as unknown as HubSnapshot };
}

/** Staff view of one student. Returns null when the database refuses (not assigned, inactive, not staff). */
export async function getStudentDocumentHubForStaff(studentId: string): Promise<HubSnapshot | null> {
  if (!isUuid(studentId)) return null;
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("document_hub_staff_get", { p_student: studentId });
  if (error || !data) return null;
  return data as unknown as HubSnapshot;
}

/**
 * Authorises opening one clean file (0027 document_hub_open_file — logged) and returns a signed link that expires
 * in DOCUMENT_LINK_SECONDS. The link is created with the user's own session, so Storage checks the SELECT policy
 * (document_hub_storage_can_read) again. `download` sets Content-Disposition: attachment.
 */
export async function signDocumentLink(fileId: string, download: boolean): Promise<HubResult<{ url: string; fileName: string; mime: string; expiresIn: number }>> {
  if (!isUuid(fileId)) return { ok: false, error: "Document not found." };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("document_hub_open_file", { p_file_id: fileId });
  if (error || !data) return { ok: false, error: hubError(error, "Document not found.") };
  const f = data as { bucket: string; path: string; file_name: string; mime: string };
  const signed = await supabase.storage
    .from(f.bucket)
    .createSignedUrl(f.path, DOCUMENT_LINK_SECONDS, download ? { download: f.file_name } : undefined);
  if (signed.error || !signed.data?.signedUrl) return { ok: false, error: "The document could not be opened. Please try again." };
  return { ok: true, data: { url: signed.data.signedUrl, fileName: f.file_name, mime: f.mime, expiresIn: DOCUMENT_LINK_SECONDS } };
}
