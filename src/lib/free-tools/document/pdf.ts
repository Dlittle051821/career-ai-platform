import { PDFDocument, PDFName, PDFString, StandardFonts, rgb, type PDFFont, type PDFImage, type PDFPage } from "pdf-lib";
import { isSafeLink, type Block, type DocumentModel, type Inline } from "./model";

/**
 * PDF renderer for the shared DocumentModel, with pdf-lib (already a project
 * dependency — src/lib/payments/pdf.ts uses it for invoices). The output is
 * real text: selectable, searchable and readable by applicant tracking
 * systems, never an image of a page.
 *
 * Layout: A4, 2 cm side margins. Text is measured with the font's own metrics
 * and wrapped to the column, so nothing is clipped; a dated entry or a table
 * row is never split across pages (it moves to the next page whole), table
 * headers repeat on every page, and every page gets "Page x of y" when there
 * is more than one.
 *
 * Fonts: the PDF standard fonts (Helvetica family), as the invoices use. They
 * cover Latin-1 and common punctuation (é, ü, ø, å, €, – —, “ ”). Any other
 * character is shown as "?" rather than dropped silently — the Word export
 * keeps full Unicode, and the tool tells the student so when it happens
 * (unsupportedCharacters()).
 */

const A4 = { w: 595.28, h: 841.89 };
const M = { left: 56.7, right: 56.7, top: 54, bottom: 64 };
const CONTENT_W = A4.w - M.left - M.right;

const C = {
  navy: rgb(3 / 255, 4 / 255, 95 / 255),
  ocean: rgb(0, 90 / 255, 140 / 255),
  ink: rgb(11 / 255, 16 / 255, 51 / 255),
  muted: rgb(74 / 255, 80 / 255, 104 / 255),
  line: rgb(213 / 255, 221 / 255, 232 / 255),
  tint: rgb(238 / 255, 243 / 255, 248 / 255),
  ice: rgb(224 / 255, 244 / 255, 251 / 255),
};

const TYPOGRAPHIC: Record<string, string> = { "\u2011": "-", "\u2212": "-", "\u00a0": " ", "\u202f": " ", "\u2009": " ", "\u200b": "", "\u2192": "->", "\u2190": "<-", "\u2713": "x", "\u2610": "[ ]", "\u2611": "[x]", "\u20b9": "INR " };

type Fonts = { regular: PDFFont; bold: PDFFont; italic: PDFFont };

const encodableCache = new Map<string, boolean>();

function canEncode(font: PDFFont, ch: string): boolean {
  const key = ch;
  const hit = encodableCache.get(key);
  if (hit !== undefined) return hit;
  let ok = true;
  try {
    font.widthOfTextAtSize(ch, 10);
  } catch {
    ok = false;
  }
  encodableCache.set(key, ok);
  return ok;
}

export function toPdfText(font: PDFFont, input: string): string {
  let out = "";
  for (const ch of Array.from(input.replace(/\r\n?/g, "\n"))) {
    if (ch === "\n" || ch === "\t") {
      out += " ";
      continue;
    }
    const mapped = TYPOGRAPHIC[ch];
    if (mapped !== undefined) {
      out += mapped;
      continue;
    }
    out += canEncode(font, ch) ? ch : "?";
  }
  return out;
}

/** Characters in the text that the PDF fonts cannot draw (shown to the student before they download). */
export async function unsupportedCharacters(texts: string[]): Promise<string[]> {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const bad = new Set<string>();
  for (const t of texts)
    for (const ch of Array.from(t)) {
      if (ch === "\n" || ch === "\t" || TYPOGRAPHIC[ch] !== undefined) continue;
      if (!canEncode(font, ch)) bad.add(ch);
    }
  return [...bad];
}

function wrap(font: PDFFont, size: number, text: string, width: number): string[] {
  const clean = toPdfText(font, text);
  const words = clean.split(/ +/);
  const lines: string[] = [];
  let line = "";
  const w = (s: string) => font.widthOfTextAtSize(s, size);
  for (const word of words) {
    if (word === "") continue;
    const candidate = line ? `${line} ${word}` : word;
    if (w(candidate) <= width) {
      line = candidate;
      continue;
    }
    if (line) lines.push(line);
    // A single word longer than the column (a URL, an email) is broken by characters.
    if (w(word) > width) {
      let chunk = "";
      for (const ch of word) {
        if (w(chunk + ch) > width) {
          lines.push(chunk);
          chunk = ch;
        } else chunk += ch;
      }
      line = chunk;
    } else line = word;
  }
  if (line) lines.push(line);
  return lines.length ? lines : [""];
}

