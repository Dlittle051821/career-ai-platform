"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Building2, Check, ChevronDown, Clock3, Download, Eye, FileCheck2, History, ListChecks, MessageSquareText, RefreshCw, RotateCcw, Upload, WifiOff } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { cn } from "@/lib/utils";
import { BRAND_LOGO } from "@/config/site";
import {
  finishMyUploadAction,
  markDocumentNotificationsReadAction,
  openMyDocumentAction,
  startMyUploadAction,
} from "@/app/studio/documents/actions";
import { formatBytes, fileTypeLabel } from "@/lib/document-hub/file-check";
import { buildRequirementCards, filterShared, formatDate, groupByCategory, needsAttention, stageProgress, type RequirementCardModel } from "@/lib/document-hub/presentation";
import { CATEGORY_LABEL, OUTCOME_LABEL, SHARED_FILTERS, STAGE_LABEL, STATUS_LABEL, type HubSnapshot, type SharedDocument, type SharedFilter, type Stage } from "@/lib/document-hub/types";
import { FilePicker, type PickedFile } from "./FilePicker";
import { PreviewDialog, downloadFile, type PreviewItem } from "./PreviewDialog";
import { useUploads, type UploadJob } from "./useUploads";
import { FileIcon, Overlay, ProgressBar, Ring, SecureNote, StageTag, StatusBadge, Toast, type ToastTone } from "./ui";
import "./document-hub.css";

type Tab = "yours" | "shared";

