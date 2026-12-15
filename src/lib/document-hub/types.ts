/**
 * Document Hub V1.0 — shapes returned by the 0027 database functions (document_hub_snapshot) and the labels the
 * approved prototype uses. Pure types and constants: safe on both server and client.
 */
export type AllowedMime = "application/pdf" | "image/jpeg" | "image/png";
export const ALLOWED_MIME_TYPES: readonly AllowedMime[] = ["application/pdf", "image/jpeg", "image/png"];

export type Stage = "first_review" | "applications" | "later" | "optional";
export type Category = "identity" | "academic" | "language" | "profile" | "additional";
export type SharedCategory = "university_admission" | "application_update" | "nextwise_report" | "other_shared";
/** Persisted review status (student_documents.status). */
export type DocumentStatus = "submitted" | "under_review" | "accepted_for_counselling" | "replacement_required";
/** What a card shows: the persisted status plus the two states that are not rows (no file yet / transferring). */
export type DisplayStatus = DocumentStatus | "not_uploaded" | "uploading";
export type ScanStatus = "pending" | "clean" | "rejected";
export type FileOutcome = "current" | "replacement_requested" | "superseded" | "rejected" | "withdrawn";

export interface ChecklistItem {
  document_type: string;
  stage: Stage;
  application_id: string | null;
  source: "rule" | "staff";
  note: string | null;
  label: string;
  category: Category;
  help: string | null;
  max_slots: number;
  variants: string[];
  allowed_mime_types: AllowedMime[];
  max_bytes: number;
  university_name: string | null;
}

export interface DocumentFile {
  id: string;
  version: number;
  file_name: string;
  mime: AllowedMime;
  size: number;
  uploaded_at: string;
  uploader_role: "student" | "counsellor" | "admin";
  scan_status: ScanStatus;
  outcome: FileOutcome;
}

export interface ReviewEntry {
  from: DocumentStatus;
  to: DocumentStatus;
  message: string | null;
  role: string;
  at: string;
  file_id: string | null;
}

export interface StudentDocument {
  id: string;
  document_type: string;
  label: string;
  category: Category;
  application_id: string | null;
  slot: number;
  variant: string | null;
  status: DocumentStatus;
  correction_message: string | null;
  reviewed_at: string | null;
  updated_at: string;
  current_file_id: string | null;
  files: DocumentFile[];
  reviews?: ReviewEntry[] | null;
}

export interface SharedDocument {
  id: string;
  document_type: string;
  label: string;
  category: SharedCategory;
  title: string;
  issuer_type: "university" | "nextwise" | "other";
  issuer_name: string;
  university_id: string | null;
  university_name: string | null;
  programme: string | null;
  application_id: string | null;
  offer_type: "conditional" | "unconditional" | null;
  note: string | null;
  visibility: "draft" | "published" | "withdrawn";
  created_at: string;
  published_at: string | null;
  current_file: DocumentFile | null;
}

export interface StaffRequirement {
  id: string;
  document_type: string;
  application_id: string | null;
  stage: Stage;
  mode: "require" | "waive";
  note: string | null;
  created_at: string;
}

export interface HubNotification {
  id: string;
  kind: "document_shared" | "admission_document" | "replacement_requested" | "upload_rejected";
  title: string;
  body: string;
  link: string;
  read: boolean;
  created_at: string;
}

export interface HubSnapshot {
  uploads_open: boolean;
  max_file_bytes: number;
  checklist: ChecklistItem[];
  documents: StudentDocument[];
  shared: SharedDocument[];
  notifications: HubNotification[];
  requirements?: StaffRequirement[] | null;
}

export const STAGE_LABEL: Record<Stage, string> = {
  first_review: "First counselling review",
  applications: "For applications",
  later: "Later in your journey",
  optional: "Optional",
};

export const CATEGORY_LABEL: Record<Category, string> = {
  identity: "Identity",
  academic: "Academic Records",
  language: "Language Qualifications",
  profile: "Profile & Application Materials",
  additional: "Additional Application Documents",
};
export const CATEGORY_ORDER: Category[] = ["academic", "language", "profile", "identity", "additional"];

export const STATUS_LABEL: Record<DisplayStatus, string> = {
  not_uploaded: "Not uploaded",
  uploading: "Uploading",
  submitted: "Submitted",
  under_review: "Under review",
  accepted_for_counselling: "Accepted for counselling",
  replacement_required: "Replacement required",
};

export const OUTCOME_LABEL: Record<FileOutcome, string> = {
  current: "Current",
  replacement_requested: "Replaced after feedback",
  superseded: "Superseded",
  rejected: "Not accepted (security check)",
  withdrawn: "Withdrawn",
};

export type SharedFilter = "all" | SharedCategory;
export const SHARED_FILTERS: { key: SharedFilter; label: string }[] = [
  { key: "all", label: "All" },
  { key: "university_admission", label: "University Offers" },
  { key: "application_update", label: "Application Updates" },
  { key: "nextwise_report", label: "Nextwise Reports" },
  { key: "other_shared", label: "Other Documents" },
];

/** Staff-shared document types (document_types where owner = 'staff', 0027 seed). */
export const SHARED_TYPE_OPTIONS: { key: string; label: string; category: SharedCategory; offerType?: "conditional" | "unconditional" }[] = [
  { key: "university_offer", label: "University offer letter", category: "university_admission" },
  { key: "conditional_offer", label: "Conditional offer letter", category: "university_admission", offerType: "conditional" },
  { key: "unconditional_offer", label: "Unconditional offer letter", category: "university_admission", offerType: "unconditional" },
  { key: "admission_decision", label: "Admission decision", category: "university_admission" },
  { key: "application_acknowledgement", label: "Application acknowledgement", category: "application_update" },
  { key: "submission_confirmation", label: "Application submission confirmation", category: "application_update" },
  { key: "nextwise_pathway_report", label: "Nextwise pathway report", category: "nextwise_report" },
  { key: "personalised_report", label: "Personalised report", category: "nextwise_report" },
  { key: "other_shared", label: "Other document", category: "other_shared" },
];

/** Student-owned types staff may add to a checklist (0027 seed, owner = 'student'). */
export const STUDENT_TYPE_OPTIONS: { key: string; label: string }[] = [
  ["passport", "Passport"], ["class_10_marksheet", "Class 10 marksheet"], ["class_10_certificate", "Class 10 certificate"],
  ["class_12_marksheet", "Class 12 marksheet"], ["class_12_certificate", "Class 12 certificate"], ["diploma_certificate", "Diploma certificate"],
  ["bachelors_transcript", "Bachelor's transcripts"], ["bachelors_degree", "Bachelor's degree certificate"],
  ["masters_transcript", "Master's transcripts"], ["masters_degree", "Master's degree certificate"],
  ["additional_qualification", "Additional qualification"], ["english_test", "English test score report"],
  ["german_certificate", "German language certificate"], ["other_language", "Other language certificate"],
  ["cv", "Curriculum Vitae"], ["sop", "Statement of Purpose"], ["motivation_letter", "Motivation Letter"],
  ["recommendation_letter", "Letter of Recommendation"], ["portfolio", "Portfolio"], ["work_experience", "Work experience certificate"],
  ["aps_certificate", "APS certificate"], ["university_form", "University-specific form"], ["other_application_document", "Other application document"],
].map(([key, label]) => ({ key, label }));