type Link = { page: PDFPage; x: number; y: number; w: number; h: number; url: string };

class Writer {
  pages: PDFPage[] = [];
  page!: PDFPage;
  y = 0;
  links: Link[] = [];
  constructor(
    readonly doc: PDFDocument,
    readonly f: Fonts,
    readonly body: number,
    readonly accent: ReturnType<typeof rgb>,
  ) {
    this.newPage();
  }
  newPage() {
    this.page = this.doc.addPage([A4.w, A4.h]);
    this.pages.push(this.page);
    this.y = A4.h - M.top;
  }
  get usable() {
    return A4.h - M.top - M.bottom;
  }
  ensure(h: number) {
    if (this.y - h < M.bottom) this.newPage();
  }
  gap(h: number) {
    this.y -= h;
  }
  text(s: string, x: number, size: number, font: PDFFont, color = C.ink) {
    this.page.drawText(toPdfText(font, s), { x, y: this.y - size, size, font, color });
  }
  /** Draws wrapped text at the cursor; returns nothing, moves the cursor. */
  wrapped(s: string, opts: { size?: number; font?: PDFFont; color?: ReturnType<typeof rgb>; x?: number; width?: number; leading?: number; link?: string } = {}) {
    const size = opts.size ?? this.body;
    const font = opts.font ?? this.f.regular;
    const x = opts.x ?? M.left;
    const width = opts.width ?? CONTENT_W;
    const leading = opts.leading ?? size * 1.38;
    for (const line of wrap(font, size, s, width)) {
      this.ensure(leading);
      this.page.drawText(line, { x, y: this.y - size, size, font, color: opts.color ?? C.ink });
      if (opts.link && isSafeLink(opts.link)) this.links.push({ page: this.page, x, y: this.y - size - 2, w: font.widthOfTextAtSize(line, size), h: size + 3, url: opts.link });
      this.y -= leading;
    }
  }
  /** A paragraph made of runs with different weights, wrapped word by word. */
  runs(runs: Inline[], opts: { size?: number; color?: ReturnType<typeof rgb>; x?: number; width?: number } = {}) {
    const size = opts.size ?? this.body;
    const x0 = opts.x ?? M.left;
    const width = opts.width ?? CONTENT_W;
    const leading = size * 1.38;
    type Word = { text: string; font: PDFFont; color: ReturnType<typeof rgb>; link?: string };
    const words: Word[] = [];
    for (const r of runs) {
      const font = r.bold ? this.f.bold : r.italic ? this.f.italic : this.f.regular;
      const color = r.link ? C.ocean : (opts.color ?? C.ink);
      for (const piece of toPdfText(font, r.text).split(/(?<= )/)) if (piece) words.push({ text: piece, font, color, link: isSafeLink(r.link) ? r.link : undefined });
    }
    let line: Word[] = [];
    let lineW = 0;
    const flush = () => {
      this.ensure(leading);
      let x = x0;
      for (const w of line) {
        this.page.drawText(w.text, { x, y: this.y - size, size, font: w.font, color: w.color });
        const ww = w.font.widthOfTextAtSize(w.text, size);
        if (w.link) this.links.push({ page: this.page, x, y: this.y - size - 2, w: ww, h: size + 3, url: w.link });
        x += ww;
      }
      this.y -= leading;
      line = [];
      lineW = 0;
    };
    for (const w of words) {
      const ww = w.font.widthOfTextAtSize(w.text, size);
      if (lineW + ww > width && line.length) flush();
      if (ww > width) {
        // very long token: fall back to character wrapping
        for (const l of wrap(w.font, size, w.text, width)) {
          line = [{ ...w, text: l }];
          flush();
        }
        continue;
      }
      line.push(w);
      lineW += ww;
    }
    if (line.length) flush();
  }
  rule(color = C.line, thickness = 0.6) {
    this.ensure(6);
    this.page.drawLine({ start: { x: M.left, y: this.y }, end: { x: A4.w - M.right, y: this.y }, thickness, color });
    this.y -= 6;
  }
  heightOf(s: string, size: number, font: PDFFont, width: number, leading = size * 1.38) {
    return wrap(font, size, s, width).length * leading;
  }
}

