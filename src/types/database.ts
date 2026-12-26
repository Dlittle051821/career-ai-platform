/**
 * Hand-written typing for the database shape — Milestone 2's `profiles`
 * table plus Milestone 3's `student_*` tables. Structured to match what the
 * Supabase CLI's `supabase gen types typescript` command would generate, so
 * this file can be swapped for a generated one later without touching call
 * sites.
 *
 * Each table's Row/Insert/Update is built from a standalone named type
 * rather than indexing back into `Database[...]` from within its own
 * declaration — this is simply the cleaner pattern and matches generated
 * output. Every table also carries `Relationships: []`, and the schema
 * carries empty `Views`/`Functions` (`{ [_ in never]: never }`): the
 * Supabase client's generic inference requires this exact shape
 * (`GenericTable`/`GenericSchema` from `@supabase/postgrest-js`) to resolve
 * `Database["public"]["Tables"][...]` at all — get any of it wrong and
 * every table in the schema silently collapses to `never` with no error at
 * the `Database` declaration itself (only at each call site that reads a
 * row field or inserts a row, far from the real cause). See
 * `TimestampedInsert` below for the specific mistake that caused this here.
 *
 * Row/Insert/Update shapes are snake_case, matching the database exactly.
 * Application code works with the camelCase domain types in
 * src/types/student-profile.ts instead — the mapping between the two lives
 * only in src/lib/supabase/student-profile.ts.
 */

// A plain `type` alias, not an `interface` — intersecting an `interface`
// into a table's `Insert`/`Update` (e.g. `Omit<Row, ...> & TimestampedInsert`)
// silently breaks the Supabase client's whole-schema `Tables extends
// Record<string, GenericTable>` check (interfaces don't get the same
// implicit-index-signature treatment type literals do), which is what
// collapsed every table to `never` even though each one looked correct in
// isolation. Keep this a `type`, not an `interface`.
type TimestampedInsert = {
  created_at?: string;
  updated_at?: string;
};

// ---------------------------------------------------------------------------
// profiles (Milestone 2)
// ---------------------------------------------------------------------------
type ProfilesRow = {
  id: string;
  full_name: string | null;
  email: string | null;
  phone: string | null;
  marketing_consent: boolean;
  account_type: string;
  created_at: string;
  updated_at: string;
};

// ---------------------------------------------------------------------------
// student_profiles (Milestone 3)
// ---------------------------------------------------------------------------
type StudentProfilesRow = {
  user_id: string;
  date_of_birth: string | null;
  gender: string | null;
  city: string | null;
  state: string | null;
  country: string;
  preferred_language: string | null;
  current_status: string | null;
  profile_status: string;
  profile_completion_percent: number;
  onboarding_current_step: number;
  // Milestone 11-B — see 0013_assisted_onboarding_and_recommendation_readiness.sql PART 1.
  onboarding_path: string | null;
  onboarding_path_chosen_at: string | null;
  created_at: string;
  updated_at: string;
};

// ---------------------------------------------------------------------------
// student_education
// ---------------------------------------------------------------------------
type StudentEducationRow = {
  id: string;
  user_id: string;
  education_level: string;
  institution_name: string | null;
  board_or_university: string | null;
  field_of_study: string | null;
  specialization: string | null;
  start_year: number | null;
  end_year: number | null;
  status: string;
  score_type: string | null;
  score_value: number | null;
  backlogs: number | null;
  created_at: string;
  updated_at: string;
};

// ---------------------------------------------------------------------------
// student_subject_strengths
// ---------------------------------------------------------------------------
type StudentSubjectStrengthsRow = {
  id: string;
  user_id: string;
  subject_key: string;
  rating: number;
  created_at: string;
  updated_at: string;
};

// ---------------------------------------------------------------------------
// student_interests
// ---------------------------------------------------------------------------
type StudentInterestsRow = {
  id: string;
  user_id: string;
  interest_key: string;
  strength: number | null;
  other_text: string | null;
  created_at: string;
  updated_at: string;
};

// ---------------------------------------------------------------------------
// student_skills
// ---------------------------------------------------------------------------
type StudentSkillsRow = {
  id: string;
  user_id: string;
  skill_key: string;
  level: string;
  created_at: string;
  updated_at: string;
};

// ---------------------------------------------------------------------------
// student_work_preferences
// ---------------------------------------------------------------------------
type StudentWorkPreferencesRow = {
  id: string;
  user_id: string;
  preference_key: string;
  rating: number;
  created_at: string;
  updated_at: string;
};

// ---------------------------------------------------------------------------
// student_career_priorities
// ---------------------------------------------------------------------------
type StudentCareerPrioritiesRow = {
  id: string;
  user_id: string;
  priority_key: string;
  rating: number;
  created_at: string;
  updated_at: string;
};

// ---------------------------------------------------------------------------
// student_career_goals
// ---------------------------------------------------------------------------
type StudentCareerGoalsRow = {
  user_id: string;
  clarity: string | null;
  dream_job_title: string | null;
  dream_industry: string | null;
  dream_reason: string | null;
  career_ideas: string[];
  life_goals_text: string | null;
  created_at: string;
  updated_at: string;
};

// ---------------------------------------------------------------------------
// student_study_preferences
// ---------------------------------------------------------------------------
type StudentStudyPreferencesRow = {
  user_id: string;
  study_further: string | null;
  study_abroad: string | null;
  preferred_study_destinations: string[];
  preferred_work_destinations: string[];
  relocate_within_india: string | null;
  relocate_international: string | null;
  created_at: string;
  updated_at: string;
};

// ---------------------------------------------------------------------------
// student_funding_preferences
// ---------------------------------------------------------------------------
type StudentFundingPreferencesRow = {
  user_id: string;
  budget_band: string | null;
  funding_source: string | null;
  loan_openness: string | null;
  created_at: string;
  updated_at: string;
};

// ---------------------------------------------------------------------------
// student_experience
// ---------------------------------------------------------------------------
type StudentExperienceRow = {
  id: string;
  user_id: string;
  type: string;
  title: string;
  organization: string | null;
  description: string | null;
  year: number | null;
  created_at: string;
  updated_at: string;
};

// ---------------------------------------------------------------------------
// career_families (Milestone 4)
// ---------------------------------------------------------------------------
type CareerFamiliesRow = {
  id: string;
  family_key: string;
  name: string;
  description: string | null;
  display_order: number;
  is_active: boolean;
  created_at: string;
  updated_at: string;
};

// ---------------------------------------------------------------------------
// careers
// ---------------------------------------------------------------------------
type CareersRow = {
  id: string;
  career_key: string;
  family_id: string;
  title: string;
  short_title: string | null;
  slug: string;
  summary: string;
  what_you_do: string;
  typical_environment: string;
  career_outlook_summary: string | null;
  typical_entry_level: string;
  minimum_education_key: string | null;
  international_mobility_score: number | null;
  remote_work_score: number | null;
  entrepreneurship_score: number | null;
  salary_potential_score: number | null;
  job_security_score: number | null;
  creativity_score: number | null;
  social_impact_score: number | null;
  leadership_opportunity_score: number | null;
  travel_score: number | null;
  research_intensity_score: number | null;
  technical_depth_score: number | null;
  is_active: boolean;
  is_featured: boolean;
  data_quality_status: string;
  created_at: string;
  updated_at: string;
  // NW-GCKB-V1 (supabase/migrations-proposed/nw-gckb-v1/0031): optional until the migration is applied.
  origin?: "curated" | "imported";
  occupation_id?: string | null;
  recommendation_ready?: boolean;
  seo_indexable?: boolean;
  profile?: Json | null;
  search_text?: string | null;
};

// NW-GCKB-V1 — occupation registry (admin-only except published occupations and their codes)
type OccupationsRow = {
  id: string;
  occupation_key: string;
  slug: string;
  title: string;
  description: string;
  kind: "occupation" | "specialisation";
  parent_occupation_id: string | null;
  family_key: string;
  isco_code: string | null;
  esco_uri: string | null;
  status: "staged" | "review" | "ready" | "published" | "rejected" | "held_duplicate" | "linked";
  recommendation_ready: boolean;
  seo_indexable: boolean;
  career_id: string | null;
  profile: Json;
  completeness: Json;
  quality: Json;
  enrichment_status: "source_only" | "pending" | "enriched" | "rejected";
  dataset_version: string;
  verified_at: string;
  published_at: string | null;
  created_at: string;
  updated_at: string;
};
type OccupationDatasetsRow = { id: string; source: string; version: string; title: string; licence: string; licence_url: string | null; attribution: string; source_url: string; retrieved_at: string; record_count: number; checksum: string | null; created_at: string };
type OccupationImportRunsRow = { id: string; dataset_id: string; started_at: string; finished_at: string | null; status: string; counts: Json; notes: string | null };
type OccupationMatchCandidatesRow = { occupation_id: string; career_id: string; score: number; reason: string; status: "pending" | "accepted" | "rejected"; reviewed_by: string | null; reviewed_at: string | null };
type OccupationCodesRow = { occupation_id: string; scheme: string; code: string; label: string | null; match_type: string; source: string };

// ---------------------------------------------------------------------------
// career_subject_requirements
// ---------------------------------------------------------------------------
type CareerSubjectRequirementsRow = {
  id: string;
  career_id: string;
  subject_key: string;
  importance: number;
  minimum_strength: number | null;
  created_at: string;
};

// ---------------------------------------------------------------------------
// career_interest_requirements
// ---------------------------------------------------------------------------
type CareerInterestRequirementsRow = {
  id: string;
  career_id: string;
  interest_key: string;
  importance: number;
  created_at: string;
};

// ---------------------------------------------------------------------------
// career_skill_requirements
// ---------------------------------------------------------------------------
type CareerSkillRequirementsRow = {
  id: string;
  career_id: string;
  skill_key: string;
  importance: number;
  recommended_level: string;
  created_at: string;
};

// ---------------------------------------------------------------------------
// career_work_preference_profile
// ---------------------------------------------------------------------------
type CareerWorkPreferenceProfileRow = {
  id: string;
  career_id: string;
  preference_key: string;
  score: number;
  created_at: string;
};

// ---------------------------------------------------------------------------
// career_priority_profile
// ---------------------------------------------------------------------------
type CareerPriorityProfileRow = {
  id: string;
  career_id: string;
  priority_key: string;
  score: number;
  created_at: string;
};

// ---------------------------------------------------------------------------
// career_education_routes
// ---------------------------------------------------------------------------
type CareerEducationRoutesRow = {
  id: string;
  career_id: string;
  education_level: string;
  field_key: string;
  specialization_key: string | null;
  relevance: string;
  notes: string | null;
  created_at: string;
};

// ---------------------------------------------------------------------------
// industries
// ---------------------------------------------------------------------------
type IndustriesRow = {
  id: string;
  industry_key: string;
  name: string;
  description: string | null;
  display_order: number;
  is_active: boolean;
  created_at: string;
  updated_at: string;
};

// ---------------------------------------------------------------------------
// career_industries (junction, composite PK — no id column)
// ---------------------------------------------------------------------------
type CareerIndustriesRow = {
  career_id: string;
  industry_id: string;
  created_at: string;
};

// ---------------------------------------------------------------------------
// career_tags
// ---------------------------------------------------------------------------
type CareerTagsRow = {
  id: string;
  tag_key: string;
  label: string;
  created_at: string;
};

// ---------------------------------------------------------------------------
// career_tag_map (junction, composite PK — no id column)
// ---------------------------------------------------------------------------
type CareerTagMapRow = {
  career_id: string;
  tag_id: string;
  created_at: string;
};

// ---------------------------------------------------------------------------
// career_aliases
// ---------------------------------------------------------------------------
type CareerAliasesRow = {
  id: string;
  career_id: string;
  alias: string;
  normalized_alias: string;
  created_at: string;
};

// ---------------------------------------------------------------------------
// career_related (junction, composite PK — no id column)
// ---------------------------------------------------------------------------
type CareerRelatedRow = {
  career_id: string;
  related_career_id: string;
  display_order: number;
  created_at: string;
};

// ---------------------------------------------------------------------------
// Generic JSON type for jsonb columns (Milestone 7 uses this for
// admin_audit_log.changes/context and applications.deadlines).
// ---------------------------------------------------------------------------
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

// ---------------------------------------------------------------------------
// admin_roles (Milestone 7)
// ---------------------------------------------------------------------------
type AdminRolesRow = {
  user_id: string;
  role: string;
  granted_by: string | null;
  granted_at: string;
  created_at: string;
  updated_at: string;
};

// ---------------------------------------------------------------------------
// counsellors (Milestone 7)
// ---------------------------------------------------------------------------
type CounsellorsRow = {
  id: string;
  user_id: string | null;
  display_name: string;
  email: string | null;
  phone: string | null;
  specializations: string[];
  regions: string[];
  is_active: boolean;
  capacity: number | null;
  internal_notes: string | null;
  created_at: string;
  updated_at: string;
};

// ---------------------------------------------------------------------------
// universities (Milestone 7)
// ---------------------------------------------------------------------------
type UniversitiesRow = {
  id: string;
  name: string;
  slug: string;
  country: string | null;
  city: string | null;
  website: string | null;
  institution_type: string | null;
  summary: string | null;
  accreditation_status: string;
  is_active: boolean;
  is_visible: boolean;
  internal_notes: string | null;
  created_by: string | null;
  updated_by: string | null;
  created_at: string;
  updated_at: string;
  // Milestone 9 additions (supabase/migrations/0006_global_university_course_data.sql PART 2):
  country_id: string | null;
  state_region: string | null;
  street_address: string | null;
  postal_code: string | null;
  admissions_url: string | null;
  international_admissions_url: string | null;
  ownership_type: string | null;
  founding_year: number | null;
  accreditation_organization: string | null;
  ranking: Json;
  study_levels: string[];
  study_modes: string[];
  campus_info: string | null;
  logo_url: string | null;
  international_student_support: string | null;
  scholarships_available: boolean | null;
  application_fee_minor_units: number | null;
  application_fee_currency: string | null;
  publication_status: string;
  data_source: string | null;
  source_url: string | null;
  source_access_date: string | null;
  last_verified_at: string | null;
  verification_status: string;
  merged_into_id: string | null;
  search_vector: unknown;
};

