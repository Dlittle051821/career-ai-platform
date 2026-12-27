// Document Hub V1.0 — verification against the REAL Supabase endpoints of a QA project (PostgREST RPC + Storage
// API), using the six synthetic accounts from activation/03_qa_synthetic_accounts.sql. Requires: migration 0027
// applied, uploads enabled, and the scanner worker running against the same project.
//
//   QA_SUPABASE_URL=https://ynwzijulzksmrcwdhudv.supabase.co  QA_SUPABASE_ANON_KEY=<publishable key>
//   QA_PASSWORD=<shared password of the six qa-dh-*@nextwise.test accounts>   (or QA_TOKEN_A … QA_TOKEN_F for rehearsal)
//   node scripts/document-hub/qa/verify-real-endpoints.mjs  [--out results.json]
//
// Refuses to run against the production project. Uses synthetic files only. Leaves QA records behind on purpose
// (they are the evidence); nothing is deleted.
import { createClient } from "@supabase/supabase-js";
import { writeFileSync } from "node:fs";
import { randomUUID } from "node:crypto";

const URL_ = process.env.QA_SUPABASE_URL;
const KEY = process.env.QA_SUPABASE_ANON_KEY;
const PROD_REF = "bwlkxunujngksibfzzfv";
if (!URL_ || !KEY) throw new Error("Set QA_SUPABASE_URL and QA_SUPABASE_ANON_KEY.");
if (URL_.includes(PROD_REF)) throw new Error("Refusing to run against the production project.");
const OUT = process.argv.includes("--out") ? process.argv[process.argv.indexOf("--out") + 1] : null;
const SCAN_WAIT_MS = Number(process.env.QA_SCAN_WAIT_MS ?? 240000);
// The single-slot document type the upload checks use. A file left "pending" by an earlier run without a scanner blocks
// its slot (correctly: "still being checked"), so a re-run can pick another empty single-slot type from the checklist.
const DOC = process.env.QA_DOC_TYPE ?? "bachelors_transcript";

const ACCOUNTS = { A: "qa-dh-student-a@nextwise.test", B: "qa-dh-student-b@nextwise.test", C: "qa-dh-counsellor-c@nextwise.test", D: "qa-dh-counsellor-d@nextwise.test", X: "qa-dh-admin-x@nextwise.test", F: "qa-dh-finance-f@nextwise.test" };
const results = [];
function check(id, name, expected, ok, actual) {
  results.push({ id, name, expected, actual: typeof actual === "string" ? actual : JSON.stringify(actual ?? null).slice(0, 240), pass: !!ok });
  console.log(`${ok ? "PASS" : "FAIL"} ${id} ${name}${ok ? "" : ` — got: ${typeof actual === "string" ? actual : JSON.stringify(actual)}`}`);
}
async function client(k) {
  const token = process.env[`QA_TOKEN_${k}`];
  if (token) return createClient(URL_, KEY, { auth: { persistSession: false }, global: { headers: { Authorization: `Bearer ${token}` } } });
  const c = createClient(URL_, KEY, { auth: { persistSession: false, autoRefreshToken: false } });
  const { error } = await c.auth.signInWithPassword({ email: ACCOUNTS[k], password: process.env.QA_PASSWORD ?? "" });
  if (error) throw new Error(`sign-in failed for ${ACCOUNTS[k]}: ${error.message}`);
  return c;
}
const enc = (s) => new TextEncoder().encode(s);
const pdf = (label) => enc(`%PDF-1.4\n% SYNTHETIC QA FILE ${label} ${randomUUID()}\n1 0 obj<</Type/Catalog>>endobj\ntrailer<<>>\n%%EOF\n`);
const errText = (e) => (e ? `${e.code ?? e.statusCode ?? ""} ${e.message ?? e.error ?? ""}`.trim() : "accepted");
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const S = Object.fromEntries(await Promise.all(Object.keys(ACCOUNTS).map(async (k) => [k, await client(k)])));
const anon = createClient(URL_, KEY, { auth: { persistSession: false } });
const rpc = (c, fn, args = {}) => c.rpc(fn, args);
async function reserveAndUpload(c, type, bytes, { application = null, mime = "application/pdf", name = "qa.pdf" } = {}) {
  const r = await rpc(c, "document_hub_create_my_upload", { p_document_type: type, p_application_id: application, p_slot: 1, p_variant: null, p_file_name: name, p_mime: mime, p_size: bytes.length, p_request_key: randomUUID() });
  if (r.error) return { error: r.error };
  const up = await c.storage.from(r.data.bucket).upload(r.data.path, bytes, { contentType: mime, upsert: false });
  if (up.error) return { error: up.error, intent: r.data };
  const fin = await rpc(c, "document_hub_finalise_my_upload", { p_intent_id: r.data.intent_id });
  return { intent: r.data, fileId: fin.data?.file_id, error: fin.error };
}
async function waitScan(c, predicate, label) {
  const until = Date.now() + SCAN_WAIT_MS;
  while (Date.now() < until) {
    const { data } = await c.rpc(c === S.A ? "document_hub_get_mine" : "document_hub_staff_get", c === S.A ? {} : { p_student: studentA });
    const hit = predicate(data);
    if (hit) return hit;
    await sleep(5000);
  }
  throw new Error(`scanner did not process ${label} within ${SCAN_WAIT_MS / 1000} s — is the QA scanner running?`);
}

