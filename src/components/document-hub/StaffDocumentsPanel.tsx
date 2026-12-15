"use client";

import { useCallback, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Check, Clock3, Eye, FileUp, History, Lock, Plus, RotateCcw, Send, Trash2, Undo2 } from "lucide-react";
import { Card } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { cn } from "@/lib/utils";
import {
  staffFinishShareUploadAction,
  staffOpenDocumentAction,
  staffPublishShareAction,
  staffRemoveRequirementAction,
  staffReviewDocumentAction,
  staffSetRequirementAction,
  staffStartShareAction,
  staffWithdrawShareAction,
} from "@/lib/document-hub/staff-actions";
import { formatBytes, fileTypeLabel } from "@/lib/document-hub/file-check";
import { newRequestKey, uploadToStorage } from "@/lib/document-hub/browser-upload";
import { buildRequirementCards, formatDate, stageProgress, type RequirementCardModel } from "@/lib/document-hub/presentation";
import {
  OUTCOME_LABEL,
  SHARED_TYPE_OPTIONS,
  STAGE_LABEL,
  STATUS_LABEL,
  STUDENT_TYPE_OPTIONS,
  type DocumentStatus,
  type HubSnapshot,
  type SharedDocument,
  type Stage,
} from "@/lib/document-hub/types";
import { FilePicker, type PickedFile } from "./FilePicker";
import { PreviewDialog, type PreviewItem } from "./PreviewDialog";
import { ErrorNote, FileIcon, Overlay, ProgressBar, SecureNote, StageTag, StatusBadge, Toast, type ToastTone } from "./ui";
import "./document-hub.css";

export interface StaffApplicationOption {
  id: string;
  universityId: string | null;
  universityName: string | null;
  programmeName: string | null;
  stageLabel: string;
}

const input = "mt-1.5 h-11 w-full rounded-xl border border-border-strong/50 bg-surface px-3 text-sm text-text focus-visible:border-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/25";
const textarea = "mt-1.5 w-full rounded-xl border border-border-strong/50 bg-surface px-3 py-2.5 text-sm text-text focus-visible:border-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/25";

function ReasonDialog({ title, subtitle, label, help, cta, open, onClose, onSend, busy }: {
  title: string; subtitle: string; label: string; help: string; cta: string; open: boolean; busy: boolean; onClose: () => void; onSend: (text: string) => void;
}) {
  const [text, setText] = useState("");
  return (
    <Overlay open={open} onClose={onClose} labelledBy="reason-title" title={<div><p id="reason-title" className="font-display text-base font-semibold text-primary">{title}</p><p className="truncate text-xs text-muted">{subtitle}</p></div>}>
      <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-5 py-5">
        <label className="block">
          <span className="text-sm font-semibold text-text">{label}</span>
          <span className="block text-xs text-muted">{help}</span>
          <textarea data-testid="reason-input" value={text} onChange={(e) => setText(e.target.value)} rows={4} maxLength={1000} className={textarea} />
        </label>
      </div>
      <div className="flex shrink-0 justify-end gap-2 border-t border-border px-5 py-3.5">
        <Button variant="ghost" onClick={onClose}>Cancel</Button>
        <Button data-testid="reason-send" disabled={busy || text.trim().length < 10} onClick={() => onSend(text.trim())}>{cta}</Button>
      </div>
    </Overlay>
  );
}

