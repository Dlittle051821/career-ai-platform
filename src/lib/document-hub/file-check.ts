import type { AllowedMime } from "./types";

/**
 * File checks shared by the browser (before upload, so the student gets an immediate answer) and the scanner (after
 * upload, on the stored bytes). The database repeats the extension/type/size checks when the upload is reserved and
 * compares the stored object's size and type when it is finalised; the browser check is a convenience, never the
 * control.
 */
export const DEFAULT_MAX_BYTES = 25 * 1024 * 1024;
const EXT: Record<string, AllowedMime> = { pdf: "application/pdf", jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png" };
const SHORT: Record<AllowedMime, string> = { "application/pdf": "PDF", "image/jpeg": "JPG", "image/png": "PNG" };

export const mimeForFileName = (name: string): AllowedMime | null => EXT[(name.split(".").pop() ?? "").toLowerCase()] ?? null;
export const fileTypeLabel = (mime: string) => SHORT[mime as AllowedMime] ?? "File";

/** Identifies PDF, JPEG and PNG by their first bytes. Anything else (HTML, SVG, executables…) is null. */
export function sniffMime(head: Uint8Array): AllowedMime | null {
  if (head.length >= 5 && head[0] === 0x25 && head[1] === 0x50 && head[2] === 0x44 && head[3] === 0x46 && head[4] === 0x2d) return "application/pdf";
  if (head.length >= 3 && head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff) return "image/jpeg";
  const png = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
  if (head.length >= 8 && png.every((b, i) => head[i] === b)) return "image/png";
  return null;
}

export function formatBytes(b: number): string {
  if (b < 1024 * 1024) return `${Math.max(1, Math.round(b / 1024))} KB`;
  return `${(b / 1024 / 1024).toFixed(1)} MB`;
}

/** Display-safe name: no path separators or control characters, at most 200 characters (same rule as 0027). */
export function safeFileName(name: string): string {
  return name.replace(/[\u0000-\u001f\u007f]/g, "").replace(/[/\\]/g, "_").slice(0, 200);
}

export interface FileCheckItem {
  label: string;
  ok: boolean;
  detail: string;
}
export interface FileCheckResult {
  ok: boolean;
  mime: AllowedMime | null;
  checks: FileCheckItem[];
  error?: string;
}

/** The three checks the upload dialog shows: type, size and actual contents. */
export function checkFile(
  file: { name: string; size: number; head: Uint8Array },
  opts: { maxBytes?: number; allowed?: readonly AllowedMime[] } = {},
): FileCheckResult {
  const max = opts.maxBytes ?? DEFAULT_MAX_BYTES;
  const allowed = opts.allowed ?? (["application/pdf", "image/jpeg", "image/png"] as const);
  const claimed = mimeForFileName(file.name);
  const typeOk = !!claimed && allowed.includes(claimed);
  const real = sniffMime(file.head);
  const ext = (file.name.includes(".") ? file.name.split(".").pop() : "") || "?";
  const accepted = allowed.map((m) => SHORT[m]).join(", ");
  const checks: FileCheckItem[] = [
    { label: "File type", ok: typeOk, detail: typeOk ? `${SHORT[claimed!]} — accepted` : `.${ext.toLowerCase()} files can't be uploaded here. Use ${accepted}.` },
    { label: "File size", ok: file.size > 0 && file.size <= max, detail: file.size <= 0 ? "The file is empty" : `${formatBytes(file.size)} of ${(max / 1024 / 1024).toFixed(1)} MB allowed` },
    {
      label: "File contents",
      ok: typeOk && real === claimed,
      detail: !typeOk ? "Not checked" : real === claimed ? `Contents match a ${SHORT[claimed!]} file` : `This file's contents don't match a ${SHORT[claimed!]}. It may be damaged or renamed.`,
    },
  ];
  const ok = checks.every((c) => c.ok);
  return { ok, mime: ok ? claimed : null, checks, error: ok ? undefined : checks.find((c) => !c.ok)!.detail };
}

const ascii = (bytes: Uint8Array) => {
  let s = "";
  for (let i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i]!);
  return s;
};

/**
 * Scanner-side content check on the stored bytes (in addition to the malware engine). Returns null when acceptable,
 * otherwise a short reason. Refuses: wrong signature for the declared type, truncated files, encrypted PDFs (cannot
 * be inspected) and PDFs with active content (JavaScript, launch actions, embedded files, rich media, XFA forms).
 */
export function inspectStoredFile(bytes: Uint8Array, declared: AllowedMime, maxBytes = DEFAULT_MAX_BYTES): string | null {
  if (bytes.length === 0) return "empty file";
  if (bytes.length > maxBytes) return "file too large";
  const real = sniffMime(bytes.subarray(0, 16));
  if (real !== declared) return `content is ${real ?? "not a PDF, JPEG or PNG"}, declared ${declared}`;
  if (declared === "image/jpeg") {
    const n = bytes.length;
    if (!(bytes[n - 2] === 0xff && bytes[n - 1] === 0xd9)) return "incomplete JPEG";
    return null;
  }
  if (declared === "image/png") {
    const tail = ascii(bytes.subarray(Math.max(0, bytes.length - 16)));
    if (!tail.includes("IEND")) return "incomplete PNG";
    return null;
  }
  const text = ascii(bytes);
  if (!text.slice(-2048).includes("%%EOF")) return "incomplete PDF";
  if (/\/Encrypt\b/.test(text)) return "encrypted PDF";
  const active = [
    [/\/JavaScript\b|\/JS\b/, "JavaScript"],
    [/\/Launch\b/, "Launch action"],
    [/\/EmbeddedFiles?\b/, "Embedded file"],
    [/\/RichMedia\b/, "Rich media"],
    [/\/XFA\b/, "XFA form"],
  ] as const;
  for (const [re, name] of active) if (re.test(text)) return `PDF contains ${name}`;
  return null;
}
