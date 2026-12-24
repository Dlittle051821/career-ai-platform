"use client";

import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";

/**
 * Toasts and confirmation dialogs for the Free Tools.
 *
 * Toasts live in a polite live region (role="status"), so screen readers hear
 * them without losing their place; errors use role="alert". The confirmation
 * dialog is the native <dialog> opened with showModal(), which traps focus,
 * closes on Escape and returns focus to the button that opened it.
 */

type Toast = { id: number; text: string; tone: "info" | "error" };

const ToastContext = createContext<(text: string, tone?: Toast["tone"]) => void>(() => {});

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const nextId = useRef(1);
  const push = useCallback((text: string, tone: Toast["tone"] = "info") => {
    const id = nextId.current++;
    setToasts((t) => [...t.slice(-2), { id, text, tone }]);
    window.setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), tone === "error" ? 9000 : 5000);
  }, []);
  return (
    <ToastContext.Provider value={push}>
      {children}
      <div className="ft-toasts">
        <div role="status" aria-live="polite" style={{ display: "contents" }}>
          {toasts
            .filter((t) => t.tone === "info")
            .map((t) => (
              <div key={t.id} className="ft-toast">
                <span>{t.text}</span>
                <button type="button" onClick={() => setToasts((x) => x.filter((y) => y.id !== t.id))} aria-label="Dismiss">
                  ×
                </button>
              </div>
            ))}
        </div>
        <div role="alert" style={{ display: "contents" }}>
          {toasts
            .filter((t) => t.tone === "error")
            .map((t) => (
              <div key={t.id} className="ft-toast" data-tone="error">
                <span>{t.text}</span>
                <button type="button" onClick={() => setToasts((x) => x.filter((y) => y.id !== t.id))} aria-label="Dismiss">
                  ×
                </button>
              </div>
            ))}
        </div>
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  return useContext(ToastContext);
}

export function ConfirmDialog({
  open,
  title,
  body,
  confirmLabel,
  onConfirm,
  onCancel,
  destructive,
}: {
  open: boolean;
  title: string;
  body: ReactNode;
  confirmLabel: string;
  onConfirm: () => void;
  onCancel: () => void;
  destructive?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);
  return (
    <dialog ref={ref} className="ft-dialog" aria-labelledby="ft-dialog-title" onCancel={(e) => (e.preventDefault(), onCancel())} onClose={() => open && onCancel()}>
      <div className="ft-dialog-body">
        <h2 id="ft-dialog-title">{title}</h2>
        <div>{typeof body === "string" ? <p>{body}</p> : body}</div>
        <div className="ft-actions">
          <button type="button" className="ft-btn" data-variant="outline" onClick={onCancel} autoFocus>
            Cancel
          </button>
          <button type="button" className="ft-btn" data-variant={destructive ? "danger" : "navy"} onClick={onConfirm}>
            {confirmLabel}
          </button>
        </div>
      </div>
    </dialog>
  );
}