function drawBlock(w: Writer, b: Block, template: DocumentModel["template"]) {
  const f = w.f;
  const body = w.body;
  switch (b.kind) {
    case "heading": {
      const size = b.level === 1 ? body + 3.5 : b.level === 2 ? body + 2 : body + 0.5;
      // keep a heading with at least two lines of what follows
      w.ensure(size * 1.6 + body * 3);
      w.gap(b.level === 1 ? 10 : 6);
      w.wrapped(b.level === 1 && template !== "compact" ? b.text.toUpperCase() : b.text, { size, font: f.bold, color: b.level === 1 ? w.accent : C.navy, leading: size * 1.3 });
      if (b.level === 1 && template === "classic") {
        w.page.drawLine({ start: { x: M.left, y: w.y + 3 }, end: { x: A4.w - M.right, y: w.y + 3 }, thickness: 0.8, color: w.accent });
        w.gap(4);
      } else w.gap(2);
      return;
    }
    case "paragraph":
      w.runs(b.runs, { size: b.tone === "small" ? body - 1.5 : body, color: b.tone ? C.muted : C.ink });
      w.gap(body * 0.45);
      return;
    case "bullets":
      for (const item of b.items) {
        w.ensure(body * 1.4);
        w.page.drawText("•", { x: M.left + 2, y: w.y - body, size: body, font: f.regular, color: C.ink });
        w.runs(item, { x: M.left + 13, width: CONTENT_W - 13 });
        w.gap(1.5);
      }
      w.gap(body * 0.35);
      return;
    case "entry": {
      const leftW = CONTENT_W * 0.24;
      const rightX = M.left + leftW + 8;
      const rightW = CONTENT_W - leftW - 8;
      const lines = b.lines ?? [];
      const bullets = b.bullets ?? [];
      const h =
        w.heightOf(b.title, body, f.bold, rightW) +
        (b.subtitle ? w.heightOf(b.subtitle, body, f.italic, rightW) : 0) +
        lines.reduce((a, l) => a + w.heightOf(l, body, f.regular, rightW), 0) +
        bullets.reduce((a, l) => a + w.heightOf(l, body, f.regular, rightW - 12) + 1.5, 0) +
        6;
      if (h < w.usable) w.ensure(h);
      const top = w.y;
      w.wrapped(b.when, { size: body - 1, color: C.muted, width: leftW });
      const afterLeft = w.y;
      const leftPage = w.page;
      w.y = top;
      if (w.page !== leftPage) w.page = leftPage;
      w.wrapped(b.title, { font: f.bold, x: rightX, width: rightW });
      if (b.subtitle) w.wrapped(b.subtitle, { font: f.italic, color: C.muted, x: rightX, width: rightW });
      for (const l of lines) w.wrapped(l, { x: rightX, width: rightW });
      for (const l of bullets) {
        w.ensure(body * 1.4);
        w.page.drawText("•", { x: rightX + 1, y: w.y - body, size: body, font: f.regular, color: C.ink });
        w.wrapped(l, { x: rightX + 11, width: rightW - 11 });
        w.gap(1.5);
      }
      if (w.page === leftPage) w.y = Math.min(w.y, afterLeft);
      w.gap(6);
      return;
    }
    case "keyValue": {
      const kW = CONTENT_W * 0.34;
      for (const [k, v] of b.rows) {
        const h = Math.max(w.heightOf(k, body, f.bold, kW - 8), w.heightOf(v, body, f.regular, CONTENT_W - kW));
        w.ensure(h);
        const top = w.y;
        w.wrapped(k, { font: f.bold, width: kW - 8 });
        const ky = w.y;
        w.y = top;
        w.wrapped(v, { x: M.left + kW, width: CONTENT_W - kW });
        w.y = Math.min(w.y, ky) - 2;
      }
      w.gap(body * 0.5);
      return;
    }
    case "table": {
      const totalW = b.columns.reduce((a, c) => a + c.width, 0);
      const widths = b.columns.map((c) => (CONTENT_W * c.width) / totalW);
      const pad = 4;
      const size = body - 0.5;
      const rowHeight = (cells: string[], font: PDFFont) => Math.max(...cells.map((t, i) => w.heightOf(t, size, font, widths[i] - pad * 2, size * 1.32))) + pad * 2;
      const drawRow = (cells: string[], font: PDFFont, fill?: ReturnType<typeof rgb>) => {
        const h = rowHeight(cells, font);
        const top = w.y;
        if (fill) w.page.drawRectangle({ x: M.left, y: top - h, width: CONTENT_W, height: h, color: fill });
        let x = M.left;
        cells.forEach((t, i) => {
          const lines = wrap(font, size, t, widths[i] - pad * 2);
          lines.forEach((line, li) => {
            const lw = font.widthOfTextAtSize(line, size);
            const lx = b.columns[i].align === "right" ? x + widths[i] - pad - lw : x + pad;
            w.page.drawText(line, { x: lx, y: top - pad - size - li * size * 1.32 + 1, size, font, color: fill === C.tint ? C.navy : C.ink });
          });
          x += widths[i];
        });
        w.page.drawLine({ start: { x: M.left, y: top - h }, end: { x: A4.w - M.right, y: top - h }, thickness: 0.5, color: C.line });
        w.y = top - h;
      };
      const header = () => drawRow(b.columns.map((c) => c.label), f.bold, C.tint);
      w.ensure(rowHeight(b.columns.map((c) => c.label), f.bold) + rowHeight(b.rows[0] ?? [""], f.regular));
      header();
      for (const r of b.rows) {
        const h = rowHeight(r, f.regular);
        if (w.y - h < M.bottom) {
          w.newPage();
          header();
        }
        drawRow(r, f.regular);
      }
      if (b.total) {
        const h = rowHeight(b.total, f.bold);
        if (w.y - h < M.bottom) {
          w.newPage();
          header();
        }
        drawRow(b.total, f.bold, C.ice);
      }
      w.gap(body * 0.8);
      return;
    }
    case "checklist":
      for (const i of b.items) {
        const meta = [i.tag, i.due ? `Target: ${i.due}` : ""].filter(Boolean).join("  ·  ");
        const h = w.heightOf(i.text, body, f.bold, CONTENT_W - 20) + (meta ? body * 1.3 : 0) + (i.note ? w.heightOf(i.note, body - 1, f.italic, CONTENT_W - 20) : 0) + 4;
        if (h < w.usable) w.ensure(h);
        const box = body - 1.5;
        w.page.drawRectangle({ x: M.left + 1, y: w.y - box - 1.5, width: box, height: box, borderColor: C.navy, borderWidth: 0.8 });
        if (i.done) {
          w.page.drawLine({ start: { x: M.left + 3, y: w.y - box / 2 - 1.5 }, end: { x: M.left + box / 2, y: w.y - box + 0.5 }, thickness: 1.2, color: C.navy });
          w.page.drawLine({ start: { x: M.left + box / 2, y: w.y - box + 0.5 }, end: { x: M.left + box - 0.5, y: w.y - 3 }, thickness: 1.2, color: C.navy });
        }
        w.wrapped(i.text, { font: i.done ? f.regular : f.bold, x: M.left + 20, width: CONTENT_W - 20 });
        if (meta) w.wrapped(meta, { size: body - 1.5, color: C.muted, x: M.left + 20, width: CONTENT_W - 20 });
        if (i.note) w.wrapped(i.note, { size: body - 1, font: f.italic, color: C.muted, x: M.left + 20, width: CONTENT_W - 20 });
        w.gap(4);
      }
      w.gap(body * 0.3);
      return;
    case "sources":
      if (b.title) {
        w.ensure(body * 4);
        w.gap(6);
        w.wrapped(b.title, { font: f.bold, color: C.navy, size: body + 0.5 });
      }
      for (const s of b.items) {
        w.ensure((body - 1) * 3);
        w.wrapped(`${s.label}${s.verified ? ` — ${s.verified}` : ""}`, { size: body - 1.2, font: f.bold });
        w.wrapped(s.url, { size: body - 1.5, color: C.ocean, link: s.url });
        w.gap(3);
      }
      return;
    case "notice": {
      const width = CONTENT_W - 24;
      // Measured with the bold face (the wider of the two), plus a line of slack, so the tint always covers the text.
      const h = w.heightOf(`${b.title}  ${b.text}`, body, f.bold, width) + body * 1.38 + 8;
      if (h < w.usable) w.ensure(h);
      const top = w.y;
      w.page.drawRectangle({ x: M.left, y: top - h, width: CONTENT_W, height: h, color: C.ice });
      w.page.drawRectangle({ x: M.left, y: top - h, width: 2.4, height: h, color: rgb(0, 119 / 255, 182 / 255) });
      w.gap(7);
      w.runs([{ text: `${b.title}  `, bold: true }, { text: b.text }], { x: M.left + 12, width });
      w.y = Math.min(w.y, top - h) - 8;
      return;
    }
    case "divider":
      w.gap(2);
      w.rule();
      w.gap(2);
      return;
  }
}