function ShareUploadDialog({ open, onClose, studentId, applications, onDone, say }: {
  open: boolean; onClose: () => void; studentId: string; applications: StaffApplicationOption[]; onDone: () => void; say: (t: string, tone: ToastTone) => void;
}) {
  const [type, setType] = useState(SHARED_TYPE_OPTIONS[0]!.key);
  const [appId, setAppId] = useState<string>(applications[0]?.id ?? "");
  const [issuerType, setIssuerType] = useState<"university" | "nextwise" | "other">("university");
  const [issuerName, setIssuerName] = useState(applications[0]?.universityName ?? "");
  const [title, setTitle] = useState("");
  const [programme, setProgramme] = useState(applications[0]?.programmeName ?? "");
  const [note, setNote] = useState("");
  const [picked, setPicked] = useState<PickedFile | null>(null);
  const [progress, setProgress] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [key] = useState(() => newRequestKey());
  const opt = SHARED_TYPE_OPTIONS.find((t) => t.key === type)!;
  const app = applications.find((a) => a.id === appId) ?? null;
  const admission = opt.category === "university_admission";
  const chooseApp = (id: string) => {
    setAppId(id);
    const a = applications.find((x) => x.id === id);
    if (a) {
      setProgramme(a.programmeName ?? "");
      if (issuerType === "university") setIssuerName(a.universityName ?? "");
    }
  };
  const chooseType = (k: string) => {
    setType(k);
    const o = SHARED_TYPE_OPTIONS.find((t) => t.key === k)!;
    if (o.category === "nextwise_report") {
      setIssuerType("nextwise");
      setIssuerName("Nextwise");
    } else if (issuerType === "nextwise" && o.category === "university_admission") {
      setIssuerType("university");
      setIssuerName(app?.universityName ?? "");
    }
  };
  const ready = picked?.result.ok && title.trim().length >= 3 && issuerName.trim().length >= 2 && (!admission || !!app?.universityId);
  const submit = async () => {
    if (!picked?.result.ok || !picked.result.mime) return;
    setError(null);
    setProgress(0);
    const s = await staffStartShareAction({
      studentId, documentType: type, title: title.trim(), issuerType, issuerName: issuerName.trim(),
      universityId: app?.universityId ?? null, applicationId: app?.id ?? null, programme: programme.trim() || null, note: note.trim() || null,
      fileName: picked.file.name, mime: picked.result.mime, size: picked.file.size, idempotencyKey: key,
    });
    if (!s.ok) { setProgress(null); setError(s.error); return; }
    try {
      await uploadToStorage({ bucket: s.data.bucket, path: s.data.path }, picked.file, picked.result.mime, (f) => setProgress(f * 95));
    } catch (e) { setProgress(null); setError(e instanceof Error ? e.message : "The upload did not complete."); return; }
    const f = await staffFinishShareUploadAction(studentId, s.data.intentId);
    if (!f.ok) { setProgress(null); setError(f.error); return; }
    setProgress(100);
    say("Saved as a draft. You can publish it once the security check has finished.", "success");
    onDone();
    onClose();
  };
  return (
    <Overlay open={open} onClose={onClose} labelledBy="share-title" title={<div><p id="share-title" className="font-display text-base font-semibold text-primary">Upload for student</p><p className="text-xs text-muted">Saved as a draft. The student sees nothing until you publish it.</p></div>}>
      <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-5 py-5">
        <label className="block"><span className="text-sm font-semibold text-text">Document type</span>
          <select className={input} value={type} onChange={(e) => chooseType(e.target.value)} data-testid="share-type">
            {SHARED_TYPE_OPTIONS.map((t) => <option key={t.key} value={t.key}>{t.label}</option>)}
          </select>
        </label>
        <label className="block"><span className="text-sm font-semibold text-text">Application {admission ? "" : "(optional)"}</span>
          <select className={input} value={appId} onChange={(e) => chooseApp(e.target.value)} data-testid="share-application">
            {!admission ? <option value="">Not linked to an application</option> : null}
            {applications.map((a) => <option key={a.id} value={a.id}>{a.universityName ?? "University not set"}{a.programmeName ? ` — ${a.programmeName}` : ""} ({a.stageLabel})</option>)}
          </select>
          {admission && applications.length === 0 ? <span className="mt-1 block text-xs text-warning">Admission documents must be linked to one of the student&apos;s applications. Add the application first.</span> : null}
        </label>
        <div className="grid gap-3 sm:grid-cols-[10rem_1fr]">
          <label className="block"><span className="text-sm font-semibold text-text">Issued by</span>
            <select className={input} value={issuerType} onChange={(e) => { const v = e.target.value as typeof issuerType; setIssuerType(v); setIssuerName(v === "nextwise" ? "Nextwise" : v === "university" ? app?.universityName ?? "" : ""); }}>
              <option value="university">University</option><option value="nextwise">Nextwise</option><option value="other">Other organisation</option>
            </select>
          </label>
          <label className="block"><span className="text-sm font-semibold text-text">Issuer name</span>
            <input className={input} value={issuerName} onChange={(e) => setIssuerName(e.target.value)} maxLength={200} data-testid="share-issuer" />
          </label>
        </div>
        <label className="block"><span className="text-sm font-semibold text-text">Title shown to the student</span>
          <input className={input} value={title} onChange={(e) => setTitle(e.target.value)} maxLength={200} placeholder={opt.label} data-testid="share-title-input" />
        </label>
        <label className="block"><span className="text-sm font-semibold text-text">Programme (optional)</span>
          <input className={input} value={programme} onChange={(e) => setProgramme(e.target.value)} maxLength={200} />
        </label>
        <label className="block"><span className="text-sm font-semibold text-text">Note to the student (optional)</span>
          <textarea className={textarea} rows={2} value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} />
        </label>
        <FilePicker allowed={["application/pdf", "image/jpeg", "image/png"]} maxBytes={25 * 1024 * 1024} picked={picked} onPicked={setPicked} />
        {progress !== null ? <ProgressBar value={progress} /> : null}
        {error ? <ErrorNote title="Not saved">{error}</ErrorNote> : null}
        <SecureNote>Uploading never changes the application&apos;s stage or decision. Record those in the application itself.</SecureNote>
      </div>
      <div className="flex shrink-0 justify-end gap-2 border-t border-border px-5 py-3.5">
        <Button variant="ghost" onClick={onClose}>Cancel</Button>
        <Button data-testid="share-save" disabled={!ready || progress !== null} onClick={submit} icon={<FileUp aria-hidden="true" className="h-4 w-4" />}>Save draft</Button>
      </div>
    </Overlay>
  );
}

