import path from "node:path";
import { defineConfig } from "vitest/config";

/**
 * Test runner for this project's pure, framework-free logic — no
 * React/DOM environment is configured because nothing under test needs
 * one; everything else (pages, server actions) is exercised by the
 * manual/QA checks described in the README and `qa/` scripts. Currently
 * covers:
 *   - src/lib/recommendations/  — Milestone 5's scoring engine
 *   - src/lib/careers/          — Milestone 6's comparison-matrix builder
 *   - src/lib/admin/            — Milestone 7's admin business logic
 *     (permissions, money, status transitions, analytics, audit helpers,
 *     content safety, pagination) — deliberately pure, same convention as
 *     the two directories above; nothing in src/lib/admin/ talks to
 *     Supabase (that lives in src/lib/supabase/admin/, untested here for
 *     the same reason src/lib/supabase/careers.ts etc. always have been).
 *   - src/lib/payments/         — Milestone 8's payments/billing business
 *     logic (invoice math, invoice status derivation, GST gating, payment
 *     link tokens, billing snapshot, and RazorpayGateway's local signature
 *     pre-checks) — same "pure, framework-free" convention; nothing in
 *     src/lib/payments/ talks to Supabase (that lives in
 *     src/lib/supabase/admin/ and src/lib/supabase/payments/, untested
 *     here for the same reason as src/lib/admin/ above), and the two
 *     authoritative Postgres SECURITY DEFINER functions
 *     (verify_checkout_payment/apply_webhook_event) cannot be unit-tested
 *     via Vitest at all — see docs/payments-billing-guide.md §12 for how
 *     those are verified instead (manual Razorpay test-mode walkthrough).
 *   - src/lib/education/        — Milestone 9's global university/course
 *     data platform business logic (normalization, CSV parsing + formula-
 *     injection protection, duplicate-detection scoring, data-quality
 *     rules, freshness bands, search-filter sanitization) — same "pure,
 *     framework-free" convention; nothing here talks to Supabase (that
 *     lives in src/lib/supabase/admin/education-*.ts and
 *     src/lib/supabase/education/*.ts, untested here for the same reason
 *     as src/lib/admin/ and src/lib/payments/ above).
 *   - scripts/                  — Milestone 9's education-data CLI tools
 *     (scripts/validate-education-data.ts, scripts/import-education-data.ts,
 *     scripts/lib/education-cli-shared.ts). Only their exported pure
 *     functions are exercised (CSV structural validation, the
 *     hand-maintained university/course row-mapping ports, argv/env
 *     helpers) — none of these tests open a real DB connection or read
 *     stdin; scripts/seed-education-data.ts has no pure logic worth unit
 *     testing (it is a thin `pg`-driven runner for an already-reviewed
 *     .sql file) and is intentionally not covered here.
 *   - src/config/                — the central brand configuration
 *     (src/config/site.ts) and a source-string regression guard for the
 *     CareerPath AI → NextWise rebrand (docs/branding-guide.md) — still
 *     "pure, framework-free": reading `process.env`, checking that shipped
 *     asset paths exist on disk with `node:fs`, and grepping specific
 *     source files' text for the old brand string, none of which needs a
 *     React/DOM environment. This deliberately does NOT add React
 *     component-rendering tests (e.g. for Header/Footer/Logo) — this
 *     project has never used React Testing Library/jsdom, by the same
 *     "everything else is exercised by the manual/QA checks" convention
 *     documented for the rest of this file; adding a whole new rendering
 *     test stack for one branding pass would be disproportionate. The
 *     source-string check below is this project's equivalent guardrail.
 *   - src/lib/pricing/           — Milestone 10's NextWise Pricing & Offers
 *     business logic (plan-version effective-window/benefits-approval
 *     checks, offer shape/against-plan validation, redeemability/exhaustion
 *     checks, discount/price-breakdown math, and a fixture regression
 *     covering all nine official plan prices in integer minor units) — same
 *     "pure, framework-free" convention; nothing here talks to Supabase
 *     (that lives in src/lib/supabase/pricing/ and
 *     src/lib/supabase/admin/pricing*.ts, untested here for the same reason
 *     as every other src/lib/supabase/ module). The one authoritative
 *     Postgres SECURITY DEFINER function (purchase_pricing_plan(), plus the
 *     RLS policies and the pricing_plan_versions immutability trigger)
 *     cannot be unit-tested via Vitest — see
 *     docs/nextwise-pricing-offers-guide.md §12 for how those are verified
 *     instead (manual Supabase/Razorpay test-mode walkthrough), same
 *     convention as the payments/billing SECURITY DEFINER functions noted
 *     above.
 *   - src/lib/analytics/         — Milestone 9's audit + outcome
 *     instrumentation (the event registry and the pure trackEvent()
 *     validation/sanitization logic that decides what is allowed to reach
 *     product_events) — same "pure, framework-free" convention; nothing
 *     here talks to Supabase (that lives in src/lib/supabase/analytics/
 *     and src/lib/supabase/admin/outcomes.ts, untested here for the same
 *     reason as every other src/lib/supabase/ module). RLS/trigger-level
 *     behavior (stamp_product_event, sync_student_outcome_from_
 *     application) cannot be unit-tested via Vitest — see
 *     docs/M9_TEST_REPORT.md for the manual verification appendix.
 *   - src/lib/dashboard/         — UX03/UX04's "what's next"/"where am I"
 *     dashboard logic: getNextBestAction() (extracted from the dashboard
 *     page during UX01-02, unchanged) and computeJourneyProgress() (new —
 *     the Student Journey Progress model). Same "pure, framework-free"
 *     convention as every directory above: both functions take plain,
 *     already-fetched data in and return plain data out, with no
 *     Supabase/React dependency of their own — the dashboard page itself
 *     (which does the fetching and rendering) is untested here for the
 *     same "no React Testing Library/jsdom in this project" reason
 *     documented above for src/config/.
 * (plus label/characteristic helpers those tests exercise indirectly)
 */
