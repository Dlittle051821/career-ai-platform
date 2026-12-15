"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { getCurrentAdmin } from "@/lib/supabase/admin-auth";
import { hasPermission } from "@/lib/admin/permissions";
import { hubError, isUuid, signDocumentLink, type HubResult } from "@/lib/supabase/document-hub";
import { staffDocumentHubEnabled } from "./feature";
import { ALLOWED_MIME_TYPES, SHARED_TYPE_OPTIONS, STUDENT_TYPE_OPTIONS, type AllowedMime, type DocumentStatus, type Stage } from "./types";

/**
 * Staff server actions (Counsellor Studio and Admin student pages). The permission check here only decides what the
 * UI offers; the database functions (0027) re-check that the caller is an admin or the ACTIVE counsellor assigned to
 * this student, on every call. Roles come from admin_roles, never from user metadata.
 */
type Perm = "student-documents:read" | "student-documents:review" | "student-documents:share";
async function allowed(perm: Perm): Promise<boolean> {
  if (!staffDocumentHubEnabled()) return false;
  const admin = await getCurrentAdmin();
  return !!admin && hasPermission(admin.role, perm);
}
const DENIED: HubResult<never> = { ok: false, error: "You don't have access to this." };
const refresh = (studentId: string) => {
  revalidatePath(`/counsellor/students/${studentId}`);
  revalidatePath(`/admin/students/${studentId}`);
};