function PublishDialog({ doc, studentName, studentId, onClose, onPreview, onDone, say }: {
  doc: SharedDocument | null; studentName: string; studentId: string; onClose: () => void; onPreview: (d: SharedDocument) => void; onDone: () => void; say: (t: string, tone: ToastTone) => void;
}) {
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const clean = doc?.current_file?.scan_status === "clean";
  return (
    <Overlay open={!!doc} onClose={() => { setConfirm(false); onClose(); }} labelledBy="pub-title" title={<div><p id="pub-title" className="font-display text-base font-semibold text-primary">Preview &amp; publish</p><p className="truncate text-xs text-muted">{doc?.title}</p></div>}>
      {doc ? (
        <>
          <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-5 py-5">
            <dl className="grid gap-2 text-sm">
              {[["Document", doc.label], ["Issued by", doc.issuer_name], ["University", doc.university_name ?? "—"], ["Programme", doc.programme ?? "—"], ["Saved", formatDate(doc.created_at)]].map(([k, v]) => (
                <div key={k} className="flex gap-2"><dt className="w-28 shrink-0 text-muted">{k}</dt><dd className="font-medium text-text">{v}</dd></div>
              ))}
            </dl>
            {clean ? (
              <Button variant="outline" size="sm" onClick={() => onPreview(doc)} icon={<Eye aria-hidden="true" className="h-4 w-4" />}>Preview the file</Button>
            ) : (
              <p className="flex items-center gap-2 rounded-xl bg-info-light px-3 py-2 text-sm text-info"><Clock3 aria-hidden="true" className="h-4 w-4" />The security check is still running. Publish becomes available when it passes.</p>
            )}
            <label className="flex items-start gap-3 rounded-2xl border border-border p-3.5 text-sm">
              <input type="checkbox" checked={confirm} onChange={(e) => setConfirm(e.target.checked)} className="mt-0.5 h-5 w-5" data-testid="confirm-recipient" />
              <span>I confirm this document is for <strong>{studentName}</strong> and should be shown in their Document Hub. They will get a notification.</span>
            </label>
          </div>
          <div className="flex shrink-0 justify-end gap-2 border-t border-border px-5 py-3.5">
            <Button variant="ghost" onClick={onClose}>Cancel</Button>
            <Button data-testid="publish" disabled={!confirm || !clean || busy} icon={<Send aria-hidden="true" className="h-4 w-4" />}
              onClick={async () => {
                setBusy(true);
                const r = await staffPublishShareAction(studentId, doc.id, studentId);
                setBusy(false);
                if (!r.ok) return say(r.error, "error");
                say(r.data.replayed ? "Already published." : `Published to ${studentName}.`, "success");
                setConfirm(false);
                onDone();
                onClose();
              }}>Publish</Button>
          </div>
        </>
      ) : null}
    </Overlay>
  );
}

