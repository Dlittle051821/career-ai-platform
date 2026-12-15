"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { AlertTriangle, CheckCircle2, CircleDashed, Clock3, Eye, FileImage, FileText, Info, Loader2, RotateCcw, ShieldCheck, Upload, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { STAGE_LABEL, STATUS_LABEL, type DisplayStatus, type Stage } from "@/lib/document-hub/types";

/** Shared Document Hub UI, from the approved prototype (NEXTWISE-DOCUMENT-HUB-V1-PHASE1) using the site's tokens. */
export const STATUS_STYLE: Record<DisplayStatus, { cls: string; icon: typeof Clock3 }> = {
  not_uploaded: { cls: "bg-surface-alt text-text-soft border-border", icon: CircleDashed },
  uploading: { cls: "bg-info-light text-info border-info/20", icon: Loader2 },
  submitted: { cls: "bg-info-light text-info border-info/20", icon: Upload },
  under_review: { cls: "bg-intelligence-light text-intelligence-strong border-intelligence/30", icon: Eye },
  accepted_for_counselling: { cls: "bg-success-light text-success border-success/20", icon: CheckCircle2 },
  replacement_required: { cls: "bg-warning-light text-warning border-warning/25", icon: RotateCcw },
};

export function StatusBadge({ status }: { status: DisplayStatus }) {
  const { cls, icon: Icon } = STATUS_STYLE[status];
  return (
    <span data-status={status} className={cn("inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-semibold", cls)}>
      <Icon aria-hidden="true" className={cn("h-3.5 w-3.5", status === "uploading" && "animate-spin motion-reduce:animate-none")} />
      {STATUS_LABEL[status]}
    </span>
  );
}

export function StageTag({ stage }: { stage: Stage }) {
  const cls =
    stage === "first_review" ? "bg-secondary-light text-secondary-dark" : stage === "applications" ? "bg-intelligence-light text-intelligence-strong" : "bg-surface-alt text-muted";
  return <span className={cn("inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-semibold", cls)}>{STAGE_LABEL[stage]}</span>;
}

export function FileIcon({ mime, className }: { mime?: string | null; className?: string }) {
  const Icon = mime === "image/jpeg" || mime === "image/png" ? FileImage : FileText;
  return (
    <span className={cn("flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-secondary-light text-secondary-dark", className)}>
      <Icon aria-hidden="true" className="h-5 w-5" />
    </span>
  );
}

export function Ring({ done, total, size = 64 }: { done: number; total: number; size?: number }) {
  const r = size / 2 - 5;
  const c = 2 * Math.PI * r;
  const f = total ? done / total : 0;
  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden="true" className="shrink-0 -rotate-90">
      <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--color-surface-alt)" strokeWidth="7" />
      <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--brand-ocean)" strokeWidth="7" strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * (1 - f)} style={{ transition: "stroke-dashoffset .5s ease-out" }} />
    </svg>
  );
}

const FOCUSABLE = 'a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),iframe,[tabindex]:not([tabindex="-1"])';

/**
 * Responsive overlay: centred dialog on desktop, bottom sheet (or full screen) on phones. Focus moves to Close,
 * Tab stays inside, Escape closes, focus returns to the opener. Only overflow is locked while open — the page is
 * never scrolled, and nothing intercepts touch scrolling inside the dialog.
 */