// 0. Preconditions
const me = await S.A.auth.getUser();
const studentA = me.data.user?.id ?? JSON.parse(Buffer.from((process.env.QA_TOKEN_A ?? "..").split(".")[1], "base64url").toString()).sub;
const hubA = await rpc(S.A, "document_hub_get_mine");
check("P1", "student A can load their Hub", "snapshot", !hubA.error && Array.isArray(hubA.data?.checklist), errText(hubA.error));
check("P2", "uploads are open (admin switch on + live scanner heartbeat)", "uploads_open = true", hubA.data?.uploads_open === true, String(hubA.data?.uploads_open));
check("P3", "checklist comes from the profile (Bachelor's transcripts, APS for Germany)", "both present", hubA.data?.checklist?.some((i) => i.document_type === "bachelors_transcript") && hubA.data?.checklist?.some((i) => i.document_type === "aps_certificate"), (hubA.data?.checklist ?? []).map((i) => i.document_type).join(","));

// 1. Anonymous and impersonation
const an = await rpc(anon, "document_hub_get_mine");
check("N01", "anonymous cannot call the Hub API", "permission denied", !!an.error, errText(an.error));
const anList = await anon.storage.from("student-documents").list("", { limit: 5 });
check("N02", "anonymous cannot list stored documents", "error or empty", !!anList.error || (anList.data ?? []).length === 0, errText(anList.error) + ` ${anList.data?.length ?? ""}`);
const imp1 = await rpc(S.A, "document_hub_admin_set_uploads", { p_enabled: false });
check("N03", "student cannot use the admin uploads switch", "refused", !!imp1.error, errText(imp1.error));
const imp2 = await rpc(S.A, "document_hub_scanner_heartbeat", { p_engine: "fake" });
check("N04", "student cannot impersonate the scanner", "refused", !!imp2.error, errText(imp2.error));
const imp3 = await rpc(S.F, "document_hub_staff_get", { p_student: studentA });
check("N05", "finance-only staff cannot load a student's documents", "Document not found / refused", !!imp3.error, errText(imp3.error));

