# Document Hub V1.0 — Privacy and Retention Decision Sheet

**Status: OPEN. Nothing on this sheet has been decided or approved.** Until every row in section 1 has a decision,
an owner and a date, production uploads stay disabled (`uploads_enabled = false`, switch not `on`).
This sheet records facts about the system and the questions to answer. It is not legal advice and claims no
compliance with any law or standard.

## Facts about the system (verified)

| Topic | Fact |
|---|---|
| What is stored | identity, academic, language, profile and application documents the student uploads; university letters staff share |
| Where | Supabase project in `eu-west-1` (Ireland), private buckets; scanner host region not yet chosen (EU recommended) |
| Who can open a file | the student; admins (`super_admin`/`admin`); the **active** counsellor assigned on the student's caseload. Not finance, not other counsellors, not other students. |
| Access logging | every file open, upload, review, publication and withdrawal is written to an append-only audit table (ids only, no file names or contents) |
| Links | signed links valid 120 s, created per request; no public URLs |
| Deletion today | nothing is deleted automatically; replaced and rejected versions are kept; deleting an auth account cascades its documents (audit trail kept) |
| Export today | no self-service export or deletion (roadmap P0-DH-05) |
| Scanning | files are read by the malware scanner on the scanner host (in memory) before anyone can open them |

## 1. Decisions required before production uploads

| # | Decision | Options to consider | Decision | Owner | Date |
|---|---|---|---|---|---|
| 1 | Retention of current documents | while the student is active + N months after last activity / end of service | _open_ | | |
| 2 | Retention of superseded and replaced versions | keep all / keep N months / delete on acceptance | _open_ | | |
| 3 | Retention of scanner-rejected files | delete from quarantine after N days (they are never openable) | _open_ | | |
| 4 | Retention of the audit trail | keep N years (needed to answer "who opened my file") | _open_ | | |
| 5 | Students who close their account or leave | delete documents / keep for N months / on request | _open_ | | |
| 6 | Requests for access, correction, export and deletion | who handles them, within how many days, by which process until P0-DH-05 exists | _open_ | | |
| 7 | Legal basis and notice | DPDP Act 2023 (India) notice/consent wording; GDPR where EU residents or EU universities are involved — reviewed by counsel | _open_ | | |
| 8 | Upload notice text in the dialog | approve current text or supply new wording | _open_ | | |
| 9 | Cross-border storage | is `eu-west-1` acceptable for Indian students' documents; scanner host region | _open_ | | |
| 10 | Staff access policy | all admins see all students, or need-based only | _open_ | | |
| 11 | Breach response | who is told, within what time, by whom | _open_ | | |

## 2. Sign-off

| Role | Name | Decision recorded in this sheet | Date |
|---|---|---|---|
| Founder / product owner | | | |
| Privacy owner / counsel | | | |

When this sheet is complete, record the commit of the updated sheet in the activation checklist (stage 6).
