import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { checkFile, inspectStoredFile, mimeForFileName, safeFileName, sniffMime } from "./file-check";
import { buildRequirementCards, displayStatus, filterShared, groupByCategory, needsAttention, stageProgress, unreadCount } from "./presentation";
import { documentHubMode, staffDocumentHubEnabled, studentDocumentHubEnabled } from "./feature";
import { EICAR, engineHealthy, scanCycle, type EngineVerdict, type ScannerDeps } from "./scanner-core";
import type { ChecklistItem, HubSnapshot, StudentDocument } from "./types";

const enc = (s: string) => new TextEncoder().encode(s);
const PDF = enc("%PDF-1.7\n1 0 obj<</Type/Catalog>>endobj\ntrailer<<>>\n%%EOF\n");
const JPG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 16, 74, 70, 73, 70, 0, 1, 0xff, 0xd9]);
const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, ...enc("....IEND"), 0xae, 0x42, 0x60, 0x82]);

describe("file checks (browser and scanner)", () => {
  it("recognises PDF, JPEG and PNG by their first bytes only", () => {
    expect(sniffMime(PDF)).toBe("application/pdf");
    expect(sniffMime(JPG)).toBe("image/jpeg");
    expect(sniffMime(PNG)).toBe("image/png");
    expect(sniffMime(enc("<html><script>"))).toBeNull();
    expect(sniffMime(enc("<svg xmlns"))).toBeNull();
    expect(sniffMime(enc("MZ\x90\x00"))).toBeNull();
  });
  it("accepts a real PDF; rejects a renamed text file, oversize, empty and other types", () => {
    expect(checkFile({ name: "Transcript.pdf", size: 4000, head: PDF }).ok).toBe(true);
    const renamed = checkFile({ name: "transcript-scan.pdf", size: 90, head: enc("This is a plain text file") });
    expect(renamed.ok).toBe(false);
    expect(renamed.error).toMatch(/contents don't match a PDF/);
    expect(checkFile({ name: "big.pdf", size: 26 * 1024 * 1024, head: PDF }, { maxBytes: 25 * 1024 * 1024 }).error).toMatch(/of 25\.0 MB allowed/);
    expect(checkFile({ name: "empty.pdf", size: 0, head: PDF }).error).toMatch(/empty/);
    for (const n of ["page.html", "logo.svg", "doc.docx", "x.webp", "noext"]) expect(checkFile({ name: n, size: 10, head: PDF }).checks[0]!.ok).toBe(false);
    expect(checkFile({ name: "photo.JPG", size: 10, head: JPG }).mime).toBe("image/jpeg");
  });
  it("respects a document type's allowed formats", () => {
    expect(checkFile({ name: "a.png", size: 10, head: PNG }, { allowed: ["application/pdf"] }).ok).toBe(false);
  });
  it("maps extensions and keeps names safe to display", () => {
    expect(mimeForFileName("A.JPEG")).toBe("image/jpeg");
    expect(mimeForFileName("a.exe")).toBeNull();
    expect(safeFileName("../../etc/passwd")).toBe(".._.._etc_passwd");
    expect(safeFileName("a\u0000b\nc.pdf")).toBe("abc.pdf");
    expect(safeFileName("x".repeat(300) + ".pdf").length).toBe(200);
  });
  it("scanner content check: signature, truncation, active PDF content, encryption", () => {
    expect(inspectStoredFile(PDF, "application/pdf")).toBeNull();
    expect(inspectStoredFile(JPG, "image/jpeg")).toBeNull();
    expect(inspectStoredFile(PNG, "image/png")).toBeNull();
    expect(inspectStoredFile(PDF, "image/png")).toMatch(/content is application\/pdf/);
    expect(inspectStoredFile(enc("%PDF-1.7\n1 0 obj<</S/JavaScript/JS(app.alert(1))>>endobj\n%%EOF"), "application/pdf")).toMatch(/JavaScript/);
    expect(inspectStoredFile(enc("%PDF-1.7\n<</Type/Action/S/Launch>>\n%%EOF"), "application/pdf")).toMatch(/Launch/);
    expect(inspectStoredFile(enc("%PDF-1.7\n<</EmbeddedFiles 3 0 R>>\n%%EOF"), "application/pdf")).toMatch(/Embedded/);
    expect(inspectStoredFile(enc("%PDF-1.7\n<</XFA 3 0 R>>\n%%EOF"), "application/pdf")).toMatch(/XFA/);
    expect(inspectStoredFile(enc("%PDF-1.7\n<</Encrypt 5 0 R>>\n%%EOF"), "application/pdf")).toBe("encrypted PDF");
    expect(inspectStoredFile(enc("%PDF-1.7\n1 0 obj"), "application/pdf")).toBe("incomplete PDF");
    expect(inspectStoredFile(JPG.subarray(0, 8), "image/jpeg")).toBe("incomplete JPEG");
    expect(inspectStoredFile(new Uint8Array(0), "application/pdf")).toBe("empty file");
  });
});

const item = (over: Partial<ChecklistItem>): ChecklistItem => ({
  document_type: "cv", stage: "first_review", application_id: null, source: "rule", note: null, label: "Curriculum Vitae", category: "profile", help: null,
  max_slots: 1, variants: [], allowed_mime_types: ["application/pdf", "image/jpeg", "image/png"], max_bytes: 26214400, university_name: null, ...over,
});
const file = { id: "f1", version: 1, file_name: "cv.pdf", mime: "application/pdf" as const, size: 100, uploaded_at: "2026-12-01T00:00:00Z", uploader_role: "student" as const, scan_status: "clean" as const, outcome: "current" as const };
const doc = (over: Partial<StudentDocument>): StudentDocument => ({
  id: "d1", document_type: "cv", label: "Curriculum Vitae", category: "profile", application_id: null, slot: 1, variant: null, status: "submitted", correction_message: null,
  reviewed_at: null, updated_at: "2026-12-01T00:00:00Z", current_file_id: "f1", files: [file], ...over,
});
const snap = (checklist: ChecklistItem[], documents: StudentDocument[]): HubSnapshot => ({ uploads_open: true, max_file_bytes: 26214400, checklist, documents, shared: [], notifications: [] });

describe("checklist presentation (database rows → cards)", () => {
  it("counts first-review lines only", () => {
    const s = snap(
      [item({ document_type: "class_10_marksheet", category: "academic" }), item({ document_type: "cv" }), item({ document_type: "passport", stage: "applications", category: "identity" })],
      [doc({ document_type: "cv" }), doc({ id: "d2", document_type: "passport", current_file_id: "f2", files: [] })],
    );
    expect(stageProgress(s)).toEqual({ done: 1, total: 2, complete: false });
  });
  it("a replacement request does not count as submitted; a document without a current file reads as not uploaded", () => {
    const s = snap([item({})], [doc({ status: "replacement_required" })]);
    expect(stageProgress(s).done).toBe(0);
    expect(needsAttention(s)).toBe(1);
    expect(displayStatus(doc({ current_file_id: null }))).toBe("not_uploaded");
  });
  it("multi-slot items show each filled slot plus one empty slot", () => {
    const s = snap([item({ document_type: "recommendation_letter", max_slots: 3, label: "Letter of Recommendation", stage: "applications" })], [doc({ document_type: "recommendation_letter", slot: 1 })]);
    expect(buildRequirementCards(s).map((c) => [c.slot, c.status, c.label])).toEqual([
      [1, "submitted", "Letter of Recommendation 1"],
      [2, "not_uploaded", "Letter of Recommendation 2"],
    ]);
  });
  it("accepted documents cannot be replaced by the student; files waiting for the scan are flagged", () => {
    expect(buildRequirementCards(snap([item({})], [doc({ status: "accepted_for_counselling" })]))[0]!.canUpload).toBe(false);
    const pending = buildRequirementCards(snap([item({})], [doc({ files: [{ ...file, scan_status: "pending" }] })]));
    expect(pending[0]!.scanning).toBe(true);
    expect(pending[0]!.canUpload).toBe(false);
  });
  it("a document whose checklist line no longer applies stays visible (orphan), never dropped", () => {
    const cards = buildRequirementCards(snap([], [doc({ document_type: "portfolio", label: "Portfolio" })]));
    expect(cards).toHaveLength(1);
    expect(cards[0]!.orphan).toBe(true);
    expect(cards[0]!.canUpload).toBe(false);
  });
  it("university-specific lines carry the university; categories keep the approved order", () => {
    const cards = buildRequirementCards(
      snap([item({ document_type: "university_form", category: "additional", university_name: "Demo University", label: "University-specific form", application_id: "a1" }), item({ document_type: "class_10_marksheet", category: "academic", label: "Class 10 marksheet" })], []),
    );
    expect(cards[0]!.label).toBe("University-specific form — Demo University");
    expect(groupByCategory(cards).map((g) => g.category)).toEqual(["academic", "additional"]);
  });
  it("filters shared documents and counts unread notices", () => {
    const shared = [{ category: "university_admission" }, { category: "nextwise_report" }] as HubSnapshot["shared"];
    expect(filterShared(shared, "university_admission")).toHaveLength(1);
    expect(filterShared(shared, "all")).toHaveLength(2);
    expect(unreadCount({ notifications: [{ read: false }, { read: true }] })).toBe(1);
  });
});

describe("release switch", () => {
  it("is off unless explicitly set; 'staff' shows only staff panels", () => {
    expect(documentHubMode(undefined)).toBe("off");
    expect(documentHubMode("yes")).toBe("off");
    expect(studentDocumentHubEnabled("staff")).toBe(false);
    expect(staffDocumentHubEnabled("staff")).toBe(true);
    expect(studentDocumentHubEnabled("on")).toBe(true);
    expect(staffDocumentHubEnabled("off")).toBe(false);
  });
});

function fakeDeps(files: { id: string; bytes: Uint8Array; mime: "application/pdf" | "image/jpeg" | "image/png" }[], engine: (b: Uint8Array) => EngineVerdict) {
  const store = new Map<string, Uint8Array>(files.map((f) => [`document-quarantine/u/${f.id}`, f.bytes]));
  const done: [string, string, string | null][] = [];
  const beats: string[] = [];
  const deps: ScannerDeps = {
    listPending: async () => files.filter((f) => !done.some((d) => d[0] === f.id)).map((f) => ({ id: f.id, student_user_id: "u", storage_path: `u/${f.id}`, declared_mime: f.mime, size_bytes: f.bytes.length })),
    download: async (b, p) => store.get(`${b}/${p}`) ?? Promise.reject(new Error("missing")),
    upload: async (b, p, bytes) => void store.set(`${b}/${p}`, bytes),
    remove: async (b, p) => void store.delete(`${b}/${p}`),
    complete: async (id, r, _e, _d, clean) => void done.push([id, r, clean]),
    heartbeat: async (e) => void beats.push(e),
    scan: async (b) => (new TextDecoder().decode(b).includes("EICAR") ? { kind: "infected", signature: "Eicar-Signature" } : engine(b)),
    engineName: async () => "ClamAV test",
    log: () => {},
  };
  return { deps, store, done, beats };
}

describe("scanner decisions", () => {
  it("self-test requires the engine to detect EICAR and to pass a clean file", async () => {
    expect((await engineHealthy({ scan: async () => ({ kind: "clean" }) })).ok).toBe(false);
    expect((await engineHealthy({ scan: async () => ({ kind: "infected", signature: "x" }) })).ok).toBe(false);
    expect((await engineHealthy({ scan: async (b) => (new TextDecoder().decode(b) === EICAR ? { kind: "infected", signature: "x" } : { kind: "clean" }) })).ok).toBe(true);
  });
  it("clean files move to the private bucket; quarantine copy removed; heartbeat sent", async () => {
    const t = fakeDeps([{ id: "f1", bytes: PDF, mime: "application/pdf" }], () => ({ kind: "clean" }));
    expect(await scanCycle(t.deps)).toMatchObject({ healthy: true, clean: 1, rejected: 0 });
    expect(t.done).toEqual([["f1", "clean", "u/f1"]]);
    expect(t.store.has("student-documents/u/f1")).toBe(true);
    expect(t.store.has("document-quarantine/u/f1")).toBe(false);
    expect(t.beats).toEqual(["ClamAV test"]);
  });
  it("malware, a renamed file and an active PDF are rejected and never reach the private bucket", async () => {
    const t = fakeDeps(
      [
        { id: "m", bytes: enc("%PDF-1.4 " + EICAR + "\n%%EOF"), mime: "application/pdf" },
        { id: "r", bytes: enc("hello"), mime: "application/pdf" },
        { id: "j", bytes: enc("%PDF-1.4\n<</S/JavaScript>>\n%%EOF"), mime: "application/pdf" },
      ],
      () => ({ kind: "clean" }),
    );
    expect((await scanCycle(t.deps)).rejected).toBe(3);
    expect(t.done.every(([, res, clean]) => res === "rejected" && clean === null)).toBe(true);
    expect([...t.store.keys()]).toHaveLength(0);
  });
  it("an engine error leaves the file pending; an unhealthy engine sends no heartbeat and scans nothing", async () => {
    // the engine passes its self-test but errors on this student's file
    const t = fakeDeps([{ id: "e", bytes: PDF, mime: "application/pdf" }], (b) => (new TextDecoder().decode(b).includes("Catalog") ? { kind: "error", detail: "daemon down" } : { kind: "clean" }));
    expect((await scanCycle(t.deps)).errors).toBe(1);
    expect(t.done).toHaveLength(0);
    const sick = fakeDeps([{ id: "x", bytes: PDF, mime: "application/pdf" }], () => ({ kind: "clean" }));
    sick.deps.scan = async () => ({ kind: "clean" }); // misses EICAR
    expect((await scanCycle(sick.deps)).healthy).toBe(false);
    expect(sick.beats).toHaveLength(0);
    expect(sick.done).toHaveLength(0);
  });
});

describe("source guards", () => {
  const ROOT = path.resolve(__dirname, "../../..");
  const files: string[] = [];
  const walk = (d: string) => {
    for (const f of readdirSync(d)) {
      const p = path.join(d, f);
      if (statSync(p).isDirectory()) walk(p);
      else if (/\.(ts|tsx)$/.test(f) && !f.endsWith(".test.ts")) files.push(p);
    }
  };
  for (const d of ["src/components/document-hub", "src/lib/document-hub", "src/app/studio/documents"]) walk(path.join(ROOT, d));
  files.push(path.join(ROOT, "src/lib/supabase/document-hub.ts"));
  it("no service-role key, public URL or permanent link anywhere in the web app's Document Hub code", () => {
    expect(files.length).toBeGreaterThan(10);
    for (const f of files) expect(readFileSync(f, "utf8"), f).not.toMatch(/SERVICE_ROLE|service-role\.ts|serviceRole|getPublicUrl|\/object\/public\//);
  });
  it("signed links are short-lived and made with the user's own session", () => {
    const src = readFileSync(path.join(ROOT, "src/lib/supabase/document-hub.ts"), "utf8");
    expect(src).toMatch(/export const DOCUMENT_LINK_SECONDS = 120;/);
    expect(src).toMatch(/import \{ createClient \} from "\.\/server";/);
  });
  it("the migration keeps both buckets private, grants anon nothing and is not in the applied migrations folder", () => {
    const sql = readFileSync(path.join(ROOT, "supabase/migrations-proposed/document-hub-v1/0027_document_hub_v1.sql"), "utf8");
    expect(sql).toMatch(/\('document-quarantine', 'document-quarantine', false,/);
    expect(sql).toMatch(/\('student-documents',\s+'student-documents',\s+false,/);
    expect(sql).not.toMatch(/grant [^;]* to [^;]*\banon\b/i);
    expect(sql).toMatch(/uploads_enabled boolean not null default false/);
    expect(readdirSync(path.join(ROOT, "supabase/migrations")).some((f) => f.includes("document_hub"))).toBe(false);
  });
  it("the student page and actions accept no student id from the browser", () => {
    const actions = readFileSync(path.join(ROOT, "src/app/studio/documents/actions.ts"), "utf8");
    expect(actions).not.toMatch(/p_student|studentId|student_user_id/);
  });
});
