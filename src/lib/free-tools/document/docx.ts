import { buildZip, type ZipEntry } from "./zip";
import { isSafeLink, type Block, type DocumentModel, type Inline } from "./model";

/**
 * Word (.docx) renderer for the shared DocumentModel — Office Open XML written
 * by hand (WordprocessingML), packaged by zip.ts. Real paragraphs, real styles
 * (Title, Heading 1–3, List Bullet), real tables and real hyperlinks, so the
 * file is editable and selectable in Word, LibreOffice and Google Docs.
 *
 * Every string is XML-escaped and stripped of characters XML 1.0 forbids, so
 * no student input can break the document structure.
 *
 * Font: Arial — a font every computer that opens a .docx has, which keeps line
 * breaks stable for the student and readable by applicant tracking systems.
 * The Nextwise fonts (Sora, Plus Jakarta Sans) are web fonts loaded by the
 * site and are not embedded in documents students will send to universities.
 */

const NAVY = "03045F";
const OCEAN = "005A8C"; // --brand-ocean-strong: AA for text on white
const MUTED = "4A5068";

const W_NS =
  'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"';

const INVALID_XML = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/g;

export function xmlEscape(s: string): string {
  return s.replace(INVALID_XML, "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

type Ctx = { rels: { id: string; target: string; type: "hyperlink" | "image"; external: boolean }[]; accent: string; bodySize: number };

function relId(ctx: Ctx, target: string, type: "hyperlink" | "image"): string {
  const existing = ctx.rels.find((r) => r.target === target && r.type === type);
  if (existing) return existing.id;
  const id = `rId${ctx.rels.length + 10}`;
  ctx.rels.push({ id, target, type, external: type === "hyperlink" });
  return id;
}

function run(text: string, opts: { bold?: boolean; italic?: boolean; color?: string; size?: number; font?: string; link?: boolean } = {}): string {
  const props = [
    opts.font ? `<w:rFonts w:ascii="${opts.font}" w:hAnsi="${opts.font}" w:cs="${opts.font}"/>` : "",
    opts.bold ? "<w:b/>" : "",
    opts.italic ? "<w:i/>" : "",
    opts.link ? `<w:rStyle w:val="Hyperlink"/>` : "",
    opts.color ? `<w:color w:val="${opts.color}"/>` : "",
    opts.size ? `<w:sz w:val="${opts.size}"/><w:szCs w:val="${opts.size}"/>` : "",
  ].join("");
  // Preserve line breaks inside a run as <w:br/>.
  const parts = text.split("\n").map((p) => `<w:t xml:space="preserve">${xmlEscape(p)}</w:t>`);
  return `<w:r>${props ? `<w:rPr>${props}</w:rPr>` : ""}${parts.join("<w:br/>")}</w:r>`;
}

function inlineRuns(ctx: Ctx, runs: Inline[], base: { color?: string; size?: number } = {}): string {
  return runs
    .map((r) => {
      if (r.link && isSafeLink(r.link)) {
        const id = relId(ctx, r.link, "hyperlink");
        return `<w:hyperlink r:id="${id}" w:history="1">${run(r.text, { bold: r.bold, italic: r.italic, link: true, size: base.size })}</w:hyperlink>`;
      }
      return run(r.text, { bold: r.bold, italic: r.italic, color: base.color, size: base.size });
    })
    .join("");
}

function para(content: string, props = ""): string {
  return `<w:p>${props ? `<w:pPr>${props}</w:pPr>` : ""}${content}</w:p>`;
}

const keepNext = "<w:keepNext/>";

function cell(widthTwips: number, inner: string, opts: { shade?: string; borders?: boolean } = {}): string {
  const tcPr = [`<w:tcW w:w="${widthTwips}" w:type="dxa"/>`, opts.shade ? `<w:shd w:val="clear" w:color="auto" w:fill="${opts.shade}"/>` : ""].join("");
  return `<w:tc><w:tcPr>${tcPr}</w:tcPr>${inner || para("")}</w:tc>`;
}

function table(widths: number[], rows: string[], bordered: boolean): string {
  const borders = bordered
    ? `<w:tblBorders><w:top w:val="single" w:sz="4" w:color="D5DDE8"/><w:left w:val="single" w:sz="4" w:color="D5DDE8"/><w:bottom w:val="single" w:sz="4" w:color="D5DDE8"/><w:right w:val="single" w:sz="4" w:color="D5DDE8"/><w:insideH w:val="single" w:sz="4" w:color="D5DDE8"/><w:insideV w:val="single" w:sz="4" w:color="D5DDE8"/></w:tblBorders>`
    : `<w:tblBorders><w:top w:val="nil"/><w:left w:val="nil"/><w:bottom w:val="nil"/><w:right w:val="nil"/><w:insideH w:val="nil"/><w:insideV w:val="nil"/></w:tblBorders>`;
  const total = widths.reduce((a, b) => a + b, 0);
  return `<w:tbl><w:tblPr><w:tblW w:w="${total}" w:type="dxa"/>${borders}<w:tblLayout w:type="fixed"/><w:tblCellMar><w:top w:w="40" w:type="dxa"/><w:left w:w="80" w:type="dxa"/><w:bottom w:w="40" w:type="dxa"/><w:right w:w="80" w:type="dxa"/></w:tblCellMar></w:tblPr><w:tblGrid>${widths
    .map((w) => `<w:gridCol w:w="${w}"/>`)
    .join("")}</w:tblGrid>${rows.join("")}</w:tbl>${para("", '<w:spacing w:after="0"/>')}`;
}

const CONTENT_WIDTH = 9638; // A4 (11906) minus 2 × 1134 twips margins

function blockXml(ctx: Ctx, b: Block): string {
  switch (b.kind) {
    case "heading":
      return para(run(b.text), `<w:pStyle w:val="Heading${b.level}"/>${keepNext}`);
    case "paragraph": {
      const color = b.tone === "muted" || b.tone === "small" ? MUTED : undefined;
      const size = b.tone === "small" ? 17 : undefined;
      return para(inlineRuns(ctx, b.runs, { color, size }));
    }
    case "bullets":
      return b.items.map((i) => para(inlineRuns(ctx, i), `<w:pStyle w:val="ListBullet"/><w:numPr><w:ilvl w:val="0"/><w:numId w:val="1"/></w:numPr>`)).join("");
    case "entry": {
      const left = para(run(b.when, { color: MUTED, size: ctx.bodySize - 2 }), '<w:spacing w:after="0"/>');
      const right = [
        para(run(b.title, { bold: true }), '<w:spacing w:after="0"/>'),
        b.subtitle ? para(run(b.subtitle, { italic: true, color: MUTED }), '<w:spacing w:after="0"/>') : "",
        ...(b.lines ?? []).map((l) => para(run(l), '<w:spacing w:after="0"/>')),
        ...(b.bullets ?? []).map((l) => para(run(l), `<w:pStyle w:val="ListBullet"/><w:numPr><w:ilvl w:val="0"/><w:numId w:val="1"/></w:numPr><w:spacing w:after="0"/>`)),
      ].join("");
      const w1 = Math.round(CONTENT_WIDTH * 0.24);
      return table([w1, CONTENT_WIDTH - w1], [`<w:tr><w:trPr><w:cantSplit/></w:trPr>${cell(w1, left)}${cell(CONTENT_WIDTH - w1, right)}</w:tr>`], false);
    }
    case "keyValue": {
      const w1 = Math.round(CONTENT_WIDTH * 0.34);
      const rows = b.rows.map(([k, v]) => `<w:tr><w:trPr><w:cantSplit/></w:trPr>${cell(w1, para(run(k, { bold: true }), '<w:spacing w:after="0"/>'))}${cell(CONTENT_WIDTH - w1, para(run(v), '<w:spacing w:after="0"/>'))}</w:tr>`);
      return table([w1, CONTENT_WIDTH - w1], rows, false);
    }
    case "table": {
      const totalW = b.columns.reduce((a, c) => a + c.width, 0);
      const widths = b.columns.map((c) => Math.round((CONTENT_WIDTH * c.width) / totalW));
      const jc = (i: number) => (b.columns[i].align === "right" ? '<w:jc w:val="right"/>' : "");
      const head = `<w:tr><w:trPr><w:tblHeader/><w:cantSplit/></w:trPr>${b.columns.map((c, i) => cell(widths[i], para(run(c.label, { bold: true, color: NAVY }), `${jc(i)}<w:spacing w:after="0"/>`), { shade: "EEF3F8" })).join("")}</w:tr>`;
      const body = b.rows.map((r) => `<w:tr><w:trPr><w:cantSplit/></w:trPr>${r.map((v, i) => cell(widths[i], para(run(v), `${jc(i)}<w:spacing w:after="0"/>`))).join("")}</w:tr>`);
      const total = b.total ? [`<w:tr><w:trPr><w:cantSplit/></w:trPr>${b.total.map((v, i) => cell(widths[i], para(run(v, { bold: true }), `${jc(i)}<w:spacing w:after="0"/>`), { shade: "E0F4FB" })).join("")}</w:tr>`] : [];
      return table(widths, [head, ...body, ...total], true);
    }
    case "checklist":
      return b.items
        .map((i) => {
          const meta = [i.tag, i.due ? `Target: ${i.due}` : ""].filter(Boolean).join(" · ");
          return (
            para(`${run(i.done ? "☑ " : "☐ ", { font: "Segoe UI Symbol" })}${run(i.text, { bold: !i.done })}${meta ? run(`  ${meta}`, { color: MUTED, size: ctx.bodySize - 2 }) : ""}`, '<w:spacing w:after="40"/><w:ind w:left="360" w:hanging="360"/>') +
            (i.note ? para(run(i.note, { italic: true, color: MUTED, size: ctx.bodySize - 2 }), '<w:spacing w:after="80"/><w:ind w:left="360"/>') : "")
          );
        })
        .join("");
    case "sources":
      return [
        b.title ? para(run(b.title), `<w:pStyle w:val="Heading3"/>${keepNext}`) : "",
        ...b.items.map((s) => {
          const linkRun = isSafeLink(s.url) ? `<w:hyperlink r:id="${relId(ctx, s.url, "hyperlink")}" w:history="1">${run(s.url, { link: true, size: 17 })}</w:hyperlink>` : run(s.url, { size: 17 });
          return para(`${run(s.label, { bold: true, size: 17 })}${s.verified ? run(` — ${s.verified}`, { color: MUTED, size: 17 }) : ""}${run("\n", { size: 17 })}${linkRun}`, '<w:spacing w:after="80"/>');
        }),
      ].join("");
    case "notice":
      return para(`${run(`${b.title}  `, { bold: true, color: NAVY })}${run(b.text)}`, '<w:pBdr><w:left w:val="single" w:sz="18" w:space="8" w:color="0077B6"/></w:pBdr><w:shd w:val="clear" w:color="auto" w:fill="E0F4FB"/><w:ind w:left="200" w:right="120"/><w:spacing w:before="80" w:after="160"/>');
    case "divider":
      return para("", '<w:pBdr><w:bottom w:val="single" w:sz="4" w:space="1" w:color="D5DDE8"/></w:pBdr>');
  }
}

function stylesXml(accent: string, bodySize: number, template: DocumentModel["template"]): string {
  const headingBorder = template === "classic" ? `<w:pBdr><w:bottom w:val="single" w:sz="6" w:space="2" w:color="${accent}"/></w:pBdr>` : "";
  const style = (id: string, name: string, ppr: string, rpr: string, basedOn = "Normal") =>
    `<w:style w:type="paragraph" w:styleId="${id}"><w:name w:val="${name}"/><w:basedOn w:val="${basedOn}"/><w:next w:val="Normal"/><w:qFormat/><w:pPr>${ppr}</w:pPr><w:rPr>${rpr}</w:rPr></w:style>`;
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:styles ${W_NS}><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Arial" w:hAnsi="Arial" w:cs="Arial" w:eastAsia="Arial"/><w:sz w:val="${bodySize}"/><w:szCs w:val="${bodySize}"/><w:lang w:val="en-GB"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:after="100" w:line="264" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults>
<w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:qFormat/></w:style>
${style("Title", "Title", '<w:spacing w:after="40"/>', `<w:b/><w:color w:val="${NAVY}"/><w:sz w:val="${template === "compact" ? 36 : 44}"/>`)}
${style("Heading1", "heading 1", `<w:keepNext/><w:spacing w:before="240" w:after="80"/>${headingBorder}<w:outlineLvl w:val="0"/>`, `<w:b/><w:color w:val="${accent}"/><w:sz w:val="${template === "compact" ? 24 : 26}"/>`)}
${style("Heading2", "heading 2", '<w:keepNext/><w:spacing w:before="180" w:after="60"/><w:outlineLvl w:val="1"/>', `<w:b/><w:color w:val="${NAVY}"/><w:sz w:val="${bodySize + 3}"/>`)}
${style("Heading3", "heading 3", '<w:keepNext/><w:spacing w:before="120" w:after="40"/><w:outlineLvl w:val="2"/>', `<w:b/><w:color w:val="${NAVY}"/><w:sz w:val="${bodySize + 1}"/>`)}
${style("ListBullet", "List Bullet", '<w:spacing w:after="40"/><w:ind w:left="360" w:hanging="240"/>', "")}
<w:style w:type="character" w:styleId="Hyperlink"><w:name w:val="Hyperlink"/><w:rPr><w:color w:val="${OCEAN}"/><w:u w:val="single"/></w:rPr></w:style>
</w:styles>`;
}

const NUMBERING = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:numbering ${W_NS}><w:abstractNum w:abstractNumId="0"><w:multiLevelType w:val="singleLevel"/><w:lvl w:ilvl="0"><w:start w:val="1"/><w:numFmt w:val="bullet"/><w:lvlText w:val="•"/><w:lvlJc w:val="left"/><w:pPr><w:ind w:left="360" w:hanging="240"/></w:pPr><w:rPr><w:rFonts w:ascii="Arial" w:hAnsi="Arial"/></w:rPr></w:lvl></w:abstractNum><w:num w:numId="1"><w:abstractNumId w:val="0"/></w:num></w:numbering>`;

export type DocxOptions = {
  /** PNG bytes of the Nextwise master logo (horizontal, light) — used only for branding "nextwise". */
  logoPng?: Uint8Array;
  logoSize?: { width: number; height: number };
};

function logoXml(ctx: Ctx, size: { width: number; height: number }): string {
  const id = relId(ctx, "media/nextwise-logo.png", "image");
  const cx = 1600200; // 1.75 in
  const cy = Math.round((cx * size.height) / size.width);
  return para(
    `<w:r><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0"><wp:extent cx="${cx}" cy="${cy}"/><wp:docPr id="1" name="Nextwise logo" descr="Nextwise"/><a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic><pic:nvPicPr><pic:cNvPr id="1" name="nextwise-logo.png" descr="Nextwise"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="${id}"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r>`,
    '<w:spacing w:after="200"/>',
  );
}

export function buildDocx(model: DocumentModel, options: DocxOptions = {}): Uint8Array {
  const accent = model.branding === "nextwise" ? NAVY : model.template === "modern" ? OCEAN : NAVY;
  const bodySize = model.template === "compact" ? 19 : 21; // half-points: 9.5 pt / 10.5 pt
  const ctx: Ctx = { rels: [], accent, bodySize };

  const parts: string[] = [];
  if (model.branding === "nextwise" && options.logoPng && options.logoSize) parts.push(logoXml(ctx, options.logoSize));
  parts.push(para(run(model.title), '<w:pStyle w:val="Title"/>'));
  for (const line of model.subtitleLines ?? []) parts.push(para(run(line, { color: MUTED }), '<w:spacing w:after="20"/>'));
  if (model.subtitleLines?.length) parts.push(para("", '<w:spacing w:after="80"/>'));
  for (const b of model.blocks) parts.push(blockXml(ctx, b));
  if (model.footerNote) parts.push(para(run(model.footerNote, { color: MUTED, size: 16 }), '<w:spacing w:before="240"/>'));

  const sectPr = `<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1134" w:right="1134" w:bottom="1134" w:left="1134" w:header="567" w:footer="567" w:gutter="0"/></w:sectPr>`;
  const documentXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<w:document ${W_NS}><w:body>${parts.join("")}${sectPr}</w:body></w:document>`;

  const relsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/numbering" Target="numbering.xml"/>${ctx.rels
    .map((r) =>
      r.type === "hyperlink"
        ? `<Relationship Id="${r.id}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/hyperlink" Target="${xmlEscape(r.target)}" TargetMode="External"/>`
        : `<Relationship Id="${r.id}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="${r.target}"/>`,
    )
    .join("")}</Relationships>`;

  const hasLogo = ctx.rels.some((r) => r.type === "image");
  const contentTypes = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>${hasLogo ? '<Default Extension="png" ContentType="image/png"/>' : ""}<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/><Override PartName="/word/numbering.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.numbering+xml"/><Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/></Types>`;

  const rootRels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/></Relationships>`;

  const core = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:title>${xmlEscape(model.title)}</dc:title>${model.branding === "nextwise" ? "<dc:creator>Nextwise</dc:creator>" : ""}</cp:coreProperties>`;

  const enc = new TextEncoder();
  const entries: ZipEntry[] = [
    { name: "[Content_Types].xml", data: enc.encode(contentTypes) },
    { name: "_rels/.rels", data: enc.encode(rootRels) },
    { name: "docProps/core.xml", data: enc.encode(core) },
    { name: "word/document.xml", data: enc.encode(documentXml) },
    { name: "word/styles.xml", data: enc.encode(stylesXml(accent, bodySize, model.template)) },
    { name: "word/numbering.xml", data: enc.encode(NUMBERING) },
    { name: "word/_rels/document.xml.rels", data: enc.encode(relsXml) },
  ];
  if (hasLogo && options.logoPng) entries.push({ name: "word/media/nextwise-logo.png", data: options.logoPng });
  return buildZip(entries);
}