// ---------------------------------------------------------------------------
// courses (Milestone 7)
// ---------------------------------------------------------------------------
type CoursesRow = {
  id: string;
  university_id: string;
  name: string;
  slug: string;
  education_level: string | null;
  field_of_study: string | null;
  duration_text: string | null;
  delivery_mode: string | null;
  campus_location: string | null;
  intake_info: string | null;
  tuition_amount_minor_units: number | null;
  tuition_currency: string;
  tuition_period: string | null;
  entry_requirements_summary: string | null;
  application_url: string | null;
  is_active: boolean;
  is_visible: boolean;
  data_quality_status: string;
  internal_notes: string | null;
  created_at: string;
  updated_at: string;
  // Milestone 9 additions (supabase/migrations/0006_global_university_course_data.sql PART 4):
  campus_id: string | null;
  program_code: string | null;
  subject_area: string | null;
  discipline: string | null;
  qualification_title: string | null;
  award: string | null;
  duration_value: number | null;
  duration_unit: string | null;
  study_pace: string | null;
  teaching_language: string | null;
  tuition_domestic_or_international: string | null;
  additional_fees_summary: string | null;
  application_fee_minor_units: number | null;
  application_fee_currency: string | null;
  course_url: string | null;
  intake_periods: string[];
  min_academic_requirement: string | null;
  english_requirements: Json;
  standardized_test_requirements: Json;
  work_experience_required: string | null;
  portfolio_required: boolean | null;
  interview_required: boolean | null;
  study_gap_policy: string | null;
  additional_documents_required: string[];
  scholarships_available: boolean | null;
  career_outcomes: string | null;
  professional_accreditation: string | null;
  publication_status: string;
  data_source: string | null;
  source_url: string | null;
  last_verified_at: string | null;
  verification_status: string;
  merged_into_id: string | null;
  search_vector: unknown;
};

// ---------------------------------------------------------------------------
// Milestone 9 — Global University and Course Data Platform
// (supabase/migrations/0006_global_university_course_data.sql)
// ---------------------------------------------------------------------------

type CountriesRow = {
  id: string;
  iso_alpha2: string;
  iso_alpha3: string;
  name: string;
  region: string | null;
  subregion: string | null;
  currency_code: string | null;
  default_language: string | null;
  is_active: boolean;
  created_at: string;
  updated_at: string;
};

type CampusesRow = {
  id: string;
  university_id: string;
  name: string;
  country_id: string | null;
  state_region: string | null;
  city: string | null;
  address: string | null;
  latitude: number | null;
  longitude: number | null;
  is_main: boolean;
  is_active: boolean;
  created_by: string | null;
  updated_by: string | null;
  created_at: string;
  updated_at: string;
};

type CourseIntakesRow = {
  id: string;
  course_id: string;
  intake_name: string;
  start_month: number | null;
  start_year: number | null;
  applications_open_at: string | null;
  priority_deadline: string | null;
  final_deadline: string | null;
  international_deadline: string | null;
  capacity_status: string;
  intake_status: string;
  data_source: string | null;
  source_url: string | null;
  last_verified_at: string | null;
  created_at: string;
  updated_at: string;
};

type CourseTuitionFeesRow = {
  id: string;
  course_id: string;
  student_category: string;
  amount_minor_units: number;
  currency_code: string;
  academic_year: string;
  billing_period: string | null;
  mandatory_fees_minor_units: number;
  estimated_living_costs_minor_units: number | null;
  estimated_living_costs_period: string | null;
  data_source: string | null;
  source_url: string | null;
  last_verified_at: string | null;
  created_at: string;
  updated_at: string;
};

type CourseAdmissionRequirementsRow = {
  id: string;
  course_id: string;
  country_context_id: string | null;
  accepted_qualification: string;
  minimum_grade: string | null;
  minimum_gpa: number | null;
  required_subjects: string[];
  language_test: string | null;
  language_test_min_score: number | null;
  standardized_test: string | null;
  standardized_test_min_score: number | null;
  work_experience_required: string | null;
  portfolio_required: boolean;
  interview_required: boolean;
  additional_documents: string[];
  data_source: string | null;
  source_url: string | null;
  last_verified_at: string | null;
  created_at: string;
  updated_at: string;
};

type ScholarshipsRow = {
  id: string;
  scope: string;
  university_id: string | null;
  course_id: string | null;
  name: string;
  eligibility: string | null;
  award_amount_minor_units: number | null;
  award_description: string | null;
  currency_code: string | null;
  deadline: string | null;
  scholarship_url: string | null;
  international_eligible: boolean | null;
  is_active: boolean;
  data_source: string | null;
  source_url: string | null;
  last_verified_at: string | null;
  created_at: string;
  updated_at: string;
};

type EducationDataProvenanceRow = {
  id: string;
  entity_type: string;
  entity_id: string;
  source_provider: string | null;
  source_type: string;
  source_url: string | null;
  source_record_id: string | null;
  retrieved_at: string | null;
  last_verified_at: string | null;
  import_batch_id: string | null;
  raw_record_checksum: string | null;
  verification_status: string;
  data_quality_status: string;
  created_at: string;
  updated_at: string;
};

type EducationImportBatchesRow = {
  id: string;
  entity_type: string;
  file_name: string | null;
  file_size_bytes: number | null;
  status: string;
  total_records: number;
  successful_records: number;
  rejected_records: number;
  warning_count: number;
  dry_run: boolean;
  duplicate_strategy: string;
  started_at: string | null;
  completed_at: string | null;
  initiated_by: string | null;
  raw_file_checksum: string | null;
  notes: string | null;
  created_at: string;
  updated_at: string;
};

type EducationImportRowsRow = {
  id: string;
  import_batch_id: string;
  row_number: number;
  raw_data: Json;
  status: string;
  errors: Json;
  warnings: Json;
  duplicate_of_entity_id: string | null;
  resulting_entity_id: string | null;
  created_at: string;
};

type EducationDuplicateCandidatesRow = {
  id: string;
  entity_type: string;
  primary_entity_id: string;
  candidate_entity_id: string;
  match_score: number;
  match_signals: Json;
  status: string;
  resolved_by: string | null;
  resolved_at: string | null;
  resolution_notes: string | null;
  created_at: string;
};

type EducationSavedItemsRow = {
  id: string;
  student_user_id: string;
  entity_type: string;
  entity_id: string;
  created_at: string;
};

/** NEXTWISE-FREE-TOOLS-V1 (0028) — a reviewed scholarship programme. Amounts and dates only as the official page publishes them. */
export type FreeToolScholarshipRow = {
  id: string;
  slug: string;
  name: string;
  provider: string;
  destination_country: string;
  degree_levels: string[];
  fields: string[];
  nationality_eligibility: string;
  open_to_indian_nationals: "yes" | "no" | "some" | "check";
  funding_type: "full" | "partial" | "tuition_waiver" | "stipend" | "one_off";
  funding_details: string;
  funding_currency: string | null;
  application_period: string | null;
  opens_on: string | null;
  closes_on: string | null;
  language_requirements: string | null;
  restrictions: string | null;
  official_url: string;
  source_url: string;
  last_verified_at: string;
  verified_by: string;
  status: "draft" | "published" | "archived";
  created_at: string;
  updated_at: string;
};

type EducationIntakeInterestsRow = {
  id: string;
  student_user_id: string;
  course_intake_id: string;
  created_at: string;
};

type EducationCourseSharesRow = {
  id: string;
  student_user_id: string;
  course_id: string;
  counsellor_id: string | null;
  message: string | null;
  created_at: string;
};

// ---------------------------------------------------------------------------
// admin_student_meta / admin_student_notes (Milestone 7)
// ---------------------------------------------------------------------------
type AdminStudentMetaRow = {
  student_user_id: string;
  status: string;
  assigned_counsellor_id: string | null;
  created_at: string;
  updated_at: string;
};

type AdminStudentNotesRow = {
  id: string;
  student_user_id: string;
  author_user_id: string | null;
  note: string;
  created_at: string;
};

// ---------------------------------------------------------------------------
// leads / lead_status_history (Milestone 7)
// ---------------------------------------------------------------------------
type LeadsRow = {
  id: string;
  full_name: string;
  email: string | null;
  phone: string | null;
  source: string | null;
  campaign: string | null;
  stage: string;
  priority: string;
  assigned_counsellor_id: string | null;
  next_follow_up_date: string | null;
  last_contact_date: string | null;
  consent_marketing: boolean;
  notes: string | null;
  converted_student_user_id: string | null;
  utm_source: string | null;
  utm_medium: string | null;
  utm_campaign: string | null;
  landing_page: string | null;
  created_at: string;
  updated_at: string;
};

type LeadStatusHistoryRow = {
  id: string;
  lead_id: string;
  from_stage: string | null;
  to_stage: string;
  changed_by: string | null;
  note: string | null;
  created_at: string;
};

// ---------------------------------------------------------------------------
// applications / application_status_history (Milestone 7)
// ---------------------------------------------------------------------------
type ApplicationsRow = {
  id: string;
  student_user_id: string;
  university_id: string | null;
  course_id: string | null;
  /** Milestone 16 — optional real FK to course_intakes. */
  course_intake_id: string | null;
  assigned_counsellor_id: string | null;
  stage: string;
  intake: string | null;
  submission_date: string | null;
  decision_status: string;
  offer_type: string | null;
  deadlines: Json;
  next_action: string | null;
  next_action_date: string | null;
  last_contact_date: string | null;
  internal_notes: string | null;
  /** Milestone 16 — the student's own note; never the same thing as internal_notes above. */
  student_note: string | null;
  /** Milestone 16 — set atomically on the stage -> 'submitted' transition. */
  submitted_at: string | null;
  /** Milestone 16 — set atomically on a terminal decision ('offer_received'/'rejected'). */
  decision_at: string | null;
  /** Milestone 16 — set atomically on the stage -> 'withdrawn' transition. */
  withdrawn_at: string | null;
  created_at: string;
  updated_at: string;
};

type ApplicationStatusHistoryRow = {
  id: string;
  application_id: string;
  from_status: string | null;
  to_status: string;
  changed_by: string | null;
  note: string | null;
  /** Milestone 16 — defaults to 'system' at the database level for pre-existing rows. */
  actor_type: string;
  /** Milestone 16 — the only free-text field on this row ever shown to the student. */
  student_visible_message: string | null;
  created_at: string;
};

// ---------------------------------------------------------------------------
// application_documents (Milestone 17 v2 — see
// 0018_application_documents_foundation.sql)
// ---------------------------------------------------------------------------
type ApplicationDocumentsRow = {
  id: string;
  application_id: string;
  document_type: string;
  original_filename: string;
  storage_path: string;
  mime_type: string;
  file_size_bytes: number;
  display_label: string | null;
  is_current: boolean;
  /** Milestone 17 (v2) — non-load-bearing audit distinction only; null = retired by replacement, non-null = explicit removal. Never used for authorization. */
  removed_at: string | null;
  /** Milestone 18 — staff review state for the CURRENT row only. Defaults to 'pending_review' on every insert (including a replacement upload) at the database level — see 0020_application_processing_workspace.sql PART 1. */
  review_status: string;
  reviewed_at: string | null;
  reviewed_by: string | null;
  /** Milestone 18 — INTERNAL staff-only. Never returned by any student-facing RPC. */
  review_note: string | null;
  /** Milestone 18 — STUDENT-FACING. Kept in a separate column from review_note. Cleared whenever review_status is not 'needs_correction'. */
  correction_message: string | null;
  created_at: string;
  updated_at: string;
};

// ---------------------------------------------------------------------------
// application_checklist_items (Milestone 18 — see
// 0020_application_processing_workspace.sql PART 4)
// ---------------------------------------------------------------------------
type ApplicationChecklistItemsRow = {
  id: string;
  application_id: string;
  item_key: string;
  completed_at: string | null;
  completed_by: string | null;
  created_at: string;
  updated_at: string;
};

// ---------------------------------------------------------------------------
// application_internal_notes (Milestone 18 — see
// 0020_application_processing_workspace.sql PART 5). Mirrors
// admin_student_notes' shape exactly, keyed by application_id instead of
// student_user_id.
// ---------------------------------------------------------------------------
type ApplicationInternalNotesRow = {
  id: string;
  application_id: string;
  author_user_id: string | null;
  note: string;
  created_at: string;
};

// ---------------------------------------------------------------------------
// application_submissions / application_submission_documents (Milestone 19
// — see 0021_application_submission_tracking.sql). Both rows are IMMUTABLE
// once inserted — neither table has an updated_at column or an UPDATE
// policy, and no code path in this codebase ever issues an UPDATE against
// either table after creation.
// ---------------------------------------------------------------------------
type ApplicationSubmissionsRow = {
  id: string;
  application_id: string;
  submitted_at: string;
  /** Milestone 19 — always server-derived from auth.uid(). STAFF-ONLY — never returned by get_my_application_submission(). */
  submitted_by_user_id: string | null;
  submission_method: string;
  platform_name: string | null;
  external_reference: string | null;
  /** Milestone 19 — STAFF-ONLY, never returned by get_my_application_submission(). */
  external_url: string | null;
  /** Milestone 19 — STAFF-ONLY free text. Never returned by any student-facing RPC. */
  internal_note: string | null;
  application_stage_at_submission: string;
  university_id: string | null;
  university_label: string | null;
  course_id: string | null;
  course_label: string | null;
  course_intake_id: string | null;
  intake_label: string | null;
  created_at: string;
};

type ApplicationSubmissionDocumentsRow = {
  id: string;
  submission_id: string;
  /** Milestone 19 — references the EXACT application_documents row snapshotted, never a document type alone. ON DELETE RESTRICT at the database level. */
  application_document_id: string;
  /** Milestone 19 — denormalized from application_documents.document_type at snapshot time; see the migration's own PART 2 comment for why. */
  document_type: string;
  created_at: string;
};

