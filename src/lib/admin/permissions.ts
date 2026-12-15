import type { AdminRole } from "@/types/admin";
import { ADMIN_ROLES } from "@/types/admin";

/**
 * The centralized role-permission mapping the Milestone 7 spec asks for.
 *
 * This is the APPLICATION-LEVEL source of truth — it drives what the admin
 * shell shows/hides (module links, buttons) and what a server action
 * checks before it touches the database. It is deliberately NOT the only
 * enforcement layer: every table this maps to also has its own RLS
 * policies in supabase/migrations/0004_admin_system.sql that enforce the
 * same boundaries independently, keyed on role (not on this permission
 * string list) via current_admin_role()/is_admin_role(). If this file and
 * the RLS policies ever disagree, RLS wins — hiding a button here is a UX
 * nicety, not the security boundary (spec: "Hiding navigation links is not
 * authorization"). See docs/admin-system-guide.md §2 for the full mapping
 * table cross-referencing every permission below to its RLS policy.
 */
export const ADMIN_PERMISSIONS = [
  "dashboard:read",
  "students:read",
  "students:write",
  "universities:read",
  "universities:write",
  "courses:read",
  "courses:write",
  "applications:read",
  "applications:write",
  "leads:read",
  "leads:write",
  "payments:read",
  "payments:write",
  "agreements:read",
  "agreements:write",
  "counsellors:read",
  "counsellors:write",
  "analytics:read",
  "content:read",
  "content:write",
  "audit:read",
  "roles:manage",
  "invoices:read",
  "invoices:write",
  "refunds:read",
  "refunds:write",
  "payment-events:read",
  "billing-settings:read",
  "billing-settings:write",
  // Milestone 9 (global university/course data platform) — deliberately
  // separate from "universities:read"/"courses:read"/"universities:write"/
  // "courses:write" above (which gate the base M7 record CRUD and now also
  // gate the M9 extended fields on those same tables — RLS restricts what a
  // content_editor can actually publish regardless of this permission map,
  // see supabase/migrations/0006_global_university_course_data.sql PART 2).
  // These four gate the NEW admin-only modules (import pipeline, duplicate
  // review, data-quality dashboard, source/provenance listing) — spec:
  // "import operations require authorized admin role", so content_editor
  // deliberately does not get education-imports:write below.
  "education-imports:read",
  "education-imports:write",
  "education-duplicates:read",
  "education-duplicates:write",
  "education-data-quality:read",
  "education-sources:read",
  // Milestone 10 (NextWise Pricing & Offers) — deliberately its own
  // permission pair, not folded into "content:*": pricing:write changes
  // MONEY (plan prices, offer discounts), so it follows the same
  // super_admin/admin/finance-only write pattern as "invoices:write"/
  // "billing-settings:write" above, not content_editor's pattern. Spec:
  // "Content managers must not modify financial values unless explicitly
  // authorized" — this migration does not authorize content_editor here.
  "pricing:read",
  "pricing:write",
  // Trusted Global Course Search — its own permission pair, not folded
  // into "education-*:read"/write above: this module manages a set of
  // curated links to EXTERNAL government/institutional portals (which
  // domains/URLs are trusted enough to redirect a student to), a
  // meaningfully different kind of authority than curating NextWise's own
  // internal course catalogue. super_admin/admin get write; analyst gets
  // read-only for reporting (click counts, search-gap queue).
  "trusted-portals:read",
  "trusted-portals:write",
  // Milestone 11-B — Assisted Onboarding Revision. Its own permission pair
  // rather than folded into "leads:*" or "counsellors:*": a Discovery
  // Session is a student-initiated booking on an existing account, a
  // meaningfully different object than a pre-registration CRM lead or the
  // counsellor directory itself. Granted to counsellor (they are the ones
  // who actually run these sessions), unlike leads:write's broader set.
  "discovery-sessions:read",
  "discovery-sessions:write",
  // Milestone 11-C1 — Profile Completeness + Counsellor Verification. A
  // separate pair from "students:*": marking a Student Digital Profile
  // section's provenance is a narrower, additive-metadata-only action (see
  // src/lib/supabase/admin/profile-provenance.ts) — it never touches
  // admin_student_meta or any student_* table the way students:write's
  // updateStudentMeta()/recordAuditLog() surface does, so it gets its own
  // permission rather than reusing (or widening) students:write, which
  // counsellor deliberately does not hold.
  "profile-verification:read",
  "profile-verification:write",
  // Milestone 11-C2 — Recommendation Readiness + Dashboard Integration. Its
  // own pair rather than reusing "profile-verification:*": verifying a
  // recommendation TYPE's readiness (src/lib/supabase/admin/
  // recommendation-readiness.ts) writes to a different table
  // (student_recommendation_verifications) with a materially different RLS
  // write constraint — verified_by_counsellor_id is NOT NULL there, so only
  // a linked counsellor can ever write a row at all, unlike profile section
  // provenance where a plain admin can record COUNSELLOR_ENTERED.
  "recommendation-readiness:read",
  "recommendation-readiness:write",
  // Milestone 17 (v3) — Application Documents least-privilege access. Its
  // own single read-only permission rather than reusing "applications:read"
  // (too broad — it is also held by finance and analyst, and this table can
  // hold identity documents, transcripts, financial documents, and test
  // certificates, which nothing in the existing spec establishes a concrete
  // need for finance/analyst to see) and rather than inventing a new RBAC
  // architecture — this follows the exact same narrow-permission-pair
  // pattern already used above for "profile-verification:*" and
  // "recommendation-readiness:*". No ":write" counterpart exists: admin/
  // counsellor visibility in this milestone is read-only, full stop — every
  // document mutation is student-only (see 0018_application_documents_
  // foundation.sql PART 6/7). Granted only to admin and counsellor below
  // (super_admin gets it via the blanket ADMIN_PERMISSIONS assignment) —
  // deliberately NOT finance or analyst. See
  // docs/application-documents-guide.md's "Least-privilege document access
  // (M17-v3)" section for the full decision and reasoning.
  "application-documents:read",
  // Document Hub V1.0 (0027) — the student-level Document Hub. Separate narrow permissions in the same convention
  // as "application-documents:*". Granted to admin and counsellor only (super_admin via ADMIN_PERMISSIONS) — never
  // finance, analyst or content_editor. The database decides access per student (admin, or the ACTIVE counsellor
  // assigned on the student's caseload); these only control what the staff UI offers.
  "student-documents:read",
  "student-documents:review",
  "student-documents:share",
  // Milestone 18 — Counsellor Application Processing Workspace. Its own
  // narrow write permission rather than reusing the broader
  // "applications:write" (task's own explicit instruction: "Do NOT use
  // broad applications:write as the only authorization boundary if a
  // narrower document-review permission is appropriate") — even though
  // applications:write already happens to be held by exactly the same set
  // (super_admin/admin/counsellor, never finance/analyst/content_editor),
  // reviewing a document is a distinct, sensitive, database-authorized
  // action (see supabase/migrations/0020_application_processing_workspace.
  // sql PART 2's staff_review_application_document() RPC) and deserves its
  // own clearly-named permission, following this codebase's own
  // per-milestone-narrow-permission-pair convention exactly as
  // "application-documents:read" did in M17-v3. Also gates writing an
  // application's internal notes and toggling its M18 checklist items
  // (src/lib/supabase/admin/application-notes.ts,
  // application-checklist.ts) — those are the same "who may operate on
  // this application's M18 workspace" boundary as document review, so one
  // permission covers all three rather than proliferating near-duplicates.
  "application-documents:review",
  // Milestone 19 — Application Submission Preparation & Manual Submission
  // Tracking. Its own narrow read/write pair rather than reusing
  // "application-documents:review" or the broader "applications:write" —
  // recording an external submission is a distinct, database-authorized
  // action (staff_record_application_submission(),
  // 0021_application_submission_tracking.sql PART 3) with its own
  // authorization boundary (super_admin/admin/assigned-counsellor only),
  // following this codebase's own per-milestone-narrow-permission-pair
  // convention exactly as "application-documents:read"/"review" did before
  // it. ":read" gates viewing the Submission preparation section/history;
  // ":write" additionally gates the "Record submission" action itself.
  // Deliberately NOT granted to finance/analyst/content_editor — see
  // ROLE_PERMISSIONS below and docs/application-submission-guide.md
  // "Authorization model".
  "application-submissions:read",
  "application-submissions:write",
  // NW06 — Student Action Required tasks. Its own narrow read/write pair,
  // following the exact same per-milestone-narrow-permission-pair
  // convention as "application-documents:read"/"review" and
  // "application-submissions:read"/"write" above, rather than reusing
  // "application-documents:review" (a materially different RPC-backed
  // write boundary — staff_create_application_task()/staff_update_
  // application_task_status(), supabase/migrations-proposed/
  // NW06_application_tasks.sql PART 4/5) or the broader "applications:write".
  // Deliberately NOT granted to finance/analyst/content_editor — see
  // ROLE_PERMISSIONS below.
  "application-tasks:read",
  "application-tasks:write",
  // NW07 — Counsellor Studio Foundation. Its own permission gating the
  // whole /counsellor/** route tree at the layout level (distinct from
  // "dashboard:read", which finance/content_editor/analyst also hold — the
  // Counsellor Studio is explicitly NOT a surface those three roles should
  // ever land on, per the NW07 brief's own role boundary section). Granted
  // to admin (for the oversight view NW07.7 asks for) and counsellor;
  // deliberately NOT finance/content_editor/analyst.
  "counsellor-studio:read",
  // NW07.6 — Recommendation Workflow. One pair covering every counsellor-
  // side action (create/edit/submit/withdraw/review/release/archive) rather
  // than proliferating a third pair for "review" — the one rule that
  // actually matters (an author can never review/approve their own draft)
  // is enforced at the RPC/database layer regardless of which permission
  // string got the caller past this app-level gate, same "permission is
  // UX, RLS/RPC is the boundary" split as every other module in this file.
  // Deliberately NOT granted to finance/content_editor/analyst.
  "recommendation-drafts:read",
  "recommendation-drafts:write",
  // NW09 — AI Career Intelligence: requesting an AI-assisted FIRST DRAFT for
  // a student (src/lib/career-intelligence/service.ts). Granted to admin and
  // counsellor below (super_admin gets it via ADMIN_PERMISSIONS). Counsellors
  // are additionally limited to students they are assigned to
  // (counsellor_has_case_access), re-checked on every request. The result is
  // an ordinary NW07 draft: approving and releasing it still need
  // "recommendation-drafts:write" AND an independent reviewer.
  "career-intelligence:generate",
] as const;