// 2. Upload into quarantine; storage isolation
const forged = await S.A.storage.from("document-quarantine").upload(`${randomUUID()}/${randomUUID()}`, pdf("forged"), { contentType: "application/pdf" });
check("N06", "student cannot upload to an unreserved quarantine path", "storage RLS refusal", !!forged.error, errText(forged.error));
const direct = await S.A.storage.from("student-documents").upload(`${studentA}/${randomUUID()}`, pdf("direct"), { contentType: "application/pdf" });
check("N07", "nobody can upload straight into the clean bucket", "storage RLS refusal", !!direct.error, errText(direct.error));
const resv = await rpc(S.A, "document_hub_create_my_upload", { p_document_type: DOC, p_application_id: null, p_slot: 1, p_variant: null, p_file_name: "transcript.pdf", p_mime: "application/pdf", p_size: pdf("x").length, p_request_key: randomUUID() });
const bytesT = pdf("transcript");
const resv2 = resv.error ? resv : await rpc(S.A, "document_hub_create_my_upload", { p_document_type: DOC, p_application_id: null, p_slot: 1, p_variant: null, p_file_name: "transcript.pdf", p_mime: "application/pdf", p_size: bytesT.length, p_request_key: randomUUID() });
const byB = resv2.error ? { error: resv2.error } : await S.B.storage.from("document-quarantine").upload(resv2.data.path, bytesT, { contentType: "application/pdf" });
check("N08", "another student cannot upload into A's reserved path", "storage RLS refusal", !resv2.error && !!byB.error, resv2.error ? `reservation failed first: ${errText(resv2.error)}` : errText(byB.error));
if (resv2.error) throw new Error(`Cannot continue: the upload reservation failed (${errText(resv2.error)}). Set QA_DOC_TYPE to an empty single-slot type.`);
const upA = await S.A.storage.from("document-quarantine").upload(resv2.data.path, bytesT, { contentType: "application/pdf", upsert: false });
check("U01", "student uploads to their reserved path through the Storage API", "accepted", !upA.error, errText(upA.error));
const over = await S.A.storage.from("document-quarantine").upload(resv2.data.path, pdf("overwrite"), { contentType: "application/pdf", upsert: true });
check("N09", "a reused reservation cannot overwrite the stored file (upsert)", "refused", !!over.error, errText(over.error));
const fin = await rpc(S.A, "document_hub_finalise_my_upload", { p_intent_id: resv2.data.intent_id });
const fin2 = await rpc(S.A, "document_hub_finalise_my_upload", { p_intent_id: resv2.data.intent_id });
check("U02", "finalise records the file, pending scan; retry returns the same file", "same id, pending", !fin.error && fin.data?.scan_status === "pending" && fin2.data?.file_id === fin.data?.file_id, errText(fin.error));
const fileT = fin.data?.file_id;
const early = await rpc(S.A, "document_hub_open_file", { p_file_id: fileT });
check("N10", "a pending (unscanned) file cannot be opened", "Document not found.", !!early.error, errText(early.error));
const qList = await S.A.storage.from("document-quarantine").list(resv2.data.path.split("/")[0]);
check("N11", "quarantine is not listable/readable, even by the uploader", "error or empty", !!qList.error || (qList.data ?? []).length === 0, errText(qList.error));
const qSign = await S.A.storage.from("document-quarantine").createSignedUrl(resv2.data.path, 60);
check("N12", "no signed link for a quarantined file", "refused", !!qSign.error, errText(qSign.error));

