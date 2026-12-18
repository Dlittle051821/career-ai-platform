# Document Hub V1.0 — Scanner Self-Test and Failure-Handling Report

Environment: build workspace, ClamAV 1.5.5 (`clamd` + `clamdscan --stdout -`), the real worker
(`scripts/document-hub/scanner.ts`, also run as the esbuild bundle `dist/document-scanner/scanner.mjs`), a local
Supabase stand-in backed by real PostgreSQL with migrations 0001–0022 + 0027. Date: 17 Dec 2026.

**Signature database:** `freshclam` could not reach `database.clamav.net` from the workspace, so two local test
signatures were used: the EICAR test file (by MD5) and a marker string inside a synthetic PDF. These prove the
pipeline end to end; they are **not** a production signature set. The host installer runs `freshclam` and repeats
the self-test with the official database before the worker starts.

## Defect found and fixed (minimal change)

| | |
|---|---|
| Defect | `scanner.ts` ran the scan command with no time limit. A hung `clamdscan` (stuck socket, overloaded daemon) blocked the worker forever: no further files processed, and — worse — the process stayed "alive" for the supervisor. |
| Demonstrated | stand-in command that never returns → worker still blocked after 20 s (`timeout 20` exit 124) |
| Fix | `DOCUMENT_SCANNER_TIMEOUT_MS` (default 120 s): the scan process is killed (SIGKILL) and the file gets an **error** verdict — it stays pending, is never marked clean, and is retried. Also: `--once` exits 1 on an unhealthy cycle; after every cycle the worker writes an atomic status file used by the health check; configurable interval; fatal errors exit 1 so systemd restarts it. |
| Re-test | hang → killed after the timeout, cycle unhealthy, file pending (F15); real ClamAV self-test still passes |

## Self-test (`--self-test`)

| Check | Expected | Actual |
|---|---|---|
| EICAR sample | detected | `self-test passed: EICAR detected, clean sample passed` (tsx and bundled builds) |
| Clean PDF | passes | as above |
| ClamAV unreachable | self-test FAILED, exit 1 | FAILED, exit 1 |
| Scan command hangs | self-test FAILED after the timeout, exit 1 | FAILED, exit 1 |

## Failure-handling tests (21)

| ID | Test | Result | Observed |
|---|---|---|---|
| F01 | healthy cycle exits 0 and reports 1 clean, 3 rejected | PASS | 2026-12-17T19:55:27.565Z cycle: healthy=true clean=1 rejected=3 errors=0 |
| F02 | clean PDF → clean, moved to student-documents | PASS |  |
| F03 | eicar → rejected, never in the clean bucket | PASS |  |
| F04 | active → rejected, never in the clean bucket | PASS |  |
| F05 | renamed → rejected, never in the clean bucket | PASS |  |
| F06 | marked PDF rejected by ClamAV itself (not by the PDF checks) | PASS |  |
| F07 | heartbeat recorded | PASS |  |
| F08 | health --local OK after a healthy cycle | PASS |  |
| F09 | health --remote OK (heartbeat fresh, no stuck files) | PASS | 2026-12-17T19:55:28.910Z OK heartbeat and queue OK |
| F10 | ClamAV down: cycle unhealthy, exit 1 | PASS | 2026-12-17T19:55:30.370Z cycle: healthy=false clean=0 rejected=0 errors=0 |
| F11 | ClamAV down: no heartbeat sent | PASS |  |
| F12 | ClamAV down: file stays pending (not marked clean) | PASS |  |
| F13 | ClamAV down: health --local alerts | PASS |  |
| F14 | no signature database: clamd does not start, cycle unhealthy, file pending | PASS | ERROR: Thu Dec 17 20:55:30 2026 -> Can't open file or directory |
| F15 | hanging scan: killed after the timeout, cycle unhealthy, file pending | PASS | 2026-12-17T19:55:41.792Z cycle: healthy=false clean=0 rejected=0 errors=0 |
| F16 | download failure: error counted, file pending; other files still processed | PASS | 2026-12-17T19:55:42.365Z cycle: healthy=true clean=1 rejected=0 errors=1 |
| F17 | Supabase unreachable: no crash loop, exit 1, nothing changed | PASS | 2026-12-17T19:55:42.871Z cycle failed: TypeError: fetch failed |
| F18 | health --remote alerts when the database is unreachable | PASS |  |
| F19 | heartbeat 11 min old: uploads closed (document_hub_uploads_open = false) | PASS |  |
| F20 | health --remote alerts on the stale heartbeat | PASS | 2026-12-17T19:56:04.839Z ALERT uploads are enabled but the scanner heartbeat is 11 min old — uploads are close |
| F21 | missing credentials: clear error, exit 1, key never printed | PASS |  |

Notes:
- F16: a single file that cannot be downloaded counts as an error, stays pending and is retried; the cycle is still
  healthy because the scanner itself works. If the file stays pending for 15 min the remote health check alerts.
- Oversize, unsupported type and extension/type mismatch are refused before anything is stored (database checks in
  `document_hub_check_file`, bucket limits) — covered by the database suite (test 5). Content that does not match its
  declared type is rejected by the worker (F05).
- The UI never spins forever: a pending file shows "security check running"; after 20 min it shows "taking longer than
  usual — you don't need to upload it again" (this release); uploads close by themselves after 10 min without a
  heartbeat and the page says uploads are paused.