function RequirementCard({
  card,
  job,
  uploadsOpen,
  highlight,
  onUpload,
  onPreview,
  onDownload,
  onRetry,
  onCancel,
}: {
  card: RequirementCardModel;
  job: UploadJob | undefined;
  uploadsOpen: boolean;
  highlight: boolean;
  onUpload: (c: RequirementCardModel) => void;
  onPreview: (p: PreviewItem) => void;
  onDownload: (fileId: string) => void;
  onRetry: () => void;
  onCancel: () => void;
}) {
  const [history, setHistory] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (highlight) ref.current?.scrollIntoView({ block: "center", behavior: "smooth" });
  }, [highlight]);
  const doc = card.document;
  const cur = doc?.files.find((f) => f.id === doc.current_file_id) ?? null;
  const status = job ? "uploading" : card.status;
  const empty = status === "not_uploaded";
  const clean = cur?.scan_status === "clean";
  const preview = () =>
    cur &&
    onPreview({
      title: card.label,
      fileId: cur.id,
      fileName: cur.file_name,
      mime: cur.mime,
      sizeLabel: `${fileTypeLabel(cur.mime)} · ${formatBytes(cur.size)}`,
      meta: [
        ["Category", CATEGORY_LABEL[card.category]],
        ["Status", STATUS_LABEL[card.status]],
        ...(doc?.variant ? [["Type", doc.variant] as [string, string]] : []),
        ["Version", `Version ${cur.version}`],
        ["Uploaded", `${formatDate(cur.uploaded_at)} by ${cur.uploader_role === "student" ? "you" : "Nextwise"}`],
      ],
    });
  const uploadLabel = status === "replacement_required" ? "Upload new version" : empty ? "Upload" : "Replace";
  return (
    <div
      ref={ref}
      data-req={card.key}
      className={cn(
        "dh-rise flex flex-col rounded-[var(--radius-card)] border bg-surface p-4 transition-[box-shadow,border-color] duration-500 sm:p-5",
        empty ? "border-dashed border-border-strong/45" : "border-primary/10",
        status === "replacement_required" && "border-warning/35",
        highlight && "border-success/50 shadow-[0_0_0_4px_rgba(31,122,63,0.10)]",
      )}
    >
      <div className="flex items-start gap-3">
        <FileIcon mime={cur?.mime} className={empty ? "bg-surface-alt text-muted" : undefined} />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-1.5">
            <h4 className="min-w-0 text-[15px] font-semibold leading-snug text-text">{card.label}</h4>
            <StatusBadge status={status} />
          </div>
          <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted">
            {card.orphan ? <span className="rounded-full bg-surface-alt px-2 py-0.5 text-[11px] font-semibold">No longer required</span> : <StageTag stage={card.stage} />}
            {cur && !job ? (
              <span>
                {doc?.variant ? `${doc.variant} · ` : ""}
                {fileTypeLabel(cur.mime)} · {formatBytes(cur.size)} · Uploaded {formatDate(cur.uploaded_at)}
              </span>
            ) : null}
          </div>
        </div>
      </div>

      {empty && !job ? <p className="mt-3 text-sm leading-relaxed text-muted">{card.note ?? card.help ?? "Upload a clear copy — PDF, JPG or PNG."}</p> : null}

      {job ? (
        <div className="mt-4 space-y-2" data-testid="upload-progress">
          <div className="flex items-center justify-between gap-2 text-xs">
            <span className="truncate font-medium text-text">{job.fileName}</span>
            <span className="shrink-0 tabular-nums text-muted">{job.state === "paused" ? "Paused" : `${Math.round(job.progress)}%`}</span>
          </div>
          <ProgressBar value={job.progress} paused={job.state === "paused"} />
          {job.state === "paused" ? (
            <div role="alert" className="dh-rise flex flex-wrap items-center gap-2 rounded-xl bg-warning-light px-3 py-2.5 text-sm text-warning">
              <WifiOff aria-hidden="true" className="h-4 w-4 shrink-0" />
              <span className="flex-1 font-medium">{job.error}</span>
              <Button size="sm" variant="secondary" data-testid="retry-upload" onClick={onRetry} icon={<RefreshCw aria-hidden="true" className="h-3.5 w-3.5" />}>
                Retry
              </Button>
              <button type="button" className="text-xs font-semibold text-warning underline" onClick={onCancel}>
                Cancel
              </button>
            </div>
          ) : (
            <button type="button" className="text-xs font-semibold text-muted hover:text-text" onClick={onCancel}>
              Cancel upload
            </button>
          )}
        </div>
      ) : null}

      {card.scanning && !job ? (
        <p className="mt-3 flex items-center gap-2 rounded-xl bg-info-light px-3 py-2 text-xs font-medium text-info" data-testid="scan-pending">
          <Clock3 aria-hidden="true" className="h-3.5 w-3.5 shrink-0" />
          {cur && scanIsSlow(cur.uploaded_at)
            ? "Received and stored safely. The security check is taking longer than usual — you don't need to upload it again; it will open here as soon as the check finishes."
            : "Received. We're running a security check before it can be opened — usually a few minutes."}
        </p>
      ) : null}

      {doc?.correction_message && status === "replacement_required" ? (
        <div className="mt-4 flex gap-3 rounded-2xl border border-warning/25 bg-warning-light p-3.5" data-testid="feedback">
          <MessageSquareText aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0 text-warning" />
          <div className="text-sm">
            <p className="font-semibold text-text">Feedback from your counsellor</p>
            <p className="mt-0.5 leading-relaxed text-text-soft">{doc.correction_message}</p>
          </div>
        </div>
      ) : null}

      {!job ? (
        <div className="mt-4 flex flex-wrap items-center gap-2">
          {card.canUpload && (empty || status === "replacement_required") ? (
            <Button
              size="sm"
              variant={empty && card.stage !== "first_review" ? "outline" : "primary"}
              data-upload={card.key}
              disabled={!uploadsOpen}
              onClick={() => onUpload(card)}
              icon={status === "replacement_required" ? <RotateCcw aria-hidden="true" className="h-4 w-4" /> : <Upload aria-hidden="true" className="h-4 w-4" />}
            >
              {uploadLabel}
            </Button>
          ) : null}
          {cur && clean ? (
            <>
              <Button size="sm" variant="outline" data-preview={card.key} onClick={preview} icon={<Eye aria-hidden="true" className="h-4 w-4" />}>
                Preview
              </Button>
              <Button size="sm" variant="ghost" onClick={() => onDownload(cur.id)} aria-label={`Download ${card.label}`} icon={<Download aria-hidden="true" className="h-4 w-4" />}>
                Download
              </Button>
            </>
          ) : null}
          {card.canUpload && !empty && status !== "replacement_required" ? (
            <Button size="sm" variant="ghost" data-upload={card.key} disabled={!uploadsOpen} onClick={() => onUpload(card)} icon={<RotateCcw aria-hidden="true" className="h-4 w-4" />}>
              Replace
            </Button>
          ) : null}
          {doc && doc.files.length > 1 ? (
            <button
              type="button"
              onClick={() => setHistory((h) => !h)}
              aria-expanded={history}
              className="ml-auto inline-flex min-h-[40px] items-center gap-1.5 rounded-full px-2 text-xs font-semibold text-secondary-dark hover:bg-surface-alt"
            >
              <History aria-hidden="true" className="h-3.5 w-3.5" />
              {doc.files.length} versions
              <ChevronDown aria-hidden="true" className={cn("h-3.5 w-3.5 transition-transform", history && "rotate-180")} />
            </button>
          ) : null}
        </div>
      ) : null}

      {history && doc ? (
        <ol className="dh-rise mt-3 space-y-2 border-t border-border pt-3" data-testid="version-history">
          {doc.files.map((v) => (
            <li key={v.id} className="flex items-center gap-3 text-xs">
              <span className={cn("flex h-6 w-6 shrink-0 items-center justify-center rounded-full font-bold", v.id === doc.current_file_id ? "bg-secondary-light text-secondary-dark" : "bg-surface-alt text-muted")}>{v.version}</span>
              <span className="min-w-0 flex-1 truncate text-text">
                {v.file_name}
                <span className="text-muted"> · {formatDate(v.uploaded_at)}</span>
              </span>
              {v.scan_status === "clean" && v.id !== doc.current_file_id ? (
                <button type="button" className="shrink-0 font-semibold text-secondary-dark" onClick={() => onDownload(v.id)}>
                  Download
                </button>
              ) : null}
              <span className="shrink-0 text-muted">{v.id === doc.current_file_id ? "Current" : OUTCOME_LABEL[v.outcome]}</span>
            </li>
          ))}
        </ol>
      ) : null}
    </div>
  );
}

