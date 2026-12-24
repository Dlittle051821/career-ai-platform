/**
 * The shared document model of the Free Tools.
 *
 * Every tool turns its data into one DocumentModel; the same model is drawn as
 * the on-screen preview (components/free-tools/DocumentPreview.tsx), the PDF
 * (pdf.ts) and the Word file (docx.ts). One model means the three never drift:
 * what the student sees is what they download.
 *
 * All text is plain text. Nothing in a model is ever interpreted as HTML, XML
 * or PDF syntax — each renderer escapes or measures it as text.
 */

export type Inline = { text: string; bold?: boolean; italic?: boolean; link?: string };

export type ChecklistLine = { done: boolean; text: string; note?: string; due?: string; tag?: string };

export type SourceLine = { label: string; url: string; verified?: string };

export type TableColumn = { label: string; align?: "left" | "right"; /** relative width */ width: number };

export type Block =
  | { kind: "heading"; text: string; level: 1 | 2 | 3 }
  | { kind: "paragraph"; runs: Inline[]; tone?: "muted" | "small" }
  | { kind: "bullets"; items: Inline[][] }
  /** A dated row: CVs, education history, timelines. */
  | { kind: "entry"; when: string; title: string; subtitle?: string; lines?: string[]; bullets?: string[] }
  | { kind: "keyValue"; rows: readonly (readonly [string, string])[] }
  | { kind: "table"; columns: TableColumn[]; rows: string[][]; total?: string[] }
  | { kind: "checklist"; items: ChecklistLine[] }
  | { kind: "sources"; title?: string; items: SourceLine[] }
  | { kind: "notice"; title: string; text: string }
  | { kind: "divider" };

export type DocumentTemplate = "classic" | "modern" | "compact";

export type DocumentModel = {
  /** Document title (the CV's name line, the report's title). */
  title: string;
  /** Lines directly under the title (contact details, a subtitle). */
  subtitleLines?: string[];
  /** "nextwise": a Nextwise-branded report (logo, palette). "personal": the student's own document (CV, letter) — no Nextwise branding. */
  branding: "nextwise" | "personal";
  template: DocumentTemplate;
  /** e.g. "Prepared on 24 December 2026" — shown in the footer of branded reports. */
  footerNote?: string;
  blocks: Block[];
};

/** Visible plain text of a model, in reading order — used by tests and word counts. */
export function modelText(model: DocumentModel): string {
  const out: string[] = [model.title, ...(model.subtitleLines ?? [])];
  for (const b of model.blocks) {
    switch (b.kind) {
      case "heading":
        out.push(b.text);
        break;
      case "paragraph":
        out.push(b.runs.map((r) => r.text).join(""));
        break;
      case "bullets":
        for (const i of b.items) out.push(i.map((r) => r.text).join(""));
        break;
      case "entry":
        out.push(b.when, b.title, b.subtitle ?? "", ...(b.lines ?? []), ...(b.bullets ?? []));
        break;
      case "keyValue":
        for (const [k, v] of b.rows) out.push(`${k} ${v}`);
        break;
      case "table":
        out.push(b.columns.map((c) => c.label).join(" "));
        for (const r of b.rows) out.push(r.join(" "));
        if (b.total) out.push(b.total.join(" "));
        break;
      case "checklist":
        for (const i of b.items) out.push(i.text, i.note ?? "", i.due ?? "");
        break;
      case "sources":
        for (const s of b.items) out.push(s.label, s.url, s.verified ?? "");
        break;
      case "notice":
        out.push(b.title, b.text);
        break;
      case "divider":
        break;
    }
  }
  return out.filter(Boolean).join("\n");
}

/** A safe file name from a title: letters, digits, spaces, dot, dash, underscore only. */
export function safeFileName(title: string, ext: "pdf" | "docx"): string {
  const base = title
    .normalize("NFKD")
    .replace(/[^\p{L}\p{N} ._-]+/gu, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 80);
  return `${base || "Nextwise document"}.${ext}`;
}

/** Only http(s) links are ever made clickable in an export. */
export function isSafeLink(url: string | undefined): url is string {
  if (!url) return false;
  try {
    const u = new URL(url);
    return u.protocol === "https:" || u.protocol === "http:";
  } catch {
    return false;
  }
}
