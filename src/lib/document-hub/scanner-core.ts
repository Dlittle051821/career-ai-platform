/**
 * Document Hub scanner — the decision logic, with storage, database and malware engine injected so it can be tested
 * without credentials. Wired up for real in scripts/document-hub/scanner.ts, which runs OUTSIDE Vercel with its own
 * service-role credentials (never inside the web app).
 *
 * For each pending file: download from the quarantine bucket → content checks (signature, size, active PDF content)
 * → malware engine → clean: copy to the private `student-documents` bucket at <student>/<file>, remove the
 * quarantine copy, record "clean"; otherwise remove the quarantine copy and record "rejected" (the student is told
 * without technical detail). An engine error leaves the file pending. Every cycle starts with an EICAR self-test; an
 * engine that fails it sends no heartbeat, so uploads close automatically (0027 document_hub_uploads_open).
 */
import { DEFAULT_MAX_BYTES, inspectStoredFile } from "./file-check";
import type { AllowedMime } from "./types";

export interface PendingFile {
  id: string;
  student_user_id: string;
  storage_path: string;
  declared_mime: AllowedMime;
  size_bytes: number;
}

export type EngineVerdict = { kind: "clean" } | { kind: "infected"; signature: string } | { kind: "error"; detail: string };

export interface ScannerDeps {
  listPending(limit: number): Promise<PendingFile[]>;
  download(bucket: "document-quarantine", path: string): Promise<Uint8Array>;
  upload(bucket: "student-documents", path: string, bytes: Uint8Array, mime: AllowedMime): Promise<void>;
  remove(bucket: "document-quarantine" | "student-documents", path: string): Promise<void>;
  complete(fileId: string, result: "clean" | "rejected", engine: string, detail: string, cleanPath: string | null): Promise<void>;
  heartbeat(engine: string): Promise<void>;
  scan(bytes: Uint8Array): Promise<EngineVerdict>;
  engineName(): Promise<string>;
  log(line: string): void;
}

/** The standard EICAR anti-malware test string (harmless by design). A working engine must flag it. */
export const EICAR = "X5O!P%@AP[4\\PZX54(P^)7CC)7}$EICAR-STANDARD-ANTIVIRUS-TEST-FILE!$H+H*";
const CLEAN_SAMPLE = "%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\n";

export async function engineHealthy(deps: Pick<ScannerDeps, "scan">): Promise<{ ok: boolean; detail: string }> {
  const bad = await deps.scan(new TextEncoder().encode(EICAR));
  if (bad.kind !== "infected") return { ok: false, detail: `engine did not detect the EICAR test file (${bad.kind})` };
  const good = await deps.scan(new TextEncoder().encode(CLEAN_SAMPLE));
  if (good.kind !== "clean") return { ok: false, detail: `engine flagged a clean sample (${good.kind})` };
  return { ok: true, detail: "ok" };
}

export interface CycleResult {
  healthy: boolean;
  clean: number;
  rejected: number;
  errors: number;
}

export async function scanCycle(deps: ScannerDeps, opts: { batch?: number; maxBytes?: number } = {}): Promise<CycleResult> {
  const health = await engineHealthy(deps).catch((e: unknown) => ({ ok: false, detail: e instanceof Error ? e.message : "engine failed" }));
  if (!health.ok) {
    deps.log(`engine unhealthy: ${health.detail} — no heartbeat, uploads will close`);
    return { healthy: false, clean: 0, rejected: 0, errors: 0 };
  }
  const engine = await deps.engineName().catch(() => "malware scanner");
  await deps.heartbeat(engine);
  const out: CycleResult = { healthy: true, clean: 0, rejected: 0, errors: 0 };
  for (const f of await deps.listPending(opts.batch ?? 20)) {
    try {
      const bytes = await deps.download("document-quarantine", f.storage_path);
      const problem =
        bytes.length !== Number(f.size_bytes) ? "size differs from the recorded size" : inspectStoredFile(bytes, f.declared_mime, opts.maxBytes ?? DEFAULT_MAX_BYTES);
      if (problem) {
        await deps.remove("document-quarantine", f.storage_path);
        await deps.complete(f.id, "rejected", engine, `content check: ${problem}`.slice(0, 200), null);
        out.rejected++;
        deps.log(`rejected ${f.id}: content check`);
        continue;
      }
      const verdict = await deps.scan(bytes);
      if (verdict.kind === "error") {
        out.errors++;
        deps.log(`engine error on ${f.id}; left pending`);
        continue;
      }
      if (verdict.kind === "infected") {
        await deps.remove("document-quarantine", f.storage_path);
        await deps.complete(f.id, "rejected", engine, `malware: ${verdict.signature}`.slice(0, 200), null);
        out.rejected++;
        deps.log(`rejected ${f.id}: malware`);
        continue;
      }
      const cleanPath = `${f.student_user_id}/${f.id}`;
      await deps.upload("student-documents", cleanPath, bytes, f.declared_mime);
      await deps.complete(f.id, "clean", engine, "no threats found", cleanPath);
      await deps.remove("document-quarantine", f.storage_path).catch(() => deps.log(`could not remove the quarantine copy of ${f.id}; cleanup retries`));
      out.clean++;
      deps.log(`clean ${f.id}`);
    } catch (e) {
      out.errors++;
      deps.log(`error on ${f.id}: ${e instanceof Error ? e.message.slice(0, 120) : "unknown"}; left pending`);
    }
  }
  return out;
}