export type PdfOptions = { logoPng?: Uint8Array };

export type PdfResult = { bytes: Uint8Array; pageCount: number };

export async function buildPdf(model: DocumentModel, options: PdfOptions = {}): Promise<PdfResult> {
  const doc = await PDFDocument.create();
  doc.setTitle(model.title);
  if (model.branding === "nextwise") doc.setAuthor("Nextwise");
  doc.setProducer("Nextwise Free Tools");
  doc.setCreator("Nextwise Free Tools");
  const f: Fonts = {
    regular: await doc.embedFont(StandardFonts.Helvetica),
    bold: await doc.embedFont(StandardFonts.HelveticaBold),
    italic: await doc.embedFont(StandardFonts.HelveticaOblique),
  };
  const body = model.template === "compact" ? 9.5 : 10.3;
  const accent = model.branding === "personal" && model.template === "modern" ? C.ocean : C.navy;
  const w = new Writer(doc, f, body, accent);

  let logo: PDFImage | null = null;
  if (model.branding === "nextwise" && options.logoPng) {
    try {
      logo = await doc.embedPng(options.logoPng);
    } catch {
      logo = null;
    }
  }
  if (logo) {
    const lw = 118;
    const lh = (lw * logo.height) / logo.width;
    w.page.drawImage(logo, { x: M.left, y: w.y - lh, width: lw, height: lh });
    w.gap(lh + 14);
  }

  const titleSize = model.template === "compact" ? 18 : model.branding === "personal" ? 21 : 19;
  w.wrapped(model.title, { size: titleSize, font: f.bold, color: C.navy, leading: titleSize * 1.18 });
  w.gap(2);
  for (const line of model.subtitleLines ?? []) w.wrapped(line, { size: body - 0.5, color: C.muted });
  w.gap(6);
  if (model.branding === "personal" && model.template !== "compact") w.rule(accent, 1);
  w.gap(4);

  for (const b of model.blocks) drawBlock(w, b, model.template);

  // Footer: page numbers (and the branded footer note) on every page.
  const n = w.pages.length;
  w.pages.forEach((p, i) => {
    const size = 7.8;
    if (model.footerNote) p.drawText(toPdfText(f.regular, model.footerNote), { x: M.left, y: 32, size, font: f.regular, color: C.muted, maxWidth: CONTENT_W - 80 });
    if (n > 1) {
      const label = `Page ${i + 1} of ${n}`;
      p.drawText(label, { x: A4.w - M.right - f.regular.widthOfTextAtSize(label, size), y: 32, size, font: f.regular, color: C.muted });
    }
  });

  // Clickable links for source URLs and linked runs.
  for (const l of w.links) {
    const annot = doc.context.obj({
      Type: "Annot",
      Subtype: "Link",
      Rect: [l.x, l.y, l.x + l.w, l.y + l.h],
      Border: [0, 0, 0],
      A: { Type: "Action", S: "URI", URI: PDFString.of(l.url) },
    });
    const ref = doc.context.register(annot);
    const annots = l.page.node.lookup(PDFName.of("Annots"));
    if (annots && "push" in annots) (annots as unknown as { push(v: unknown): void }).push(ref);
    else l.page.node.set(PDFName.of("Annots"), doc.context.obj([ref]));
  }

  const bytes = await doc.save({ useObjectStreams: true });
  return { bytes, pageCount: n };
}