export async function staffReviewDocumentAction(input: { studentId: string; documentId: string; fileId: string; toStatus: DocumentStatus; message: string | null }): Promise<HubResult<true>> {
  if (!(await allowed("student-documents:review"))) return DENIED;
  if (![input.studentId, input.documentId, input.fileId].every(isUuid)) return { ok: false, error: "Document not found." };
  if (!["under_review", "accepted_for_counselling", "replacement_required"].includes(input.toStatus)) return { ok: false, error: "That status change is not allowed." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("document_hub_staff_review", {
    p_document_id: input.documentId,
    p_file_id: input.fileId,
    p_to_status: input.toStatus,
    p_message: input.message ? input.message.slice(0, 1000) : null,
  });
  if (error) return { ok: false, error: hubError(error) };
  refresh(input.studentId);
  return { ok: true, data: true };
}

export async function staffSetRequirementAction(input: { studentId: string; documentType: string; applicationId: string | null; stage: Stage; mode: "require" | "waive"; note: string | null }): Promise<HubResult<true>> {
  if (!(await allowed("student-documents:review"))) return DENIED;
  if (!isUuid(input.studentId) || (input.applicationId !== null && !isUuid(input.applicationId))) return { ok: false, error: "Invalid request." };
  if (!STUDENT_TYPE_OPTIONS.some((t) => t.key === input.documentType)) return { ok: false, error: "Unknown document type." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("document_hub_staff_set_requirement", {
    p_student: input.studentId,
    p_document_type: input.documentType,
    p_application_id: input.applicationId,
    p_stage: input.stage,
    p_mode: input.mode,
    p_note: input.note ? input.note.slice(0, 300) : null,
  });
  if (error) return { ok: false, error: hubError(error) };
  refresh(input.studentId);
  return { ok: true, data: true };
}

export async function staffRemoveRequirementAction(studentId: string, requirementId: string): Promise<HubResult<true>> {
  if (!(await allowed("student-documents:review"))) return DENIED;
  if (!isUuid(studentId) || !isUuid(requirementId)) return { ok: false, error: "Invalid request." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("document_hub_staff_remove_requirement", { p_requirement_id: requirementId });
  if (error) return { ok: false, error: hubError(error) };
  refresh(studentId);
  return { ok: true, data: true };
}

export interface StartShareInput {
  studentId: string;
  documentType: string;
  title: string;
  issuerType: "university" | "nextwise" | "other";
  issuerName: string;
  universityId: string | null;
  applicationId: string | null;
  programme: string | null;
  note: string | null;
  fileName: string;
  mime: string;
  size: number;
  idempotencyKey: string;
}

/** Records the shared document as a DRAFT and reserves the upload. The student sees nothing until it is published. */
export async function staffStartShareAction(input: StartShareInput): Promise<HubResult<{ sharedDocumentId: string; intentId: string; bucket: string; path: string }>> {
  if (!(await allowed("student-documents:share"))) return DENIED;
  if (!isUuid(input.studentId) || (input.universityId !== null && !isUuid(input.universityId)) || (input.applicationId !== null && !isUuid(input.applicationId)))
    return { ok: false, error: "Invalid request." };
  const type = SHARED_TYPE_OPTIONS.find((t) => t.key === input.documentType);
  if (!type) return { ok: false, error: "Choose a document type that Nextwise shares." };
  if (!ALLOWED_MIME_TYPES.includes(input.mime as AllowedMime)) return { ok: false, error: "This file type is not accepted. Upload a PDF, JPEG or PNG." };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("document_hub_staff_create_share", {
    p_student: input.studentId,
    p_document_type: input.documentType,
    p_title: input.title.slice(0, 200),
    p_issuer_type: input.issuerType,
    p_issuer_name: input.issuerName.slice(0, 200),
    p_university_id: input.universityId,
    p_application_id: input.applicationId,
    p_programme: input.programme ? input.programme.slice(0, 200) : null,
    p_offer_type: type.offerType ?? null,
    p_note: input.note ? input.note.slice(0, 500) : null,
    p_file_name: input.fileName.slice(0, 255),
    p_mime: input.mime,
    p_size: Math.trunc(input.size),
    p_idempotency_key: input.idempotencyKey.slice(0, 100),
  });
  if (error || !data) return { ok: false, error: hubError(error, "The document could not be prepared.") };
  const r = data as { shared_document_id: string; intent_id: string | null; bucket: string; path: string | null };
  if (!r.intent_id || !r.path) return { ok: false, error: "This upload was already started. Reload the page to continue." };
  return { ok: true, data: { sharedDocumentId: r.shared_document_id, intentId: r.intent_id, bucket: r.bucket, path: r.path } };
}

export async function staffFinishShareUploadAction(studentId: string, intentId: string): Promise<HubResult<true>> {
  if (!(await allowed("student-documents:share"))) return DENIED;
  if (!isUuid(studentId) || !isUuid(intentId)) return { ok: false, error: "Upload not found." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("document_hub_staff_finalise_share_upload", { p_intent_id: intentId });
  if (error) return { ok: false, error: hubError(error, "The upload could not be saved.") };
  refresh(studentId);
  return { ok: true, data: true };
}

/** Deliberate publication: the caller confirms the recipient. Never changes the application's stage or decision. */
export async function staffPublishShareAction(studentId: string, sharedDocumentId: string, confirmStudentId: string): Promise<HubResult<{ replayed: boolean }>> {
  if (!(await allowed("student-documents:share"))) return DENIED;
  if (![studentId, sharedDocumentId, confirmStudentId].every(isUuid)) return { ok: false, error: "Invalid request." };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("document_hub_staff_publish", { p_shared_document_id: sharedDocumentId, p_confirm_student: confirmStudentId });
  if (error || !data) return { ok: false, error: hubError(error, "The document could not be published.") };
  refresh(studentId);
  return { ok: true, data: { replayed: Boolean((data as { replayed?: boolean }).replayed) } };
}

export async function staffWithdrawShareAction(studentId: string, sharedDocumentId: string, reason: string): Promise<HubResult<true>> {
  if (!(await allowed("student-documents:share"))) return DENIED;
  if (!isUuid(studentId) || !isUuid(sharedDocumentId)) return { ok: false, error: "Invalid request." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("document_hub_staff_withdraw", { p_shared_document_id: sharedDocumentId, p_reason: String(reason).slice(0, 500) });
  if (error) return { ok: false, error: hubError(error) };
  refresh(studentId);
  return { ok: true, data: true };
}

export async function staffOpenDocumentAction(fileId: string, download: boolean) {
  if (!(await allowed("student-documents:read"))) return DENIED;
  return signDocumentLink(fileId, !!download);
}
