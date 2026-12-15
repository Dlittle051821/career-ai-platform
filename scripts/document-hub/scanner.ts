/**
 * Document Hub malware scanner worker (Document Hub V1.0). Runs OUTSIDE Vercel — on a small server or container that
 * has ClamAV — with its own service-role credentials. Never deploy this into the web app.
 *
 *   SUPABASE_URL=https://<project>.supabase.co SUPABASE_SERVICE_ROLE_KEY=... \
 *   DOCUMENT_SCANNER_COMMAND="clamdscan --no-summary --stdout -" \
 *   npx tsx scripts/document-hub/scanner.ts              # loop every 30 s
 *   npx tsx scripts/document-hub/scanner.ts --once       # one cycle (cron)
 *   npx tsx scripts/document-hub/scanner.ts --self-test  # EICAR check only; changes nothing
 *
 * The scan command reads the file on stdin and exits 0 = clean, 1 = infected, anything else = error (the
 * clamdscan/clamscan convention). Each cycle starts with an EICAR self-test; if the engine fails it, no heartbeat is
 * sent and uploads close automatically within 10 minutes (0027). Also expires abandoned upload reservations and
 * deletes their quarantine copies.
 */
import { spawn } from "node:child_process";
import { createClient } from "@supabase/supabase-js";
import { engineHealthy, scanCycle, type EngineVerdict, type PendingFile, type ScannerDeps } from "../../src/lib/document-hub/scanner-core";

const url = process.env.SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
const command = process.env.DOCUMENT_SCANNER_COMMAND ?? "clamdscan --no-summary --stdout -";

function run(cmd: string, input?: Uint8Array): Promise<{ code: number; out: string }> {
  return new Promise((resolve) => {
    const [bin, ...args] = cmd.split(/\s+/).filter(Boolean);
    const p = spawn(bin!, args, { stdio: ["pipe", "pipe", "pipe"] });
    let out = "";
    p.stdout.on("data", (d) => (out += d));
    p.stderr.on("data", (d) => (out += d));
    p.on("error", (e) => resolve({ code: 127, out: String(e) }));
    p.on("close", (code) => resolve({ code: code ?? 2, out }));
    p.stdin.on("error", () => {});
    p.stdin.end(input ? Buffer.from(input) : undefined);
  });
}

async function scan(bytes: Uint8Array): Promise<EngineVerdict> {
  const { code, out } = await run(command, bytes);
  if (code === 0) return { kind: "clean" };
  if (code === 1) return { kind: "infected", signature: (/:\s*(.+?)\s+FOUND/.exec(out)?.[1] ?? "detected").slice(0, 120) };
  return { kind: "error", detail: out.slice(0, 200) };
}

async function main() {
  if (process.argv.includes("--self-test")) {
    const h = await engineHealthy({ scan });
    console.log(h.ok ? "self-test passed: EICAR detected, clean sample passed" : `self-test FAILED: ${h.detail}`);
    process.exit(h.ok ? 0 : 1);
  }
  if (!url || !key) throw new Error("Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY (server-side secret, never NEXT_PUBLIC_).");
  const db = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  const deps: ScannerDeps = {
    async listPending(limit) {
      const { data, error } = await db.from("document_files").select("id, student_user_id, storage_path, declared_mime, size_bytes").eq("scan_status", "pending").order("created_at").limit(limit);
      if (error) throw new Error(error.message);
      return (data ?? []) as PendingFile[];
    },
    async download(bucket, path) {
      const { data, error } = await db.storage.from(bucket).download(path);
      if (error || !data) throw new Error(error?.message ?? "download failed");
      return new Uint8Array(await data.arrayBuffer());
    },
    async upload(bucket, path, bytes, mime) {
      const { error } = await db.storage.from(bucket).upload(path, bytes, { contentType: mime, upsert: true, cacheControl: "no-store" });
      if (error) throw new Error(error.message);
    },
    async remove(bucket, path) {
      const { error } = await db.storage.from(bucket).remove([path]);
      if (error) throw new Error(error.message);
    },
    async complete(fileId, result, engine, detail, cleanPath) {
      const { error } = await db.rpc("document_hub_scanner_complete" as never, { p_file_id: fileId, p_result: result, p_engine: engine, p_detail: detail, p_clean_path: cleanPath } as never);
      if (error) throw new Error(error.message);
    },
    async heartbeat(engine) {
      const { error } = await db.rpc("document_hub_scanner_heartbeat" as never, { p_engine: engine } as never);
      if (error) throw new Error(error.message);
    },
    scan,
    async engineName() {
      const { out } = await run(`${command.split(/\s+/)[0]} --version`);
      return out.trim().split("\n")[0]?.slice(0, 80) || "malware scanner";
    },
    log: (line) => console.log(new Date().toISOString(), line),
  };
  async function cleanup() {
    const cutoff = new Date(Date.now() - 60 * 60 * 1000).toISOString();
    const { data } = await db.from("document_upload_intents").select("id, quarantine_path").eq("status", "open").lt("expires_at", cutoff).limit(100);
    for (const i of (data ?? []) as { id: string; quarantine_path: string }[]) {
      await db.storage.from("document-quarantine").remove([i.quarantine_path]);
      await db.from("document_upload_intents").update({ status: "expired" } as never).eq("id", i.id).eq("status", "open");
    }
  }
  const once = process.argv.includes("--once");
  for (;;) {
    const r = await scanCycle(deps).catch((e: unknown) => {
      deps.log(`cycle failed: ${e instanceof Error ? e.message : String(e)}`);
      return null;
    });
    if (r) deps.log(`cycle: healthy=${r.healthy} clean=${r.clean} rejected=${r.rejected} errors=${r.errors}`);
    await cleanup().catch(() => deps.log("cleanup failed"));
    if (once) break;
    await new Promise((res) => setTimeout(res, 30_000));
  }
}
void main();