/** A scan still pending 20 minutes after upload means the scanner is delayed or down (uploads close on their own
 *  after 10 minutes without a heartbeat). The student is told plainly instead of seeing "a few minutes" forever. */
function scanIsSlow(uploadedAt: string): boolean {
  return Date.now() - Date.parse(uploadedAt) > 20 * 60 * 1000;
}

function issuerMark(name: string) {
  const words = name.replace(/[^A-Za-z ]/g, " ").split(/\s+/).filter((w) => w.length > 2 && !/^(the|and|of|for)$/i.test(w));
  return (words.slice(0, 2).map((w) => w[0]!.toUpperCase()).join("") || name.slice(0, 2)).toUpperCase();
}

function SharedCard({ doc, focus, onPreview, onDownload }: { doc: SharedDocument; focus: boolean; onPreview: (p: PreviewItem) => void; onDownload: (fileId: string) => void }) {
  const offer = doc.category === "university_admission";
  const ref = useRef<HTMLElement>(null);
  useEffect(() => {
    if (focus) ref.current?.scrollIntoView({ block: "center", behavior: "smooth" });
  }, [focus]);
  const f = doc.current_file;
  const fromNextwise = doc.issuer_type === "nextwise";
  const offerType = doc.offer_type === "conditional" ? "Conditional offer" : doc.offer_type === "unconditional" ? "Unconditional offer" : null;
  return (
    <article
      ref={ref}
      data-shared={doc.id}
      data-kind={doc.category}
      className={cn(
        "dh-rise relative overflow-hidden rounded-[var(--radius-card)] border bg-surface p-4 sm:p-5",
        offer ? "border-action/30 bg-gradient-to-br from-[var(--brand-coral-pale)]/70 via-surface to-surface" : "border-primary/10",
        focus && "shadow-[0_0_0_4px_rgba(255,77,109,0.16)]",
      )}
    >
      {offer ? <span aria-hidden="true" className="absolute inset-y-0 left-0 w-1 bg-action" /> : null}
      <div className="flex items-start gap-3.5">
        {fromNextwise ? (
          <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-border bg-surface" aria-hidden="true">
            {/* eslint-disable-next-line @next/next/no-img-element -- small static brand mark */}
            <img src={BRAND_LOGO.icon} alt="" className="h-7 w-auto" />
          </span>
        ) : (
          <span className={cn("flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border text-[13px] font-bold leading-none", offer ? "border-action/25 bg-surface text-action-strong" : "border-border bg-surface-alt text-text-soft")} aria-hidden="true">
            {issuerMark(doc.issuer_name)}
          </span>
        )}
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className={cn("text-xs font-semibold", offer ? "text-action-strong" : "text-secondary-dark")}>{doc.label}</span>
            {offerType ? <span className="rounded-full border border-action/25 px-2 py-0.5 text-[11px] font-semibold text-action-strong">{offerType}</span> : null}
          </div>
          <h4 className="mt-1 text-base font-semibold leading-snug text-text">{doc.title}</h4>
          <dl className="mt-2 grid gap-x-5 gap-y-1 text-[13px] sm:grid-cols-2">
            {doc.university_name ? (
              <div className="flex gap-1.5">
                <dt className="text-muted">University:</dt>
                <dd className="font-medium text-text">{doc.university_name}</dd>
              </div>
            ) : null}
            {doc.programme ? (
              <div className="flex gap-1.5">
                <dt className="text-muted">Programme:</dt>
                <dd className="font-medium text-text">{doc.programme}</dd>
              </div>
            ) : null}
            <div className="flex gap-1.5">
              <dt className="text-muted">Issued by:</dt>
              <dd className="font-medium text-text">{doc.issuer_name}</dd>
            </div>
            <div className="flex gap-1.5">
              <dt className="text-muted">Shared by:</dt>
              <dd className="font-medium text-text">Nextwise</dd>
            </div>
          </dl>
          <p className="mt-2 text-xs text-muted">
            Shared {formatDate(doc.published_at)}
            {f ? ` · ${fileTypeLabel(f.mime)} · ${formatBytes(f.size)}` : ""}
          </p>
          {doc.note ? <p className="mt-2 text-sm leading-relaxed text-text-soft">{doc.note}</p> : null}
          {f ? (
            <div className="mt-3.5 flex flex-wrap gap-2">
              <Button
                size="sm"
                variant={offer ? "primary" : "outline"}
                data-preview-shared={doc.id}
                onClick={() =>
                  onPreview({
                    title: doc.title,
                    fileId: f.id,
                    fileName: f.file_name,
                    mime: f.mime,
                    sizeLabel: `${fileTypeLabel(f.mime)} · ${formatBytes(f.size)}`,
                    meta: [
                      ["Document", doc.label],
                      ...(doc.university_name ? [["University", doc.university_name] as [string, string]] : []),
                      ...(doc.programme ? [["Programme", doc.programme] as [string, string]] : []),
                      ...(offerType ? [["Offer type", offerType] as [string, string]] : []),
                      ["Issued by", doc.issuer_name],
                      ["Shared by", "Nextwise"],
                      ["Shared", formatDate(doc.published_at)],
                    ],
                  })
                }
                icon={<Eye aria-hidden="true" className="h-4 w-4" />}
              >
                {offer ? "Preview Letter" : "Preview"}
              </Button>
              <Button size="sm" variant="outline" data-download-shared={doc.id} onClick={() => onDownload(f.id)} icon={<Download aria-hidden="true" className="h-4 w-4" />}>
                {offer ? "Download PDF" : "Download"}
              </Button>
              {doc.application_id ? (
                <Link href={`/applications/${doc.application_id}`} className="inline-flex min-h-[36px] items-center gap-1.5 rounded-full px-3 text-sm font-semibold text-secondary-dark hover:bg-surface-alt">
                  <Building2 aria-hidden="true" className="h-4 w-4" />
                  View Related Application
                </Link>
              ) : null}
            </div>
          ) : null}
        </div>
      </div>
    </article>
  );
}

