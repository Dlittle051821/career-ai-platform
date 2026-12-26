"use client";

import { useEffect, useState } from "react";
import { FileDown, FileText, Printer } from "lucide-react";
import type { DocumentModel } from "@/lib/free-tools/document/model";
import { modelText } from "@/lib/free-tools/document/model";
import { useToast } from "./feedback";

/**
 * PDF / Word download buttons. The files are generated on the student's own
 * device (lib/free-tools/document/download.ts); nothing is uploaded. Before a
 * PDF is made, characters the PDF fonts cannot draw are found and the student
 * is told (the Word file keeps them).
 */
export function ExportButtons({
  getModel,
  fileTitle,
  formats = ["pdf", "docx"],
  disabledReason,
  printable,
}: {
  getModel: () => DocumentModel;
  fileTitle?: string;
  formats?: ("pdf" | "docx")[];
  /** When set, the buttons are disabled and this explains why (e.g. required fields missing). */
  disabledReason?: string | null;
  printable?: boolean;
}) {
  const toast = useToast();
  const [busy, setBusy] = useState<null | "pdf" | "docx">(null);

  // Load the export code once the page is idle, so downloads still work offline later.
  useEffect(() => {
    void import("@/lib/free-tools/document/download").then((m) => m.prefetchExportCode()).catch(() => undefined);
  }, []);

  async function run(format: "pdf" | "docx") {
    if (disabledReason) return;
    setBusy(format);
    try {
      const model = getModel();
      const { exportDocument } = await import("@/lib/free-tools/document/download");
      if (format === "pdf") {
        const { unsupportedCharacters } = await import("@/lib/free-tools/document/pdf");
        const bad = await unsupportedCharacters([modelText(model)]);
        if (bad.length) toast(`Some characters (${bad.slice(0, 6).join(" ")}) cannot be shown in the PDF and appear as "?". The Word file keeps them.`, "error");
      }
      const result = await exportDocument(model, format, fileTitle);
      if (result.ok) toast(`Downloaded ${result.fileName}${result.pageCount ? ` (${result.pageCount} ${result.pageCount === 1 ? "page" : "pages"})` : ""}.`);
      else toast(`The file could not be created: ${result.error}`, "error");
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="ft-actions ft-noprint">
      {formats.includes("pdf") ? (
        <button type="button" className="ft-btn" data-variant="primary" onClick={() => run("pdf")} disabled={!!busy || !!disabledReason} aria-describedby={disabledReason ? "ft-export-why" : undefined}>
          <FileDown aria-hidden="true" />
          {busy === "pdf" ? "Creating PDF…" : "Download PDF"}
        </button>
      ) : null}
      {formats.includes("docx") ? (
        <button type="button" className="ft-btn" data-variant="outline" onClick={() => run("docx")} disabled={!!busy || !!disabledReason} aria-describedby={disabledReason ? "ft-export-why" : undefined}>
          <FileText aria-hidden="true" />
          {busy === "docx" ? "Creating Word file…" : "Download Word"}
        </button>
      ) : null}
      {printable ? (
        <button type="button" className="ft-btn" data-variant="ghost" onClick={() => window.print()}>
          <Printer aria-hidden="true" />
          Print
        </button>
      ) : null}
      {disabledReason ? (
        <p id="ft-export-why" className="ft-small ft-muted" style={{ width: "100%" }}>
          {disabledReason}
        </p>
      ) : null}
    </div>
  );
}