export type AdminPermission = (typeof ADMIN_PERMISSIONS)[number];

const ALL_READ: AdminPermission[] = ADMIN_PERMISSIONS.filter((p) => p.endsWith(":read")) as AdminPermission[];

/**
 * super_admin gets every permission, including roles:manage (the only role
 * that can grant/revoke other admins — enforced at the database level too,
 * see admin_roles RLS in 0004_admin_system.sql). Every other role's list
 * below matches the spec's per-role examples directly.
 */
export const ROLE_PERMISSIONS: Record<AdminRole, readonly AdminPermission[]> = {
  super_admin: ADMIN_PERMISSIONS,
  admin: [
    "dashboard:read",
    "students:read",
    "students:write",
    "universities:read",
    "universities:write",
    "courses:read",
    "courses:write",
    "applications:read",
    "applications:write",
    "leads:read",
    "leads:write",
    "payments:read",
    "agreements:read",
    "agreements:write",
    "counsellors:read",
    "counsellors:write",
    "analytics:read",
    "content:read",
    "audit:read",
    // Deliberately no "roles:manage" — an admin can manage operational
    // records but cannot grant themselves or anyone else a role. Enforced
    // at the database level regardless: admin_roles has no INSERT/UPDATE
    // policy for anything but super_admin.
    // Milestone 8 (payments/billing) — admin gets full operational access:
    "invoices:read",
    "invoices:write",
    "refunds:read",
    "refunds:write",
    "payment-events:read",
    "billing-settings:read",
    "billing-settings:write",
    // Milestone 9 — admin gets full operational access to the global
    // education data platform's admin-only modules.
    "education-imports:read",
    "education-imports:write",
    "education-duplicates:read",
    "education-duplicates:write",
    "education-data-quality:read",
    "education-sources:read",
    // Milestone 10 — admin gets full pricing/offers management.
    "pricing:read",
    "pricing:write",
    // Trusted Global Course Search — admin gets full provider/mapping
    // management.
    "trusted-portals:read",
    "trusted-portals:write",
    // Milestone 11-B — admin gets full Discovery Session management.
    "discovery-sessions:read",
    "discovery-sessions:write",
    // Milestone 11-C1 — admin gets full profile-provenance management.
    "profile-verification:read",
    "profile-verification:write",
    // Milestone 11-C2 — admin gets full recommendation-readiness management.
    "recommendation-readiness:read",
    "recommendation-readiness:write",
    // Milestone 17 (v3) — admin gets read-only application-document access.
    "application-documents:read",
    "student-documents:read",
    "student-documents:review",
    "student-documents:share",
    // Milestone 18 — admin gets full document review + notes + checklist
    // access. RLS (0020 PART 2/4/5) additionally scopes admin to every
    // application regardless — no assignment restriction, matching
    // "application-documents:read" above.
    "application-documents:review",
    // Milestone 19 — admin gets full submission-tracking access. RLS
    // (0021 PART 5) additionally scopes admin to every application
    // regardless — no assignment restriction, matching
    // "application-documents:review" above.
    "application-submissions:read",
    "application-submissions:write",
    // NW06 — admin gets full task management access. RLS (NW06_application_
    // tasks.sql PART 3) additionally scopes admin to every application
    // regardless — no assignment restriction, matching "application-
    // documents:review"/"application-submissions:write" above.
    "application-tasks:read",
    "application-tasks:write",
    // NW07 — admin gets the Counsellor Studio (oversight view) and full
    // recommendation-workflow access. RLS additionally scopes admin to
    // every case/draft regardless — no assignment restriction, matching
    // "application-tasks:read"/"write" above.
    "counsellor-studio:read",
    "recommendation-drafts:read",
    "recommendation-drafts:write",
    "career-intelligence:generate",
  ],
  counsellor: [
    "dashboard:read",
    "students:read",
    "leads:read",
    "leads:write",
    "applications:read",
    "applications:write",
    "agreements:read",
    // M8: counsellors can see (their own scoped) invoices for context when
    // helping a student, but never create/void invoices or touch refunds.
    "invoices:read",
    // Milestone 10: deliberately NO "pricing:*" at all — spec: "Counsellors
    // must not modify pricing." A counsellor does not even get read access
    // to draft/unpublished pricing here; they see the same
    // published-and-active plans any signed-in student sees, via the
    // public-scoped RLS policy, not this admin permission.
    // Milestone 11-B — counsellors run Discovery Sessions themselves; RLS
    // (0013 PART 2) further scopes what they can actually see/update to
    // unassigned sessions plus their own, same "app permission is UX, RLS
    // is the boundary" split as every other module here.
    "discovery-sessions:read",
    "discovery-sessions:write",
    // Milestone 11-C1 — counsellors are the ones who actually verify a
    // student's profile sections; RLS (0013 PART 4 as widened by 0014)
    // further scopes which students' sections they can touch.
    "profile-verification:read",
    "profile-verification:write",
    // Milestone 11-C2 — counsellors are the only role that can actually
    // write a recommendation verification at all (verified_by_counsellor_id
    // is NOT NULL); RLS (0013 PART 5 as widened by 0014) further scopes
    // which students they can verify.
    "recommendation-readiness:read",
    "recommendation-readiness:write",
    // Milestone 17 (v3) — counsellors see documents only for their own
    // assigned applications (this table's own RLS — 0018 PART 2 — further
    // scopes that regardless of this permission map, same "app permission is
    // UX, RLS is the boundary" split as every other module here).
    "application-documents:read",
    "student-documents:read",
    "student-documents:review",
    "student-documents:share",
    // Milestone 18 — counsellors review documents, write internal notes, and
    // toggle checklist items only for their OWN assigned applications; RLS
    // (0020 PART 2/4/5, reusing 0018 PART 2's exact
    // is_admin_role(['counsellor']) + assigned_counsellor_id =
    // current_counsellor_id() check) is what actually enforces that
    // narrowing — this permission only gets a counsellor past the
    // application-layer gate at all, same "permission is UX, RLS is the
    // boundary" split as everywhere else in this file.
    "application-documents:review",
    // Milestone 19 — counsellors record/view submissions only for their OWN
    // assigned applications; RLS (0021 PART 5) and
    // staff_record_application_submission()'s own re-check at write time
    // are what actually enforce that narrowing — this permission only gets
    // a counsellor past the application-layer gate at all, same "permission
    // is UX, RLS/RPC is the boundary" split as everywhere else in this file.
    "application-submissions:read",
    "application-submissions:write",
    // NW06 — counsellors create/manage tasks only for their OWN assigned
    // applications; RLS (NW06_application_tasks.sql PART 3) and both RPCs'
    // own re-checks at write time are what actually enforce that narrowing
    // — this permission only gets a counsellor past the application-layer
    // gate at all, same "permission is UX, RLS/RPC is the boundary" split
    // as everywhere else in this file.
    "application-tasks:read",
    "application-tasks:write",
    // NW07 — counsellors are the primary user of the Counsellor Studio and
    // the primary author of recommendation drafts; the dual-basis case-
    // access rule (public.counsellor_has_case_access(), NW07_counsellor_
    // studio_foundation.sql PART 1) and the RPC-level self-review
    // prevention (PART 2) are what actually enforce the narrowing — this
    // permission only gets a counsellor past the application-layer gate at
    // all, same "permission is UX, RLS/RPC is the boundary" split as
    // everywhere else in this file.
    "counsellor-studio:read",
    "recommendation-drafts:read",
    "recommendation-drafts:write",
    // NW09 — AI-assisted first drafts, for assigned students only (service.ts re-checks assignment).
    "career-intelligence:generate",
  ],
  finance: [
    "dashboard:read",
    "payments:read",
    "payments:write",
    "applications:read",
    "analytics:read",
    // M8: finance is the primary operational role for the new billing
    // system — same invoice/refund/billing-settings access as admin, on
    // top of its existing legacy payments:read/write.
    "invoices:read",
    "invoices:write",
    "refunds:read",
    "refunds:write",
    "payment-events:read",
    "billing-settings:read",
    "billing-settings:write",
    // Milestone 10 — finance is explicitly named in the spec as authorized
    // to change monetary values, alongside super_admin/admin.
    "pricing:read",
    "pricing:write",
  ],
  content_editor: [
    "dashboard:read",
    "content:read",
    "content:write",
    // Milestone 9 — content_editor can browse and draft global education
    // data. RLS is the real boundary on what they can WRITE (draft/
    // in_review only, and never a publish/archive transition — see
    // supabase/migrations/0006_global_university_course_data.sql); this
    // permission map only needs to let them past the app-layer gate at all.
    "universities:read",
    "universities:write",
    "courses:read",
    "courses:write",
  ],
  analyst: [
    "dashboard:read",
    "students:read",
    "leads:read",
    "applications:read",
    "payments:read",
    "analytics:read",
    "agreements:read",
    // M8: analyst is read-only across the board, including the new
    // billing model.
    "invoices:read",
    "refunds:read",
    // Milestone 9 — analyst is read-only here too, mirroring the pattern
    // above.
    "education-imports:read",
    "education-duplicates:read",
    "education-data-quality:read",
    "education-sources:read",
    // Milestone 10 — analyst is read-only here too, for revenue/conversion reporting.
    "pricing:read",
    // Trusted Global Course Search — analyst is read-only here too, for
    // click-count/search-gap reporting.
    "trusted-portals:read",
    // Milestone 11-C1 — analyst is read-only here too, for reporting.
    // (Deliberately NOT "discovery-sessions:read": that table's RLS read
    // policy — 0013 PART 2 — was never extended to 'analyst', so granting
    // the app permission without the matching RLS grant would just show an
    // always-empty list; out of scope to widen here.)
    "profile-verification:read",
    // Milestone 11-C2 — analyst is read-only here too. Unlike discovery-
    // sessions above, student_recommendation_verifications' RLS read policy
    // (0013 PART 5) DOES include 'analyst' directly, so this one is safe to
    // grant.
    "recommendation-readiness:read",
  ],
};

export function hasPermission(role: AdminRole | null | undefined, permission: AdminPermission): boolean {
  if (!role) return false;
  return ROLE_PERMISSIONS[role].includes(permission);
}

export function hasAnyPermission(role: AdminRole | null | undefined, permissions: AdminPermission[]): boolean {
  return permissions.some((p) => hasPermission(role, p));
}

/** True for any real admin role — used for reference-data reads every module needs regardless of specific permission (mirrors is_any_admin() in SQL). */
export function isKnownAdminRole(value: string | null | undefined): value is AdminRole {
  return !!value && (ADMIN_ROLES as readonly string[]).includes(value);
}

/** Every permission a role does NOT have — used by admin-shell nav to decide which module links to render at all. */
export function permittedReadModules(role: AdminRole | null | undefined): AdminPermission[] {
  return ALL_READ.filter((p) => hasPermission(role, p));
}
