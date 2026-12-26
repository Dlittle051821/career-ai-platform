#!/usr/bin/env node
// NW-GCKB-V1 salary research handoff.
//
//   node scripts/occupations/salary-research.mjs queue  <registry.jsonl> <curated.json> <out-dir>
//   node scripts/occupations/salary-research.mjs check  <results.jsonl> <queue.csv> [report.json]
//
// "queue" writes one row per career that is (or will be) published, for a
// person to research with Gemini or any other assistant. No API is called and
// no figure is produced here.
//
// "check" validates what comes back. A salary row is accepted only when it
// cites a source page, names the publisher, states the year, currency, period
// and statistic, and the numbers are internally consistent. Rows that fail are
// listed with reasons. Nothing is written to any database by this script.

import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";

export const COUNTRIES = ["IN", "DE", "GB", "US", "CA", "AU", "IE", "NL", "FR", "SE"];
export const CURRENCY = { IN: "INR", DE: "EUR", GB: "GBP", US: "USD", CA: "CAD", AU: "AUD", IE: "EUR", NL: "EUR", FR: "EUR", SE: "SEK" };
const PERIODS = new Set(["year", "month", "hour"]);
const STATISTICS = new Set(["median", "mean", "p10", "p25", "p75", "p90", "range"]);
const SOURCE_KINDS = new Set(["official_statistics", "government_job_portal", "collective_agreement", "industry_survey", "employer_published"]);

const csvCell = (v) => {
  const s = String(v ?? "");
  const safe = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
  return /[",\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
};

export function parseCsv(text) {
  const rows = [];
  let row = [], cell = "", q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) {
      if (c === '"' && text[i + 1] === '"') { cell += '"'; i++; }
      else if (c === '"') q = false;
      else cell += c;
    } else if (c === '"') q = true;
    else if (c === ",") { row.push(cell); cell = ""; }
    else if (c === "\n") { row.push(cell); rows.push(row); row = []; cell = ""; }
    else if (c !== "\r") cell += c;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  const [head, ...body] = rows;
  return body.filter((r) => r.length > 1).map((r) => Object.fromEntries(head.map((h, k) => [h, r[k] ?? ""])));
}

export function buildQueue(registry, curated) {
  const rows = [];
  for (const c of curated) rows.push({ career_key: c.careerKey, slug: c.slug, title: c.title, isco: "", origin: "curated" });
  for (const r of registry) {
    if (r.status !== "ready") continue;
    rows.push({ career_key: r.occupationKey, slug: r.slug, title: r.title, isco: r.isco ?? "", origin: "imported" });
  }
  rows.sort((a, b) => (a.origin === b.origin ? a.slug.localeCompare(b.slug) : a.origin === "curated" ? -1 : 1));
  return rows;
}

const isHttps = (u) => { try { return new URL(u).protocol === "https:"; } catch { return false; } };
const num = (v) => (v === null || v === undefined || v === "" ? null : Number(v));

