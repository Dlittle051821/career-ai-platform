// Document Hub V1.0 (0027) — database security and workflow tests on a disposable LOCAL PostgreSQL.
//
// Builds a fresh database from the Supabase-like shim + the real supabase/migrations 0001-0022, reproduces the
// caseload hijack on that baseline, applies supabase/migrations-proposed/document-hub-v1/0027, and then drives
// every workflow as the real database roles (anon / authenticated with a JWT sub / service_role), exactly as
// PostgREST and the Storage API would call it. Storage access is tested as INSERT/SELECT on storage.objects under
// the caller's role (what the Storage API does); the Storage API server itself is not part of this test.
//
//   NW_SECURITY_PG_ADMIN_URL="postgres://postgres@localhost:55432/postgres?host=/tmp" NW_SECURITY_PG_DISPOSABLE=1 \
//   DOCHUB_EVIDENCE=/tmp/dochub-db.txt node --test scripts/security/document-hub.db.test.mjs
import { before, after, test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { randomUUID } from "node:crypto";
import pg from "pg";

const adminUrl = process.env.NW_SECURITY_PG_ADMIN_URL;
if (!adminUrl || process.env.NW_SECURITY_PG_DISPOSABLE !== "1")
  throw new Error("Set NW_SECURITY_PG_ADMIN_URL to a disposable local PostgreSQL and NW_SECURITY_PG_DISPOSABLE=1.");
const host = new URL(adminUrl).hostname;
if (!["localhost", "127.0.0.1", "[::1]"].includes(host)) throw new Error("Refusing a non-local PostgreSQL host.");

const read = (p) => readFileSync(p, "utf8").replace(/\r\n/g, "\n");
const SHIM = read("scripts/security/fixtures/supabase-local-shim.sql");
const MIGRATION = read("supabase/migrations-proposed/document-hub-v1/0027_document_hub_v1.sql");
const ROLLBACK = read("supabase/migrations-proposed/document-hub-v1/0027_document_hub_v1_ROLLBACK.sql");
const dbName = `dochub_${process.pid}`;
const results = [];
let db;

function check(group, name, ok, detail = "") {
  results.push({ group, name, ok: !!ok, detail });
  return ok;
}

async function connect(name) {
  const u = new URL(adminUrl);
  u.pathname = "/" + name;
  const c = new pg.Client({ connectionString: u.href });
  c.on("error", () => {});
  await c.connect();
  return c;
}

// Run fn inside a transaction as a role. user = uuid for authenticated, "anon", or "service".
async function as(user, fn) {
  await db.query("begin");
  try {
    if (user === "anon") {
      await db.query("set local role anon");
      await db.query(`select set_config('request.jwt.claims', '{"role":"anon"}', true)`);
    } else if (user === "service") {
      await db.query("set local role service_role");
      await db.query(`select set_config('request.jwt.claims', '{"role":"service_role"}', true)`);
    } else {
      await db.query("set local role authenticated");
      await db.query("select set_config('request.jwt.claims', $1, true)", [JSON.stringify({ sub: user, role: "authenticated" })]);
    }
    const out = await fn((sql, params) => db.query(sql, params));
    await db.query("commit");
    return { ok: true, value: out };
  } catch (e) {
    await db.query("rollback");
    return { ok: false, error: e };
  }
}
const rpc = (user, fn, args = []) =>
  as(user, async (q) => (await q(`select public.${fn}(${args.map((_, i) => `$${i + 1}`).join(",")}) as r`, args)).rows[0].r);
const refused = (r, pattern) => !r.ok && (pattern ? pattern.test(r.error.message) : true);
const msg = (r) => (r.ok ? "accepted" : r.error.message);

const U = Object.fromEntries(["A", "B", "C", "D", "E", "X", "F"].map((k) => [k, randomUUID()]));
// A, B students; C counsellor assigned to A; D counsellor (active, unassigned); E counsellor assigned to B but
// INACTIVE; X admin; F finance.
const ids = {};

async function seed() {
  await db.query("insert into auth.users (id, email) select unnest($1::uuid[]), unnest($2::text[])", [
    Object.values(U),
    Object.keys(U).map((k) => `${k.toLowerCase()}@example.test`),
  ]);
  // (0001/0002 create the profiles and student_profiles rows from an auth.users trigger.)
  for (const [k, u] of Object.entries(U))
    await db.query("insert into public.profiles (id, full_name, email) values ($1,$2,$3) on conflict (id) do update set full_name = excluded.full_name", [u, `User ${k}`, `${k.toLowerCase()}@example.test`]);
  await db.query("insert into public.admin_roles (user_id, role) values ($1,'counsellor'),($2,'counsellor'),($3,'counsellor'),($4,'admin'),($5,'finance')", [U.C, U.D, U.E, U.X, U.F]);
  const c = await db.query("insert into public.counsellors (user_id, display_name, is_active) values ($1,'C',true),($2,'D',true),($3,'E',false) returning id, user_id", [U.C, U.D, U.E]);
  for (const r of c.rows) ids["cid_" + Object.keys(U).find((k) => U[k] === r.user_id)] = r.id;
  await db.query("insert into public.admin_student_meta (student_user_id, status, assigned_counsellor_id) values ($1,'active',$2),($3,'active',$4)", [U.A, ids.cid_C, U.B, ids.cid_E]);
  await db.query("insert into public.student_profiles (user_id, current_status) values ($1,'undergraduate') on conflict (user_id) do update set current_status = excluded.current_status", [U.A]);
  await db.query("insert into public.student_education (user_id, education_level, status) values ($1,'class_10','completed'),($1,'class_12','completed'),($1,'bachelors','ongoing')", [U.A]);
  await db.query("insert into public.student_study_preferences (user_id, study_abroad, preferred_study_destinations) values ($1,'yes','{Germany}')", [U.A]);
  const uni = await db.query("insert into public.universities (name, slug, country) values ('Demo Technical University','demo-tu','Germany'),('Other University','other-u','Ireland') returning id");
  ids.uni1 = uni.rows[0].id;
  ids.uni2 = uni.rows[1].id;
  const course = await db.query("insert into public.courses (university_id, name, slug, education_level) values ($1,'MSc Data Science','msc-data-science','postgraduate') returning id", [ids.uni1]);
  ids.course1 = course.rows[0].id;
  const app = await db.query("insert into public.applications (student_user_id, university_id, course_id, stage) values ($1,$2,$3,'preparing'),($4,$5,null,'preparing') returning id", [U.A, ids.uni1, ids.course1, U.B, ids.uni2]);
  ids.appA = app.rows[0].id;
  ids.appB = app.rows[1].id;
}

const PDF = { name: "Marksheet.pdf", mime: "application/pdf", size: 4096 };
// Simulates the browser's direct upload: INSERT into storage.objects as the caller.
const putObject = (user, bucket, path, size = PDF.size, mime = PDF.mime) =>
  as(user, (q) => q("insert into storage.objects (bucket_id, name, metadata) values ($1,$2,$3)", [bucket, path, { size, mimetype: mime }]));
// Simulates the scanner: copy to the clean bucket (service role) and report.
async function scan(fileId, result = "clean") {
  const f = (await db.query("select student_user_id, storage_path from public.document_files where id = $1", [fileId])).rows[0];
  const clean = `${f.student_user_id}/${fileId}`;
  if (result === "clean")
    await as("service", (q) => q("insert into storage.objects (bucket_id, name, metadata) values ('student-documents',$1,'{}')", [clean]));
  await as("service", (q) => q("delete from storage.objects where bucket_id = 'document-quarantine' and name = $1", [f.storage_path]));
  return rpc("service", "document_hub_scanner_complete", [fileId, result, "ClamAV test", result === "clean" ? "no threats" : "Eicar-Signature", result === "clean" ? clean : null]);
}
async function upload(user, type, opts = {}) {
  const intent = await rpc(user, "document_hub_create_my_upload", [type, opts.app ?? null, opts.slot ?? 1, opts.variant ?? null, opts.name ?? PDF.name, opts.mime ?? PDF.mime, opts.size ?? PDF.size, randomUUID()]);
  if (!intent.ok) return { intent };
  const put = await putObject(user, "document-quarantine", intent.value.path, opts.size ?? PDF.size, opts.mime ?? PDF.mime);
  const fin = await rpc(user, "document_hub_finalise_my_upload", [intent.value.intent_id]);
  return { intent, put, fin, fileId: fin.ok ? fin.value.file_id : null };
}
const docOf = async (student, type) => (await db.query("select * from public.student_documents where student_user_id = $1 and document_type = $2", [student, type])).rows[0];

before(async () => {
  const a = new pg.Client({ connectionString: adminUrl });
  await a.connect();
  await a.query(`drop database if exists ${dbName} with (force)`);
  await a.query(`create database ${dbName}`);
  await a.end();
  db = await connect(dbName);
  await db.query(SHIM);
  const migrations = readdirSync("supabase/migrations").filter((x) => x.endsWith(".sql")).sort();
  assert.equal(migrations.length, 22, "expected migrations 0001-0022 on the release baseline");
  for (const f of migrations) await db.query(read("supabase/migrations/" + f));
  await seed();
});

after(async () => {
  const lines = results.map((r) => `${r.ok ? "PASS" : "FAIL"} [${r.group}] ${r.name}${r.detail ? " — " + r.detail : ""}`);
  const summary = `${results.filter((r) => r.ok).length} passed, ${results.filter((r) => !r.ok).length} failed, ${results.length} checks`;
  if (process.env.DOCHUB_EVIDENCE) writeFileSync(process.env.DOCHUB_EVIDENCE, lines.join("\n") + "\n" + summary + "\n");
  console.log(summary);
  await db?.end();
  const a = new pg.Client({ connectionString: adminUrl });
  await a.connect();
  await a.query(`drop database if exists ${dbName} with (force)`);
  await a.end();
});

const expectAll = (group) => {
  const bad = results.filter((r) => r.group === group && !r.ok);
  assert.equal(bad.length, 0, bad.map((r) => `${r.name}: ${r.detail}`).join("\n"));
};

test("baseline 0001-0022 reproduces the caseload hijack (fixed by 0027)", async () => {
  const r = await as(U.C, (q) => q("update public.admin_student_meta set student_user_id = $1 where student_user_id = $2 returning 1", [U.F, U.A]));
  check("hijack", "on 0001-0022 the assigned counsellor CAN repoint their caseload row at another student", r.ok && r.value.rowCount === 1, msg(r));
  // Undo for the rest of the test (as the table owner).
  if (r.ok) await db.query("update public.admin_student_meta set student_user_id = $1 where assigned_counsellor_id = $2", [U.A, ids.cid_C]);
  await db.query(MIGRATION);
  await db.query(MIGRATION); // idempotent
  check("hijack", "0027 applies twice without error", true);
  const r2 = await as(U.C, (q) => q("update public.admin_student_meta set student_user_id = $1 where student_user_id = $2", [U.F, U.A]));
  check("hijack", "after 0027 the repoint is refused", refused(r2, /cannot be changed/), msg(r2));
  const r3 = await as(U.X, (q) => q("update public.admin_student_meta set student_user_id = $1 where student_user_id = $2", [U.F, U.A]));
  check("hijack", "even an admin cannot repoint a caseload row", refused(r3, /cannot be changed/), msg(r3));
  expectAll("hijack");
});

test("catalogue, grants and anonymous access", async () => {
  const n = (await db.query("select count(*)::int n, count(*) filter (where owner='staff')::int s from public.document_types")).rows[0];
  check("grants", "32 document types, 9 shared by staff", n.n === 32 && n.s === 9, JSON.stringify(n));
  for (const t of ["student_documents", "document_files", "shared_documents", "student_notifications", "document_events", "document_upload_intents"]) {
    const r = await as(U.A, (q) => q(`select * from public.${t}`));
    check("grants", `a signed-in user cannot read ${t} directly`, refused(r, /permission denied/), msg(r));
  }
  const ins = await as(U.A, (q) => q("insert into public.student_documents (student_user_id, document_type) values ($1,'cv')", [U.A]));
  check("grants", "a signed-in user cannot insert a document row directly", refused(ins, /permission denied/), msg(ins));
  const an = await rpc("anon", "document_hub_get_mine");
  check("grants", "anonymous callers cannot call the Hub", refused(an, /permission denied/), msg(an));
  const an2 = await as("anon", (q) => q("select * from storage.objects"));
  check("grants", "anonymous callers see no stored objects", an2.ok && an2.value.rowCount === 0, msg(an2));
  const sc = await rpc(U.A, "document_hub_scanner_heartbeat", ["fake"]);
  check("grants", "a signed-in user cannot send a scanner heartbeat", refused(sc, /permission denied/), msg(sc));
  const sc2 = await rpc(U.X, "document_hub_scanner_complete", [randomUUID(), "clean", "x", "x", "x"]);
  check("grants", "even an admin cannot report scan results", refused(sc2, /permission denied/), msg(sc2));
  const pub = (await db.query("select count(*)::int n from storage.buckets where id in ('document-quarantine','student-documents') and public")).rows[0].n;
  check("grants", "both document buckets are private", pub === 0);
  expectAll("grants");
});

test("checklist comes from the database rules", async () => {
  const r = await rpc(U.A, "document_hub_get_mine");
  const list = r.value.checklist.map((c) => `${c.stage}:${c.document_type}${c.application_id ? "@app" : ""}`);
  const has = (s) => list.includes(s);
  check("checklist", "first review: Class 10, Class 12 marksheets, Bachelor's transcripts, CV", ["first_review:class_10_marksheet", "first_review:class_12_marksheet", "first_review:bachelors_transcript", "first_review:cv"].every(has), list.join(","));
  check("checklist", "no Master's transcripts for a Bachelor's student", !list.some((s) => s.includes("masters_transcript")));
  check("checklist", "no Bachelor's degree certificate while the degree is ongoing", !list.some((s) => s.includes("bachelors_degree")));
  check("checklist", "passport only at the applications stage (not first review)", has("applications:passport") && !has("first_review:passport"));
  check("checklist", "German destination: APS certificate and motivation letter", has("applications:aps_certificate") && has("applications:motivation_letter"));
  check("checklist", "Master's intended (from the application's course): recommendation letters", has("applications:recommendation_letter"));
  check("checklist", "one university form per application in progress", has("applications:university_form@app"));
  const uf = r.value.checklist.find((c) => c.document_type === "university_form");
  check("checklist", "the university form line names the university", uf?.university_name === "Demo Technical University", uf?.university_name);
  const b = await rpc(U.B, "document_hub_get_mine");
  const bl = b.value.checklist.map((c) => c.document_type);
  check("checklist", "a student with no education recorded is not asked for marksheets", !bl.includes("class_10_marksheet"), bl.join(","));
  // Staff add and waive
  const add = await rpc(U.C, "document_hub_staff_set_requirement", [U.A, "portfolio", null, "first_review", "require", "Design programmes"]);
  const waive = await rpc(U.C, "document_hub_staff_set_requirement", [U.A, "cv", null, "first_review", "waive", null]);
  const r2 = await rpc(U.A, "document_hub_get_mine");
  const l2 = r2.value.checklist.map((c) => `${c.stage}:${c.document_type}:${c.source}`);
  check("checklist", "staff can add a requirement (portfolio moves to first review)", add.ok && l2.includes("first_review:portfolio:staff"), l2.join(","));
  check("checklist", "staff can waive a requirement (CV removed)", waive.ok && !l2.some((s) => s.includes(":cv:")));
  await rpc(U.C, "document_hub_staff_remove_requirement", [waive.value]);
  await rpc(U.C, "document_hub_staff_remove_requirement", [add.value]);
  const r3 = await rpc(U.A, "document_hub_get_mine");
  check("checklist", "removing the staff rows restores the rule-based checklist", r3.value.checklist.some((c) => c.document_type === "cv") && !r3.value.checklist.some((c) => c.document_type === "portfolio" && c.stage === "first_review"));
  const sd = await rpc(U.D, "document_hub_staff_set_requirement", [U.A, "portfolio", null, "first_review", "require", null]);
  check("checklist", "an unassigned counsellor cannot change a student's checklist", refused(sd, /not found/), msg(sd));
  const sa = await rpc(U.A, "document_hub_staff_set_requirement", [U.A, "portfolio", null, "first_review", "require", null]);
  check("checklist", "a student cannot change their own checklist through staff functions", refused(sa, /not found/), msg(sa));
  const sapp = await rpc(U.C, "document_hub_staff_set_requirement", [U.A, "university_form", ids.appB, "applications", "require", null]);
  check("checklist", "a requirement cannot point at another student's application", refused(sapp, /different student/), msg(sapp));
  expectAll("checklist");
});

test("uploads stay closed until enabled AND the scanner is alive", async () => {
  const k = () => randomUUID();
  const args = () => ["cv", null, 1, null, "CV.pdf", "application/pdf", 1000, k()];
  const r1 = await rpc(U.A, "document_hub_create_my_upload", args());
  check("gate", "closed by default (uploads_enabled = false)", refused(r1, /not open/), msg(r1));
  const en = await rpc(U.C, "document_hub_admin_set_uploads", [true]);
  check("gate", "a counsellor cannot enable uploads", refused(en, /Only an admin/), msg(en));
  const en2 = await rpc(U.X, "document_hub_admin_set_uploads", [true]);
  check("gate", "an admin can enable uploads", en2.ok && en2.value.uploads_open === false, JSON.stringify(en2.value));
  const r2 = await rpc(U.A, "document_hub_create_my_upload", args());
  check("gate", "enabled but no scanner heartbeat: still closed", refused(r2, /not open/), msg(r2));
  await db.query("update public.document_hub_settings set scanner_heartbeat_at = now() - interval '11 minutes'");
  const r3 = await rpc(U.A, "document_hub_create_my_upload", args());
  check("gate", "stale heartbeat (11 min): closed", refused(r3, /not open/), msg(r3));
  const hb = await rpc("service", "document_hub_scanner_heartbeat", ["ClamAV test"]);
  const r4 = await rpc(U.A, "document_hub_create_my_upload", args());
  check("gate", "fresh heartbeat: open", hb.ok && r4.ok, msg(r4));
  const snap = await rpc(U.A, "document_hub_get_mine");
  check("gate", "the student page reports uploads_open", snap.value.uploads_open === true);
  expectAll("gate");
});

test("upload validation is enforced in the database", async () => {
  const try_ = (type, name, mime, size, opts = {}) =>
    rpc(opts.user ?? U.A, "document_hub_create_my_upload", [type, opts.app ?? null, opts.slot ?? 1, opts.variant ?? null, name, mime, size, randomUUID()]);
  const cases = [
    ["extension must match the type", () => try_("cv", "cv.exe", "application/pdf", 100), /extension/],
    ["renamed file: .pdf declared as PNG", () => try_("cv", "cv.pdf", "image/png", 100), /extension/],
    ["SVG refused", () => try_("cv", "cv.svg", "image/svg+xml", 100), /not accepted/],
    ["HTML refused", () => try_("cv", "cv.html", "text/html", 100), /not accepted/],
    ["oversized (25 MB + 1) refused", () => try_("cv", "cv.pdf", "application/pdf", 26214401), /larger than/],
    ["empty file refused", () => try_("cv", "cv.pdf", "application/pdf", 0), /empty/],
    ["a document not on the checklist is refused", () => try_("masters_transcript", "t.pdf", "application/pdf", 100), /not on your checklist/],
    ["a staff-only type is refused for students", () => try_("university_offer", "o.pdf", "application/pdf", 100), /cannot be uploaded/],
    ["english test requires choosing IELTS/TOEFL/PTE…", () => try_("english_test", "e.pdf", "application/pdf", 100), /Choose which/],
    ["unknown english test variant refused", () => try_("english_test", "e.pdf", "application/pdf", 100, { variant: "Made up" }), /Choose which/],
    ["slot beyond the allowed number refused", () => try_("recommendation_letter", "r.pdf", "application/pdf", 100, { slot: 4 }), /slot/],
    ["another student's application refused", () => try_("university_form", "f.pdf", "application/pdf", 100, { app: ids.appB }), /not on your checklist/],
  ];
  for (const [name, p, re] of cases) {
    const r = await p(); // sequential: one transaction at a time on this connection
    check("validation", name, refused(r, re), msg(r));
  }
  const ok = await try_("english_test", "IELTS.PDF", "application/pdf", 100, { variant: "IELTS" });
  check("validation", "valid upload with variant accepted (upper-case extension)", ok.ok, msg(ok));
  const key = randomUUID();
  const a1 = await rpc(U.A, "document_hub_create_my_upload", ["portfolio", null, 1, null, "p.pdf", "application/pdf", 100, key]);
  const a2 = await rpc(U.A, "document_hub_create_my_upload", ["portfolio", null, 1, null, "p.pdf", "application/pdf", 100, key]);
  check("validation", "retrying the same request returns the same reservation (no duplicate)", a1.ok && a2.ok && a1.value.intent_id === a2.value.intent_id);
  check("validation", "storage path contains no name or personal data", a1.ok && /^[0-9a-f-]{36}\/[0-9a-f-]{36}$/.test(a1.value.path), a1.value?.path);
  expectAll("validation");
});

test("storage isolation for uploads", async () => {
  const intent = await rpc(U.A, "document_hub_create_my_upload", ["class_10_marksheet", null, 1, null, PDF.name, PDF.mime, PDF.size, randomUUID()]);
  ids.intentA = intent.value;
  const other = await putObject(U.A, "document-quarantine", `${randomUUID()}/${randomUUID()}`);
  check("storage", "a student cannot upload to a path they did not reserve", refused(other, /row-level security/), msg(other));
  const byB = await putObject(U.B, "document-quarantine", intent.value.path);
  check("storage", "another student cannot upload into A's reserved path", refused(byB, /row-level security/), msg(byB));
  const byAnon = await putObject("anon", "document-quarantine", intent.value.path);
  check("storage", "anonymous upload refused", refused(byAnon, /row-level security|permission/), msg(byAnon));
  const clean = await putObject(U.A, "student-documents", `${U.A}/${randomUUID()}`);
  check("storage", "nobody can upload straight into the clean bucket", refused(clean, /row-level security/), msg(clean));
  const own = await putObject(U.A, "document-quarantine", intent.value.path);
  check("storage", "the student can upload into their own reserved path", own.ok, msg(own));
  const dup = await putObject(U.A, "document-quarantine", intent.value.path);
  check("storage", "the same path cannot be written twice (no overwrite)", refused(dup), msg(dup));
  const upd = await as(U.A, (q) => q("update storage.objects set metadata = '{}' where name = $1", [intent.value.path]));
  check("storage", "a student cannot modify a stored object", upd.ok ? upd.value.rowCount === 0 : true, msg(upd));
  const del = await as(U.A, (q) => q("delete from storage.objects where name = $1", [intent.value.path]));
  check("storage", "a student cannot delete a stored object", del.ok ? del.value.rowCount === 0 : true, msg(del));
  const sel = await as(U.A, (q) => q("select 1 from storage.objects where bucket_id = 'document-quarantine'"));
  check("storage", "quarantined files are not readable, even by their uploader", sel.ok && sel.value.rowCount === 0);
  expectAll("storage");
});

test("finalise, scan gate and access isolation", async () => {
  const bad = await rpc(U.A, "document_hub_create_my_upload", ["cv", null, 1, null, "cv.pdf", "application/pdf", 5000, randomUUID()]);
  await putObject(U.A, "document-quarantine", bad.value.path, 9999);
  const mism = await rpc(U.A, "document_hub_finalise_my_upload", [bad.value.intent_id]);
  check("access", "finalise refuses a stored file whose size differs from the request", refused(mism, /does not match/), msg(mism));
  const missing = await rpc(U.A, "document_hub_create_my_upload", ["cv", null, 1, null, "cv.pdf", "application/pdf", 5000, randomUUID()]);
  const fm = await rpc(U.A, "document_hub_finalise_my_upload", [missing.value.intent_id]);
  check("access", "finalise refuses when no file arrived", refused(fm, /not arrived/), msg(fm));
  const notMine = await rpc(U.B, "document_hub_finalise_my_upload", [ids.intentA.intent_id]);
  check("access", "another student cannot finalise A's upload", refused(notMine, /not found/), msg(notMine));

  const f1 = await rpc(U.A, "document_hub_finalise_my_upload", [ids.intentA.intent_id]);
  const f1b = await rpc(U.A, "document_hub_finalise_my_upload", [ids.intentA.intent_id]);
  check("access", "finalise records the file, pending scan", f1.ok && f1.value.scan_status === "pending", msg(f1));
  check("access", "finalise retry is idempotent (same file, one version)", f1b.ok && f1b.value.file_id === f1.value.file_id);
  ids.file1 = f1.value.file_id;
  const d = await docOf(U.A, "class_10_marksheet");
  check("access", "document is Submitted with the new file current", d.status === "submitted" && d.current_file_id === ids.file1);
  const early = await rpc(U.A, "document_hub_open_file", [ids.file1]);
  check("access", "an unscanned file cannot be opened", refused(early, /not found/), msg(early));
  const reviewEarly = await rpc(U.C, "document_hub_staff_review", [d.id, ids.file1, "under_review", null]);
  check("access", "an unscanned file cannot be reviewed", refused(reviewEarly, /security check/), msg(reviewEarly));
  const sc = await scan(ids.file1);
  check("access", "scanner marks the file clean and moves it to the private bucket", sc.ok, msg(sc));
  const path = `${U.A}/${ids.file1}`;
  const who = { "the student (owner)": [U.A, true], "the assigned counsellor": [U.C, true], "an admin": [U.X, true],
    "another student": [U.B, false], "an unassigned counsellor": [U.D, false], "an inactive counsellor": [U.E, false], "finance": [U.F, false] };
  for (const [name, [user, allowed]] of Object.entries(who)) {
    const r = await rpc(user, "document_hub_open_file", [ids.file1]);
    check("access", `${name} ${allowed ? "can" : "cannot"} open the file (RPC)`, allowed ? r.ok && r.value.path === path : refused(r, /not found/), msg(r));
    const s = await as(user, (q) => q("select 1 from storage.objects where bucket_id = 'student-documents' and name = $1", [path]));
    check("access", `${name} ${allowed ? "can" : "cannot"} sign a link for it (storage SELECT policy)`, s.ok && s.value.rowCount === (allowed ? 1 : 0));
  }
  const anon = await rpc("anon", "document_hub_open_file", [ids.file1]);
  check("access", "anonymous cannot open the file", refused(anon, /permission denied/), msg(anon));
  const fake = await rpc(U.A, "document_hub_open_file", [randomUUID()]);
  check("access", "unknown and forbidden files give the same answer", refused(fake, /^Document not found\.$/), msg(fake));
  const sg = await rpc(U.D, "document_hub_staff_get", [U.A]);
  check("access", "an unassigned counsellor cannot load A's Hub", refused(sg, /not found/), msg(sg));
  const se = await rpc(U.E, "document_hub_staff_get", [U.B]);
  check("access", "an inactive counsellor cannot load their own caseload's Hub", refused(se, /not found/), msg(se));
  const sa = await rpc(U.A, "document_hub_staff_get", [U.B]);
  check("access", "a student cannot load another student's Hub by passing their id", refused(sa, /not found/), msg(sa));
  const sf = await rpc(U.F, "document_hub_staff_get", [U.A]);
  check("access", "finance cannot load a student's Hub", refused(sf, /not found/), msg(sf));
  const sc2 = await rpc(U.C, "document_hub_staff_get", [U.A]);
  check("access", "the assigned counsellor can load A's Hub", sc2.ok && sc2.value.documents.length >= 1, msg(sc2));
  // Discovery-session assignment grants nothing: D is not on A's caseload whatever sessions exist.
  await db.query("update public.counsellors set is_active = false where id = $1", [ids.cid_C]);
  const deact = await rpc(U.C, "document_hub_open_file", [ids.file1]);
  check("access", "a counsellor loses access as soon as they are deactivated", refused(deact, /not found/), msg(deact));
  await db.query("update public.counsellors set is_active = true where id = $1", [ids.cid_C]);
  expectAll("access");
});

test("review state machine and replacement with version history", async () => {
  const d = await docOf(U.A, "class_10_marksheet");
  const s1 = await rpc(U.A, "document_hub_staff_review", [d.id, ids.file1, "accepted_for_counselling", null]);
  check("review", "a student cannot review their own document", refused(s1, /not found/), msg(s1));
  const s2 = await rpc(U.D, "document_hub_staff_review", [d.id, ids.file1, "under_review", null]);
  check("review", "an unassigned counsellor cannot review", refused(s2, /not found/), msg(s2));
  const r1 = await rpc(U.C, "document_hub_staff_review", [d.id, ids.file1, "under_review", null]);
  check("review", "submitted → under review", r1.ok, msg(r1));
  const r2 = await rpc(U.C, "document_hub_staff_review", [d.id, ids.file1, "under_review", null]);
  check("review", "under review → under review refused", refused(r2, /not allowed/), msg(r2));
  const r3 = await rpc(U.C, "document_hub_staff_review", [d.id, ids.file1, "submitted", null]);
  check("review", "staff cannot set Submitted", refused(r3, /not allowed/), msg(r3));
  const r4 = await rpc(U.C, "document_hub_staff_review", [d.id, ids.file1, "replacement_required", "blurry"]);
  check("review", "replacement request needs a real reason (≥10 chars)", refused(r4, /Explain/), msg(r4));
  const r5 = await rpc(U.C, "document_hub_staff_review", [d.id, randomUUID(), "replacement_required", "The scan is cut off at the bottom."]);
  check("review", "a stale file id is refused (40001)", refused(r5, /newer file/) && r5.error.code === "40001", msg(r5));
  const r6 = await rpc(U.C, "document_hub_staff_review", [d.id, ids.file1, "replacement_required", "The scan is cut off at the bottom."]);
  check("review", "under review → replacement required, with reason", r6.ok, msg(r6));
  const r7 = await rpc(U.C, "document_hub_staff_review", [d.id, ids.file1, "accepted_for_counselling", null]);
  check("review", "replacement required → accepted refused (needs a new upload)", refused(r7, /not allowed/), msg(r7));
  const snap = await rpc(U.A, "document_hub_get_mine");
  const doc = snap.value.documents.find((x) => x.id === d.id);
  check("review", "the student sees the feedback on the card", doc.status === "replacement_required" && doc.correction_message === "The scan is cut off at the bottom.");
  const n = snap.value.notifications.filter((x) => x.kind === "replacement_requested");
  check("review", "the student is notified once, with a Hub link (no storage URL)", n.length === 1 && /^\/studio\/documents\?doc=/.test(n[0].link), JSON.stringify(n));

  // v2: rejected by the scanner → previous version and feedback restored
  const v2 = await upload(U.A, "class_10_marksheet");
  const mid = await docOf(U.A, "class_10_marksheet");
  check("review", "new upload → Submitted, v2 current", v2.fin.ok && mid.status === "submitted" && mid.current_file_id === v2.fileId, msg(v2.fin));
  const v1 = (await db.query("select outcome from public.document_files where id = $1", [ids.file1])).rows[0];
  check("review", "v1 kept as 'replacement requested' (not deleted)", v1.outcome === "replacement_requested");
  const again = await rpc(U.A, "document_hub_create_my_upload", ["class_10_marksheet", null, 1, null, PDF.name, PDF.mime, PDF.size, randomUUID()]);
  check("review", "no second upload while one is still being scanned", refused(again, /still being checked/), msg(again));
  await scan(v2.fileId, "rejected");
  const back = await docOf(U.A, "class_10_marksheet");
  check("review", "scanner rejection restores v1 and the replacement request", back.current_file_id === ids.file1 && back.status === "replacement_required" && back.correction_message === "The scan is cut off at the bottom.");
  const rejObj = (await db.query("select count(*)::int n from storage.objects where name like $1", [`%${v2.fileId}%`])).rows[0].n;
  check("review", "the rejected file is not stored anywhere readable", rejObj === 0);
  const openRej = await rpc(U.A, "document_hub_open_file", [v2.fileId]);
  check("review", "a rejected file can never be opened", refused(openRej, /not found/));
  const snap2 = await rpc(U.A, "document_hub_get_mine");
  check("review", "the student is told the upload was not accepted", snap2.value.notifications.some((x) => x.kind === "upload_rejected"));
  check("review", "rejected versions are hidden from the student's history", !snap2.value.documents.find((x) => x.id === d.id).files.some((f) => f.id === v2.fileId));
  // v3: clean → accept
  const v3 = await upload(U.A, "class_10_marksheet");
  await scan(v3.fileId);
  const r8 = await rpc(U.C, "document_hub_staff_review", [d.id, v3.fileId, "accepted_for_counselling", null]);
  check("review", "submitted → accepted for counselling", r8.ok, msg(r8));
  const staff = await rpc(U.C, "document_hub_staff_get", [U.A]);
  const sd = staff.value.documents.find((x) => x.id === d.id);
  check("review", "staff see all three versions with outcomes", sd.files.map((f) => `${f.version}:${f.outcome}`).join(",") === "3:current,2:rejected,1:replacement_requested", sd.files.map((f) => `${f.version}:${f.outcome}`).join(","));
  check("review", "staff see the review history (3 decisions)", sd.reviews.length === 3);
  const v1open = await rpc(U.A, "document_hub_open_file", [ids.file1]);
  check("review", "the student can still open their earlier clean version", v1open.ok);
  const locked = await rpc(U.A, "document_hub_create_my_upload", ["class_10_marksheet", null, 1, null, PDF.name, PDF.mime, PDF.size, randomUUID()]);
  check("review", "an accepted document cannot be replaced by the student", refused(locked, /accepted/), msg(locked));
  const r9 = await rpc(U.C, "document_hub_staff_review", [d.id, v3.fileId, "replacement_required", "Please upload the certified copy instead."]);
  check("review", "accepted → replacement required (counsellor reopens)", r9.ok, msg(r9));
  const rev = await as(U.C, (q) => q("update public.document_reviews set message = 'x'"));
  check("review", "review history cannot be edited", refused(rev));
  const revOwner = await db.query("update public.document_reviews set message = 'x'").then(() => "updated", (e) => e.message);
  check("review", "review history cannot be edited even by the table owner", /cannot be changed/.test(revOwner), revOwner);
  expectAll("review");
});

test("expired uploads", async () => {
  const i = await rpc(U.A, "document_hub_create_my_upload", ["cv", null, 1, null, "cv.pdf", "application/pdf", 100, randomUUID()]);
  await db.query("update public.document_upload_intents set expires_at = now() - interval '1 second' where id = $1", [i.value.intent_id]);
  const put = await putObject(U.A, "document-quarantine", i.value.path, 100);
  check("expiry", "an expired reservation cannot receive a file", refused(put, /row-level security/), msg(put));
  await db.query("insert into storage.objects (bucket_id, name, metadata) values ('document-quarantine',$1,'{\"size\":100,\"mimetype\":\"application/pdf\"}')", [i.value.path]);
  const fin = await rpc(U.A, "document_hub_finalise_my_upload", [i.value.intent_id]);
  check("expiry", "an expired reservation cannot be finalised", refused(fin, /expired/), msg(fin));
  const cv = await docOf(U.A, "cv");
  check("expiry", "no document was created from the failed upload", !cv || !cv.current_file_id);
  expectAll("expiry");
});

test("shared by Nextwise: drafts, deliberate publish, notification, isolation, withdrawal", async () => {
  const appBefore = (await db.query("select stage, decision_status, offer_type from public.applications where id = $1", [ids.appA])).rows[0];
  const base = (k, over = {}) => [U.A, over.type ?? "conditional_offer", over.title ?? "Conditional offer — MSc Data Science", over.issuer_type ?? "university",
    over.issuer ?? "Demo Technical University", over.uni ?? null, over.app === undefined ? ids.appA : over.app, "MSc Data Science", over.offer === undefined ? "conditional" : over.offer, null,
    over.name ?? "offer.pdf", "application/pdf", 8000, k];
  const noUni = await rpc(U.C, "document_hub_staff_create_share", base(randomUUID(), { app: null }));
  check("shared", "an admission document needs a university", refused(noUni, /Choose the university/), msg(noUni));
  const wrongApp = await rpc(U.C, "document_hub_staff_create_share", base(randomUUID(), { app: ids.appB }));
  check("shared", "cannot attach another student's application", refused(wrongApp, /different student/), msg(wrongApp));
  const wrongUni = await rpc(U.C, "document_hub_staff_create_share", base(randomUUID(), { uni: ids.uni2 }));
  check("shared", "university must match the application", refused(wrongUni, /does not match/), msg(wrongUni));
  const wrongOffer = await rpc(U.C, "document_hub_staff_create_share", base(randomUUID(), { offer: "unconditional" }));
  check("shared", "offer type must match the document type", refused(wrongOffer, /offer type/), msg(wrongOffer));
  const studentShare = await rpc(U.A, "document_hub_staff_create_share", base(randomUUID()));
  check("shared", "a student cannot share documents", refused(studentShare, /not found/), msg(studentShare));
  const dShare = await rpc(U.D, "document_hub_staff_create_share", base(randomUUID()));
  check("shared", "an unassigned counsellor cannot share with A", refused(dShare, /not found/), msg(dShare));
  const sType = await rpc(U.C, "document_hub_staff_create_share", base(randomUUID(), { type: "cv", offer: null }));
  check("shared", "staff cannot share a student-owned type", refused(sType, /Nextwise shares/), msg(sType));

  const key = randomUUID();
  const c1 = await rpc(U.C, "document_hub_staff_create_share", base(key));
  const c2 = await rpc(U.C, "document_hub_staff_create_share", base(key));
  check("shared", "draft created", c1.ok, msg(c1));
  check("shared", "retrying the same share returns the same draft (no duplicate)", c2.ok && c2.value.shared_document_id === c1.value.shared_document_id && c2.value.replayed === true);
  const sid = c1.value.shared_document_id;
  const row = (await db.query("select * from public.shared_documents where id = $1", [sid])).rows[0];
  check("shared", "issuer, university, programme, application, uploader and date are recorded separately",
    row.issuer_type === "university" && row.issuer_name === "Demo Technical University" && row.university_name === "Demo Technical University" &&
    row.programme === "MSc Data Science" && row.application_id === ids.appA && row.created_by === U.C && row.created_at && row.visibility === "draft");
  await putObject(U.C, "document-quarantine", c1.value.path, 8000);
  const fin = await rpc(U.C, "document_hub_staff_finalise_share_upload", [c1.value.intent_id]);
  check("shared", "staff upload finalised", fin.ok, msg(fin));
  const draftVisible = (await rpc(U.A, "document_hub_get_mine")).value.shared.some((s) => s.id === sid);
  check("shared", "a draft is invisible to the student", !draftVisible);
  const early = await rpc(U.C, "document_hub_staff_publish", [sid, U.A]);
  check("shared", "cannot publish before the file passes the scan", refused(early, /security check/), msg(early));
  await scan(fin.value.file_id);
  const draftOpen = await rpc(U.A, "document_hub_open_file", [fin.value.file_id]);
  check("shared", "the student cannot open a draft's file even when clean", refused(draftOpen, /not found/), msg(draftOpen));
  const wrong = await rpc(U.C, "document_hub_staff_publish", [sid, U.B]);
  check("shared", "publishing requires confirming the correct student", refused(wrong, /Confirm the student/), msg(wrong));
  const pubD = await rpc(U.D, "document_hub_staff_publish", [sid, U.A]);
  check("shared", "an unassigned counsellor cannot publish", refused(pubD, /not found/), msg(pubD));
  const p1 = await rpc(U.C, "document_hub_staff_publish", [sid, U.A]);
  const p2 = await rpc(U.C, "document_hub_staff_publish", [sid, U.A]);
  check("shared", "published", p1.ok && p1.value.replayed === false, msg(p1));
  check("shared", "publishing twice is a no-op", p2.ok && p2.value.replayed === true);
  const snapA = await rpc(U.A, "document_hub_get_mine");
  const s = snapA.value.shared.find((x) => x.id === sid);
  check("shared", "the student sees it with issuer, university, programme, offer type and date",
    s && s.issuer_name === "Demo Technical University" && s.university_name === "Demo Technical University" && s.programme === "MSc Data Science" && s.offer_type === "conditional" && s.published_at);
  const notes = snapA.value.notifications.filter((n) => n.kind === "admission_document");
  check("shared", "exactly one notification with the approved admission text",
    notes.length === 1 && notes[0].title === "A new document is available" && notes[0].body === "An admission document is now available in your Document Hub." && notes[0].link === "/studio/documents?tab=shared",
    JSON.stringify(notes));
  const openA = await rpc(U.A, "document_hub_open_file", [fin.value.file_id]);
  check("shared", "the student can open the published letter", openA.ok, msg(openA));
  const openB = await rpc(U.B, "document_hub_open_file", [fin.value.file_id]);
  check("shared", "another student cannot open it", refused(openB, /not found/), msg(openB));
  const bShared = (await rpc(U.B, "document_hub_get_mine")).value.shared.length;
  check("shared", "another student's Hub does not list it", bShared === 0);
  const appAfter = (await db.query("select stage, decision_status, offer_type from public.applications where id = $1", [ids.appA])).rows[0];
  check("shared", "publishing an offer letter does not change the application's stage or decision", JSON.stringify(appBefore) === JSON.stringify(appAfter), JSON.stringify(appAfter));
  // Report (non-admission) uses the general text
  const rk = randomUUID();
  const rep = await rpc(U.C, "document_hub_staff_create_share", [U.A, "nextwise_pathway_report", "Your pathway report", "nextwise", "Nextwise", null, null, null, null, null, "report.pdf", "application/pdf", 3000, rk]);
  await putObject(U.C, "document-quarantine", rep.value.path, 3000);
  const rf = await rpc(U.C, "document_hub_staff_finalise_share_upload", [rep.value.intent_id]);
  await scan(rf.value.file_id);
  await rpc(U.C, "document_hub_staff_publish", [rep.value.shared_document_id, U.A]);
  const gen = (await rpc(U.A, "document_hub_get_mine")).value.notifications.find((n) => n.kind === "document_shared");
  check("shared", "a report uses the general notification text", gen?.body === "Your Nextwise team has shared an update in your Document Hub.", gen?.body);
  // Notifications read/unread
  const rB = await rpc(U.B, "document_hub_mark_notifications_read", [null]);
  const stillUnread = (await rpc(U.A, "document_hub_get_mine")).value.notifications.filter((n) => !n.read).length;
  check("shared", "another student cannot mark A's notifications read", rB.ok && stillUnread >= 2);
  const rA = await rpc(U.A, "document_hub_mark_notifications_read", [null]);
  const unread = (await rpc(U.A, "document_hub_get_mine")).value.notifications.filter((n) => !n.read).length;
  check("shared", "the student can mark their notifications read", rA.ok && unread === 0);
  // Withdrawal
  const wC = await rpc(U.C, "document_hub_staff_withdraw", [sid, "Uploaded the wrong version of the letter."]);
  check("shared", "a counsellor cannot withdraw (admin only)", refused(wC, /Only an admin/), msg(wC));
  const wX = await rpc(U.X, "document_hub_staff_withdraw", [sid, "Uploaded the wrong version of the letter."]);
  check("shared", "an admin can withdraw with a reason", wX.ok, msg(wX));
  const after = await rpc(U.A, "document_hub_open_file", [fin.value.file_id]);
  check("shared", "a withdrawn document can no longer be opened by the student", refused(after, /not found/), msg(after));
  const repub = await rpc(U.X, "document_hub_staff_publish", [sid, U.A]);
  check("shared", "a withdrawn document cannot be re-published", refused(repub, /withdrawn/), msg(repub));
  expectAll("shared");
});

test("audit trail", async () => {
  const ev = (await db.query("select event, detail::text d from public.document_events where student_user_id = $1", [U.A])).rows;
  const kinds = new Set(ev.map((e) => e.event));
  for (const k of ["upload_started", "uploaded", "scan_clean", "scan_rejected", "reviewed", "share_drafted", "share_uploaded", "published", "withdrawn", "file_opened", "requirement_set"])
    check("audit", `event recorded: ${k}`, kinds.has(k));
  check("audit", "no file names in the audit trail", !ev.some((e) => /offer\.pdf|Marksheet\.pdf|report\.pdf/.test(e.d)));
  const staffOpen = (await db.query("select count(*)::int n from public.document_events where event = 'file_opened' and actor_role in ('counsellor','admin')")).rows[0].n;
  check("audit", "staff access to files is recorded", staffOpen > 0);
  const del = await db.query("delete from public.document_events").then(() => "deleted", (e) => e.message);
  check("audit", "events cannot be deleted, even by the table owner", /cannot be changed/.test(del), del);
  expectAll("audit");
});

test("rollback refuses while documents exist; works on an empty install", async () => {
  const r = await db.query(ROLLBACK).then(() => "ran", (e) => e.message);
  await db.query("rollback").catch(() => {});
  check("rollback", "rollback refuses while stored files exist", /Rollback refused/.test(r), r);
  const still = (await db.query("select to_regclass('public.student_documents') t")).rows[0].t;
  check("rollback", "nothing was removed by the refused rollback", still !== null);
  // Fresh install with no data: rollback removes 0027 objects but keeps the guard.
  const name = dbName + "_rb";
  const a = new pg.Client({ connectionString: adminUrl });
  await a.connect();
  await a.query(`drop database if exists ${name} with (force)`);
  await a.query(`create database ${name}`);
  await a.end();
  const c = await connect(name);
  await c.query(SHIM);
  for (const f of readdirSync("supabase/migrations").filter((x) => x.endsWith(".sql")).sort()) await c.query(read("supabase/migrations/" + f));
  await c.query(MIGRATION);
  await c.query(ROLLBACK);
  const left = (await c.query("select count(*)::int n from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname='public' and p.proname like 'document\\_hub\\_%'")).rows[0].n;
  const tables = (await c.query("select count(*)::int n from pg_tables where schemaname='public' and tablename in ('student_documents','document_files','shared_documents')")).rows[0].n;
  const guard = (await c.query("select count(*)::int n from pg_trigger where tgname='admin_student_meta_guard_cc25'")).rows[0].n;
  check("rollback", "empty install: rollback removes all 0027 tables and functions", left === 0 && tables === 0, `${left} functions, ${tables} tables`);
  check("rollback", "rollback keeps the caseload guard", guard === 1);
  await c.query(MIGRATION);
  check("rollback", "0027 re-applies after rollback", true);
  await c.end();
  const a2 = new pg.Client({ connectionString: adminUrl });
  await a2.connect();
  await a2.query(`drop database if exists ${name} with (force)`);
  await a2.end();
  expectAll("rollback");
});
