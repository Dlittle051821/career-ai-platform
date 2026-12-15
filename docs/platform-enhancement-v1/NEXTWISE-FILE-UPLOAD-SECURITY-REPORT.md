# Document Hub V1.0 — File Upload Security Report

## 1. Accepted files

PDF, JPEG and PNG only, up to 25 MB (configurable per type and globally, never above 25 MB). The catalogue
(`document_types.allowed_mime_types`) is constrained in the database to these three; any other format needs a
security review and a new migration. HTML and SVG are never accepted, so they can never be rendered.

## 2. Checks and where they run

| Check | Browser | Server action | Database (reserve) | Database (finalise) | Scanner |
|---|:-:|:-:|:-:|:-:|:-:|
| Extension in the allowed list | ✓ | | ✓ | | |
| Extension matches declared MIME | ✓ | | ✓ | | |
| MIME in the type's allowed list | ✓ | ✓ | ✓ | | |
| Size > 0 and ≤ limit | ✓ | | ✓ | | ✓ |
| File signature (first bytes) | ✓ | | | | ✓ |
| Stored size and type equal the reservation | | | | ✓ | ✓ |
| Document type on **this** student's checklist; slot; variant | | | ✓ | | |
| Ownership (auth.uid) | | | ✓ | ✓ | |
| Not accepted / no scan pending / rate limit 30 per hour | | | ✓ | ✓ | |
| PDF active content (JavaScript, launch, embedded files, rich media, XFA), encrypted, truncated | | | | | ✓ |
| Malware engine (ClamAV) with EICAR self-test every cycle | | | | | ✓ |

The browser check is for the student's benefit only; every control is repeated where the browser cannot
influence it. The display name is sanitised (no path separators or control characters, ≤ 200 chars) and is never
part of the storage path.

## 3. Storage layout

| Bucket | Public | Written by | Readable by |
|---|---|---|---|
| `document-quarantine` | no | the uploader, only at their reserved path `‹reservation›/‹random›` | nobody through the API (scanner via service role) |
| `student-documents` | no | the scanner only (service role) at `‹student-uuid›/‹file-uuid›` | the owner, the assigned active counsellor and admins, only for clean files, through 120 s signed links |

No UPDATE or DELETE storage policies exist for client roles: an uploaded file cannot be overwritten or removed
by the browser. Paths contain no names, emails or document types.

## 4. Malware handling (brief §15, §31)

The brief requires an operational scanning/quarantine mechanism before files become downloadable, or the feature
stays gated. Implemented:

- every file lands in quarantine with `scan_status = pending`; nothing pending or rejected can be previewed,
  downloaded or reviewed, and a shared document cannot be published until its file is clean;
- `scripts/document-hub/scanner.ts` (runs outside Vercel with ClamAV): EICAR self-test at the start of every cycle,
  heartbeat only when the engine passes, content checks, ClamAV, then move-to-clean or delete-and-reject;
- **uploads are closed unless `uploads_enabled` (default false) AND a heartbeat arrived in the last 10 minutes**.
  A stopped or broken scanner therefore closes uploads within 10 minutes; files already pending simply wait;
- a rejected file is deleted, the previous version and its counsellor feedback are restored, and the student is
  notified without technical detail;
- engine errors leave the file pending (never marked safe).

**Operational status: not running.** No scanner host exists yet, so in any environment uploads stay closed and
the student page says so. Deploying the scanner (a small VM or container with `clamav-daemon`, the service-role
key and the worker) is deployment phase 5 and roadmap P0-DH-01.

The existing `application_documents` uploads (0018) have **no** malware scanning and are downloadable
immediately. That predates this release and is not changed here; it is listed as P0-SEC-02 in the roadmap.

## 5. Preview safety

Images render in `<img>`. PDFs render in the browser's own viewer inside an iframe whose document comes from the
Storage origin, which is a different origin from the app, so a file can never script the Nextwise page. PDFs
with active content are rejected by the scanner before anyone can open them. Links use `no-referrer`. On phones
the PDF opens in the phone's own viewer ("Open the full document") with a Download button.

## 6. Retries and failures

- Reservation retries with the same request key return the same reservation (no duplicates).
- A transfer retry after the first attempt landed answers 409 and is treated as done.
- Finalise retries return the same file.
- An expired reservation cannot receive a file or be finalised; the scanner's cleanup expires abandoned
  reservations and deletes their quarantine copies after an hour.
- A failed upload never creates a document or a visible file (tested).

## 7. Tests

Database: validation (15), storage isolation (9), scan gate and access (31), expiry (3) — all passing.
Unit: signature sniffing, the three browser checks, active-content detection, encryption/truncation, scanner
decisions (clean → moved; malware, renamed file, active PDF → rejected and deleted; engine error → pending;
engine missing EICAR → no heartbeat), source guards (no service-role key or public URL in the web app code).
Not yet run: a real ClamAV against real uploads (needs the scanner host).