// Without a scanner attached to this project (QA_NO_SCANNER=1) only the checks that need no scanned file run;
// the rest are reported as NOT EXECUTED, never as passed.
if (process.env.QA_NO_SCANNER === "1") {
  const docP = (await rpc(S.A, "document_hub_get_mine")).data?.documents?.find((d) => d.current_file_id === fileT);
  const selfP = await rpc(S.A, "document_hub_staff_review", { p_document_id: docP?.id, p_file_id: fileT, p_to_status: "accepted_for_counselling", p_message: null });
  check("N16", "a student cannot review/approve their own document", "refused", !!selfP.error, errText(selfP.error));
  const updP = await S.A.from("student_documents").update({ status: "accepted_for_counselling" }).eq("id", docP?.id).select();
  check("N17", "a student cannot change review state through the table API", "permission denied", !!updP.error, errText(updP.error));
  const dP = await rpc(S.D, "document_hub_staff_review", { p_document_id: docP?.id, p_file_id: fileT, p_to_status: "under_review", p_message: null });
  check("N18", "an unassigned counsellor cannot review", "refused", !!dP.error, errText(dP.error));
  const cP = await rpc(S.C, "document_hub_staff_review", { p_document_id: docP?.id, p_file_id: fileT, p_to_status: "under_review", p_message: null });
  check("R00", "the assigned counsellor cannot review a file that has not passed the scan", "55000 refused", cP.error?.code === "55000", errText(cP.error));
  const cGet = await rpc(S.C, "document_hub_staff_get", { p_student: studentA });
  check("A00", "the assigned counsellor can load the student's Document Hub (pending file listed)", "snapshot with the pending file", !cGet.error && cGet.data?.documents?.some((d) => d.files?.some((f) => f.id === fileT && f.scan_status === "pending")), errText(cGet.error));
  const hij = await S.C.from("admin_student_meta").update({ student_user_id: (await S.B.auth.getUser()).data.user?.id }).eq("student_user_id", studentA).select();
  check("N20", "caseload ownership cannot be reassigned (CC-25 guard)", "refused", !!hij.error, errText(hij.error));
  const appsP = await S.C.from("applications").select("id, stage, decision_status, offer_type").eq("student_user_id", studentA);
  const appP = appsP.data?.[0];
  check("P4", "counsellor can see the student's QA application", "1 application", !!appP, errText(appsP.error));
  const offer = pdf("conditional offer");
  const sh = await rpc(S.C, "document_hub_staff_create_share", { p_student: studentA, p_document_type: "conditional_offer", p_title: "QA Conditional Offer", p_issuer_type: "university", p_issuer_name: "QA Demo Technical University (fictional)", p_university_id: null, p_application_id: appP?.id, p_programme: "MSc Data Science (QA)", p_offer_type: "conditional", p_note: null, p_file_name: "offer.pdf", p_mime: "application/pdf", p_size: offer.length, p_idempotency_key: randomUUID() });
  const upS = sh.error ? { error: sh.error } : await S.C.storage.from(sh.data.bucket).upload(sh.data.path, offer, { contentType: "application/pdf" });
  const fnS = upS.error ? { error: upS.error } : await rpc(S.C, "document_hub_staff_finalise_share_upload", { p_intent_id: sh.data.intent_id });
  check("S01", "staff drafts an offer letter linked to the application (upload through Storage)", "accepted", !fnS.error, errText(fnS.error));
  check("S02", "the student cannot see the draft", "0 shared", ((await rpc(S.A, "document_hub_get_mine")).data?.shared ?? []).length === 0, "");
  const dS = await rpc(S.D, "document_hub_staff_publish", { p_shared_document_id: sh.data?.shared_document_id, p_confirm_student: studentA });
  check("N26", "an unassigned counsellor cannot publish another counsellor's student's letter", "refused", !!dS.error, errText(dS.error));
  const wr = await rpc(S.C, "document_hub_staff_publish", { p_shared_document_id: sh.data?.shared_document_id, p_confirm_student: randomUUID() });
  check("N22", "publishing requires confirming the correct student", "refused", !!wr.error, errText(wr.error));
  const pe = await rpc(S.C, "document_hub_staff_publish", { p_shared_document_id: sh.data?.shared_document_id, p_confirm_student: studentA });
  check("S03", "cannot publish while the letter is still pending its scan", "55000 refused", pe.error?.code === "55000", errText(pe.error));
  const appAfterP = appP ? (await S.C.from("applications").select("stage, decision_status, offer_type").eq("id", appP.id).single()).data : null;
  check("N23", "drafting/attempted publishing does not change the application", "unchanged", !!appAfterP && appAfterP.stage === appP.stage && appAfterP.decision_status === appP.decision_status && appAfterP.offer_type === appP.offer_type, appAfterP);
  const notRun = ["U03","U04","N13B","N13D","N13F","A01C","A01X","N14","N15","R01","N19","R02","R03","R04","U05","N21","S04","S05","S06","N24","S07","N25"];
  for (const id of notRun) results.push({ id, name: "needs a file the scanner has passed or rejected", expected: "-", actual: "NOT EXECUTED — no scanner attached to this project", pass: null });
  const failedP = results.filter((r) => r.pass === false);
  console.log(`\n${results.filter((r) => r.pass === true).length} passed, ${failedP.length} failed, ${notRun.length} not executed (no scanner)`);
  if (OUT) writeFileSync(OUT, JSON.stringify({ project: new URL(URL_).hostname.split(".")[0], at: new Date().toISOString(), mode: "no-scanner", results }, null, 2));
  process.exit(failedP.length ? 1 : 0);
}