// ---------------------------------------------------------------------------
// application_tasks — NW06 — PROPOSED, NOT YET APPLIED to any database (see
// supabase/migrations-proposed/NW06_application_tasks.sql). Declared here
// ahead of being applied, same convention NW05.3 already established above
// for student_mark_section_self_entered — so the typed `.from("application_
// tasks")`/RPC call sites compile today and need no further edit once a
// founder/admin applies the migration. Column order/names copied verbatim
// from the migration's PART 1 `create table`.
// ---------------------------------------------------------------------------
type ApplicationTasksRow = {
  id: string;
  application_id: string;
  task_type: string;
  status: string;
  title: string;
  description: string | null;
  due_date: string | null;
  related_document_type: string | null;
  external_payment_amount_minor_units: number | null;
  external_payment_currency: string | null;
  external_payment_payee: string | null;
  external_payment_instructions: string | null;
  external_payment_reference: string | null;
  /** STUDENT-FACING. Set only via student_complete_application_task(). */
  student_note: string | null;
  student_completed_at: string | null;
  evidence_document_id: string | null;
  /** STAFF-ONLY. Never returned by get_my_application_tasks()/get_my_open_application_tasks(). */
  verified_at: string | null;
  verified_by: string | null;
  /** STAFF-ONLY. Never returned by any student-facing RPC. */
  staff_note: string | null;
  cancelled_at: string | null;
  cancelled_by: string | null;
  created_by: string | null;
  created_at: string;
  updated_at: string;
};

// ---------------------------------------------------------------------------
// recommendation_drafts / recommendation_draft_versions (NW07.6 — PROPOSED,
// NOT YET APPLIED: supabase/migrations-proposed/
// NW07_counsellor_studio_foundation.sql PART 2). Column order/names copied
// verbatim from the migration's own `create table` statements. RPC-only —
// no plain insert/update/delete from the Supabase client against either
// table, for any role.
// ---------------------------------------------------------------------------
type RecommendationDraftsRow = {
  id: string;
  student_user_id: string;
  recommendation_type: string | null;
  title: string;
  status: string;
  current_version_id: string | null;
  created_by: string;
  author_counsellor_id: string | null;
  submitted_at: string | null;
  submitted_by: string | null;
  /** STAFF-ONLY. Never returned by get_my_recommendation_reports()/get_my_recommendation_report_content(). */
  review_notes: string | null;
  reviewed_at: string | null;
  reviewed_by: string | null;
  approved_at: string | null;
  approved_by: string | null;
  /** CC-15 (proposed NW-F01 03): the exact version an approval applies to. */
  approved_version_id?: string | null;
  released_at: string | null;
  released_by: string | null;
  archived_at: string | null;
  archived_by: string | null;
  created_at: string;
  updated_at: string;
};

type RecommendationDraftVersionsRow = {
  id: string;
  draft_id: string;
  version_number: number;
  content: Json;
  authored_by: string | null;
  created_at: string;
};

// ---------------------------------------------------------------------------
// ai_generation_runs / ai_usage_settings (NW09 — PROPOSED, NOT YET APPLIED:
// supabase/migrations-proposed/NW09_ai_career_intelligence.sql, which itself
// depends on NW07). Columns copied from that migration's `create table`
// statements. RPC-only writes; staff-only reads.
// ---------------------------------------------------------------------------
type AiGenerationRunsRow = {
  id: string;
  task: string;
  student_user_id: string;
  requested_by: string | null;
  requested_by_role: string | null;
  idempotency_key: string;
  provider: string;
  model: string;
  prompt_version: string;
  report_schema_version: string;
  data_class: string;
  status: string;
  reason: string | null;
  input_tokens: number;
  output_tokens: number;
  reserved_cost_usd: number;
  estimated_cost_usd: number;
  attempts: number;
  latency_ms: number;
  consent_confirmed: boolean;
  // NW09.2 — PROPOSED (supabase/migrations-proposed/NW09_2_openai_live_pilot.sql).
  consent_id?: string | null;
  provider_response_id?: string | null;
  cached_input_tokens?: number;
  reasoning_tokens?: number;
  regenerates_run_id: string | null;
  regeneration_reason: string | null;
  draft_id: string | null;
  report: Json | null;
  report_purged_at: string | null;
  created_at: string;
  completed_at: string | null;
};

type AiUsageSettingsRow = {
  id: number;
  per_staff_daily: number;
  per_student_daily: number;
  global_daily: number;
  monthly_budget_usd: number;
  updated_at: string;
  updated_by: string | null;
  // NW09.2 — PROPOSED.
  paid_max_runs?: number;
  paid_total_budget_usd?: number;
  real_student_processing_approved?: boolean;
  real_student_approval_reference?: string | null;
  real_student_approved_at?: string | null;
  real_student_approved_by?: string | null;
};

// NW09.2 — PROPOSED (NW09_2_openai_live_pilot.sql). Staff-only; RPC-only writes.
type StudentAiProcessingConsentsRow = {
  id: string;
  student_user_id: string;
  scope: string;
  consenting_party: string;
  method: string;
  evidence_reference: string;
  notes: string | null;
  given_on: string;
  recorded_by: string | null;
  recorded_by_role: string | null;
  recorded_at: string;
  withdrawn_at: string | null;
  withdrawn_by: string | null;
  withdrawal_reason: string | null;
};

// ---------------------------------------------------------------------------
// payments (Milestone 7 — operational tracking only, see 0004 migration)
// ---------------------------------------------------------------------------
type PaymentsRow = {
  id: string;
  student_user_id: string | null;
  application_id: string | null;
  invoice_reference: string | null;
  amount_minor_units: number;
  currency: string;
  payment_type: string | null;
  payment_method_label: string | null;
  status: string;
  due_date: string | null;
  paid_date: string | null;
  external_transaction_reference: string | null;
  refund_status: string;
  refund_amount_minor_units: number | null;
  internal_notes: string | null;
  created_by: string | null;
  created_at: string;
  updated_at: string;
};

// ---------------------------------------------------------------------------
// agreements (Milestone 7)
// ---------------------------------------------------------------------------
type AgreementsRow = {
  id: string;
  agreement_type: string;
  student_user_id: string | null;
  lead_id: string | null;
  counsellor_id: string | null;
  university_id: string | null;
  version: string | null;
  status: string;
  effective_date: string | null;
  expiry_date: string | null;
  document_reference_url: string | null;
  signature_status: string;
  // Milestone 11-A (F-123) — see 0012_electronic_stamping_and_assisted_onboarding.sql PART 2.
  stamp_sign_sequence: string | null;
  stamp_status: string;
  internal_notes: string | null;
  created_at: string;
  updated_at: string;
};

// ---------------------------------------------------------------------------
// agreement_versions / signature_requests / signature_webhook_events
// (Milestone 10 — Electronic Signature Integration, F-122)
// ---------------------------------------------------------------------------
type AgreementVersionsRow = {
  id: string;
  agreement_id: string;
  version_number: number;
  content_reference_url: string | null;
  content_notes: string | null;
  status: string;
  created_by: string | null;
  created_at: string;
  updated_at: string;
};

type SignatureRequestsRow = {
  id: string;
  agreement_id: string;
  agreement_version_id: string;
  provider: string;
  provider_request_id: string | null;
  status: string;
  signer_user_id: string | null;
  signer_name: string;
  signer_email: string;
  requested_at: string | null;
  sent_at: string | null;
  viewed_at: string | null;
  signed_at: string | null;
  declined_at: string | null;
  cancelled_at: string | null;
  expired_at: string | null;
  signed_document_storage_path: string | null;
  provider_metadata: Json;
  created_by: string | null;
  created_at: string;
  updated_at: string;
};

type SignatureWebhookEventsRow = {
  id: string;
  provider: string;
  event_id: string;
  event_type: string;
  processing_status: string;
  related_signature_request_id: string | null;
  related_agreement_id: string | null;
  diagnostic_message: string | null;
  payload_summary: Json | null;
  created_at: string;
  processed_at: string | null;
};

// ---------------------------------------------------------------------------
// stamp_requests / stamp_webhook_events (Milestone 11-A — Electronic
// Stamping, F-123). See 0012_electronic_stamping_and_assisted_onboarding.sql.
// ---------------------------------------------------------------------------
type StampRequestsRow = {
  id: string;
  agreement_id: string;
  agreement_version_id: string;
  provider: string;
  provider_request_id: string | null;
  status: string;
  jurisdiction: string | null;
  state: string | null;
  document_type: string | null;
  stamp_value: number | null;
  currency: string;
  requested_at: string | null;
  processing_at: string | null;
  completed_at: string | null;
  failed_at: string | null;
  cancelled_at: string | null;
  expired_at: string | null;
  stamped_document_storage_path: string | null;
  provider_metadata: Json;
  created_by: string | null;
  created_at: string;
  updated_at: string;
};

type StampWebhookEventsRow = {
  id: string;
  provider: string;
  event_id: string;
  event_type: string;
  processing_status: string;
  related_stamp_request_id: string | null;
  related_agreement_id: string | null;
  diagnostic_message: string | null;
  payload_summary: Json | null;
  created_at: string;
  processed_at: string | null;
};

// ---------------------------------------------------------------------------
// discovery_sessions / discovery_session_workspace /
// student_profile_section_provenance / student_recommendation_verifications
// (Milestone 11-B/C — Assisted Onboarding Revision). See
// 0013_assisted_onboarding_and_recommendation_readiness.sql.
// ---------------------------------------------------------------------------
type DiscoverySessionsRow = {
  id: string;
  student_user_id: string;
  session_type: string;
  status: string;
  assigned_counsellor_id: string | null;
  preferred_contact_method: string | null;
  preferred_time_range: string | null;
  preferred_language: string | null;
  student_notes: string | null;
  scheduled_at: string | null;
  completed_at: string | null;
  cancelled_at: string | null;
  cancellation_reason: string | null;
  created_at: string;
  updated_at: string;
};

type DiscoverySessionWorkspaceRow = {
  session_id: string;
  student_basics: Json;
  academics: Json;
  interests: Json;
  goals: Json;
  budget_financial: Json;
  parent_sponsor_input: Json;
  student_uncertainty: Json;
  counsellor_notes: string | null;
  recommendation_readiness_notes: Json;
  missing_information: string[];
  updated_by: string | null;
  created_at: string;
  updated_at: string;
};

type StudentProfileSectionProvenanceRow = {
  student_user_id: string;
  section_key: string;
  provenance: string;
  verified_by_counsellor_id: string | null;
  verified_at: string | null;
  last_updated_by: string | null;
  note: string | null;
  updated_at: string;
};

type StudentRecommendationVerificationsRow = {
  student_user_id: string;
  recommendation_type: string;
  verified_by_counsellor_id: string;
  verified_at: string;
  note: string | null;
};

// ---------------------------------------------------------------------------
// content_items (Milestone 7 CMS)
// ---------------------------------------------------------------------------
type ContentItemsRow = {
  id: string;
  content_type: string;
  slug: string;
  content_key: string | null;
  locale: string;
  title: string;
  body: string;
  status: string;
  sort_order: number;
  published_at: string | null;
  editor_user_id: string | null;
  created_at: string;
  updated_at: string;
};

// ---------------------------------------------------------------------------
// conversion_events (Milestone 7)
// ---------------------------------------------------------------------------
type ConversionEventsRow = {
  id: string;
  lead_id: string | null;
  student_user_id: string | null;
  event_name: string;
  source: string | null;
  medium: string | null;
  campaign: string | null;
  landing_page: string | null;
  referral_label: string | null;
  occurred_at: string;
  created_at: string;
};

// ---------------------------------------------------------------------------
// admin_audit_log (Milestone 7)
// ---------------------------------------------------------------------------
type AdminAuditLogRow = {
  id: string;
  actor_user_id: string | null;
  actor_role: string | null;
  action: string;
  entity_type: string;
  entity_id: string | null;
  summary: string;
  changes: Json | null;
  context: Json | null;
  created_at: string;
};

// ---------------------------------------------------------------------------
// Milestone 8 — Payments, Invoicing and Receipts (0005_payments_billing.sql)
// ---------------------------------------------------------------------------
type BillingSettingsRow = {
  id: number;
  legal_entity_name: string | null;
  business_address: string | null;
  support_email: string | null;
  support_phone: string | null;
  gst_registered: boolean;
  gstin: string | null;
  default_tax_rate_bps: number | null;
  invoice_footer_note: string | null;
  updated_by: string | null;
  created_at: string;
  updated_at: string;
};

type InvoicesRow = {
  id: string;
  invoice_number: string | null;
  student_user_id: string | null;
  application_id: string | null;
  status: string;
  currency: string;
  subtotal_minor_units: number;
  discount_minor_units: number;
  tax_minor_units: number;
  total_minor_units: number;
  issue_date: string | null;
  due_date: string | null;
  internal_notes: string | null;
  student_notes: string | null;
  billing_snapshot: Json | null;
  void_reason: string | null;
  created_by: string | null;
  issued_by: string | null;
  issued_at: string | null;
  paid_at: string | null;
  voided_by: string | null;
  voided_at: string | null;
  created_at: string;
  updated_at: string;
  // Milestone 10 — additive, nullable (0007_nextwise_pricing_offers.sql PART 6).
  pricing_plan_id: string | null;
  pricing_offer_id: string | null;
};

type InvoiceLineItemsRow = {
  id: string;
  invoice_id: string;
  description: string;
  quantity: number;
  unit_amount_minor_units: number;
  discount_minor_units: number;
  tax_rate_bps: number | null;
  tax_minor_units: number;
  line_total_minor_units: number;
  sort_order: number;
  created_at: string;
};

type PaymentAttemptsRow = {
  id: string;
  invoice_id: string;
  provider: string;
  provider_order_id: string | null;
  idempotency_key: string;
  status: string;
  amount_minor_units: number;
  currency: string;
  created_by: string | null;
  created_at: string;
  updated_at: string;
};

type PaymentTransactionsRow = {
  id: string;
  payment_attempt_id: string;
  provider_payment_id: string | null;
  is_manual: boolean;
  status: string;
  amount_minor_units: number;
  amount_refunded_minor_units: number;
  currency: string;
  method_category: string | null;
  captured_at: string | null;
  failure_reason: string | null;
  raw_status: string | null;
  recorded_by: string | null;
  created_at: string;
  updated_at: string;
};

