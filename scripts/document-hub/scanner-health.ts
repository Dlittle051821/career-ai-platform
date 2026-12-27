/**
 * Document Hub scanner health checks (Document Hub V1.0 activation). Two modes:
 *
 *   npx tsx scripts/document-hub/scanner-health.ts --local
 *     For the scanner host's process supervision (Docker HEALTHCHECK / systemd timer). Reads
 *     DOCUMENT_SCANNER_STATUS_FILE written by scanner.ts after every cycle. Exit 0 only if the last cycle was healthy
 *     and is newer than SCANNER_HEALTH_MAX_AGE_S (default 180 s).
 *
 *   npx tsx scripts/document-hub/scanner-health.ts --remote
 *     For alerting from anywhere that has the service-role key (the scanner host itself, or a separate monitor).
 *     Reads document_hub_settings and the pending queue. Alerts when uploads are enabled but the heartbeat is older
 *     than SCANNER_ALERT_HEARTBEAT_MIN (default 10 — the same window that closes uploads), or when a file has waited
 *     longer than SCANNER_ALERT_PENDING_MIN (default 15). Posts a short JSON message to ALERT_WEBHOOK_URL if set
 *     (Slack/Teams/any incoming webhook) and exits 1. Never prints keys, file names or student ids.
 */
import { readFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";

async function local(): Promise<number> {
  const file = process.env.DOCUMENT_SCANNER_STATUS_FILE;
  const maxAge = Number(process.env.SCANNER_HEALTH_MAX_AGE_S ?? 180) * 1000;
  if (!file) return report(false, "DOCUMENT_SCANNER_STATUS_FILE is not set");
  try {
    const s = JSON.parse(readFileSync(file, "utf8")) as { at: string; healthy: boolean };
    const age = Date.now() - Date.parse(s.at);
    if (!(age >= 0 && age <= maxAge)) return report(false, `last cycle ${Math.round(age / 1000)} s ago`);
    return report(!!s.healthy, s.healthy ? `healthy, last cycle ${Math.round(age / 1000)} s ago` : "last cycle unhealthy (engine self-test failed or cycle error)");
  } catch {
    return report(false, "no readable status file yet");
  }
}

async function remote(): Promise<number> {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return report(false, "SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY not set");
  const hbMin = Number(process.env.SCANNER_ALERT_HEARTBEAT_MIN ?? 10);
  const pendMin = Number(process.env.SCANNER_ALERT_PENDING_MIN ?? 15);
  const db = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  const problems: string[] = [];
  const { data: s, error } = await db.from("document_hub_settings").select("uploads_enabled, scanner_heartbeat_at, scanner_engine").eq("id", true).maybeSingle();
  if (error || !s) problems.push("cannot read document_hub_settings (database unreachable or migration missing)");
  else {
    const row = s as { uploads_enabled: boolean; scanner_heartbeat_at: string | null };
    const age = row.scanner_heartbeat_at ? (Date.now() - Date.parse(row.scanner_heartbeat_at)) / 60000 : Infinity;
    if (row.uploads_enabled && age > hbMin) problems.push(`uploads are enabled but the scanner heartbeat is ${age === Infinity ? "missing" : `${Math.round(age)} min old`} — uploads are closed`);
  }
  const cutoff = new Date(Date.now() - pendMin * 60000).toISOString();
  const { count, error: e2 } = await db.from("document_files").select("id", { count: "exact", head: true }).eq("scan_status", "pending").lt("created_at", cutoff);
  if (e2) problems.push("cannot read the scan queue");
  else if ((count ?? 0) > 0) problems.push(`${count} file(s) waiting more than ${pendMin} min for a scan`);
  if (problems.length && process.env.ALERT_WEBHOOK_URL) {
    await fetch(process.env.ALERT_WEBHOOK_URL, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ text: `Nextwise Document Hub scanner (${new URL(url).hostname.split(".")[0]}): ${problems.join("; ")}` }),
    }).catch(() => console.log("alert webhook could not be reached"));
  }
  return report(problems.length === 0, problems.length ? problems.join("; ") : "heartbeat and queue OK");
}

function report(ok: boolean, msg: string): number {
  console.log(`${new Date().toISOString()} ${ok ? "OK" : "ALERT"} ${msg}`);
  return ok ? 0 : 1;
}

const mode = process.argv.includes("--remote") ? remote : local;
mode().then((code) => process.exit(code), () => process.exit(1));