// 3. Scan → clean; access isolation on the real Storage API
await waitScan(S.A, (d) => d?.documents?.some((x) => x.files?.some((f) => f.id === fileT && f.scan_status === "clean")), "the transcript");
const open = await rpc(S.A, "document_hub_open_file", { p_file_id: fileT });
check("U03", "after the scan the owner can open the file", "bucket + path", !open.error && open.data?.bucket === "student-documents", errText(open.error));
const path = open.data?.path;
const signA = await S.A.storage.from("student-documents").createSignedUrl(path, 120);
const body = signA.data ? await fetch(signA.data.signedUrl).then((r) => r.arrayBuffer()).catch(() => null) : null;
check("U04", "owner gets a 120 s signed link that returns the exact file", "same bytes", !!body && Buffer.from(body).equals(Buffer.from(bytesT)), errText(signA.error));
for (const [k, label] of [["B", "another student"], ["D", "an unassigned counsellor"], ["F", "finance-only staff"]]) {
  const o = await rpc(S[k], "document_hub_open_file", { p_file_id: fileT });
  const s = await S[k].storage.from("student-documents").createSignedUrl(path, 60);
  check(`N13${k}`, `${label} cannot open A's file (RPC) or sign a link (Storage)`, "both refused", !!o.error && !!s.error, `${errText(o.error)} | ${errText(s.error)}`);
}
for (const [k, label] of [["C", "the assigned counsellor"], ["X", "an admin"]]) {
  const o = await rpc(S[k], "document_hub_open_file", { p_file_id: fileT });
  const s = await S[k].storage.from("student-documents").createSignedUrl(path, 60);
  check(`A01${k}`, `${label} can open and sign`, "both allowed", !o.error && !s.error, `${errText(o.error)} | ${errText(s.error)}`);
}
const pub = await fetch(anon.storage.from("student-documents").getPublicUrl(path).data.publicUrl);
check("N14", "public URL of a stored document is refused", "4xx", pub.status >= 400, String(pub.status));
const shortLink = await S.A.storage.from("student-documents").createSignedUrl(path, 2);
await sleep(5000);
const expired = shortLink.data ? await fetch(shortLink.data.signedUrl) : null;
check("N15", "signed links expire (2 s link used after 5 s)", "4xx", !!expired && expired.status >= 400, String(expired?.status));

// 4. Reviews and ownership
const docT = (await rpc(S.A, "document_hub_get_mine")).data.documents.find((d) => d.current_file_id === fileT);
const self = await rpc(S.A, "document_hub_staff_review", { p_document_id: docT.id, p_file_id: fileT, p_to_status: "accepted_for_counselling", p_message: null });
check("N16", "a student cannot review/approve their own document", "refused", !!self.error, errText(self.error));
const directUpd = await S.A.from("student_documents").update({ status: "accepted_for_counselling" }).eq("id", docT.id).select();
check("N17", "a student cannot change review state through the table API", "permission denied", !!directUpd.error, errText(directUpd.error));
const dRev = await rpc(S.D, "document_hub_staff_review", { p_document_id: docT.id, p_file_id: fileT, p_to_status: "under_review", p_message: null });
check("N18", "an unassigned counsellor cannot review", "refused", !!dRev.error, errText(dRev.error));
const r1 = await rpc(S.C, "document_hub_staff_review", { p_document_id: docT.id, p_file_id: fileT, p_to_status: "under_review", p_message: null });
const stale = await rpc(S.C, "document_hub_staff_review", { p_document_id: docT.id, p_file_id: randomUUID(), p_to_status: "accepted_for_counselling", p_message: null });
const r2 = await rpc(S.C, "document_hub_staff_review", { p_document_id: docT.id, p_file_id: fileT, p_to_status: "replacement_required", p_message: "QA: please upload all pages in one file." });
check("R01", "assigned counsellor: under review → replacement required (with reason)", "both accepted", !r1.error && !r2.error, `${errText(r1.error)} | ${errText(r2.error)}`);
check("N19", "a review of a stale file version is refused", "40001", stale.error?.code === "40001", errText(stale.error));
const hijack = await S.C.from("admin_student_meta").update({ student_user_id: (await S.B.auth.getUser()).data.user?.id ?? studentA }).eq("student_user_id", studentA).select();
check("N20", "caseload ownership cannot be reassigned (CC-25 guard)", "refused", !!hijack.error, errText(hijack.error));
const after = (await rpc(S.A, "document_hub_get_mine")).data;
check("R02", "student sees the replacement request and exactly one notification for it", "feedback + 1 notice", after.documents.find((d) => d.id === docT.id)?.correction_message?.startsWith("QA:") && after.notifications.filter((n) => n.kind === "replacement_requested" && n.link.includes(docT.id)).length === 1, after.notifications.map((n) => n.kind).join(","));
const v2 = await reserveAndUpload(S.A, DOC, pdf("transcript v2"));
check("R03", "student uploads a replacement version", "accepted", !v2.error, errText(v2.error));
await waitScan(S.A, (d) => d?.documents?.some((x) => x.files?.some((f) => f.id === v2.fileId && f.scan_status === "clean")), "the replacement");
const hist = (await rpc(S.C, "document_hub_staff_get", { p_student: studentA })).data.documents.find((d) => d.id === docT.id);
check("R04", "counsellor sees v2 current and v1 kept as 'replacement requested'", "2 versions", hist?.files?.length === 2 && hist.files.find((f) => f.id === fileT)?.outcome === "replacement_requested", (hist?.files ?? []).map((f) => `${f.version}:${f.outcome}`).join(","));