type RefundsRow = {
  id: string;
  payment_transaction_id: string;
  invoice_id: string;
  provider_refund_id: string | null;
  amount_minor_units: number;
  status: string;
  reason: string | null;
  initiated_by: string | null;
  // Milestone 13 — Refund Operations lifecycle columns, added by
  // supabase/migrations/0016_refund_operations.sql PART 1.
  reviewed_by: string | null;
  reviewed_at: string | null;
  approved_by: string | null;
  approved_at: string | null;
  rejected_by: string | null;
  rejected_at: string | null;
  rejection_reason: string | null;
  cancelled_by: string | null;
  cancelled_at: string | null;
  finalized_at: string | null;
  created_at: string;
  updated_at: string;
};

type PaymentWebhookEventsRow = {
  id: string;
  provider: string;
  event_id: string;
  event_type: string;
  processing_status: string;
  related_invoice_id: string | null;
  related_payment_attempt_id: string | null;
  related_payment_transaction_id: string | null;
  diagnostic_message: string | null;
  payload_summary: Json | null;
  created_at: string;
  processed_at: string | null;
};

type PaymentRequestTokensRow = {
  id: string;
  invoice_id: string;
  token_hash: string;
  expires_at: string;
  created_by: string | null;
  created_at: string;
  revoked_at: string | null;
};

// ---------------------------------------------------------------------------
// Milestone 9 — Audit + Outcome Instrumentation (0010_product_events_and_outcomes.sql)
// ---------------------------------------------------------------------------

type ProductEventsRow = {
  id: string;
  event_name: string;
  user_id: string | null;
  session_id: string | null;
  anonymous_id: string | null;
  source: string | null;
  path: string | null;
  feature: string | null;
  entity_type: string | null;
  entity_id: string | null;
  properties: Json;
  utm_source: string | null;
  utm_medium: string | null;
  utm_campaign: string | null;
  utm_content: string | null;
  utm_term: string | null;
  occurred_at: string;
  created_at: string;
};

type StudentOutcomesRow = {
  id: string;
  student_user_id: string;
  journey_stage: string;
  outcome_status: string;
  target_career_id: string | null;
  target_course_id: string | null;
  target_university_id: string | null;
  final_application_id: string | null;
  destination_country: string | null;
  application_count: number;
  offer_count: number;
  final_decision_status: string | null;
  outcome_source: string;
  recorded_by: string | null;
  metadata: Json;
  recorded_at: string;
  updated_at: string;
};

// ---------------------------------------------------------------------------
// Milestone 10 — NextWise Pricing & Offers (0007_nextwise_pricing_offers.sql)
// ---------------------------------------------------------------------------

type PricingPlansRow = {
  id: string;
  slug: string;
  category: string;
  internal_name: string;
  display_order: number;
  is_recommended: boolean;
  is_active: boolean;
  current_version_id: string | null;
  created_by: string | null;
  updated_by: string | null;
  created_at: string;
  updated_at: string;
};

type PricingPlanVersionsRow = {
  id: string;
  plan_id: string;
  version_number: number;
  public_title: string;
  short_description: string | null;
  detailed_description: string | null;
  currency: string;
  amount_minor_units: number;
  payment_type: string;
  billing_interval: string | null;
  included_services: Json;
  exclusions: Json;
  cta_text: string | null;
  tax_status: string;
  status: string;
  effective_from: string | null;
  effective_until: string | null;
  created_by: string | null;
  updated_by: string | null;
  created_at: string;
  updated_at: string;
  // Milestone 11 — 0008_pricing_inclusions_and_presentation.sql PART 2.
  session_count: number | null;
  session_duration_note: string | null;
  audience_label: string | null;
  university_shortlist_limit: number | null;
  application_support_limit: number | null;
  sop_review_rounds: number | null;
  scholarship_support_note: string | null;
  mock_interview_count: number | null;
  counsellor_tier: string | null;
  support_duration_note: string | null;
};

// Milestone 11 — 0008_pricing_inclusions_and_presentation.sql PART 1.
type PricingPlanInclusionsRow = {
  id: string;
  plan_version_id: string;
  display_order: number;
  title: string;
  explanation: string | null;
  category: string | null;
  numeric_allowance: number | null;
  unit: string | null;
  is_highlight: boolean;
  is_active: boolean;
  created_by: string | null;
  updated_by: string | null;
  created_at: string;
  updated_at: string;
};

type PricingOffersRow = {
  id: string;
  plan_id: string;
  public_offer_name: string;
  internal_description: string | null;
  discount_type: string;
  discount_percent_bps: number | null;
  discount_amount_minor_units: number | null;
  discount_currency: string | null;
  starts_at: string;
  ends_at: string;
  is_active: boolean;
  status: string;
  coupon_code: string | null;
  max_redemptions: number | null;
  per_user_limit: number | null;
  redemption_count: number;
  created_by: string | null;
  updated_by: string | null;
  created_at: string;
  updated_at: string;
};

type PricingPurchasesRow = {
  id: string;
  student_user_id: string | null;
  plan_id: string | null;
  plan_version_id: string | null;
  plan_name_at_purchase: string;
  included_services_at_purchase: Json;
  original_amount_minor_units: number;
  discount_minor_units: number;
  tax_minor_units: number;
  final_amount_minor_units: number;
  currency: string;
  offer_id: string | null;
  coupon_code_used: string | null;
  invoice_id: string | null;
  purchased_at: string;
  // Milestone 11 — 0008_pricing_inclusions_and_presentation.sql PART 4.
  session_count_at_purchase: number | null;
  inclusions_at_purchase: Json;
  presentation_limits_at_purchase: Json;
};

type PricingAnalyticsEventsRow = {
  id: string;
  event_type: string;
  plan_id: string | null;
  offer_id: string | null;
  student_user_id: string | null;
  session_ref: string | null;
  occurred_at: string;
};

// ---------------------------------------------------------------------------
// Trusted Global Course Search — 0009_trusted_course_search.sql
// ---------------------------------------------------------------------------
type ExternalSearchProvidersRow = {
  id: string;
  slug: string;
  display_name: string;
  country_code: string | null;
  region: string | null;
  provider_type: string;
  official_domain: string;
  base_url: string;
  fallback_url: string | null;
  strategy: string;
  description: string | null;
  warning_text: string | null;
  warning_effective_at: string | null;
  warning_review_at: string | null;
  language: string | null;
  active: boolean;
  last_verified_at: string | null;
  verified_by: string | null;
  supported_degree_levels: string[];
  created_at: string;
  updated_at: string;
};

type ExternalSearchMappingsRow = {
  id: string;
  provider_id: string;
  canonical_subject_id: string;
  degree_level: string;
  destination_country_code: string;
  verified_url: string | null;
  provider_subject_code: string | null;
  provider_degree_code: string | null;
  search_term: string | null;
  manual_instructions: string | null;
  mapping_status: string;
  last_verified_at: string | null;
  verified_by: string | null;
  created_at: string;
  updated_at: string;
};

type ExternalSearchClicksRow = {
  id: string;
  provider_id: string;
  mapping_id: string | null;
  canonical_subject_id: string | null;
  degree_level: string | null;
  destination_country_code: string | null;
  source_page: string;
  event_type: string;
  user_id: string | null;
  session_ref: string | null;
  occurred_at: string;
};

