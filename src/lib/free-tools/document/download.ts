"use client";

import { MASTER_LOGO } from "@/lib/brand/master-logo";
import { safeFileName, type DocumentModel } from "./model";

/**
 * Generates and downloads a document in the browser.
 *
 * Exports run on the student's own device: their CV, budget or letter is never
 * sent to a Nextwise server just to be turned into a file, and the export works
 * whatever the site's launch mode (public-marketing serves GET pages only).
 * The PDF and Word code (pdf-lib, the DOCX writer) is loaded only when the
 * student clicks Export, so it is not part of any tool page's first load.
 */

let logoCache: Uint8Array | null = null;

async function logoBytes(): Promise<Uint8Array | undefined> {
  if (logoCache) return logoCache;
  try {
    const res = await fetch(MASTER_LOGO.horizontalLight.src, { cache: "force-cache" });
    if (!res.ok) return undefined;
    logoCache = new Uint8Array(await res.arrayBuffer());
    return logoCache;
  } catch {
    return undefined;
  }
}

export type ExportFormat = "pdf" | "docx";

export type ExportResult = { ok: true; fileName: string; pageCount?: number } | { ok: false; error: string };

function save(bytes: Uint8Array, fileName: string, mime: string) {
  const blob = new Blob([bytes as BlobPart], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = fileName;
  a.rel = "noopener";
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
}

export async function exportDocument(model: DocumentModel, format: ExportFormat, fileTitle = model.title): Promise<ExportResult> {
  try {
    const logo = model.branding === "nextwise" ? await logoBytes() : undefined;
    if (format === "pdf") {
      const { buildPdf } = await import("./pdf");
      const { bytes, pageCount } = await buildPdf(model, { logoPng: logo });
      const fileName = safeFileName(fileTitle, "pdf");
      save(bytes, fileName, "application/pdf");
      return { ok: true, fileName, pageCount };
    }
    const { buildDocx } = await import("./docx");
    const bytes = buildDocx(model, { logoPng: logo, logoSize: { width: MASTER_LOGO.horizontalLight.width, height: MASTER_LOGO.horizontalLight.height } });
    const fileName = safeFileName(fileTitle, "docx");
    save(bytes, fileName, "application/vnd.openxmlformats-officedocument.wordprocessingml.document");
    return { ok: true, fileName };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "The file could not be created." };
  }
}

/** Page count of the PDF the model would produce — for "your CV is 2 pages" hints. */
export async function measurePdfPages(model: DocumentModel): Promise<number | null> {
  try {
    const { buildPdf } = await import("./pdf");
    return (await buildPdf(model)).pageCount;
  } catch {
    return null;
  }
}

/**
 * Warms the export code once the tool page is idle, so a download still works
 * if the connection drops later. Runs only on tool pages (never on /tools).
 */
export function prefetchExportCode(): void {
  const run = () => {
    void import("./pdf").catch(() => undefined);
    void import("./docx").catch(() => undefined);
  };
  if (typeof window === "undefined") return;
  const w = window as Window & { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number };
  if (w.requestIdleCallback) w.requestIdleCallback(run, { timeout: 4000 });
  else setTimeout(run, 2500);
}
