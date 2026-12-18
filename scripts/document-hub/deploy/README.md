# Document Hub scanner — production deployment

The scanner is `scripts/document-hub/scanner.ts` (unchanged design, plus the timeout and status-file fix in this
release) running beside ClamAV on an always-on Linux host. It cannot run on Vercel: functions there are short-lived
and cannot hold a ClamAV daemon with its ~1 GB signature database in memory.

```
student browser ──upload──▶ Supabase Storage: document-quarantine (private)
                                   │  pending rows in document_files
scanner host (systemd) ──every 30 s──┤  download → clamdscan + content checks
                                   ├─ clean    → copy to student-documents, mark clean
                                   ├─ rejected → mark rejected, notify student, never openable
                                   └─ error    → stays pending (never marked clean), retried next cycle
heartbeat after each healthy cycle ─▶ document_hub_settings.scanner_heartbeat_at
uploads open only while uploads_enabled AND heartbeat < 10 min old (enforced in the database)
```

## 1. Host requirements

| Item | Requirement | Why |
|---|---|---|
| OS | Ubuntu 24.04 LTS (any systemd Linux works) | `install-scanner-host.sh` targets apt + systemd |
| RAM | **4 GB minimum**, 8 GB if one host serves QA and production | ClamAV documents ≥ 3 GiB for a Linux server running clamd; clamd holds ~1 GB and would double during a signature reload, which `ConcurrentDatabaseReload no` (in `clamd-nextwise.conf`) avoids at the cost of a short pause |
| CPU / disk | 2 vCPU, 20 GB+ disk | signature DB ~400 MB plus updates; files are scanned from memory |
| Node.js | 18+ (22 LTS recommended) | runs the bundled `scanner.mjs` / `scanner-health.mjs` |
| Network out | HTTPS to `<ref>.supabase.co` and `database.clamav.net` (freshclam) | no inbound ports needed at all |
| Region | EU (Supabase projects are in `eu-west-1`) | keeps student files in the same region as storage while they are scanned |
| Access | SSH key only, no password login, automatic security updates on | host holds a service-role key |

## 2. Hosting options and costs (need your approval)

No host exists today. Prices change; **confirm on the provider's site at order time** — the figures below are
indicative only and were not verified for December 2026 (Hetzner changed its cloud prices in June 2026).

| Option | What | Indicative cost | Notes |
|---|---|---|---|
| A (recommended) | One EU VM, 4 vCPU / 8 GB (e.g. Hetzner CX-class or similar), two worker instances `@qa` and `@production`, one shared clamd | roughly €7–15 / month | separate env files and separate keys per environment; simplest to run |
| B | Two EU VMs, 2 vCPU / 4 GB each (one QA, one production) | roughly €8–20 / month total | strict isolation between QA and production credentials |
| C | Managed container platform (Fly.io, Railway, Render…) with the `Dockerfile` | roughly €10–30 / month for a 4 GB instance | must be an always-on instance with ≥ 3 GB RAM; scale-to-zero breaks the heartbeat |

Also budget: alerting (free tiers of Slack/Discord webhooks or Better Stack/UptimeRobot heartbeat monitors are enough).

## 3. Install (option A or B)

```bash
# on a build machine (the release worktree)
npm ci && npm run build:scanner            # → dist/document-scanner/{scanner,scanner-health}.mjs
scp -r dist/document-scanner scripts/document-hub/deploy  admin@scanner-host:/tmp/nextwise/

# on the host
sudo bash /tmp/nextwise/deploy/install-scanner-host.sh /tmp/nextwise/document-scanner qa
sudo bash /tmp/nextwise/deploy/install-scanner-host.sh /tmp/nextwise/document-scanner production   # option A only
sudoedit /etc/nextwise/document-scanner-qa.env           # QA URL + QA service-role key ONLY (mode 0600)
sudo systemctl enable --now nextwise-document-scanner@qa nextwise-scanner-check@qa.timer
journalctl -u nextwise-document-scanner@qa -f            # expect: "cycle: healthy=true clean=0 rejected=0 errors=0"
```

The installer runs the engine self-test with the real signature database (EICAR must be detected, a clean PDF must
pass) and refuses to continue if it fails. It never writes a key.

Secrets: the service-role key lives only in `/etc/nextwise/document-scanner-<env>.env` (root-owned, 0600, read by
systemd and handed to the unprivileged `nextwise-scanner` user). Never put it in the unit file, a shell history, the
repository, a `NEXT_PUBLIC_` variable or a log. The worker and health check never print it.

## 4. Supervision, health and alerts

| Mechanism | Where | What it does |
|---|---|---|
| `Restart=always`, `RestartSec=10` | `nextwise-document-scanner@.service` | restarts the worker if it exits (it exits 1 on any failed cycle in `--once`, and on fatal errors) |
| `Requires=clamav-daemon.service` | same | worker stops with clamd and restarts with it |
| Status file | `/var/lib/nextwise-scanner/<env>/status.json` | written atomically after every cycle: `{at, healthy, clean, rejected, errors}` |
| Local check every 5 min | `nextwise-scanner-check@.timer` → `scanner-health.mjs --local` | if the last cycle is unhealthy or older than 180 s → restarts the worker |
| Remote check every 5 min | same unit, `scanner-health.mjs --remote` | alerts (`ALERT_WEBHOOK_URL`) if uploads are enabled and the heartbeat is > 10 min old, or files have been pending > 15 min, or the database is unreachable |
| Database gate | `document_hub_uploads_open()` | uploads close by themselves 10 min after the last heartbeat — a dead scanner can never leave students uploading into a queue nobody empties |
| Hardening | unit file | unprivileged user, `NoNewPrivileges`, `ProtectSystem=strict`, `PrivateTmp`, `MemoryMax=512M`, only AF_UNIX/AF_INET(6) |

Set `ALERT_WEBHOOK_URL` to a Slack/Discord-compatible incoming webhook (POST `{"text": …}`). Add an external
heartbeat monitor as a second line: alert messages never contain keys, file names or student ids.

## 5. What was verified, and what was not

Verified in the build workspace with real ClamAV 1.5.5 and the real worker against a local Supabase stand-in:
self-test, clean/infected/active-content/renamed files, ClamAV down, signature database missing, scan hang (killed by
the new timeout), download failure, Supabase unreachable, stale heartbeat closing uploads, missing credentials
(21/21 — `NEXTWISE-DOCUMENT-HUB-SCANNER-TEST-REPORT.md`). The systemd units pass `systemd-analyze verify`.

Not verified: a real host, the real ClamAV signature feed (freshclam was blocked from the workspace; local test
signatures were used and are **not** for production), the `Dockerfile` (no Docker daemon was available), the
webhook alert reaching a real channel.