export interface Database {
  public: {
    // No views or functions are defined for this project — these two
    // entries still have to exist (with exactly this shape) for the
    // Supabase client's generic inference to resolve `Tables` correctly.
    // Omitting them makes the whole `public` schema fail its internal
    // `extends GenericSchema` check and every table silently collapses to
    // `never`, which is what caused every `student_*` query result and
    // insert/update payload to type-error while `profiles` (whose call
    // sites never destructured a row field directly) stayed silent.
    Views: { [_ in never]: never };
    // Milestone 7 adds exactly one RPC: record_admin_audit_log (the only
    // write path into admin_audit_log — see 0004_admin_system.sql PART 11
    // and src/lib/admin/audit.ts). Args/Returns here match its SQL
    // signature exactly.
    Functions: {
      // NW-GCKB-V1 (0031): Career Explorer search and publication.
      search_careers: {
        Args: { p_query?: string | null; p_family?: string | null; p_industry?: string | null; p_tag?: string | null; p_limit?: number; p_offset?: number };
        Returns: { id: string; career_key: string; family_id: string; title: string; short_title: string | null; slug: string; summary: string; is_featured: boolean; origin: string; total: number }[];
      };
      career_family_counts: { Args: Record<string, never>; Returns: { family_id: string; careers: number }[] };
      publish_occupations: { Args: { p_limit?: number }; Returns: Json };
      apply_accepted_occupation_matches: { Args: Record<string, never>; Returns: number };
      unpublish_occupations: { Args: { p_keys?: string[] | null }; Returns: number };
      // Free Tools V1 (supabase/migrations-proposed/free-tools-v1/0028): admin review of Scholarship Explorer records.
      free_tool_scholarship_review: { Args: { p_id: string; p_action: "rechecked" | "publish" | "archive"; p_note?: string | null }; Returns: undefined };
      // Document Hub V1.0 (supabase/migrations-proposed/document-hub-v1/0027). JSON results are parsed and
      // narrowed in src/lib/supabase/document-hub.ts.
      document_hub_get_mine: { Args: Record<string, never>; Returns: Json };
      document_hub_create_my_upload: {
        Args: {
          p_document_type: string;
          p_application_id: string | null;
          p_slot: number;
          p_variant: string | null;
          p_file_name: string;
          p_mime: string;
          p_size: number;
          p_request_key: string;
        };
        Returns: Json;
      };
      document_hub_finalise_my_upload: { Args: { p_intent_id: string }; Returns: Json };
      document_hub_open_file: { Args: { p_file_id: string }; Returns: Json };
      document_hub_mark_notifications_read: { Args: { p_ids: string[] | null }; Returns: number };
      document_hub_staff_get: { Args: { p_student: string }; Returns: Json };
      document_hub_staff_review: {
        Args: { p_document_id: string; p_file_id: string; p_to_status: string; p_message: string | null };
        Returns: Json;
      };
      document_hub_staff_set_requirement: {
        Args: {
          p_student: string;
          p_document_type: string;
          p_application_id: string | null;
          p_stage: string;
          p_mode: string;
          p_note: string | null;
        };
        Returns: string;
      };
      document_hub_staff_remove_requirement: { Args: { p_requirement_id: string }; Returns: undefined };
      document_hub_staff_create_share: {
        Args: {
          p_student: string;
          p_document_type: string;
          p_title: string;
          p_issuer_type: string;
          p_issuer_name: string;
          p_university_id: string | null;
          p_application_id: string | null;
          p_programme: string | null;
          p_offer_type: string | null;
          p_note: string | null;
          p_file_name: string;
          p_mime: string;
          p_size: number;
          p_idempotency_key: string;
        };
        Returns: Json;
      };
      document_hub_staff_finalise_share_upload: { Args: { p_intent_id: string }; Returns: Json };
      document_hub_staff_publish: { Args: { p_shared_document_id: string; p_confirm_student: string }; Returns: Json };
      document_hub_staff_withdraw: { Args: { p_shared_document_id: string; p_reason: string }; Returns: undefined };
      document_hub_admin_set_uploads: { Args: { p_enabled: boolean }; Returns: Json };
      record_admin_audit_log: {
        Args: {
          p_action: string;
          p_entity_type: string;
          p_entity_id: string | null;
          p_summary: string;
          p_changes?: Json | null;
          p_context?: Json | null;
        };
        Returns: string;
      };
      // Milestone 8 — see 0005_payments_billing.sql for full documentation
      // of each function's authorization/verification behavior.
      create_pricing_quote: {
        Args: { p_plan_slug: string; p_additional_universities: number };
        Returns: Json;
      };
      next_invoice_number: {
        Args: Record<string, never>;
        Returns: string;
      };
      recompute_invoice_status: {
        Args: { p_invoice_id: string };
        Returns: InvoicesRow;
      };
      verify_checkout_payment: {
        Args: {
          p_payment_attempt_id: string;
          p_provider_payment_id: string;
          p_provider_order_id: string;
          p_signature: string;
        };
        Returns: PaymentAttemptsRow;
      };
      apply_webhook_event: {
        Args: { p_raw_body: string; p_signature: string };
        Returns: Json;
      };
      // Milestone 13 — Refund Operations — see
      // 0016_refund_operations.sql PART 4/5 for full documentation of each
      // function's authorization/locking/exactly-once behavior.
      claim_refund_for_processing: {
        Args: { p_refund_id: string };
        Returns: Json;
      };
      finalize_refund: {
        Args: { p_refund_id: string; p_provider_refund_id: string | null; p_outcome: string };
        Returns: Json;
      };
      // Milestone 10 — see 0007_nextwise_pricing_offers.sql PART 7.
      // CC-18 (proposed 05): authoritative pre-order charge check; null = allowed.
      check_invoice_charge: {
        Args: { p_invoice_id: string; p_amount: number; p_currency: string };
        Returns: string | null;
      };
      purchase_pricing_plan: {
        Args: {
          p_plan_id: string;
          p_offer_id?: string | null;
          p_coupon_code?: string | null;
        };
        Returns: Json;
      };
      // Milestone 10 — Electronic Signature Integration (F-122) — see
      // 0011_electronic_signature.sql for full documentation of each
      // function's authorization/verification behavior.
      create_signature_request: {
        Args: {
          p_agreement_version_id: string;
          p_signer_name: string;
          p_signer_email: string;
          p_provider?: string;
        };
        Returns: SignatureRequestsRow;
      };
      apply_signature_webhook_event: {
        Args: { p_raw_body: string; p_signature: string };
        Returns: Json;
      };
      set_signature_document_path: {
        Args: { p_provider: string; p_provider_request_id: string; p_storage_path: string };
        Returns: Json;
      };
      // Milestone 11-A — Electronic Stamping (F-123) — see
      // 0012_electronic_stamping_and_assisted_onboarding.sql for full
      // documentation of each function's authorization/verification
      // behavior.
      create_stamp_request: {
        Args: {
          p_agreement_version_id: string;
          p_jurisdiction?: string | null;
          p_state?: string | null;
          p_document_type?: string | null;
          p_provider?: string;
        };
        Returns: StampRequestsRow;
      };
      apply_stamp_webhook_event: {
        Args: { p_raw_body: string; p_signature: string };
        Returns: Json;
      };
      set_stamp_document_path: {
        Args: { p_provider: string; p_provider_request_id: string; p_storage_path: string };
        Returns: Json;
      };
      // Milestone 16 — Student Application Workflow — see
      // 0017_student_application_workflow.sql PART 3 for full documentation
      // of each function's ownership/locking/validation behavior.
      //
      // SECURITY PATCH (v3 — database-boundary hardening): both Returns
      // types below are narrowed from ApplicationsRow (the full row,
      // including internal_notes/assigned_counsellor_id/last_contact_date)
      // to the exact narrow RETURNS TABLE shape the SQL function now
      // actually returns — see 0017's own comments on each function.
      student_advance_application: {
        Args: { p_application_id: string; p_action: string };
        Returns: {
          id: string;
          stage: string;
          submitted_at: string | null;
          withdrawn_at: string | null;
          updated_at: string;
        }[];
      };
      student_update_application_note: {
        Args: { p_application_id: string; p_note: string | null };
        Returns: {
          id: string;
          student_note: string | null;
          updated_at: string;
        }[];
      };
      // Milestone 16 (post-review security patch) — 0017's PART 4.1. The
      // ONLY way a student reads their own application_status_history rows;
      // its Returns type here is intentionally NOT ApplicationStatusHistoryRow
      // — it structurally excludes `note`/`changed_by`, matching the SQL
      // function's own RETURNS TABLE column list exactly.
      get_my_application_status_history: {
        Args: { p_application_id: string };
        Returns: {
          id: string;
          from_status: string | null;
          to_status: string;
          actor_type: string;
          student_visible_message: string | null;
          created_at: string;
        }[];
      };
      // Milestone 16 (v3 patch) — 0017's PART 8. The ONLY way a student
      // reads their own application row(s) directly. Returns type is
      // intentionally NOT ApplicationsRow — it structurally excludes
      // internal_notes/assigned_counsellor_id/last_contact_date, matching
      // the SQL function's own RETURNS TABLE column list exactly.
      get_my_applications: {
        Args: Record<string, never>;
        Returns: {
          id: string;
          university_id: string | null;
          course_id: string | null;
          course_intake_id: string | null;
          stage: string;
          intake: string | null;
          submission_date: string | null;
          decision_status: string;
          offer_type: string | null;
          deadlines: Json;
          next_action: string | null;
          next_action_date: string | null;
          student_note: string | null;
          submitted_at: string | null;
          decision_at: string | null;
          withdrawn_at: string | null;
          created_at: string;
          updated_at: string;
        }[];
      };
      get_my_application: {
        Args: { p_application_id: string };
        Returns: {
          id: string;
          university_id: string | null;
          course_id: string | null;
          course_intake_id: string | null;
          stage: string;
          intake: string | null;
          submission_date: string | null;
          decision_status: string;
          offer_type: string | null;
          deadlines: Json;
          next_action: string | null;
          next_action_date: string | null;
          student_note: string | null;
          submitted_at: string | null;
          decision_at: string | null;
          withdrawn_at: string | null;
          created_at: string;
          updated_at: string;
        }[];
      };
      // Milestone 16 (v3 patch) — 0017's PART 9. The ONLY way a student
      // creates their OWN application — returns only the new/existing
      // application id, never the full row.
      student_start_application: {
        Args: { p_course_id: string; p_university_id: string };
        Returns: string;
      };
      // Milestone 17 (v2) — Application Documents Foundation — see
      // 0018_application_documents_foundation.sql PART 3/6/7 for full
      // documentation of each function's authorization/locking/validation
      // behavior and the specific security fixes each one carries.
      // Milestone 18 — forward-extended to also return review_status/
      // correction_message (see 0020_application_processing_workspace.sql
      // PART 3, which drops and recreates this exact function — 0018's own
      // file on disk is unmodified). Never review_note/reviewed_by, both
      // staff-internal only.
      get_my_application_documents: {
        Args: { p_application_id: string };
        Returns: {
          id: string;
          document_type: string;
          original_filename: string;
          storage_path: string;
          mime_type: string;
          file_size_bytes: number;
          display_label: string | null;
          created_at: string;
          updated_at: string;
          review_status: string;
          correction_message: string | null;
        }[];
      };
      // Milestone 18 — see 0020_application_processing_workspace.sql PART 2.
      staff_review_application_document: {
        Args: {
          p_document_id: string;
          p_review_status: string;
          p_review_note?: string | null;
          p_correction_message?: string | null;
        };
        Returns: {
          id: string;
          application_id: string;
          document_type: string;
          review_status: string;
          reviewed_at: string | null;
          reviewed_by: string | null;
          review_note: string | null;
          correction_message: string | null;
        }[];
      };
      student_upload_application_document: {
        Args: {
          p_application_id: string;
          p_document_type: string;
          p_original_filename: string;
          p_storage_path: string;
          p_mime_type: string;
          p_file_size_bytes: number;
          p_display_label?: string | null;
        };
        Returns: {
          id: string;
          document_type: string;
          original_filename: string;
          storage_path: string;
          mime_type: string;
          file_size_bytes: number;
          display_label: string | null;
          created_at: string;
          updated_at: string;
          previous_storage_path: string | null;
        }[];
      };
      student_remove_application_document: {
        Args: { p_document_id: string };
        Returns: {
          id: string;
          storage_path: string;
        }[];
      };
      // Milestone 19 — see 0021_application_submission_tracking.sql PART 3.
      // The ONLY way a submission is ever recorded.
      staff_record_application_submission: {
        Args: {
          p_application_id: string;
          p_submission_method: string;
          p_platform_name?: string | null;
          p_external_reference?: string | null;
          p_external_url?: string | null;
          p_internal_note?: string | null;
        };
        Returns: {
          id: string;
          application_id: string;
          submitted_at: string;
          submission_method: string;
          platform_name: string | null;
          external_reference: string | null;
          external_url: string | null;
          stage: string;
        }[];
      };
      // Milestone 19 — see 0021_application_submission_tracking.sql PART 4.
      // The ONLY way a student reads their own submission record. Never
      // returns submitted_by_user_id/internal_note/external_url/
      // platform_name — all staff-only.
      get_my_application_submission: {
        Args: { p_application_id: string };
        Returns: {
          id: string;
          application_id: string;
          submitted_at: string;
          submission_method: string;
          external_reference: string | null;
          university_label: string | null;
          course_label: string | null;
          created_at: string;
        }[];
      };
      // NW05.3 — PROPOSED, NOT YET APPLIED to any database (see
      // supabase/migrations-proposed/
      // NW05_student_mark_section_self_entered.sql). Declared here ahead of
      // that migration's approval so src/lib/supabase/student-profile-
      // actions.ts's call site type-checks against the function's intended
      // real signature now, rather than needing an `as any` escape hatch
      // that would silently stop type-checking the call once the migration
      // IS applied and this file is regenerated for real.
      student_mark_section_self_entered: {
        Args: { p_section_key: string };
        Returns: void;
      };
      // NW06 — PROPOSED, NOT YET APPLIED to any database (see
      // supabase/migrations-proposed/NW06_application_tasks.sql). Declared
      // here ahead of that migration's approval so the new src/lib/supabase/
      // education/application-tasks.ts and src/lib/supabase/admin/
      // application-tasks.ts call sites type-check against each function's
      // intended real signature now, same "ahead-of-approval declaration"
      // convention NW05.3 already established above for
      // student_mark_section_self_entered.
      staff_create_application_task: {
        Args: {
          p_application_id: string;
          p_task_type: string;
          p_title: string;
          p_description?: string | null;
          p_due_date?: string | null;
          p_related_document_type?: string | null;
          p_external_payment_amount_minor_units?: number | null;
          p_external_payment_currency?: string | null;
          p_external_payment_payee?: string | null;
          p_external_payment_instructions?: string | null;
          p_external_payment_reference?: string | null;
        };
        Returns: {
          id: string;
          task_type: string;
          status: string;
          title: string;
          due_date: string | null;
          created_at: string;
        }[];
      };
      staff_update_application_task_status: {
        Args: { p_task_id: string; p_status: string; p_staff_note?: string | null };
        Returns: {
          id: string;
          application_id: string;
          task_type: string;
          status: string;
          verified_at: string | null;
          cancelled_at: string | null;
          updated_at: string;
        }[];
      };
      student_complete_application_task: {
        Args: { p_task_id: string; p_student_note?: string | null; p_evidence_document_id?: string | null };
        Returns: {
          id: string;
          status: string;
          student_completed_at: string | null;
          evidence_document_id: string | null;
        }[];
      };
      get_my_application_tasks: {
        Args: { p_application_id: string };
        Returns: {
          id: string;
          task_type: string;
          status: string;
          title: string;
          description: string | null;
          due_date: string | null;
          related_document_type: string | null;
          external_payment_amount_minor_units: number | null;
          external_payment_currency: string | null;
          external_payment_payee: string | null;
          external_payment_instructions: string | null;
          external_payment_reference: string | null;
          student_note: string | null;
          student_completed_at: string | null;
          evidence_document_id: string | null;
          verified_at: string | null;
          created_at: string;
          updated_at: string;
        }[];
      };
      get_my_open_application_tasks: {
        Args: Record<string, never>;
        Returns: {
          id: string;
          application_id: string;
          task_type: string;
          status: string;
          title: string;
          due_date: string | null;
          external_payment_amount_minor_units: number | null;
          external_payment_currency: string | null;
          created_at: string;
        }[];
      };
      // NW07 — PROPOSED, NOT YET APPLIED to any database (see
      // supabase/migrations-proposed/NW07_counsellor_studio_foundation.sql).
      // Declared ahead of that migration's approval, same convention as
      // NW06's own application_tasks functions above.
      counsellor_has_case_access: {
        Args: { p_student_user_id: string };
        Returns: boolean;
      };
      staff_create_recommendation_draft: {
        Args: { p_student_user_id: string; p_title: string; p_recommendation_type?: string | null; p_content?: Json };
        Returns: {
          id: string;
          student_user_id: string;
          recommendation_type: string | null;
          title: string;
          status: string;
          current_version_id: string | null;
          created_at: string;
          updated_at: string;
        };
      };
      staff_update_recommendation_draft_content: {
        Args: { p_draft_id: string; p_content: Json };
        Returns: { id: string; status: string; current_version_id: string | null; updated_at: string };
      };
      staff_submit_recommendation_draft_for_review: {
        Args: { p_draft_id: string };
        Returns: { id: string; status: string; submitted_at: string | null; submitted_by: string | null };
      };
      staff_review_recommendation_draft: {
        Args: { p_draft_id: string; p_decision: string; p_expected_version_id: string; p_review_notes?: string | null };
        Returns: {
          id: string;
          status: string;
          reviewed_at: string | null;
          reviewed_by: string | null;
          approved_at: string | null;
          approved_by: string | null;
          review_notes: string | null;
        };
      };
      staff_release_recommendation_draft: {
        Args: { p_draft_id: string };
        Returns: { id: string; status: string; released_at: string | null; released_by: string | null };
      };
      staff_withdraw_recommendation_draft: {
        Args: { p_draft_id: string };
        Returns: { id: string; status: string };
      };
      staff_archive_recommendation_draft: {
        Args: { p_draft_id: string };
        Returns: { id: string; status: string; archived_at: string | null; archived_by: string | null };
      };
      get_my_recommendation_reports: {
        Args: Record<string, never>;
        Returns: {
          id: string;
          title: string;
          recommendation_type: string | null;
          released_at: string | null;
          updated_at: string;
        }[];
      };
      get_my_recommendation_report_content: {
        Args: { p_draft_id: string };
        Returns: {
          id: string;
          title: string;
          recommendation_type: string | null;
          content: Json;
          released_at: string | null;
        }[];
      };
      // NW09 — PROPOSED, NOT YET APPLIED (supabase/migrations-proposed/NW09_ai_career_intelligence.sql).
      staff_reserve_ai_generation_run: {
        Args: {
          p_student_user_id: string;
          p_idempotency_key: string;
          p_provider: string;
          p_model: string;
          p_prompt_version: string;
          p_report_schema_version: string;
          p_data_class: string;
          p_consent_confirmed: boolean;
          p_worst_case_cost_usd: number;
          p_limit_staff_daily: number;
          p_limit_student_daily: number;
          p_limit_global_daily: number;
          p_monthly_budget_usd: number;
          p_regenerates_run_id: string | null;
          p_regeneration_reason: string | null;
        };
        Returns: { run_id: string | null; outcome: string; existing_status: string | null; existing_draft_id: string | null; denial_reason: string | null }[];
      };
      staff_complete_ai_generation_run: {
        Args: {
          p_run_id: string;
          p_status: string;
          p_reason: string | null;
          p_model: string;
          p_input_tokens: number;
          p_output_tokens: number;
          p_estimated_cost_usd: number;
          p_attempts: number;
          p_latency_ms: number;
          p_report: Json | null;
        };
        Returns: AiGenerationRunsRow;
      };
      // NW09.2 — PROPOSED, NOT YET APPLIED (supabase/migrations-proposed/NW09_2_openai_live_pilot.sql).
      staff_reserve_ai_generation_run_v2: {
        Args: {
          p_student_user_id: string;
          p_idempotency_key: string;
          p_provider: string;
          p_model: string;
          p_prompt_version: string;
          p_report_schema_version: string;
          p_data_class: string;
          p_consent_id: string;
          p_worst_case_cost_usd: number;
          p_limit_staff_daily: number;
          p_limit_student_daily: number;
          p_limit_global_daily: number;
          p_monthly_budget_usd: number;
          p_paid_max_runs: number;
          p_paid_total_budget_usd: number;
          p_regenerates_run_id: string | null;
          p_regeneration_reason: string | null;
        };
        Returns: { run_id: string | null; outcome: string; existing_status: string | null; existing_draft_id: string | null; denial_reason: string | null }[];
      };
      staff_finalize_ai_generation_run: {
        // CC-16 (F1): EXECUTE is granted to service_role only.
        Args: {
          p_requester_user_id: string;
          p_run_id: string;
          p_student_user_id: string;
          p_consent_id: string;
          p_report: Json;
          p_draft_content: Json;
          p_usage: Json;
        };
        Returns: Json;
      };
      staff_complete_ai_generation_run_v2: {
        Args: {
          p_run_id: string;
          p_status: string;
          p_reason: string | null;
          p_model: string;
          p_input_tokens: number;
          p_output_tokens: number;
          p_cached_input_tokens: number;
          p_reasoning_tokens: number;
          p_estimated_cost_usd: number;
          p_attempts: number;
          p_latency_ms: number;
          p_provider_response_id: string | null;
          p_report: Json | null;
        };
        Returns: AiGenerationRunsRow;
      };
      staff_record_ai_processing_consent: {
        Args: {
          p_student_user_id: string;
          p_consenting_party: string;
          p_method: string;
          p_evidence_reference: string;
          p_given_on: string;
          p_notes: string | null;
        };
        Returns: StudentAiProcessingConsentsRow;
      };
      staff_withdraw_ai_processing_consent: {
        Args: { p_consent_id: string; p_reason: string };
        Returns: StudentAiProcessingConsentsRow;
      };
      staff_get_ai_usage_summary: {
        Args: Record<string, never>;
        Returns: {
          staff_today: number;
          global_today: number;
          month_cost_usd: number;
          paid_runs_total: number;
          paid_cost_total_usd: number;
          per_staff_daily: number;
          per_student_daily: number;
          global_daily: number;
          monthly_budget_usd: number;
          paid_max_runs: number;
          paid_total_budget_usd: number;
          real_student_processing_approved: boolean;
        }[];
      };
      staff_link_ai_generation_run_draft: {
        Args: { p_run_id: string; p_draft_id: string };
        Returns: AiGenerationRunsRow;
      };
      admin_purge_ai_generation_reports: {
        Args: { p_older_than_days?: number };
        Returns: number;
      };
    };
    Tables: {
      profiles: {
        Row: ProfilesRow;
        Insert: {
          id: string;
          full_name?: string | null;
          email?: string | null;
          phone?: string | null;
          marketing_consent?: boolean;
          account_type?: string;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          full_name?: string | null;
          phone?: string | null;
          marketing_consent?: boolean;
          updated_at?: string;
        };
        Relationships: [];
      };

      student_profiles: {
        Row: StudentProfilesRow;
        Insert: Partial<StudentProfilesRow> & { user_id: string };
        Update: Partial<Omit<StudentProfilesRow, "user_id">>;
        Relationships: [];
      };

      student_education: {
        Row: StudentEducationRow;
        Insert: Omit<StudentEducationRow, "id" | "created_at" | "updated_at"> & TimestampedInsert & { id?: string };
        Update: Partial<Omit<StudentEducationRow, "id" | "created_at" | "updated_at">> & TimestampedInsert;
        Relationships: [];
      };

      student_subject_strengths: {
        Row: StudentSubjectStrengthsRow;
        Insert: Omit<StudentSubjectStrengthsRow, "id" | "created_at" | "updated_at"> &
          TimestampedInsert & { id?: string };
        Update: Partial<Omit<StudentSubjectStrengthsRow, "id" | "created_at" | "updated_at">> & TimestampedInsert;
        Relationships: [];
      };

      student_interests: {
        Row: StudentInterestsRow;
        Insert: Omit<StudentInterestsRow, "id" | "created_at" | "updated_at"> & TimestampedInsert & { id?: string };
        Update: Partial<Omit<StudentInterestsRow, "id" | "created_at" | "updated_at">> & TimestampedInsert;
        Relationships: [];
      };

      student_skills: {
        Row: StudentSkillsRow;
        Insert: Omit<StudentSkillsRow, "id" | "created_at" | "updated_at"> & TimestampedInsert & { id?: string };
        Update: Partial<Omit<StudentSkillsRow, "id" | "created_at" | "updated_at">> & TimestampedInsert;
        Relationships: [];
      };

      student_work_preferences: {
        Row: StudentWorkPreferencesRow;
        Insert: Omit<StudentWorkPreferencesRow, "id" | "created_at" | "updated_at"> &
          TimestampedInsert & { id?: string };
        Update: Partial<Omit<StudentWorkPreferencesRow, "id" | "created_at" | "updated_at">> & TimestampedInsert;
        Relationships: [];
      };

      student_career_priorities: {
        Row: StudentCareerPrioritiesRow;
        Insert: Omit<StudentCareerPrioritiesRow, "id" | "created_at" | "updated_at"> &
          TimestampedInsert & { id?: string };
        Update: Partial<Omit<StudentCareerPrioritiesRow, "id" | "created_at" | "updated_at">> & TimestampedInsert;
        Relationships: [];
      };

      student_career_goals: {
        Row: StudentCareerGoalsRow;
        Insert: Partial<StudentCareerGoalsRow> & { user_id: string };
        Update: Partial<Omit<StudentCareerGoalsRow, "user_id">>;
        Relationships: [];
      };

      student_study_preferences: {
        Row: StudentStudyPreferencesRow;
        Insert: Partial<StudentStudyPreferencesRow> & { user_id: string };
        Update: Partial<Omit<StudentStudyPreferencesRow, "user_id">>;
        Relationships: [];
      };

      student_funding_preferences: {
        Row: StudentFundingPreferencesRow;
        Insert: Partial<StudentFundingPreferencesRow> & { user_id: string };
        Update: Partial<Omit<StudentFundingPreferencesRow, "user_id">>;
        Relationships: [];
      };

      student_experience: {
        Row: StudentExperienceRow;
        Insert: Omit<StudentExperienceRow, "id" | "created_at" | "updated_at"> &
          TimestampedInsert & { id?: string };
        Update: Partial<Omit<StudentExperienceRow, "id" | "created_at" | "updated_at">> & TimestampedInsert;
        Relationships: [];
      };

      // -----------------------------------------------------------------
      // Milestone 4 — Career Knowledge Base. Master data, not student-owned:
      // read-only from the app (see 0003_career_database.sql RLS). Insert/
      // Update types exist for completeness and any future admin tooling.
      // -----------------------------------------------------------------
      career_families: {
        Row: CareerFamiliesRow;
        Insert: Omit<CareerFamiliesRow, "id" | "created_at" | "updated_at"> & TimestampedInsert & { id?: string };
        Update: Partial<Omit<CareerFamiliesRow, "id" | "created_at" | "updated_at">> & TimestampedInsert;
        Relationships: [];
      };

      careers: {
        Row: CareersRow;
        Insert: Omit<CareersRow, "id" | "created_at" | "updated_at"> & TimestampedInsert & { id?: string };
        Update: Partial<Omit<CareersRow, "id" | "created_at" | "updated_at">> & TimestampedInsert;
        Relationships: [];
      };

      career_subject_requirements: {
        Row: CareerSubjectRequirementsRow;
        Insert: Omit<CareerSubjectRequirementsRow, "id" | "created_at"> & { id?: string; created_at?: string };
        Update: Partial<Omit<CareerSubjectRequirementsRow, "id" | "created_at">> & { created_at?: string };
        Relationships: [];
      };

      career_interest_requirements: {
        Row: CareerInterestRequirementsRow;
        Insert: Omit<CareerInterestRequirementsRow, "id" | "created_at"> & { id?: string; created_at?: string };
        Update: Partial<Omit<CareerInterestRequirementsRow, "id" | "created_at">> & { created_at?: string };
        Relationships: [];
      };

      career_skill_requirements: {
        Row: CareerSkillRequirementsRow;
        Insert: Omit<CareerSkillRequirementsRow, "id" | "created_at"> & { id?: string; created_at?: string };
        Update: Partial<Omit<CareerSkillRequirementsRow, "id" | "created_at">> & { created_at?: string };
        Relationships: [];
      };

      career_work_preference_profile: {
        Row: CareerWorkPreferenceProfileRow;
        Insert: Omit<CareerWorkPreferenceProfileRow, "id" | "created_at"> & { id?: string; created_at?: string };
        Update: Partial<Omit<CareerWorkPreferenceProfileRow, "id" | "created_at">> & { created_at?: string };
        Relationships: [];
      };

      career_priority_profile: {
        Row: CareerPriorityProfileRow;
        Insert: Omit<CareerPriorityProfileRow, "id" | "created_at"> & { id?: string; created_at?: string };
        Update: Partial<Omit<CareerPriorityProfileRow, "id" | "created_at">> & { created_at?: string };
        Relationships: [];
      };

      career_education_routes: {
        Row: CareerEducationRoutesRow;
        Insert: Omit<CareerEducationRoutesRow, "id" | "created_at"> & { id?: string; created_at?: string };
        Update: Partial<Omit<CareerEducationRoutesRow, "id" | "created_at">> & { created_at?: string };
        Relationships: [];
      };

      industries: {
        Row: IndustriesRow;
        Insert: Omit<IndustriesRow, "id" | "created_at" | "updated_at"> & TimestampedInsert & { id?: string };
        Update: Partial<Omit<IndustriesRow, "id" | "created_at" | "updated_at">> & TimestampedInsert;
        Relationships: [];
      };

      career_industries: {
        Row: CareerIndustriesRow;
        Insert: Omit<CareerIndustriesRow, "created_at"> & { created_at?: string };
        Update: Partial<Omit<CareerIndustriesRow, "created_at">> & { created_at?: string };
        Relationships: [];
      };

      career_tags: {
        Row: CareerTagsRow;
        Insert: Omit<CareerTagsRow, "id" | "created_at"> & { id?: string; created_at?: string };
        Update: Partial<Omit<CareerTagsRow, "id" | "created_at">> & { created_at?: string };
        Relationships: [];
      };

      career_tag_map: {
        Row: CareerTagMapRow;
        Insert: Omit<CareerTagMapRow, "created_at"> & { created_at?: string };
        Update: Partial<Omit<CareerTagMapRow, "created_at">> & { created_at?: string };
        Relationships: [];
      };

      career_aliases: {
        Row: CareerAliasesRow;
        Insert: Omit<CareerAliasesRow, "id" | "created_at"> & { id?: string; created_at?: string };
        Update: Partial<Omit<CareerAliasesRow, "id" | "created_at">> & { created_at?: string };
        Relationships: [];
      };

      career_related: {
        Row: CareerRelatedRow;
        Insert: Omit<CareerRelatedRow, "created_at"> & { created_at?: string };
        Update: Partial<Omit<CareerRelatedRow, "created_at">> & { created_at?: string };
        Relationships: [];
      };

      // -----------------------------------------------------------------
      // Milestone 7 — Full Admin System
      // -----------------------------------------------------------------
      admin_roles: {
        Row: AdminRolesRow;
        Insert: Partial<AdminRolesRow> & { user_id: string; role: string };
        Update: Partial<Omit<AdminRolesRow, "user_id">>;
        Relationships: [];
      };

      counsellors: {
        Row: CounsellorsRow;
        Insert: Omit<CounsellorsRow, "id" | "created_at" | "updated_at"> & TimestampedInsert & { id?: string };
        Update: Partial<Omit<CounsellorsRow, "id" | "created_at" | "updated_at">> & TimestampedInsert;
        Relationships: [];
      };

      universities: {
        Row: UniversitiesRow;
        Insert: Omit<UniversitiesRow, "id" | "created_at" | "updated_at" | "search_vector"> & TimestampedInsert & { id?: string };
        Update: Partial<Omit<UniversitiesRow, "id" | "created_at" | "updated_at" | "search_vector">> & TimestampedInsert;
        Relationships: [];
      };

      courses: {
        Row: CoursesRow;
        Insert: Omit<CoursesRow, "id" | "created_at" | "updated_at" | "search_vector"> & TimestampedInsert & { id?: string };
        Update: Partial<Omit<CoursesRow, "id" | "created_at" | "updated_at" | "search_vector">> & TimestampedInsert;
        Relationships: [];
      };

      countries: {
        Row: CountriesRow;
        Insert: Omit<CountriesRow, "id" | "created_at" | "updated_at"> & TimestampedInsert & { id?: string };
        Update: Partial<Omit<CountriesRow, "id" | "created_at" | "updated_at">> & TimestampedInsert;
        Relationships: [];
      };

      campuses: {
        Row: CampusesRow;
        Insert: Omit<CampusesRow, "id" | "created_at" | "updated_at"> & TimestampedInsert & { id?: string };
        Update: Partial<Omit<CampusesRow, "id" | "created_at" | "updated_at">> & TimestampedInsert;
        Relationships: [];
      };

      course_intakes: {
        Row: CourseIntakesRow;
        Insert: Omit<CourseIntakesRow, "id" | "created_at" | "updated_at"> & TimestampedInsert & { id?: string };
        Update: Partial<Omit<CourseIntakesRow, "id" | "created_at" | "updated_at">> & TimestampedInsert;
        Relationships: [];
      };

      course_tuition_fees: {
        Row: CourseTuitionFeesRow;
        Insert: Omit<CourseTuitionFeesRow, "id" | "created_at" | "updated_at"> & TimestampedInsert & { id?: string };
        Update: Partial<Omit<CourseTuitionFeesRow, "id" | "created_at" | "updated_at">> & TimestampedInsert;
        Relationships: [];
      };

      course_admission_requirements: {
        Row: CourseAdmissionRequirementsRow;
        Insert: Omit<CourseAdmissionRequirementsRow, "id" | "created_at" | "updated_at"> & TimestampedInsert & { id?: string };
        Update: Partial<Omit<CourseAdmissionRequirementsRow, "id" | "created_at" | "updated_at">> & TimestampedInsert;
        Relationships: [];
      };

      scholarships: {
        Row: ScholarshipsRow;
        Insert: Omit<ScholarshipsRow, "id" | "created_at" | "updated_at"> & TimestampedInsert & { id?: string };
        Update: Partial<Omit<ScholarshipsRow, "id" | "created_at" | "updated_at">> & TimestampedInsert;
        Relationships: [];
      };

      education_data_provenance: {
        Row: EducationDataProvenanceRow;
        Insert: Omit<EducationDataProvenanceRow, "id" | "created_at" | "updated_at"> & TimestampedInsert & { id?: string };
        Update: Partial<Omit<EducationDataProvenanceRow, "id" | "created_at" | "updated_at">> & TimestampedInsert;
        Relationships: [];
      };

      education_import_batches: {
        Row: EducationImportBatchesRow;
        Insert: Omit<EducationImportBatchesRow, "id" | "created_at" | "updated_at"> & TimestampedInsert & { id?: string };
        Update: Partial<Omit<EducationImportBatchesRow, "id" | "created_at" | "updated_at">> & TimestampedInsert;
        Relationships: [];
      };

      education_import_rows: {
        Row: EducationImportRowsRow;
        Insert: Omit<EducationImportRowsRow, "id" | "created_at"> & { id?: string; created_at?: string };
        Update: Partial<Omit<EducationImportRowsRow, "id" | "created_at">> & { created_at?: string };
        Relationships: [];
      };

      education_duplicate_candidates: {
        Row: EducationDuplicateCandidatesRow;
        Insert: Omit<EducationDuplicateCandidatesRow, "id" | "created_at"> & { id?: string; created_at?: string };
        Update: Partial<Omit<EducationDuplicateCandidatesRow, "id" | "created_at">> & { created_at?: string };
        Relationships: [];
      };

      education_saved_items: {
        Row: EducationSavedItemsRow;
        Insert: Omit<EducationSavedItemsRow, "id" | "created_at"> & { id?: string; created_at?: string };
        Update: Partial<Omit<EducationSavedItemsRow, "id" | "created_at">> & { created_at?: string };
        Relationships: [];
      };

      /** Career Explorer V5 — a student's own saved careers (supabase/migrations-proposed/CE_V5_career_saved_items.sql). */
      // NW-PRICING-V3 (proposed migration supabase/migrations-proposed/NW_PRICING_V3/0001_three_plan_catalogue.sql)
      pricing_plan_addons: {
        Row: {
          id: string;
          plan_version_id: string;
          addon_key: string;
          public_label: string;
          included_quantity: number;
          unit_amount_minor_units: number;
          currency: string;
          max_additional_quantity: number | null;
          tax_status: string;
          created_at: string;
        };
        Insert: never;
        Update: never;
        Relationships: [];
      };
      pricing_quotes: {
        Row: {
          id: string;
          student_user_id: string;
          plan_id: string;
          plan_version_id: string;
          addon_id: string | null;
          plan_slug_at_quote: string;
          plan_name_at_quote: string;
          currency: string;
          base_amount_minor_units: number;
          included_universities: number | null;
          additional_universities: number;
          addon_unit_amount_minor_units: number | null;
          addon_amount_minor_units: number;
          total_amount_minor_units: number;
          plan_tax_status: string;
          addon_tax_status: string | null;
          status: string;
          expires_at: string;
          created_at: string;
        };
        Insert: never;
        Update: never;
        Relationships: [];
      };

      career_saved_items: {
        Row: { id: string; student_user_id: string; career_id: string; created_at: string };
        Insert: { id?: string; student_user_id: string; career_id: string; created_at?: string };
        Update: { created_at?: string };
        Relationships: [];
      };

      /** NEXTWISE-FREE-TOOLS-V1 — a student's saved Free Tools work (supabase/migrations-proposed/free-tools-v1/0028_free_tools_v1.sql). Owner-only RLS. */
      free_tool_drafts: {
        Row: { id: string; user_id: string; tool_id: string; title: string; payload: Json; schema_version: number; created_at: string; updated_at: string };
        Insert: { id?: string; user_id: string; tool_id: string; title: string; payload: Json; schema_version?: number; created_at?: string; updated_at?: string };
        Update: { title?: string; payload?: Json; schema_version?: number };
        Relationships: [];
      };

      /** NEXTWISE-FREE-TOOLS-V1 — reviewed scholarship programmes for the free Scholarship Explorer (0028). Public read of published rows; admin write. */
      occupations: { Row: OccupationsRow; Insert: OccupationsRow; Update: Partial<OccupationsRow>; Relationships: [] };
      occupation_datasets: { Row: OccupationDatasetsRow; Insert: OccupationDatasetsRow; Update: Partial<OccupationDatasetsRow>; Relationships: [] };
      occupation_import_runs: { Row: OccupationImportRunsRow; Insert: Partial<OccupationImportRunsRow>; Update: Partial<OccupationImportRunsRow>; Relationships: [] };
      occupation_match_candidates: { Row: OccupationMatchCandidatesRow; Insert: OccupationMatchCandidatesRow; Update: Partial<Pick<OccupationMatchCandidatesRow, "status" | "reviewed_by" | "reviewed_at">>; Relationships: [] };
      occupation_codes: { Row: OccupationCodesRow; Insert: OccupationCodesRow; Update: Partial<OccupationCodesRow>; Relationships: [] };

      free_tool_scholarships: {
        Row: FreeToolScholarshipRow;
        Insert: Omit<FreeToolScholarshipRow, "id" | "created_at" | "updated_at"> & { id?: string };
        Update: Partial<Omit<FreeToolScholarshipRow, "id" | "created_at" | "updated_at">>;
        Relationships: [];
      };

      education_intake_interests: {
        Row: EducationIntakeInterestsRow;
        Insert: Omit<EducationIntakeInterestsRow, "id" | "created_at"> & { id?: string; created_at?: string };
        Update: Partial<Omit<EducationIntakeInterestsRow, "id" | "created_at">> & { created_at?: string };
        Relationships: [];
      };

      education_course_shares: {
        Row: EducationCourseSharesRow;
        Insert: Omit<EducationCourseSharesRow, "id" | "created_at"> & { id?: string; created_at?: string };
        Update: Partial<Omit<EducationCourseSharesRow, "id" | "created_at">> & { created_at?: string };
        Relationships: [];
      };

      admin_student_meta: {
        Row: AdminStudentMetaRow;
        Insert: Partial<AdminStudentMetaRow> & { student_user_id: string };
        Update: Partial<Omit<AdminStudentMetaRow, "student_user_id">>;
        Relationships: [];
      };

      admin_student_notes: {
        Row: AdminStudentNotesRow;
        Insert: Omit<AdminStudentNotesRow, "id" | "created_at"> & { id?: string; created_at?: string };
        Update: Partial<Omit<AdminStudentNotesRow, "id" | "created_at">> & { created_at?: string };
        Relationships: [];
      };

      leads: {
        Row: LeadsRow;
        Insert: Omit<LeadsRow, "id" | "created_at" | "updated_at"> & TimestampedInsert & { id?: string };
        Update: Partial<Omit<LeadsRow, "id" | "created_at" | "updated_at">> & TimestampedInsert;
        Relationships: [];
      };

      lead_status_history: {
        Row: LeadStatusHistoryRow;
        Insert: Omit<LeadStatusHistoryRow, "id" | "created_at"> & { id?: string; created_at?: string };
        Update: Partial<Omit<LeadStatusHistoryRow, "id" | "created_at">> & { created_at?: string };
        Relationships: [];
      };

      applications: {
        Row: ApplicationsRow;
        // Milestone 16 — the five new nullable columns (course_intake_id,
        // student_note, submitted_at, decision_at, withdrawn_at) have no
        // explicit default but are simply NULL when omitted, matching
        // every pre-M16 insert call site (startApplicationFromCourse(),
        // createApplication()) that never sets any of them — kept optional
        // here so those call sites keep compiling unchanged.
        Insert: Omit<ApplicationsRow, "id" | "created_at" | "updated_at" | "course_intake_id" | "student_note" | "submitted_at" | "decision_at" | "withdrawn_at"> &
          TimestampedInsert & {
            id?: string;
            course_intake_id?: string | null;
            student_note?: string | null;
            submitted_at?: string | null;
            decision_at?: string | null;
            withdrawn_at?: string | null;
          };
        Update: Partial<Omit<ApplicationsRow, "id" | "created_at" | "updated_at">> & TimestampedInsert;
        Relationships: [];
      };

      application_status_history: {
        Row: ApplicationStatusHistoryRow;
        // Milestone 16 — actor_type defaults to 'system' at the database
        // level (see 0017_student_application_workflow.sql PART 2.2), so it
        // (and the nullable student_visible_message) stay optional on
        // insert — every pre-M16 call site that never set either keeps
        // compiling unchanged.
        Insert: Omit<ApplicationStatusHistoryRow, "id" | "created_at" | "actor_type" | "student_visible_message"> & {
          id?: string;
          created_at?: string;
          actor_type?: string;
          student_visible_message?: string | null;
        };
        Update: Partial<Omit<ApplicationStatusHistoryRow, "id" | "created_at">> & { created_at?: string };
        Relationships: [];
      };

      // Milestone 17 (v2) — see 0018_application_documents_foundation.sql.
      // is_current defaults to true and removed_at defaults to null at the
      // database level, so both stay optional on insert — matching every
      // other table's own "the database's own defaults, restated here,
      // decide what's optional" convention throughout this file.
      application_documents: {
        Row: ApplicationDocumentsRow;
        Insert: Omit<
          ApplicationDocumentsRow,
          "id" | "created_at" | "updated_at" | "is_current" | "removed_at" | "display_label" | "review_status" | "reviewed_at" | "reviewed_by" | "review_note" | "correction_message"
        > &
          TimestampedInsert & {
            id?: string;
            is_current?: boolean;
            removed_at?: string | null;
            display_label?: string | null;
            review_status?: string;
            reviewed_at?: string | null;
            reviewed_by?: string | null;
            review_note?: string | null;
            correction_message?: string | null;
          };
        Update: Partial<Omit<ApplicationDocumentsRow, "id" | "created_at">> & { created_at?: string };
        Relationships: [];
      };

      // Milestone 18 — see 0020_application_processing_workspace.sql PART 4.
      application_checklist_items: {
        Row: ApplicationChecklistItemsRow;
        Insert: Omit<ApplicationChecklistItemsRow, "id" | "created_at" | "updated_at" | "completed_at" | "completed_by"> &
          TimestampedInsert & {
            id?: string;
            completed_at?: string | null;
            completed_by?: string | null;
          };
        Update: Partial<Omit<ApplicationChecklistItemsRow, "id" | "application_id" | "item_key" | "created_at">> & { updated_at?: string };
        Relationships: [];
      };

      // Milestone 18 — see 0020_application_processing_workspace.sql PART 5.
      application_internal_notes: {
        Row: ApplicationInternalNotesRow;
        Insert: Omit<ApplicationInternalNotesRow, "id" | "created_at"> & { id?: string; created_at?: string };
        Update: Partial<Omit<ApplicationInternalNotesRow, "id" | "created_at">> & { created_at?: string };
        Relationships: [];
      };

      // Milestone 19 — see 0021_application_submission_tracking.sql PART
      // 1/2. Both tables are IMMUTABLE once inserted — every write happens
      // exclusively inside staff_record_application_submission(); no
      // TypeScript code ever calls .insert()/.update() on either table
      // directly. The Row/Insert/Update shapes below exist only so admin-
      // side read code (listing a submission for the workspace/history
      // view) can use the typed `.from(...).select(...)` path, same
      // convention as application_internal_notes above.
      application_submissions: {
        Row: ApplicationSubmissionsRow;
        Insert: Omit<ApplicationSubmissionsRow, "id" | "created_at"> & { id?: string; created_at?: string };
        Update: Partial<Omit<ApplicationSubmissionsRow, "id" | "application_id" | "created_at">>;
        Relationships: [];
      };

      application_submission_documents: {
        Row: ApplicationSubmissionDocumentsRow;
        Insert: Omit<ApplicationSubmissionDocumentsRow, "id" | "created_at"> & { id?: string; created_at?: string };
        Update: Partial<Omit<ApplicationSubmissionDocumentsRow, "id" | "submission_id" | "created_at">>;
        Relationships: [];
      };

      // NW06 — PROPOSED, NOT YET APPLIED to any database (see
      // supabase/migrations-proposed/NW06_application_tasks.sql). Every
      // mutation goes through staff_create_application_task()/staff_update_
      // application_task_status()/student_complete_application_task() — no
      // TypeScript code ever calls .insert()/.update() on this table
      // directly, same "typed Row shape exists only for the typed .select()
      // read path" convention application_submissions/application_
      // submission_documents above already use. Included here only so
      // listApplicationTasks()'s plain `.from("application_tasks").select
      // ("*")` (RLS-scoped, read-only) compiles.
      application_tasks: {
        Row: ApplicationTasksRow;
        Insert: Omit<ApplicationTasksRow, "id" | "created_at" | "updated_at"> & { id?: string; created_at?: string; updated_at?: string };
        Update: Partial<Omit<ApplicationTasksRow, "id" | "application_id" | "created_at">> & { updated_at?: string };
        Relationships: [];
      };

      // NW07 — PROPOSED, NOT YET APPLIED (see supabase/migrations-proposed/
      // NW07_counsellor_studio_foundation.sql PART 2). RPC-only — both
      // tables' real Insert/Update are irrelevant (no code path ever calls
      // .insert()/.update() against them directly), but every Row type
      // flowing through getStudentDetail-style reads needs the table
      // declared so a plain `.select("*")` type-checks.
      recommendation_drafts: {
        Row: RecommendationDraftsRow;
        Insert: Omit<RecommendationDraftsRow, "id" | "created_at" | "updated_at"> & { id?: string; created_at?: string; updated_at?: string };
        Update: Partial<Omit<RecommendationDraftsRow, "id" | "student_user_id" | "created_at">> & { updated_at?: string };
        Relationships: [];
      };

      // NW09 — PROPOSED, NOT YET APPLIED. Staff read through RLS; every write goes through an RPC.
      ai_generation_runs: {
        Row: AiGenerationRunsRow;
        Insert: never;
        Update: never;
        Relationships: [];
      };

      // NW09.2 — PROPOSED, NOT YET APPLIED. Staff read through RLS; writes only via RPC.
      student_ai_processing_consents: {
        Row: StudentAiProcessingConsentsRow;
        Insert: never;
        Update: never;
        Relationships: [];
      };

      ai_usage_settings: {
        Row: AiUsageSettingsRow;
        Insert: never;
        Update: Partial<Pick<AiUsageSettingsRow, "per_staff_daily" | "per_student_daily" | "global_daily" | "monthly_budget_usd">>;
        Relationships: [];
      };

      recommendation_draft_versions: {
        Row: RecommendationDraftVersionsRow;
        Insert: Omit<RecommendationDraftVersionsRow, "id" | "created_at"> & { id?: string; created_at?: string };
        Update: Partial<Omit<RecommendationDraftVersionsRow, "id" | "draft_id" | "version_number" | "created_at">>;
        Relationships: [];
      };

      payments: {
        Row: PaymentsRow;
        Insert: Omit<PaymentsRow, "id" | "created_at" | "updated_at"> & TimestampedInsert & { id?: string };
        Update: Partial<Omit<PaymentsRow, "id" | "created_at" | "updated_at">> & TimestampedInsert;
        Relationships: [];
      };

      agreements: {
        Row: AgreementsRow;
        Insert: Omit<AgreementsRow, "id" | "created_at" | "updated_at"> & TimestampedInsert & { id?: string };
        Update: Partial<Omit<AgreementsRow, "id" | "created_at" | "updated_at">> & TimestampedInsert;
        Relationships: [];
      };

      // -----------------------------------------------------------------
      // Milestone 10 — Electronic Signature Integration (F-122)
      // -----------------------------------------------------------------
      agreement_versions: {
        Row: AgreementVersionsRow;
        Insert: Omit<AgreementVersionsRow, "id" | "created_at" | "updated_at"> & TimestampedInsert & { id?: string };
        Update: Partial<Omit<AgreementVersionsRow, "id" | "created_at" | "updated_at">> & TimestampedInsert;
        Relationships: [];
      };

      signature_requests: {
        Row: SignatureRequestsRow;
        Insert: Omit<SignatureRequestsRow, "id" | "created_at" | "updated_at"> & TimestampedInsert & { id?: string };
        Update: Partial<Omit<SignatureRequestsRow, "id" | "created_at" | "updated_at">> & TimestampedInsert;
        Relationships: [];
      };

      signature_webhook_events: {
        Row: SignatureWebhookEventsRow;
        Insert: Omit<SignatureWebhookEventsRow, "id" | "created_at"> & { id?: string; created_at?: string };
        Update: Partial<Omit<SignatureWebhookEventsRow, "id" | "created_at">> & { created_at?: string };
        Relationships: [];
      };

      // -----------------------------------------------------------------
      // Milestone 11-A — Electronic Stamping (F-123)
      // -----------------------------------------------------------------
      stamp_requests: {
        Row: StampRequestsRow;
        Insert: Omit<StampRequestsRow, "id" | "created_at" | "updated_at"> & TimestampedInsert & { id?: string };
        Update: Partial<Omit<StampRequestsRow, "id" | "created_at" | "updated_at">> & TimestampedInsert;
        Relationships: [];
      };

      stamp_webhook_events: {
        Row: StampWebhookEventsRow;
        Insert: Omit<StampWebhookEventsRow, "id" | "created_at"> & { id?: string; created_at?: string };
        Update: Partial<Omit<StampWebhookEventsRow, "id" | "created_at">> & { created_at?: string };
        Relationships: [];
      };

      // -----------------------------------------------------------------
      // Milestone 11-B/C — Assisted Onboarding Revision
      // -----------------------------------------------------------------
      discovery_sessions: {
        Row: DiscoverySessionsRow;
        Insert: Omit<DiscoverySessionsRow, "id" | "created_at" | "updated_at"> & TimestampedInsert & { id?: string };
        Update: Partial<Omit<DiscoverySessionsRow, "id" | "created_at" | "updated_at">> & TimestampedInsert;
        Relationships: [];
      };

      discovery_session_workspace: {
        Row: DiscoverySessionWorkspaceRow;
        Insert: Omit<DiscoverySessionWorkspaceRow, "created_at" | "updated_at"> & TimestampedInsert;
        Update: Partial<Omit<DiscoverySessionWorkspaceRow, "session_id" | "created_at" | "updated_at">> & TimestampedInsert;
        Relationships: [];
      };

      student_profile_section_provenance: {
        Row: StudentProfileSectionProvenanceRow;
        Insert: Omit<StudentProfileSectionProvenanceRow, "updated_at"> & { updated_at?: string };
        Update: Partial<Omit<StudentProfileSectionProvenanceRow, "student_user_id" | "section_key" | "updated_at">> & { updated_at?: string };
        Relationships: [];
      };

      student_recommendation_verifications: {
        Row: StudentRecommendationVerificationsRow;
        Insert: Omit<StudentRecommendationVerificationsRow, "verified_at"> & { verified_at?: string };
        Update: Partial<Omit<StudentRecommendationVerificationsRow, "student_user_id" | "recommendation_type">>;
        Relationships: [];
      };

      content_items: {
        Row: ContentItemsRow;
        Insert: Omit<ContentItemsRow, "id" | "created_at" | "updated_at"> & TimestampedInsert & { id?: string };
        Update: Partial<Omit<ContentItemsRow, "id" | "created_at" | "updated_at">> & TimestampedInsert;
        Relationships: [];
      };

      conversion_events: {
        Row: ConversionEventsRow;
        Insert: Omit<ConversionEventsRow, "id" | "created_at"> & { id?: string; created_at?: string };
        Update: Partial<Omit<ConversionEventsRow, "id" | "created_at">> & { created_at?: string };
        Relationships: [];
      };

      admin_audit_log: {
        Row: AdminAuditLogRow;
        Insert: Omit<AdminAuditLogRow, "id" | "created_at"> & { id?: string; created_at?: string };
        Update: Partial<Omit<AdminAuditLogRow, "id" | "created_at">> & { created_at?: string };
        Relationships: [];
      };

      // -----------------------------------------------------------------
      // Milestone 8 — Payments, Invoicing and Receipts
      // -----------------------------------------------------------------
      billing_settings: {
        Row: BillingSettingsRow;
        Insert: Partial<BillingSettingsRow> & { id?: number };
        Update: Partial<Omit<BillingSettingsRow, "id">>;
        Relationships: [];
      };

      invoices: {
        Row: InvoicesRow;
        // pricing_plan_id/pricing_offer_id (Milestone 10) are optional on
        // insert — every pre-existing admin-issued-invoice call site never
        // sets either, and both columns are nullable with an implicit
        // Postgres default of null.
        Insert: Omit<InvoicesRow, "id" | "created_at" | "updated_at" | "pricing_plan_id" | "pricing_offer_id"> &
          TimestampedInsert & { id?: string; pricing_plan_id?: string | null; pricing_offer_id?: string | null };
        Update: Partial<Omit<InvoicesRow, "id" | "created_at" | "updated_at">> & TimestampedInsert;
        Relationships: [];
      };

      invoice_line_items: {
        Row: InvoiceLineItemsRow;
        Insert: Omit<InvoiceLineItemsRow, "id" | "created_at"> & { id?: string; created_at?: string };
        Update: Partial<Omit<InvoiceLineItemsRow, "id" | "created_at">> & { created_at?: string };
        Relationships: [];
      };

      payment_attempts: {
        Row: PaymentAttemptsRow;
        Insert: Omit<PaymentAttemptsRow, "id" | "created_at" | "updated_at"> & TimestampedInsert & { id?: string };
        Update: Partial<Omit<PaymentAttemptsRow, "id" | "created_at" | "updated_at">> & TimestampedInsert;
        Relationships: [];
      };

      payment_transactions: {
        Row: PaymentTransactionsRow;
        Insert: Omit<PaymentTransactionsRow, "id" | "created_at" | "updated_at"> & TimestampedInsert & { id?: string };
        Update: Partial<Omit<PaymentTransactionsRow, "id" | "created_at" | "updated_at">> & TimestampedInsert;
        Relationships: [];
      };

      refunds: {
        Row: RefundsRow;
        // Milestone 13 lifecycle columns (reviewed_*/approved_*/rejected_*/
        // cancelled_*/finalized_at) are all optional on insert — every
        // insert call site creates a fresh `requested` case, which starts
        // with all of them null (an implicit Postgres default), same
        // pattern as invoices' pricing_plan_id/pricing_offer_id above.
        Insert: Omit<
          RefundsRow,
          "id" | "created_at" | "updated_at" | "reviewed_by" | "reviewed_at" | "approved_by" | "approved_at" | "rejected_by" | "rejected_at" | "rejection_reason" | "cancelled_by" | "cancelled_at" | "finalized_at"
        > &
          TimestampedInsert & {
            id?: string;
            reviewed_by?: string | null;
            reviewed_at?: string | null;
            approved_by?: string | null;
            approved_at?: string | null;
            rejected_by?: string | null;
            rejected_at?: string | null;
            rejection_reason?: string | null;
            cancelled_by?: string | null;
            cancelled_at?: string | null;
            finalized_at?: string | null;
          };
        Update: Partial<Omit<RefundsRow, "id" | "created_at" | "updated_at">> & TimestampedInsert;
        Relationships: [];
      };

      payment_webhook_events: {
        Row: PaymentWebhookEventsRow;
        Insert: Omit<PaymentWebhookEventsRow, "id" | "created_at"> & { id?: string; created_at?: string };
        Update: Partial<Omit<PaymentWebhookEventsRow, "id" | "created_at">> & { created_at?: string };
        Relationships: [];
      };

      payment_request_tokens: {
        Row: PaymentRequestTokensRow;
        Insert: Omit<PaymentRequestTokensRow, "id" | "created_at"> & { id?: string; created_at?: string };
        Update: Partial<Omit<PaymentRequestTokensRow, "id" | "created_at">> & { created_at?: string };
        Relationships: [];
      };

      // ---------------------------------------------------------------
      // Milestone 10 — NextWise Pricing & Offers
      // ---------------------------------------------------------------
      pricing_plans: {
        Row: PricingPlansRow;
        Insert: Omit<PricingPlansRow, "id" | "created_at" | "updated_at" | "current_version_id"> & TimestampedInsert & { id?: string; current_version_id?: string | null };
        Update: Partial<Omit<PricingPlansRow, "id" | "created_at" | "updated_at">> & TimestampedInsert;
        Relationships: [];
      };

      pricing_plan_versions: {
        Row: PricingPlanVersionsRow;
        Insert: Omit<PricingPlanVersionsRow, "id" | "created_at" | "updated_at"> & TimestampedInsert & { id?: string };
        Update: Partial<Omit<PricingPlanVersionsRow, "id" | "created_at" | "updated_at">> & TimestampedInsert;
        Relationships: [];
      };

      // Milestone 11 — 0008_pricing_inclusions_and_presentation.sql PART 1.
      pricing_plan_inclusions: {
        Row: PricingPlanInclusionsRow;
        Insert: Omit<PricingPlanInclusionsRow, "id" | "created_at" | "updated_at"> & TimestampedInsert & { id?: string };
        Update: Partial<Omit<PricingPlanInclusionsRow, "id" | "created_at" | "updated_at">> & TimestampedInsert;
        Relationships: [];
      };

      pricing_offers: {
        Row: PricingOffersRow;
        Insert: Omit<PricingOffersRow, "id" | "created_at" | "updated_at" | "redemption_count"> & TimestampedInsert & { id?: string; redemption_count?: number };
        Update: Partial<Omit<PricingOffersRow, "id" | "created_at" | "updated_at">> & TimestampedInsert;
        Relationships: [];
      };

      pricing_purchases: {
        Row: PricingPurchasesRow;
        Insert: Omit<PricingPurchasesRow, "id" | "purchased_at"> & { id?: string; purchased_at?: string };
        Update: Partial<Omit<PricingPurchasesRow, "id">>;
        Relationships: [];
      };

      pricing_analytics_events: {
        Row: PricingAnalyticsEventsRow;
        Insert: Omit<PricingAnalyticsEventsRow, "id" | "occurred_at" | "student_user_id"> & { id?: string; occurred_at?: string; student_user_id?: string | null };
        Update: Partial<Omit<PricingAnalyticsEventsRow, "id">>;
        Relationships: [];
      };

      external_search_providers: {
        Row: ExternalSearchProvidersRow;
        Insert: Omit<ExternalSearchProvidersRow, "id" | "created_at" | "updated_at" | "active" | "supported_degree_levels"> &
          TimestampedInsert & { id?: string; active?: boolean; supported_degree_levels?: string[] };
        Update: Partial<Omit<ExternalSearchProvidersRow, "id" | "created_at" | "updated_at">> & TimestampedInsert;
        Relationships: [];
      };

      external_search_mappings: {
        Row: ExternalSearchMappingsRow;
        Insert: Omit<ExternalSearchMappingsRow, "id" | "created_at" | "updated_at" | "mapping_status"> &
          TimestampedInsert & { id?: string; mapping_status?: string };
        Update: Partial<Omit<ExternalSearchMappingsRow, "id" | "created_at" | "updated_at">> & TimestampedInsert;
        Relationships: [];
      };

      external_search_clicks: {
        Row: ExternalSearchClicksRow;
        Insert: Omit<ExternalSearchClicksRow, "id" | "occurred_at" | "user_id" | "source_page" | "event_type" | "session_ref"> & {
          id?: string;
          occurred_at?: string;
          user_id?: string | null;
          source_page?: string;
          event_type?: string;
          session_ref?: string | null;
        };
        Update: Partial<Omit<ExternalSearchClicksRow, "id">>;
        Relationships: [];
      };

      // ---------------------------------------------------------------
      // Milestone 9 — Audit + Outcome Instrumentation
      // ---------------------------------------------------------------
      product_events: {
        Row: ProductEventsRow;
        Insert: Omit<ProductEventsRow, "id" | "occurred_at" | "created_at" | "user_id" | "properties"> & {
          id?: string;
          occurred_at?: string;
          created_at?: string;
          user_id?: string | null;
          properties?: Json;
        };
        Update: Partial<Omit<ProductEventsRow, "id">>;
        Relationships: [];
      };

      student_outcomes: {
        Row: StudentOutcomesRow;
        Insert: Omit<StudentOutcomesRow, "id" | "recorded_at" | "updated_at" | "journey_stage" | "outcome_status" | "outcome_source" | "application_count" | "offer_count" | "metadata"> & {
          id?: string;
          recorded_at?: string;
          updated_at?: string;
          journey_stage?: string;
          outcome_status?: string;
          outcome_source?: string;
          application_count?: number;
          offer_count?: number;
          metadata?: Json;
        };
        Update: Partial<Omit<StudentOutcomesRow, "id">>;
        Relationships: [];
      };
    };
  };
}