const STAGES: Stage[] = ["first_review", "applications", "later", "optional"];

function ChecklistDialog({ open, onClose, cards, uploadsOpen, onUpload }: { open: boolean; onClose: () => void; cards: RequirementCardModel[]; uploadsOpen: boolean; onUpload: (c: RequirementCardModel) => void }) {
  return (
    <Overlay open={open} onClose={onClose} labelledBy="checklist-title" title={<p id="checklist-title" className="font-display text-base font-semibold text-primary">Your document checklist</p>}>
      <div className="min-h-0 flex-1 space-y-5 overflow-y-auto px-5 py-5" data-testid="checklist">
        <p className="text-sm leading-relaxed text-muted">Based on your profile, study plans and applications. We only ask for what&apos;s needed at each step — this list updates as your journey moves on.</p>
        {STAGES.map((g) => {
          const items = cards.filter((r) => r.stage === g && !r.orphan);
          if (!items.length) return null;
          return (
            <section key={g}>
              <h3 className="text-xs font-bold uppercase tracking-wide text-muted">{STAGE_LABEL[g]}</h3>
              <ul className="mt-2 divide-y divide-border rounded-2xl border border-border">
                {items.map((r) => {
                  const ok = ["submitted", "under_review", "accepted_for_counselling"].includes(r.status);
                  return (
                    <li key={r.key} className="flex items-center gap-3 px-3.5 py-3">
                      <span className={cn("flex h-6 w-6 shrink-0 items-center justify-center rounded-full", ok ? "bg-success-light text-success" : r.status === "replacement_required" ? "bg-warning-light text-warning" : "border border-dashed border-border-strong text-transparent")}>
                        {ok ? <Check aria-hidden="true" className="h-3.5 w-3.5" /> : r.status === "replacement_required" ? <RotateCcw aria-hidden="true" className="h-3.5 w-3.5" /> : null}
                      </span>
                      <span className="min-w-0 flex-1 text-sm text-text">{r.label}</span>
                      {(r.status === "not_uploaded" || r.status === "replacement_required") && r.canUpload && uploadsOpen ? (
                        <button
                          type="button"
                          className="shrink-0 rounded-full px-3 py-1.5 text-xs font-semibold text-secondary-dark hover:bg-surface-alt"
                          onClick={() => {
                            onClose();
                            onUpload(r);
                          }}
                        >
                          {r.status === "replacement_required" ? "Re-upload" : "Upload"}
                        </button>
                      ) : (
                        <span className="shrink-0 text-xs text-muted">{STATUS_LABEL[r.status]}</span>
                      )}
                    </li>
                  );
                })}
              </ul>
            </section>
          );
        })}
        {!cards.some((c) => !c.orphan) ? <p className="text-sm text-muted">Nothing is needed yet. Complete your profile and we&apos;ll tell you what to upload.</p> : null}
      </div>
    </Overlay>
  );
}

