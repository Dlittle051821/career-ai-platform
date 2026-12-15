"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { hubError, isUuid, signDocumentLink, type HubResult } from "@/lib/supabase/document-hub";
import { studentDocumentHubEnabled } from "@/lib/document-hub/feature";
import { ALLOWED_MIME_TYPES, type AllowedMime, type HubNotification } from "@/lib/document-hub/types";

/**
 * Student server actions for the Document Hub. Each one runs as the signed-in student; the database (0027) derives
 * the student from auth.uid() — no student id is ever accepted from the browser here.
 */
const OFF: HubResult<never> = { ok: false, error: "The Document Hub is not available." };

export interface StartUploadInput {
  documentType: string;
  applicationId: string | null;
  slot: number;
  variant: string | null;
  fileName: string;
  mime: string;
  size: number;
  requestKey: string;
}

export async function startMyUploadAction(input: StartUploadInput): Promise<HubResult<{ intentId: string; bucket: string; path: string }>> {
  if (!studentDocumentHubEnabled()) return OFF;
  if (typeof input?.documentType !== "string" || !/^[a-z0-9_]{2,60}$/.test(input.documentType)) return { ok: false, error: "Unknown document." };
  if (input.applicationId !== null && !isUuid(input.applicationId)) return { ok: false, error: "Unknown application." };
  if (!ALLOWED_MIME_TYPES.includes(input.mime as AllowedMime)) return { ok: false, error: "This file type is not accepted. Upload a PDF, JPEG or PNG." };
  if (!Number.isInteger(input.slot) || !Number.isFinite(input.size) || typeof input.requestKey !== "string") return { ok: false, error: "Invalid upload." };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("document_hub_create_my_upload", {
    p_document_type: input.documentType,
    p_application_id: input.applicationId,
    p_slot: input.slot,
    p_variant: input.variant,
    p_file_name: String(input.fileName).slice(0, 255),
    p_mime: input.mime,
    p_size: Math.trunc(input.size),
    p_request_key: input.requestKey.slice(0, 100),
  });
  if (error || !data) return { ok: false, error: hubError(error, "The upload could not be started.") };
  const r = data as { intent_id: string; bucket: string; path: string };
  return { ok: true, data: { intentId: r.intent_id, bucket: r.bucket, path: r.path } };
}

export async function finishMyUploadAction(intentId: string): Promise<HubResult<{ fileId: string; scanStatus: string }>> {
  if (!studentDocumentHubEnabled()) return OFF;
  if (!isUuid(intentId)) return { ok: false, error: "Upload not found." };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("document_hub_finalise_my_upload", { p_intent_id: intentId });
  if (error || !data) return { ok: false, error: hubError(error, "The upload could not be saved.") };
  revalidatePath("/studio/documents");
  revalidatePath("/studio");
  const r = data as { file_id: string; scan_status: string };
  return { ok: true, data: { fileId: r.file_id, scanStatus: r.scan_status } };
}

export async function openMyDocumentAction(fileId: string, download: boolean) {
  if (!studentDocumentHubEnabled()) return OFF;
  return signDocumentLink(fileId, !!download);
}

export async function markDocumentNotificationsReadAction(ids: string[] | null): Promise<HubResult<number>> {
  if (!studentDocumentHubEnabled()) return OFF;
  const clean = ids === null ? null : ids.filter(isUuid).slice(0, 100);
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("document_hub_mark_notifications_read", { p_ids: clean });
  if (error) return { ok: false, error: hubError(error) };
  return { ok: true, data: Number(data ?? 0) };
}

export async function getMyDocumentNotificationsAction(): Promise<HubResult<HubNotification[]>> {
  if (!studentDocumentHubEnabled()) return OFF;
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("document_hub_get_mine");
  if (error || !data) return { ok: false, error: hubError(error) };
  return { ok: true, data: ((data as { notifications?: HubNotification[] }).notifications ?? []).slice(0, 20) };
}