export default defineConfig({
  resolve: {
    alias: {
      // Mirrors tsconfig.json's "@/*" -> "./src/*" path alias — Next.js
      // resolves this itself via the TypeScript compiler; Vitest needs it
      // spelled out explicitly since it doesn't go through Next's build.
      "@": path.resolve(import.meta.dirname, "./src"),
      // `server-only` throws unless resolved under Next.js's "react-server"
      // export condition (which marks the empty.js no-op instead of the
      // throwing index.js) — Vitest doesn't set that condition, so a couple
      // of src/lib/payments/*.ts modules under test (tokens.ts,
      // providers/razorpay.ts) that import "server-only" as a defense-in-
      // depth client-bundle guard would otherwise throw on import here even
      // though nothing about their actual logic is Next.js-specific. Alias
      // it to the package's own no-op build in tests only — production
      // builds are untouched and still get the real client-import guard.
      "server-only": path.resolve(import.meta.dirname, "./node_modules/server-only/empty.js"),
    },
  },
  test: {
    environment: "node",
    include: [
      "src/lib/recommendations/**/*.test.ts",
      "src/lib/careers/**/*.test.ts",
      "src/lib/admin/**/*.test.ts",
      "src/lib/payments/**/*.test.ts",
      "src/lib/education/**/*.test.ts",
      "src/lib/pricing/**/*.test.ts",
      "scripts/**/*.test.ts",
      "src/config/**/*.test.ts",
      "src/lib/analytics/**/*.test.ts",
      // Milestone 10 (F-122) — Electronic Signature Integration: provider
      // abstraction/mock-provider state machine, config env-parsing, and
      // send/resend/cancel business rules (src/lib/signatures/), the
      // Storage helper's migration-security regression guard
      // (src/lib/storage/), and the notification stand-in
      // (src/lib/notifications/) — same "pure, framework-free" convention
      // as every directory above; nothing here talks to Supabase (that
      // lives in src/lib/supabase/admin/signatures.ts and
      // src/lib/supabase/agreements/, untested here for the same reason
      // as every other src/lib/supabase/ module). The two authoritative
      // Postgres SECURITY DEFINER functions
      // (apply_signature_webhook_event/set_signature_document_path), the
      // agreement_versions immutability trigger, and every new RLS policy
      // cannot be unit-tested via Vitest — see
      // docs/milestones/M10-electronic-signature.md for how those are
      // verified instead (manual Supabase walkthrough), same convention
      // as every prior milestone's own SECURITY DEFINER functions.
      "src/lib/signatures/**/*.test.ts",
      "src/lib/storage/**/*.test.ts",
      "src/lib/notifications/**/*.test.ts",
      // Milestone 11-A (F-123) — Electronic Stamping: provider abstraction/
      // mock-provider state machine, config env-parsing, request/retry/
      // cancel business rules, and the migration-security regression guard
      // (src/lib/stamping/) — same "pure, framework-free" convention as
      // src/lib/signatures/ above; nothing here talks to Supabase (that
      // lives in src/lib/supabase/admin/stamping.ts, untested here for the
      // same reason as every other src/lib/supabase/ module).
      "src/lib/stamping/**/*.test.ts",
      // Milestone 11-B/C — Assisted Onboarding Revision: Discovery Session
      // booking/lifecycle business rules and the migration-security
      // regression guard for 0013_assisted_onboarding_and_recommendation_
      // readiness.sql (src/lib/discovery-sessions/), plus (once M11-C2
      // lands) the pure Recommendation Readiness computation
      // (src/lib/recommendations/readiness.ts — covered by the existing
      // src/lib/recommendations/**/*.test.ts pattern above, no new entry
      // needed for that one). Same "pure, framework-free" convention;
      // nothing in src/lib/discovery-sessions/ talks to Supabase (that
      // lives in src/lib/supabase/discovery-sessions/ and
      // src/lib/supabase/admin/discovery-sessions.ts, untested here for the
      // same reason as every other src/lib/supabase/ module).
      "src/lib/discovery-sessions/**/*.test.ts",
      // Milestone 11-C1 — Profile Field Provenance business rules
      // (src/lib/profile-provenance/) — same "pure, framework-free"
      // convention; nothing here talks to Supabase (that lives in
      // src/lib/supabase/admin/profile-provenance.ts, untested here for the
      // same reason as every other src/lib/supabase/ module).
      "src/lib/profile-provenance/**/*.test.ts",
      // AccountMenu role-awareness fix — pure account_type -> label/links
      // mapping (src/lib/navigation/account-menu.ts). Same "pure,
      // framework-free" convention; the React components that consume it
      // (AccountMenu.tsx, the useAuthProfile hook) are untested here for the
      // same "no React Testing Library/jsdom in this project" reason
      // documented above for src/config/ (the branding rebrand pass).
      "src/lib/navigation/**/*.test.ts",
      "src/lib/dashboard/**/*.test.ts",
      // Milestone 13 FINAL FINANCIAL SAFETY PATCH — a deliberate, narrow
      // exception to this file's own "nothing in src/lib/supabase/ is
      // tested here, because it all talks to Supabase" convention
      // documented throughout the comment block above. refunds.ts is where
      // every refund lifecycle transition (issue #2's atomic conditional
      // updates), the gateway-before-claim ordering (issue #3), and the
      // finalize-vs-await-confirmation branching on a successful gateway
      // response (issue #1) actually live — that STATEFUL ORCHESTRATION
      // logic is exactly what the financial-safety patch's spec demanded
      // tests for, and it cannot be exercised as a pure function the way
      // every other src/lib/supabase/ module is deliberately left
      // untested. src/lib/supabase/admin/refunds.test.ts mocks every I/O
      // boundary (createClient/requireAdminPermission/recordAuditLog/
      // getPaymentGateway/getNotifier) behind a small hand-rolled in-memory
      // Supabase fake — see that file's own docblock. This was the first
      // use of vi.mock() in this codebase; Milestone 16 below is the second
      // deliberate, equally narrow exception to the same convention.
      "src/lib/supabase/admin/refunds.test.ts",
      // Milestone 16 — Student Application Workflow. Pure business logic
      // (next action, progress/timeline, dashboard grouping, deadline
      // resolution) lives in src/lib/applications/, same "pure,
      // framework-free" convention as src/lib/payments/ etc.
      "src/lib/applications/**/*.test.ts",
      // Milestone 16 — a second, equally narrow exception to the
      // "src/lib/supabase/ is untested here" convention, for exactly the
      // same reason as refunds.test.ts above: the atomic
      // conditional-update transitions (student_advance_application's
      // JS-layer mirror + the admin update path's own optimistic-stage
      // guard), duplicate-active-application handling, and student
      // ownership/IDOR boundaries are STATEFUL ORCHESTRATION logic that
      // cannot be exercised as a pure function. Both files mock the same
      // I/O boundaries (createClient/requireAdminPermission/recordAuditLog)
      // behind the same kind of hand-rolled in-memory Supabase fake.
      "src/lib/supabase/admin/applications.test.ts",
      "src/lib/supabase/education/applications.test.ts",
      // UX05/06 — Guided Discovery, Conversion & Student Journey
      // Experience. src/lib/ui/ holds small, pure, framework-free UI-state
      // resolvers shared across pages (currently: the empty/error/filtered
      // list-state resolver behind the /courses, /universities, and
      // /careers empty-state fix — see src/lib/ui/list-state.ts). Same
      // "pure, framework-free" convention as every directory above.
      "src/lib/ui/**/*.test.ts",
      // UX05B — the guided discovery mini-flow's pure orientation-summary
      // logic (src/lib/career-discovery/orientation.ts). The flow's own
      // React component is untested here for the same "no React Testing
      // Library/jsdom in this project" reason documented throughout this
      // file; only the framework-free logic it calls is covered.
      "src/lib/career-discovery/**/*.test.ts",
      // Milestone 17 (v2) — Application Documents Foundation. Pure taxonomy/
      // completeness logic (src/lib/applications/application-documents.ts)
      // and the static-SQL-text migration-security regression guard for
      // 0018_application_documents_foundation.sql, same "pure,
      // framework-free" convention as every directory above.
      "src/lib/applications/application-documents.test.ts",
      "src/lib/applications/application-documents-migration-security.test.ts",
      // Milestone 17 (v2) — a third, equally narrow exception to the
      // "src/lib/supabase/ is untested here" convention, for exactly the
      // same reason as refunds.test.ts/applications.test.ts above: the
      // upload/replace/remove orchestration (Storage upload + RPC call +
      // best-effort cleanup ordering, and the explicit error-sanitization
      // allow-list that is this milestone's own Issue-5 fix) is STATEFUL
      // ORCHESTRATION logic that cannot be exercised as a pure function.
      // Both files mock the same I/O boundaries (createClient/
      // requireAdminPermission) behind the same kind of hand-rolled
      // in-memory Supabase fake.
      "src/lib/supabase/education/application-documents.test.ts",
      "src/lib/supabase/admin/application-documents.test.ts",
      // Milestone 18 — Application Processing Workspace. A fourth, equally
      // narrow exception to the "src/lib/supabase/ is untested here"
      // convention, for the same reason as refunds.test.ts/
      // applications.test.ts/application-documents.test.ts above: the
      // checklist upsert and internal-note insert orchestration
      // (requireAdminPermission gating + Supabase call + recordAuditLog)
      // is STATEFUL ORCHESTRATION logic that cannot be exercised as a pure
      // function. Both files mock the same I/O boundaries behind the same
      // kind of hand-rolled in-memory Supabase fake as every file above.
      // (This milestone's pure logic — readiness, checklist view, next
      // operational action, document-review completeness — lives in
      // src/lib/applications/ and is already covered by the
      // "src/lib/applications/**/*.test.ts" glob above; it needs no new
      // entry here.)
      "src/lib/supabase/admin/application-checklist.test.ts",
      "src/lib/supabase/admin/application-notes.test.ts",
      // Milestone 19 — Application Submission Preparation & Manual
      // Submission Tracking. Pure logic (submission-method vocabulary, URL
      // validation, the M19 submission-readiness composition) and the
      // static-SQL-text migration-security regression guard for
      // 0021_application_submission_tracking.sql live in
      // src/lib/applications/, same "pure, framework-free" convention as
      // every directory above.
      "src/lib/applications/application-submission.test.ts",
      "src/lib/applications/application-submission-migration-security.test.ts",
      // A fifth, equally narrow exception to the "src/lib/supabase/ is
      // untested here" convention, for the same reason as refunds.test.ts/
      // applications.test.ts/application-documents.test.ts/
      // application-checklist.test.ts above: recordApplicationSubmission()'s
      // pre-validation + RPC-call + audit-log orchestration, and
      // getMyApplicationSubmission()'s ownership/safe-field-exclusion
      // boundary, are STATEFUL ORCHESTRATION logic that cannot be exercised
      // as a pure function. Both files mock the same I/O boundaries behind
      // the same kind of hand-rolled in-memory Supabase fake as every file
      // above.
      "src/lib/supabase/admin/application-submissions.test.ts",
      "src/lib/supabase/education/application-submissions.test.ts",
      // UX09 — the admin dashboard's "needs your attention" work-queue
      // widget. Batched-read orchestration (same STATEFUL ORCHESTRATION
      // reasoning as every src/lib/supabase/admin/ exception above) over a
      // bounded, non-terminal-stage application scan — not a pure function,
      // so it lives here rather than in src/lib/applications/.
      "src/lib/supabase/admin/dashboard-work-queue.test.ts",
      // UX09 Part B/C — the small, reusable graphics system (decorative vs.
      // meaningful aria-props resolver) and its static source-text audit
      // (no external image URL in any graphics component, every ambient
      // "animate-*" class a component uses has an explicit reduced-motion
      // override in globals.css). Same "pure, framework-free" convention as
      // every directory above — the audit test reads component source as
      // text rather than rendering it, so it needs no React Testing
      // Library/jsdom (not present in this project, see src/lib/ui/ above).
      "src/lib/graphics/**/*.test.ts",
      // UX10A — Premium Homepage Visual Implementation. No new business
      // logic was introduced beyond the route-aware active-nav resolver
      // (src/lib/navigation/active-nav.ts, covered by the existing
      // "src/lib/navigation/**/*.test.ts" entry above — no new entry
      // needed for that one) — this new directory holds only the static
      // source-text audit of the six new homepage section components
      // (src/components/sections/home/HomeHero.tsx,
      // DiscoveryPillars.tsx, TrustedStudyExplorer.tsx, HowItWorks.tsx,
      // WhyNextwise.tsx, HomeFinalCTA.tsx), same "no React Testing
      // Library/jsdom in this project" convention as
      // src/lib/graphics/graphics-source-audit.test.ts above.
      "src/lib/home/**/*.test.ts",
      // UX10-P01 — Student Profile Exact Reference Implementation. The new
      // section-progress calculation (src/lib/profile/section-progress.ts)
      // and the reference/route-structure audit for the real `/profile`
      // page (src/lib/profile/profile-reference-audit.test.ts) — same
      // "pure, framework-free" + "static source-text audit" conventions as
      // src/lib/dashboard/**/*.test.ts and src/lib/home/**/*.test.ts above.
      "src/lib/profile/**/*.test.ts",
      // UX10-HW01 "How It Works Redesign" — the curated 5-step journey
      // data's stage-coverage invariant (src/data/how-it-works-steps.ts),
      // the new How It Works presentational components' no-fabricated-
      // claims regression tripwire (src/lib/how-it-works/), and
      // CTASection.tsx's additive `background` prop contract check (same
      // "pure, framework-free / source-text, no React Testing Library"
      // convention as every directory above).
      "src/data/**/*.test.ts",
      "src/lib/how-it-works/**/*.test.ts",
      "src/components/sections/**/*.test.ts",
      // UX10-DS02 "Public Discovery Entry & Auth Flow" — the shared
      // internal-redirect validator (src/lib/auth/safe-redirect.ts) that
      // replaced two previously-inline, insufficient `next.startsWith("/")`
      // checks (the auth callback route and LoginForm). Same "pure,
      // framework-free" convention as every directory above; it imports
      // nothing from Supabase or Next.js.
      "src/lib/auth/**/*.test.ts",
      // NW01 "Trust & System Integrity" — ProfileCompletenessCard.tsx's
      // pure `profileCompletenessMessage()` helper (the fix for the
      // confirmed "100% complete still says 'Almost there!'" defect) is
      // exported and unit-tested directly, same "pure logic, thin UI on
      // top, no React Testing Library in this repo" convention as every
      // directory above — this is the first `src/components/` directory
      // (outside `sections/`) to need its own test glob.
      "src/components/dashboard/**/*.test.ts",
      // NW01 "Trust & System Integrity" — the shared Asia/Kolkata-explicit,
      // "IST"-labelled date/time formatter (src/lib/discovery-sessions/
      // format.ts) that replaced several bare, timezone-ambiguous
      // `toLocaleString("en-IN")` calls across the Discovery Session
      // surfaces (dashboard card, booking page, admin detail page).
      "src/lib/discovery-sessions/**/*.test.ts",
      // NW03.4 "Shared auth, profile & entitlement foundation" — the pure
      // purchase-category -> product classifier (src/lib/products/
      // entitlements.ts: productForCategory/classifyPurchaseEntitlements).
      // Same "pure, framework-free" convention as every directory above;
      // the I/O wrapper (getMyProductEntitlements(), which calls
      // listMyPurchases() and reads pricing_plans) talks to Supabase and is
      // untested here for the same reason as every other src/lib/supabase/-
      // adjacent I/O wrapper in this file.
      "src/lib/products/**/*.test.ts",
      // NW05.3 "Shared Profile and Onboarding" — a sixth, equally narrow
      // exception to the "src/lib/supabase/ is untested here" convention
      // (see the refunds.test.ts/applications.test.ts/application-
      // documents.test.ts/application-checklist.test.ts/application-
      // submissions.test.ts entries above for the same reasoning): the
      // provenance-downgrade RPC call layered onto every one of
      // student-profile-actions.ts's 11 save functions is STATEFUL
      // ORCHESTRATION (an RPC call + safe-fallback-on-error) that cannot be
      // exercised as a pure function. Mocks the same kind of I/O boundary
      // (createClient) behind a hand-rolled in-memory Supabase fake.
      "src/lib/supabase/student-profile-actions-provenance.test.ts",
      // NW05.5 "Abroad Workspace" — the pure, framework-free Abroad-scope
      // matcher (src/lib/abroad/scope.ts: isAbroadDestinationName() /
      // getAbroadDestinationPreferences()), derived entirely from the real
      // EUROPE_COUNTRIES registry, same "pure logic" convention as every
      // directory above.
      "src/lib/abroad/**/*.test.ts",
      // NW08.5 — Smart Student Registration Prompt. Pure eligibility/
      // timing logic (src/lib/registration-prompt/eligibility.ts) and a
      // static source-text audit of the React component + its single
      // mount point (same "no React Testing Library/jsdom in this
      // project" convention as src/lib/navigation/**/*.test.ts and
      // src/lib/home/**/*.test.ts above). The storage I/O wrapper
      // (src/lib/registration-prompt/storage.ts, all real localStorage/
      // sessionStorage calls) is untested here for the same reason every
      // other thin I/O wrapper in this file is — reviewed structurally
      // instead.
      "src/lib/registration-prompt/**/*.test.ts",
      // NW08.7 — Motion Lab (development-only): story/choreography maths,
      // the production route guard, and source audits for reduced motion,
      // navigation preservation and route isolation (src/lib/motion-lab/).
      "src/lib/motion-lab/**/*.test.ts",
      // NW09 — AI Career Intelligence. The provider-independent AI layer
      // (config/env resolution, data policy, mock/Gemini/OpenAI adapters
      // with injected fake clients, retries/timeouts, cost and budget
      // rules) and the Career Intelligence pipeline (minimisation,
      // completeness, catalogue-backed candidates, prompt bounds, schema
      // validation, claim screening, the authorised request service against
      // an in-memory gateway, fictional-profile evaluation) — pure or
      // dependency-injected, no network, no Supabase, no API keys.
      "src/lib/ai/**/*.test.ts",
      "src/lib/career-intelligence/**/*.test.ts",
      // V5.6.2 public launch
      "src/lib/launch/**/*.test.ts",
      "src/lib/document-hub/**/*.test.ts",
      "src/lib/free-tools/**/*.test.ts",
    ],
  },
});