function UploadDialog({ card, onClose, onConfirm }: { card: RequirementCardModel | null; onClose: () => void; onConfirm: (card: RequirementCardModel, file: File, mime: string, variant: string | null) => void }) {
  // keyed by card in the parent, so every opening starts with fresh state
  const [picked, setPicked] = useState<PickedFile | null>(null);
  const [variant, setVariant] = useState<string>(card?.document?.variant ?? "");
  const replacing = !!card?.document?.current_file_id;
  const needsVariant = !!card && card.variants.length > 0;
  return (
    <Overlay
      open={!!card}
      onClose={onClose}
      labelledBy="upload-title"
      title={
        card ? (
          <div>
            <p id="upload-title" className="truncate font-display text-base font-semibold text-primary">
              {replacing ? "Upload a new version" : "Upload document"}
            </p>
            <p className="truncate text-xs text-muted">{card.label}</p>
          </div>
        ) : null
      }
    >
      {card ? (
        <>
          <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-5 py-5">
            {card.document?.correction_message && card.status === "replacement_required" ? (
              <div className="flex gap-3 rounded-2xl border border-warning/25 bg-warning-light p-3.5">
                <MessageSquareText aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0 text-warning" />
                <div className="text-sm">
                  <p className="font-semibold text-text">From your counsellor</p>
                  <p className="mt-0.5 leading-relaxed text-text-soft">{card.document.correction_message}</p>
                </div>
              </div>
            ) : null}
            {needsVariant ? (
              <label className="block">
                <span className="text-sm font-semibold text-text">Which document is this?</span>
                <select
                  value={variant}
                  onChange={(e) => setVariant(e.target.value)}
                  data-testid="variant-select"
                  className="mt-2 h-11 w-full rounded-xl border border-border-strong/50 bg-surface px-3 text-base text-text focus-visible:border-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/25 sm:text-sm"
                >
                  <option value="">Choose…</option>
                  {card.variants.map((v) => (
                    <option key={v} value={v}>
                      {v}
                    </option>
                  ))}
                </select>
              </label>
            ) : null}
            <FilePicker allowed={card.allowedMime} maxBytes={card.maxBytes} picked={picked} onPicked={setPicked} />
            {replacing ? <SecureNote>Your earlier version is kept in this document&apos;s history. It is not deleted.</SecureNote> : null}
            <SecureNote>
              Only you, your assigned Nextwise counsellor and authorised Nextwise admins can open this file. We collect it only to support your counselling and applications.
            </SecureNote>
          </div>
          <div className="flex shrink-0 justify-end gap-2 border-t border-border px-5 py-3.5" style={{ paddingBottom: "max(0.875rem, env(safe-area-inset-bottom))" }}>
            <Button variant="ghost" onClick={onClose}>
              Cancel
            </Button>
            <Button
              data-testid="confirm-upload"
              disabled={!picked?.result.ok || (needsVariant && !variant)}
              onClick={() => picked?.result.ok && picked.result.mime && onConfirm(card, picked.file, picked.result.mime, needsVariant ? variant : null)}
            >
              {replacing ? "Upload new version" : "Upload document"}
            </Button>
          </div>
        </>
      ) : null}
    </Overlay>
  );
}

