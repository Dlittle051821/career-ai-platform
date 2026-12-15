# Platform Enhancement V1.0 — Production Build Report

| Build | Command | Result |
|---|---|---|
| Release, switch off | `next build` (Next.js 16.4.5, Turbopack) | success, exit 0 |
| Release, switch on | `NEXT_PUBLIC_NEXTWISE_DOCUMENT_HUB=on next build` | success, exit 0; routes `/studio/documents` (dynamic) added |
| Changeset A only and baseline | `next build` | success (used for the performance comparison) |

- Homepage JavaScript transferred: 270,266 → 270,485 bytes (+219 B), 14 files in both.
- `.next/static` searched for `service_role`: **0 matches**. The web app never uses the service-role key; only
  the scanner (outside Vercel) does.
- No dependency added or upgraded; `package.json` gains one script (`test:db-document-hub`); lockfile unchanged.
- Environment variables: new optional `NEXT_PUBLIC_NEXTWISE_DOCUMENT_HUB` (unset = off). Scanner host only:
  `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `DOCUMENT_SCANNER_COMMAND`.
- Builds used placeholder Supabase values pointing at local test services; no real credentials were present.

## Installer verification
`Install-Nextwise-Platform-Enhancement-V1.ps1` could not be executed: downloading PowerShell into this workspace
was refused by an automatic safety check, and it was not attempted another way. Its Git steps (bundle verify,
prerequisite = baseline, fetch from bundle, ancestry, no merges, changed-file comparison, worktree creation) were
rehearsed with plain `git` on a fresh clone — see the package README. Run it first with `-DryRun`.