export function StaffDocumentsPanel({ studentId, studentName, snapshot, applications, canReview, canShare, canWithdraw }: {
  studentId: string; studentName: string; snapshot: HubSnapshot; applications: StaffApplicationOption[]; canReview: boolean; canShare: boolean; canWithdraw: boolean;
}) {
  const router = useRouter();
  const [toast, setToast] = useState<{ text: string; tone: ToastTone } | null>(null);
  const say = useCallback((text: string, tone: ToastTone) => setToast({ text, tone }), []);
  const [preview, setPreview] = useState<PreviewItem | null>(null);
  const [replaceFor, setReplaceFor] = useState<RequirementCardModel | null>(null);
  const [withdrawFor, setWithdrawFor] = useState<SharedDocument | null>(null);
  const [publishFor, setPublishFor] = useState<SharedDocument | null>(null);
  const [share, setShare] = useState(false);
  const [busy, setBusy] = useState(false);
  const [historyFor, setHistoryFor] = useState<string | null>(null);
  const [reqType, setReqType] = useState(STUDENT_TYPE_OPTIONS[0]!.key);
  const [reqStage, setReqStage] = useState<Stage>("applications");
  const [reqApp, setReqApp] = useState("");
  const [reqNote, setReqNote] = useState("");
  const cards = useMemo(() => buildRequirementCards(snapshot), [snapshot]);
  const { done, total } = stageProgress(snapshot);
  const toReview = cards.filter((c) => c.document?.current_file_id && ["submitted", "under_review"].includes(c.status) && !c.scanning).length;
  const open = useCallback((fileId: string, download: boolean) => staffOpenDocumentAction(fileId, download), []);
  const refresh = () => router.refresh();

  const review = async (c: RequirementCardModel, to: DocumentStatus, message: string | null = null) => {
    if (!c.document?.current_file_id) return;
    setBusy(true);
    const r = await staffReviewDocumentAction({ studentId, documentId: c.document.id, fileId: c.document.current_file_id, toStatus: to, message });
    setBusy(false);
    if (!r.ok) return say(r.error, "error");
    say(`${c.label}: ${STATUS_LABEL[to]}`, "success");
    setReplaceFor(null);
    refresh();
  };
  const previewCard = (c: RequirementCardModel) => {
    const f = c.document?.files.find((x) => x.id === c.document?.current_file_id);
    if (f) setPreview({ title: c.label, fileId: f.id, fileName: f.file_name, mime: f.mime, sizeLabel: `${fileTypeLabel(f.mime)} · ${formatBytes(f.size)}`, meta: [["Status", STATUS_LABEL[c.status]], ["Version", `Version ${f.version}`], ["Uploaded", formatDate(f.uploaded_at)]] });
  };
  const previewShared = (d: SharedDocument) => {
    const f = d.current_file;
    if (f) setPreview({ title: d.title, fileId: f.id, fileName: f.file_name, mime: f.mime, sizeLabel: `${fileTypeLabel(f.mime)} · ${formatBytes(f.size)}`, meta: [["Issued by", d.issuer_name], ["Visibility", d.visibility]] });
  };
  const addRequirement = async (mode: "require" | "waive") => {
    setBusy(true);
    const r = await staffSetRequirementAction({ studentId, documentType: reqType, applicationId: reqApp || null, stage: reqStage, mode, note: reqNote.trim() || null });
    setBusy(false);
    if (!r.ok) return say(r.error, "error");
    say(mode === "require" ? "Added to the student's checklist." : "Waived for this student.", "success");
    setReqNote("");
    refresh();
  };

  return (
    <Card className="mb-6" id="documents">
      <div className="flex flex-wrap items-start gap-3">
        <div className="min-w-0 flex-1">
          <h2 className="text-base font-semibold text-primary">Document Hub</h2>
          <p className="mt-1 text-sm text-muted">
            {total ? `${done} of ${total} first-review documents submitted` : "No first-review documents required"} · {toReview} waiting for review
            {snapshot.uploads_open ? "" : " · Uploads are closed (scanner not running or uploads not enabled)"}
          </p>
        </div>
        {canShare ? <Button size="sm" onClick={() => setShare(true)} disabled={!snapshot.uploads_open} data-testid="upload-for-student" icon={<FileUp aria-hidden="true" className="h-4 w-4" />}>Upload for student</Button> : null}
      </div>

      <ul className="mt-4 divide-y divide-border rounded-2xl border border-border" data-testid="staff-checklist">
        {cards.map((c) => {
          const f = c.document?.files.find((x) => x.id === c.document?.current_file_id);
          const clean = f?.scan_status === "clean";
          return (
            <li key={c.key} className="px-3.5 py-3">
              <div className="flex flex-wrap items-center gap-3">
                <FileIcon mime={f?.mime} className={cn("h-9 w-9", !f && "bg-surface-alt text-muted")} />
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold text-text">{c.label}{c.document?.variant ? <span className="font-normal text-muted"> · {c.document.variant}</span> : null}</p>
                  <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-muted">
                    {c.orphan ? <span>No longer on the checklist</span> : <StageTag stage={c.stage} />}
                    {f ? <span>v{f.version} · {formatDate(f.uploaded_at)}</span> : null}
                    {c.scanning ? <span className="inline-flex items-center gap-1 text-info"><Clock3 aria-hidden="true" className="h-3 w-3" />Security check running</span> : null}
                  </div>
                </div>
                <StatusBadge status={c.status} />
              </div>
              {f && clean ? (
                <div className="mt-2.5 flex flex-wrap gap-2 pl-12">
                  <Button size="sm" variant="outline" onClick={() => previewCard(c)} icon={<Eye aria-hidden="true" className="h-4 w-4" />}>Preview</Button>
                  {canReview && c.status === "submitted" ? <Button size="sm" variant="ghost" disabled={busy} onClick={() => review(c, "under_review")}>Mark under review</Button> : null}
                  {canReview && (c.status === "submitted" || c.status === "under_review") ? <Button size="sm" variant="secondary" disabled={busy} onClick={() => review(c, "accepted_for_counselling")} icon={<Check aria-hidden="true" className="h-4 w-4" />}>Accept for counselling</Button> : null}
                  {canReview && c.status !== "replacement_required" ? <Button size="sm" variant="ghost" disabled={busy} onClick={() => setReplaceFor(c)} icon={<RotateCcw aria-hidden="true" className="h-4 w-4" />}>Request replacement</Button> : null}
                  {c.document && (c.document.files.length > 1 || (c.document.reviews?.length ?? 0) > 0) ? (
                    <button type="button" className="inline-flex min-h-[36px] items-center gap-1.5 px-2 text-xs font-semibold text-secondary-dark" aria-expanded={historyFor === c.key} onClick={() => setHistoryFor(historyFor === c.key ? null : c.key)}>
                      <History aria-hidden="true" className="h-3.5 w-3.5" />History
                    </button>
                  ) : null}
                </div>
              ) : null}
              {c.document?.correction_message && c.status === "replacement_required" ? <p className="mt-2 pl-12 text-xs text-warning">Asked: {c.document.correction_message}</p> : null}
              {historyFor === c.key && c.document ? (
                <div className="dh-rise mt-3 grid gap-3 pl-12 text-xs sm:grid-cols-2">
                  <ol className="space-y-1.5">
                    {c.document.files.map((v) => (
                      <li key={v.id} className="flex gap-2">
                        <span className="font-semibold text-text">v{v.version}</span>
                        <span className="min-w-0 flex-1 truncate text-text-soft">{v.file_name} · {formatDate(v.uploaded_at)}</span>
                        <span className="text-muted">{v.id === c.document?.current_file_id ? "Current" : OUTCOME_LABEL[v.outcome]}</span>
                        {v.scan_status === "clean" && v.id !== c.document?.current_file_id ? <button type="button" className="font-semibold text-secondary-dark" onClick={() => setPreview({ title: `${c.label} v${v.version}`, fileId: v.id, fileName: v.file_name, mime: v.mime, sizeLabel: formatBytes(v.size), meta: [["Version", String(v.version)]] })}>Open</button> : null}
                      </li>
                    ))}
                  </ol>
                  <ol className="space-y-1.5">
                    {(c.document.reviews ?? []).map((r, i) => (
                      <li key={i} className="text-text-soft"><span className="font-semibold text-text">{STATUS_LABEL[r.to]}</span> · {formatDate(r.at)} · {r.role}{r.message ? ` — ${r.message}` : ""}</li>
                    ))}
                  </ol>
                </div>
              ) : null}
            </li>
          );
        })}
        {cards.length === 0 ? <li className="px-3.5 py-4 text-sm text-muted">Nothing on this student&apos;s checklist yet.</li> : null}
      </ul>

      {canReview ? (
        <details className="mt-4 rounded-2xl border border-border p-3.5">
          <summary className="cursor-pointer text-sm font-semibold text-text">Change this student&apos;s checklist</summary>
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            <label className="block text-sm"><span className="font-semibold text-text">Document</span>
              <select className={input} value={reqType} onChange={(e) => setReqType(e.target.value)}>{STUDENT_TYPE_OPTIONS.map((t) => <option key={t.key} value={t.key}>{t.label}</option>)}</select>
            </label>
            <label className="block text-sm"><span className="font-semibold text-text">Needed for</span>
              <select className={input} value={reqStage} onChange={(e) => setReqStage(e.target.value as Stage)}>{(["first_review", "applications", "later", "optional"] as Stage[]).map((s) => <option key={s} value={s}>{STAGE_LABEL[s]}</option>)}</select>
            </label>
            <label className="block text-sm"><span className="font-semibold text-text">Application (optional)</span>
              <select className={input} value={reqApp} onChange={(e) => setReqApp(e.target.value)}><option value="">Any / not application-specific</option>{applications.map((a) => <option key={a.id} value={a.id}>{a.universityName ?? "University not set"}{a.programmeName ? ` — ${a.programmeName}` : ""}</option>)}</select>
            </label>
            <label className="block text-sm"><span className="font-semibold text-text">Note shown to the student (optional)</span>
              <input className={input} value={reqNote} onChange={(e) => setReqNote(e.target.value)} maxLength={300} />
            </label>
          </div>
          <div className="mt-3 flex flex-wrap gap-2">
            <Button size="sm" disabled={busy} onClick={() => addRequirement("require")} icon={<Plus aria-hidden="true" className="h-4 w-4" />}>Require</Button>
            <Button size="sm" variant="outline" disabled={busy} onClick={() => addRequirement("waive")}>Waive</Button>
          </div>
          {snapshot.requirements?.length ? (
            <ul className="mt-3 space-y-1.5 text-xs">
              {snapshot.requirements.map((q) => (
                <li key={q.id} className="flex items-center gap-2">
                  <span className="font-semibold text-text">{q.mode === "require" ? "Required" : "Waived"}</span>
                  <span className="text-text-soft">{STUDENT_TYPE_OPTIONS.find((t) => t.key === q.document_type)?.label ?? q.document_type} · {STAGE_LABEL[q.stage]}{q.note ? ` · ${q.note}` : ""}</span>
                  <button type="button" aria-label="Remove" className="ml-auto rounded-full p-1.5 text-muted hover:bg-surface-alt" onClick={async () => { const r = await staffRemoveRequirementAction(studentId, q.id); if (!r.ok) say(r.error, "error"); refresh(); }}><Trash2 aria-hidden="true" className="h-3.5 w-3.5" /></button>
                </li>
              ))}
            </ul>
          ) : null}
        </details>
      ) : null}

      <h3 className="mt-6 text-sm font-semibold text-primary">Shared with the student</h3>
      <ul className="mt-2 divide-y divide-border rounded-2xl border border-border" data-testid="staff-shared">
        {snapshot.shared.map((d) => (
          <li key={d.id} className="flex flex-wrap items-center gap-3 px-3.5 py-3">
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold text-text">{d.title}</p>
              <p className="text-xs text-muted">{d.label} · Issued by {d.issuer_name}{d.university_name && d.issuer_type !== "university" ? ` · ${d.university_name}` : ""} · {formatDate(d.published_at ?? d.created_at)}</p>
            </div>
            <span className={cn("rounded-full px-2.5 py-1 text-xs font-semibold", d.visibility === "published" ? "bg-success-light text-success" : d.visibility === "draft" ? "bg-surface-alt text-text-soft" : "bg-error-light text-error")}>
              {d.visibility === "draft" ? (d.current_file?.scan_status === "clean" ? "Draft · ready" : d.current_file ? "Draft · checking" : "Draft · no file") : d.visibility === "published" ? "Published" : "Withdrawn"}
            </span>
            {d.current_file?.scan_status === "clean" ? <Button size="sm" variant="ghost" onClick={() => previewShared(d)} icon={<Eye aria-hidden="true" className="h-4 w-4" />}>Preview</Button> : null}
            {canShare && d.visibility === "draft" ? <Button size="sm" onClick={() => setPublishFor(d)} icon={<Send aria-hidden="true" className="h-4 w-4" />}>Preview &amp; publish</Button> : null}
            {canWithdraw && d.visibility === "published" ? <Button size="sm" variant="ghost" onClick={() => setWithdrawFor(d)} icon={<Undo2 aria-hidden="true" className="h-4 w-4" />}>Withdraw</Button> : null}
          </li>
        ))}
        {snapshot.shared.length === 0 ? <li className="px-3.5 py-4 text-sm text-muted">Nothing shared yet.</li> : null}
      </ul>
      <div className="mt-4">
        <SecureNote>Every preview and download is recorded. Only admins and the active counsellor assigned to this student can open these files.</SecureNote>
      </div>
      <p className="mt-2 flex items-center gap-1.5 text-xs text-muted"><Lock aria-hidden="true" className="h-3 w-3" />&ldquo;Accepted for counselling&rdquo; is not an official academic or legal verification.</p>

      <ReasonDialog open={!!replaceFor} onClose={() => setReplaceFor(null)} busy={busy} title="Request a replacement" subtitle={replaceFor?.label ?? ""} label={`Message to ${studentName}`} help="Shown to the student on the document card. Say exactly what to change (at least 10 characters)." cta="Request replacement" onSend={(m) => replaceFor && review(replaceFor, "replacement_required", m)} />
      <ReasonDialog open={!!withdrawFor} onClose={() => setWithdrawFor(null)} busy={busy} title="Withdraw shared document" subtitle={withdrawFor?.title ?? ""} label="Reason (staff only)" help="The document disappears from the student's Hub. The record and its history are kept." cta="Withdraw"
        onSend={async (reason) => { if (!withdrawFor) return; setBusy(true); const r = await staffWithdrawShareAction(studentId, withdrawFor.id, reason); setBusy(false); if (!r.ok) return say(r.error, "error"); say("Withdrawn.", "success"); setWithdrawFor(null); refresh(); }} />
      {canShare ? <ShareUploadDialog key={share ? "open" : "closed"} open={share} onClose={() => setShare(false)} studentId={studentId} applications={applications} onDone={refresh} say={say} /> : null}
      <PublishDialog doc={publishFor} studentName={studentName} studentId={studentId} onClose={() => setPublishFor(null)} onPreview={previewShared} onDone={refresh} say={say} />
      <PreviewDialog item={preview} onClose={() => setPreview(null)} open={open} />
      {toast ? <Toast text={toast.text} tone={toast.tone} onDone={() => setToast(null)} /> : null}
    </Card>
  );
}