export function DocumentHub({ snapshot, initialTab = "yours", focusId = null }: { snapshot: HubSnapshot; initialTab?: Tab; focusId?: string | null }) {
  const router = useRouter();
  const pathname = usePathname();
  const [tab, setTab] = useState<Tab>(initialTab);
  const [filter, setFilter] = useState<SharedFilter>("all");
  const [uploadFor, setUploadFor] = useState<RequirementCardModel | null>(null);
  const [preview, setPreview] = useState<PreviewItem | null>(null);
  const [checklist, setChecklist] = useState(false);
  const [toast, setToast] = useState<{ text: string; tone: ToastTone } | null>(null);
  const [focus, setFocus] = useState<string | null>(focusId);
  const say = useCallback((text: string, tone: ToastTone) => setToast({ text, tone }), []);
  const uploads = useUploads(
    useCallback((key: string, m: string) => {
      setFocus(key);
      say(m, "success");
    }, [say]),
    useCallback((m: string) => say(m, "error"), [say]),
  );

  useEffect(() => {
    // "#checklist" (Studio prompt's View Checklist) opens the checklist once the page is interactive
    if (window.location.hash !== "#checklist") return;
    const id = requestAnimationFrame(() => setChecklist(true));
    return () => cancelAnimationFrame(id);
  }, []);
  useEffect(() => {
    if (!focus) return;
    const t = setTimeout(() => setFocus(null), 6000);
    return () => clearTimeout(t);
  }, [focus]);
  // Opening the Shared tab marks its notifications read.
  const unreadShared = snapshot.notifications.filter((n) => !n.read && (n.kind === "document_shared" || n.kind === "admission_document"));
  useEffect(() => {
    if (tab !== "shared" || unreadShared.length === 0) return;
    void markDocumentNotificationsReadAction(unreadShared.map((n) => n.id)).then(() => router.refresh());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab]);

  const cards = useMemo(() => buildRequirementCards(snapshot), [snapshot]);
  const groups = useMemo(() => groupByCategory(cards), [cards]);
  const { done, total } = stageProgress(snapshot);
  const attention = needsAttention(snapshot);
  const shared = filterShared(snapshot.shared, filter);
  const highlightKey = focus && cards.find((c) => c.key === focus || c.document?.id === focus)?.key;

  const switchTab = (t: Tab) => {
    setTab(t);
    router.replace(t === "shared" ? `${pathname}?tab=shared` : pathname, { scroll: false });
  };
  const open = useCallback((fileId: string, download: boolean) => openMyDocumentAction(fileId, download), []);
  const onDownload = async (fileId: string) => {
    const err = await downloadFile(open, fileId);
    if (err) say(err, "error");
  };
  const confirmUpload = (card: RequirementCardModel, file: File, mime: string, variant: string | null) => {
    setUploadFor(null);
    uploads.start(card.key, file, mime, {
      start: (requestKey) =>
        startMyUploadAction({ documentType: card.documentType, applicationId: card.applicationId, slot: card.slot, variant, fileName: file.name, mime, size: file.size, requestKey }),
      finish: (intentId) => finishMyUploadAction(intentId),
    });
  };

  return (
    <div className="mx-auto max-w-5xl">
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <h1 className="text-2xl font-semibold text-primary sm:text-3xl">Your Document Hub</h1>
          <p className="mt-2 max-w-2xl text-base leading-relaxed text-muted">Keep your important documents organised, track what&apos;s needed and access files shared by your Nextwise team.</p>
        </div>
        {/* eslint-disable-next-line @next/next/no-img-element -- small static brand mark */}
        <img src={BRAND_LOGO.icon} alt="" aria-hidden="true" className="mt-1 hidden h-9 w-auto opacity-90 sm:block" />
      </div>

      <section aria-label="Checklist progress" className="mt-6 flex flex-col gap-4 rounded-[var(--radius-card)] border border-primary/10 bg-surface p-4 sm:flex-row sm:items-center sm:p-5">
        <div className="flex flex-1 items-center gap-4">
          <div className="relative">
            <Ring done={done} total={total} size={58} />
            <span className="absolute inset-0 flex items-center justify-center text-[13px] font-bold text-primary">
              {done}/{total}
            </span>
          </div>
          <div className="min-w-0">
            <p className="text-[15px] font-semibold text-text" data-testid="summary-count">
              {total ? `${done} of ${total} documents for your first counselling review submitted` : "No documents are needed for your first counselling review yet"}
            </p>
            <p className="mt-0.5 text-sm text-muted">
              {attention ? <span className="font-medium text-warning">{attention} needs a new version · </span> : null}
              {total && done === total ? "Ready for your counsellor's review" : "You can keep using every free Nextwise feature meanwhile"}
            </p>
          </div>
        </div>
        <Button variant="outline" size="sm" onClick={() => setChecklist(true)} icon={<ListChecks aria-hidden="true" className="h-4 w-4" />}>
          View checklist
        </Button>
      </section>

      {!snapshot.uploads_open ? (
        <p role="status" className="mt-4 flex items-start gap-2.5 rounded-2xl border border-info/20 bg-info-light px-4 py-3 text-sm text-info" data-testid="uploads-closed">
          <Clock3 aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0" />
          <span>Uploading is paused while we finish setting up secure document checks. Your checklist is ready, and your files stay available to view.</span>
        </p>
      ) : null}

      <div role="tablist" aria-label="Document areas" className="sticky top-16 z-20 -mx-4 mt-6 flex gap-1 border-b border-border bg-background/95 px-4 backdrop-blur sm:mx-0 sm:px-0">
        {(
          [
            ["yours", "Your Documents", snapshot.documents.filter((d) => d.current_file_id).length],
            ["shared", "Shared by Nextwise", snapshot.shared.length],
          ] as const
        ).map(([key, label, count]) => (
          <button
            key={key}
            role="tab"
            id={`tab-${key}`}
            aria-selected={tab === key}
            aria-controls={`panel-${key}`}
            data-tab={key}
            onClick={() => switchTab(key)}
            className={cn(
              "relative flex min-h-[48px] flex-1 items-center justify-center gap-1.5 whitespace-nowrap px-1.5 text-[14px] font-semibold transition-colors sm:flex-none sm:gap-2 sm:px-5 sm:text-[15px]",
              tab === key ? "text-primary" : "text-muted hover:text-text",
            )}
          >
            {label}
            <span className={cn("rounded-full px-2 py-0.5 text-xs", tab === key ? "bg-secondary-light text-secondary-dark" : "bg-surface-alt text-muted")}>{count}</span>
            {key === "shared" && unreadShared.length ? <span className="h-2 w-2 rounded-full bg-action" aria-label={`${unreadShared.length} new`} /> : null}
            <span aria-hidden="true" className={cn("absolute inset-x-3 -bottom-px h-[3px] rounded-full transition-opacity duration-200", tab === key ? "bg-action opacity-100" : "opacity-0")} />
          </button>
        ))}
      </div>

      {tab === "yours" ? (
        <div id="panel-yours" role="tabpanel" aria-labelledby="tab-yours" className="dh-fade mt-6 space-y-8">
          {groups.length ? (
            groups.map(({ category, cards: list }) => (
              <section key={category} aria-labelledby={`cat-${category}`}>
                <h3 id={`cat-${category}`} className="mb-3 font-display text-base font-semibold text-primary">
                  {CATEGORY_LABEL[category]}
                </h3>
                <div className="grid items-start gap-3 lg:grid-cols-2">
                  {list.map((c) => (
                    <RequirementCard
                      key={c.key}
                      card={c}
                      job={uploads.jobs[c.key]}
                      uploadsOpen={snapshot.uploads_open}
                      highlight={highlightKey === c.key}
                      onUpload={setUploadFor}
                      onPreview={setPreview}
                      onDownload={onDownload}
                      onRetry={() => uploads.retry(c.key)}
                      onCancel={() => uploads.cancel(c.key)}
                    />
                  ))}
                </div>
              </section>
            ))
          ) : (
            <div className="rounded-[var(--radius-card)] border border-dashed border-border-strong/45 bg-surface px-6 py-12 text-center" data-testid="yours-empty">
              <FileCheck2 aria-hidden="true" className="mx-auto h-8 w-8 text-muted" />
              <p className="mt-3 font-semibold text-text">Nothing to upload yet</p>
              <p className="mx-auto mt-1 max-w-sm text-sm text-muted">
                Complete your <Link href="/profile" className="font-semibold text-secondary-dark">profile</Link> — your checklist is built from your education and study plans.
              </p>
            </div>
          )}
          <SecureNote>
            Your files are private. Only you, your assigned Nextwise counsellor and authorised Nextwise admins can open them. &ldquo;Accepted for counselling&rdquo; means a file is suitable for Nextwise&apos;s review — it is not an official verification.
          </SecureNote>
        </div>
      ) : (
        <div id="panel-shared" role="tabpanel" aria-labelledby="tab-shared" className="dh-fade mt-6">
          <div className="flex flex-wrap gap-2" role="group" aria-label="Filter shared documents">
            {SHARED_FILTERS.map((f) => (
              <button
                key={f.key}
                type="button"
                aria-pressed={filter === f.key}
                data-filter={f.key}
                onClick={() => setFilter(f.key)}
                className={cn("min-h-[40px] rounded-full border px-3.5 text-sm font-semibold transition-colors", filter === f.key ? "border-primary bg-primary text-on-primary" : "border-border bg-surface text-text-soft hover:border-primary/40")}
              >
                {f.label}
              </button>
            ))}
          </div>
          <div className="mt-5 space-y-3">
            {shared.length ? (
              shared.map((d) => <SharedCard key={d.id} doc={d} focus={focus === d.id} onPreview={setPreview} onDownload={onDownload} />)
            ) : (
              <div className="rounded-[var(--radius-card)] border border-dashed border-border-strong/45 bg-surface px-6 py-12 text-center" data-testid="shared-empty">
                <FileCheck2 aria-hidden="true" className="mx-auto h-8 w-8 text-muted" />
                <p className="mt-3 font-semibold text-text">Nothing shared yet</p>
                <p className="mx-auto mt-1 max-w-sm text-sm text-muted">University letters, application updates and Nextwise reports for you will appear here. We&apos;ll let you know when something arrives.</p>
              </div>
            )}
          </div>
          <div className="mt-5">
            <SecureNote>Each document shows who issued it and who shared it. Nextwise shares university documents on the university&apos;s behalf; it does not issue admission decisions.</SecureNote>
          </div>
        </div>
      )}

      <UploadDialog key={uploadFor?.key ?? "closed"} card={uploadFor} onClose={() => setUploadFor(null)} onConfirm={confirmUpload} />
      <PreviewDialog item={preview} onClose={() => setPreview(null)} open={open} />
      <ChecklistDialog open={checklist} onClose={() => setChecklist(false)} cards={cards} uploadsOpen={snapshot.uploads_open} onUpload={setUploadFor} />
      {toast ? <Toast text={toast.text} tone={toast.tone} onDone={() => setToast(null)} /> : null}
    </div>
  );
}
