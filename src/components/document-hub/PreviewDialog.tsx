"use client";

import { useEffect, useState } from "react";
import { Download, ExternalLink, Loader2, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/Button";
import type { HubResult } from "@/lib/supabase/document-hub";
import { ErrorNote, Overlay } from "./ui";

export interface PreviewItem {
  title: string;
  fileId: string;
  fileName: string;
  mime: string;
  sizeLabel: string;
  meta: [string, string][];
}

type Opener = (fileId: string, download: boolean) => Promise<HubResult<{ url: string; fileName: string; mime: string; expiresIn: number }>>;

/** Downloads through a fresh short-lived link (the server re-checks access and logs it). */
export async function downloadFile(open: Opener, fileId: string): Promise<string | null> {
  const r = await open(fileId, true);
  if (!r.ok) return r.error;
  const a = document.createElement("a");
  a.href = r.data.url;
  a.rel = "noopener noreferrer";
  document.body.appendChild(a);
  a.click();
  a.remove();
  return null;
}

/**
 * Preview through a short-lived signed link (120 s). Images render as <img>. PDFs render in the browser's own PDF
 * viewer inside an iframe whose document comes from the Storage origin — a different origin from the app, so the
 * file can never script the Nextwise page; files with active PDF content are rejected by the scanner before they can
 * be opened at all. HTML and SVG are never accepted, so they can never be rendered.
 */
export function PreviewDialog({ item, onClose, open }: { item: PreviewItem | null; onClose: () => void; open: Opener }) {
  return (
    <Overlay
      open={!!item}
      onClose={onClose}
      wide
      fullOnMobile
      labelledBy="preview-title"
      title={
        item ? (
          <div className="min-w-0">
            <p id="preview-title" className="truncate font-display text-base font-semibold text-primary">
              {item.title}
            </p>
            <p className="truncate text-xs text-muted">
              {item.fileName} · {item.sizeLabel}
            </p>
          </div>
        ) : null
      }
    >
      {item ? <PreviewBody key={item.fileId} item={item} onClose={onClose} open={open} /> : null}
    </Overlay>
  );
}

function PreviewBody({ item, onClose, open }: { item: PreviewItem; onClose: () => void; open: Opener }) {
  const [state, setState] = useState<{ url: string } | { error: string } | null>(null);
  const [downloadError, setDownloadError] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    void open(item.fileId, false).then((r) => live && setState(r.ok ? { url: r.data.url } : { error: r.error }));
    return () => {
      live = false;
    };
  }, [item.fileId, open]);
  const doDownload = async () => setDownloadError(await downloadFile(open, item.fileId));
  const isImage = item.mime === "image/jpeg" || item.mime === "image/png";
  return (
        <div className="flex min-h-0 flex-1 flex-col sm:flex-row">
          <div className="min-h-0 flex-1 overflow-y-auto bg-surface-alt p-3 sm:p-6" data-testid="preview-scroll">
            {!state ? (
              <div className="flex h-64 items-center justify-center text-sm text-muted">
                <Loader2 aria-hidden="true" className="mr-2 h-4 w-4 animate-spin motion-reduce:animate-none" />
                Opening securely…
              </div>
            ) : "error" in state ? (
              <ErrorNote title="This document can't be opened">{state.error}</ErrorNote>
            ) : isImage ? (
              // eslint-disable-next-line @next/next/no-img-element -- short-lived signed URL, not optimisable
              <img src={state.url} alt={`Preview of ${item.title}`} className="mx-auto w-full max-w-[720px] rounded-lg border border-border bg-white shadow-soft" draggable={false} referrerPolicy="no-referrer" />
            ) : (
              <>
                <iframe src={state.url} title={`Preview of ${item.title}`} referrerPolicy="no-referrer" className="hidden h-[72vh] w-full rounded-lg border border-border bg-white sm:block" data-testid="preview-frame" />
                <div className="flex flex-col items-center gap-3 py-10 text-center sm:hidden">
                  <p className="text-sm text-muted">PDFs open in your phone&apos;s own viewer, where you can zoom and scroll.</p>
                  <a href={state.url} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-[44px] items-center gap-2 rounded-full border border-border bg-surface px-4 text-sm font-semibold text-primary" data-testid="preview-open-full">
                    <ExternalLink aria-hidden="true" className="h-4 w-4" />
                    Open the full document
                  </a>
                </div>
              </>
            )}
          </div>
          <aside className="hidden w-72 shrink-0 flex-col gap-4 border-l border-border p-5 sm:flex">
            <dl className="space-y-3 text-sm">
              {item.meta.map(([k, v]) => (
                <div key={k}>
                  <dt className="text-xs font-medium text-muted">{k}</dt>
                  <dd className="font-semibold text-text">{v}</dd>
                </div>
              ))}
            </dl>
            <div className="mt-auto space-y-3">
              <Button className="w-full" onClick={doDownload} data-testid="preview-download" icon={<Download aria-hidden="true" className="h-4 w-4" />}>
                Download
              </Button>
              <Button variant="outline" className="w-full" onClick={onClose}>
                Close
              </Button>
              {downloadError ? <p className="text-xs text-error">{downloadError}</p> : null}
              <p className="flex gap-2 text-xs leading-relaxed text-muted">
                <ShieldCheck aria-hidden="true" className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                Opened through a private link that expires in two minutes.
              </p>
            </div>
          </aside>
          <div className="flex shrink-0 gap-2 border-t border-border bg-surface px-4 py-3 sm:hidden" style={{ paddingBottom: "max(0.75rem, env(safe-area-inset-bottom))" }}>
            <Button className="flex-1" onClick={doDownload} data-testid="preview-download-m" icon={<Download aria-hidden="true" className="h-4 w-4" />}>
              Download
            </Button>
            <Button variant="outline" onClick={onClose}>
              Close
            </Button>
          </div>
        </div>
  );
}