export function Overlay({ open, onClose, title, children, wide = false, fullOnMobile = false, labelledBy }: {
  open: boolean;
  onClose: () => void;
  title?: ReactNode;
  children: ReactNode;
  wide?: boolean;
  fullOnMobile?: boolean;
  labelledBy?: string;
}) {
  const closeRef = useRef<HTMLButtonElement>(null);
  const boxRef = useRef<HTMLDivElement>(null);
  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onCloseRef.current = onClose;
  });
  useEffect(() => {
    if (!open) return;
    const opener = document.activeElement as HTMLElement | null;
    const prev = document.documentElement.style.overflow;
    document.documentElement.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onCloseRef.current();
      if (e.key !== "Tab" || !boxRef.current) return;
      const items = Array.from(boxRef.current.querySelectorAll<HTMLElement>(FOCUSABLE)).filter((el) => el.offsetParent !== null);
      if (!items.length) return;
      const first = items[0]!;
      const last = items[items.length - 1]!;
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    closeRef.current?.focus({ preventScroll: true });
    return () => {
      document.documentElement.style.overflow = prev;
      window.removeEventListener("keydown", onKey);
      opener?.focus?.({ preventScroll: true });
    };
  }, [open]);
  if (!open || typeof document === "undefined") return null;
  return createPortal(
    <div className="fixed inset-0 z-[60] flex items-end justify-center sm:items-center sm:p-6" role="presentation">
      <div className="dh-fade absolute inset-0 bg-[rgba(3,4,95,0.32)]" onClick={onClose} aria-hidden="true" />
      <div
        ref={boxRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={labelledBy}
        className={cn(
          "dh-sheet relative flex w-full flex-col overflow-hidden bg-surface shadow-lifted",
          fullOnMobile ? "h-[100dvh] sm:h-auto sm:max-h-[min(92vh,880px)]" : "max-h-[92dvh] sm:max-h-[min(92vh,880px)]",
          fullOnMobile ? "rounded-none sm:rounded-[var(--radius-card)]" : "rounded-t-[1.5rem] sm:rounded-[var(--radius-card)]",
          wide ? "sm:max-w-5xl" : "sm:max-w-lg",
        )}
      >
        <div className="flex shrink-0 items-center gap-3 border-b border-border px-5 py-3.5" style={{ paddingTop: fullOnMobile ? "max(0.875rem, env(safe-area-inset-top))" : undefined }}>
          <div className="min-w-0 flex-1">{title}</div>
          <button ref={closeRef} type="button" onClick={onClose} aria-label="Close" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-text-soft hover:bg-surface-alt">
            <X aria-hidden="true" className="h-5 w-5" />
          </button>
        </div>
        {children}
      </div>
    </div>,
    document.body,
  );
}

export function ProgressBar({ value, paused = false, className }: { value: number; paused?: boolean; className?: string }) {
  return (
    <div className={cn("h-2 w-full overflow-hidden rounded-full bg-surface-alt", className)} role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(value)}>
      <div className={cn("h-full rounded-full transition-[width] duration-200 ease-out", paused ? "bg-warning" : "bg-[var(--brand-ocean)]")} style={{ width: `${value}%` }} />
    </div>
  );
}

export type ToastTone = "success" | "error" | "info";
export function Toast({ text, tone, onDone }: { text: string; tone: ToastTone; onDone: () => void }) {
  useEffect(() => {
    const t = setTimeout(onDone, 4200);
    return () => clearTimeout(t);
  }, [onDone, text]);
  if (typeof document === "undefined") return null;
  return createPortal(
    <div className="pointer-events-none fixed inset-x-0 top-20 z-[70] flex justify-center px-4" aria-live="polite">
      <div className="dh-toast pointer-events-auto flex max-w-md items-center gap-2.5 rounded-full border border-border bg-surface px-4 py-2.5 text-sm font-medium text-text shadow-lifted">
        {tone === "success" ? <CheckCircle2 aria-hidden="true" className="h-4 w-4 shrink-0 text-success" /> : tone === "error" ? <AlertTriangle aria-hidden="true" className="h-4 w-4 shrink-0 text-error" /> : <Info aria-hidden="true" className="h-4 w-4 shrink-0 text-info" />}
        {text}
      </div>
    </div>,
    document.body,
  );
}

export function SecureNote({ children }: { children: ReactNode }) {
  return (
    <p className="flex items-start gap-2 text-xs leading-relaxed text-muted">
      <ShieldCheck aria-hidden="true" className="mt-0.5 h-3.5 w-3.5 shrink-0 text-secondary-dark" />
      <span>{children}</span>
    </p>
  );
}

export function ErrorNote({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div role="alert" className="dh-rise rounded-2xl border border-error/25 bg-error-light p-3.5 text-sm text-error">
      <p className="font-semibold">{title}</p>
      <p className="mt-1 text-[13px] leading-relaxed">{children}</p>
    </div>
  );
}