// 5. Rejected files
const bad = await reserveAndUpload(S.A, "cv", enc("X5O!P%@AP[4\\PZX54(P^)7CC)7}$EICAR-STANDARD-ANTIVIRUS-TEST-FILE!$H+H*"), { name: "cv.pdf" });
check("U05", "an EICAR file can be reserved/uploaded (to prove the scanner stops it)", "accepted into quarantine", !bad.error, errText(bad.error));
await waitScan(S.C, (d) => d?.documents?.some((x) => x.files?.some((f) => f.id === bad.fileId && f.scan_status === "rejected")), "the EICAR file");
const openBad = await rpc(S.A, "document_hub_open_file", { p_file_id: bad.fileId });
check("N21", "a rejected file can never be opened", "Document not found.", !!openBad.error, errText(openBad.error));

// 6. Offer letter: draft → scan → deliberate publish → one notification → isolation → withdraw
const apps = await S.C.from("applications").select("id, stage, decision_status, offer_type, university_id").eq("student_user_id", studentA);
const app = apps.data?.[0];
check("P4", "counsellor can see the student's QA application", "1 application", !!app, errText(apps.error));
const key = randomUUID();
const offerBytes = pdf("conditional offer");
const share = await rpc(S.C, "document_hub_staff_create_share", { p_student: studentA, p_document_type: "conditional_offer", p_title: "QA Conditional Offer", p_issuer_type: "university", p_issuer_name: "QA Demo Technical University (fictional)", p_university_id: null, p_application_id: app?.id, p_programme: "MSc Data Science (QA)", p_offer_type: "conditional", p_note: null, p_file_name: "offer.pdf", p_mime: "application/pdf", p_size: offerBytes.length, p_idempotency_key: key });
const upO = share.error ? { error: share.error } : await S.C.storage.from(share.data.bucket).upload(share.data.path, offerBytes, { contentType: "application/pdf" });
const finO = upO.error ? { error: upO.error } : await rpc(S.C, "document_hub_staff_finalise_share_upload", { p_intent_id: share.data.intent_id });
check("S01", "staff drafts an offer letter linked to the application", "accepted", !finO.error, errText(finO.error));
check("S02", "the student cannot see the draft", "0 shared", (await rpc(S.A, "document_hub_get_mine")).data.shared.length === 0, "");
const before = (await rpc(S.C, "document_hub_staff_get", { p_student: studentA })).data?.shared?.find((s) => s.id === share.data?.shared_document_id)?.current_file?.scan_status;
const early2 = before === "pending" ? await rpc(S.C, "document_hub_staff_publish", { p_shared_document_id: share.data?.shared_document_id, p_confirm_student: studentA }) : null;
check("S03", "cannot publish while the letter is still pending its scan", "refused (skipped only if the scanner already finished)", early2 ? !!early2.error : before === "clean", early2 ? errText(early2.error) : `scan already ${before}`);
await waitScan(S.C, (d) => d?.shared?.some((s) => s.id === share.data?.shared_document_id && s.current_file?.scan_status === "clean"), "the offer letter");
const wrongRcpt = await rpc(S.C, "document_hub_staff_publish", { p_shared_document_id: share.data.shared_document_id, p_confirm_student: randomUUID() });
check("N22", "publishing requires confirming the correct student", "refused", !!wrongRcpt.error, errText(wrongRcpt.error));
const p1 = await rpc(S.C, "document_hub_staff_publish", { p_shared_document_id: share.data.shared_document_id, p_confirm_student: studentA });
const p2 = await rpc(S.C, "document_hub_staff_publish", { p_shared_document_id: share.data.shared_document_id, p_confirm_student: studentA });
const notes = (await rpc(S.A, "document_hub_get_mine")).data.notifications.filter((n) => n.kind === "admission_document" && n.link === "/studio/documents?tab=shared");
check("S04", "publish twice → one publication, exactly one admission notification", "1 notice", !p1.error && p2.data?.replayed === true && notes.length === 1, `${errText(p1.error)} | notices=${notes.length}`);
check("S05", "notification text", "An admission document is now available…", notes[0]?.body === "An admission document is now available in your Document Hub.", notes[0]?.body);
const appAfter = (await S.C.from("applications").select("stage, decision_status, offer_type").eq("id", app.id).single()).data;
check("N23", "publishing an offer letter does not change the application", "unchanged", appAfter?.stage === app.stage && appAfter?.decision_status === app.decision_status && appAfter?.offer_type === app.offer_type, appAfter);
const sharedA = (await rpc(S.A, "document_hub_get_mine")).data.shared.find((s) => s.id === share.data.shared_document_id);
const sOpen = await rpc(S.A, "document_hub_open_file", { p_file_id: sharedA?.current_file?.id });
check("S06", "student sees and opens the letter (university, programme, issuer recorded)", "opened", !sOpen.error && sharedA?.university_name && sharedA?.programme && sharedA?.issuer_name, errText(sOpen.error));
const bShared = await rpc(S.B, "document_hub_open_file", { p_file_id: sharedA?.current_file?.id });
check("N24", "another student cannot open the letter", "refused", !!bShared.error, errText(bShared.error));
const wC = await rpc(S.C, "document_hub_staff_withdraw", { p_shared_document_id: share.data.shared_document_id, p_reason: "QA withdrawal test by counsellor" });
const wX = await rpc(S.X, "document_hub_staff_withdraw", { p_shared_document_id: share.data.shared_document_id, p_reason: "QA withdrawal test by admin" });
const afterW = await rpc(S.A, "document_hub_open_file", { p_file_id: sharedA?.current_file?.id });
check("S07", "withdrawal: counsellor refused, admin allowed, student loses access", "as stated", !!wC.error && !wX.error && !!afterW.error, `${errText(wC.error)} | ${errText(wX.error)} | ${errText(afterW.error)}`);

// 7. Inactive counsellor loses access (admin toggles is_active through the existing admin policy, then restores it)
const cId = (await S.X.from("counsellors").select("id, user_id").eq("user_id", (await S.C.auth.getUser()).data.user?.id ?? "").maybeSingle()).data?.id;
if (cId) {
  await S.X.from("counsellors").update({ is_active: false }).eq("id", cId);
  const o = await rpc(S.C, "document_hub_open_file", { p_file_id: v2.fileId });
  await S.X.from("counsellors").update({ is_active: true }).eq("id", cId);
  const o2 = await rpc(S.C, "document_hub_open_file", { p_file_id: v2.fileId });
  check("N25", "an inactive counsellor loses access; reactivated regains it", "refused, then allowed", !!o.error && !o2.error, `${errText(o.error)} | ${errText(o2.error)}`);
} else check("N25", "an inactive counsellor loses access", "refused", false, "could not resolve the counsellor row as admin");

const failed = results.filter((r) => !r.pass);
console.log(`\n${results.length - failed.length}/${results.length} passed`);
if (OUT) writeFileSync(OUT, JSON.stringify({ project: new URL(URL_).hostname.split(".")[0], at: new Date().toISOString(), results }, null, 2));
process.exit(failed.length ? 1 : 0);