export function checkRow(row, queueKeys, thisYear = new Date().getUTCFullYear()) {
  const errors = [];
  if (!queueKeys.has(row.career_key)) errors.push("career_key is not in the queue");
  if (!COUNTRIES.includes(row.country)) errors.push(`country must be one of ${COUNTRIES.join(", ")}`);
  if (row.status === "not_found") {
    if (!row.note || String(row.note).trim().length < 10) errors.push("not_found needs a short note on what was searched");
    for (const k of ["low", "mid", "high"]) if (num(row[k]) !== null) errors.push(`not_found must not carry ${k}`);
    return errors;
  }
  if (row.status !== "found") errors.push('status must be "found" or "not_found"');
  if (row.currency !== CURRENCY[row.country]) errors.push(`currency for ${row.country} must be ${CURRENCY[row.country]}`);
  if (!PERIODS.has(row.period)) errors.push("period must be year, month or hour");
  if (!STATISTICS.has(row.statistic)) errors.push("statistic must be median, mean, p10…p90 or range");
  if (!SOURCE_KINDS.has(row.source_kind)) errors.push(`source_kind must be one of ${[...SOURCE_KINDS].join(", ")}`);
  if (!isHttps(row.source_url)) errors.push("source_url must be an https link to the page that shows the figure");
  if (!row.source_publisher || String(row.source_publisher).trim().length < 2) errors.push("source_publisher is required");
  if (!row.source_occupation || String(row.source_occupation).trim().length < 2) errors.push("source_occupation (the job title used by the source) is required");
  const y = Number(row.reference_year);
  if (!Number.isInteger(y) || y < thisYear - 4 || y > thisYear) errors.push(`reference_year must be between ${thisYear - 4} and ${thisYear}`);
  const lo = num(row.low), mid = num(row.mid), hi = num(row.high);
  for (const [k, v] of [["low", lo], ["mid", mid], ["high", hi]]) if (v !== null && !(Number.isFinite(v) && v > 0)) errors.push(`${k} must be a positive number`);
  if (mid === null && (lo === null || hi === null)) errors.push("give mid, or both low and high");
  if (lo !== null && hi !== null && lo > hi) errors.push("low is above high");
  if (mid !== null && lo !== null && mid < lo) errors.push("mid is below low");
  if (mid !== null && hi !== null && mid > hi) errors.push("mid is above high");
  if (row.statistic === "range" && (lo === null || hi === null)) errors.push("statistic range needs low and high");
  const vals = [lo, mid, hi].filter((v) => v !== null);
  if (vals.length && vals.every((v) => v % 1000 === 0) && vals.length >= 2 && row.source_kind !== "collective_agreement") {
    errors.push("all figures are round thousands: copy the exact figures the source shows");
  }
  return errors;
}

export function checkResults(lines, queue, thisYear) {
  const keys = new Set(queue.map((q) => q.career_key));
  const accepted = [], rejected = [];
  const seen = new Set();
  lines.forEach((line, i) => {
    if (!line.trim()) return;
    let row;
    try { row = JSON.parse(line); } catch { rejected.push({ line: i + 1, errors: ["not valid JSON"] }); return; }
    const errors = checkRow(row, keys, thisYear);
    const id = `${row.career_key}|${row.country}|${row.statistic}|${row.period}`;
    if (seen.has(id)) errors.push("duplicate career/country/statistic/period");
    seen.add(id);
    (errors.length ? rejected : accepted).push(errors.length ? { line: i + 1, career_key: row.career_key, country: row.country, errors } : row);
  });
  const covered = new Set(accepted.filter((r) => r.status === "found").map((r) => r.career_key));
  return { checked: accepted.length + rejected.length, accepted: accepted.length, rejected: rejected.length, careersWithAFigure: covered.size, careersInQueue: keys.size, rejections: rejected, acceptedRows: accepted };
}

function main([cmd, ...args]) {
  if (cmd === "queue") {
    const [registryPath, curatedPath, outDir] = args;
    const registry = readFileSync(registryPath, "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l));
    const curated = JSON.parse(readFileSync(curatedPath, "utf8"));
    const queue = buildQueue(registry, curated);
    mkdirSync(outDir, { recursive: true });
    const cols = ["career_key", "slug", "title", "isco", "origin"];
    writeFileSync(join(outDir, "salary-research-queue.csv"), [cols.join(","), ...queue.map((r) => cols.map((c) => csvCell(r[c])).join(","))].join("\n") + "\n");
    console.log(JSON.stringify({ careers: queue.length, curated: queue.filter((r) => r.origin === "curated").length, imported: queue.filter((r) => r.origin === "imported").length, countries: COUNTRIES.length }));
    return;
  }
  if (cmd === "check") {
    const [resultsPath, queuePath, reportPath] = args;
    const queue = parseCsv(readFileSync(queuePath, "utf8"));
    const out = checkResults(readFileSync(resultsPath, "utf8").split("\n"), queue);
    const { acceptedRows, ...summary } = out;
    if (reportPath) writeFileSync(reportPath, JSON.stringify(summary, null, 1));
    console.log(JSON.stringify({ ...summary, rejections: summary.rejections.length }));
    process.exitCode = out.rejected ? 1 : 0;
    return;
  }
  console.error("usage: salary-research.mjs queue|check …");
  process.exitCode = 2;
}

if (import.meta.url === `file://${process.argv[1]}`) main(process.argv.slice(2));
