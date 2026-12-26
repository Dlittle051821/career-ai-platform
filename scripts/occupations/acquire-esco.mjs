#!/usr/bin/env node
/**
 * NW-GCKB-V1 — step 1 (acquisition) for ESCO occupations.
 *
 * Reads the public ESCO Web Service API (no key) and stores one JSON file per
 * occupation under <dir>/esco/<version>/occupations/<uuid>.json. It is
 * idempotent and resumable: an occupation already on disk is not fetched again,
 * and progress is written to checkpoint.json after every batch. Failures are
 * retried with back-off and listed in failures.json for a later run.
 *
 * Licence: ESCO is reusable under Commission Decision 2011/833/EU (attribution,
 * no distortion of meaning). See docs/gckb/SOURCE-REGISTER.md.
 *
 *   NODE_USE_ENV_PROXY=1 node scripts/occupations/acquire-esco.mjs --dir .occupation-data --version v1.2.1 [--concurrency 4]
 */
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";

const args = Object.fromEntries(process.argv.slice(2).reduce((acc, a, i, all) => (a.startsWith("--") ? [...acc, [a.slice(2), all[i + 1]?.startsWith("--") || all[i + 1] === undefined ? "true" : all[i + 1]]] : acc), []));
const DIR = path.resolve(args.dir ?? ".occupation-data");
const VERSION = args.version ?? "v1.2.1";
const CONC = Math.max(1, Math.min(8, Number(args.concurrency ?? 4)));
const API = "https://ec.europa.eu/esco/api";
const root = path.join(DIR, "esco", VERSION);
const occDir = path.join(root, "occupations");
fs.mkdirSync(occDir, { recursive: true });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function getJson(url, tries = 5) {
  for (let i = 0; i < tries; i++) {
    try {
      const res = await fetch(url, { headers: { accept: "application/json", "user-agent": "Nextwise-GCKB/1.0 (occupation import; contact founder@nextwise.com)" } });
      if (res.status === 429 || res.status >= 500) throw new Error(`HTTP ${res.status}`);
      if (!res.ok) return { error: `HTTP ${res.status}` };
      return { data: await res.json() };
    } catch (e) {
      await sleep(1000 * 2 ** i);
      if (i === tries - 1) return { error: String(e) };
    }
  }
}

// 1. the list of occupation URIs (cached)
const listFile = path.join(root, "occupation-index.json");
let index;
if (fs.existsSync(listFile)) index = JSON.parse(fs.readFileSync(listFile, "utf8"));
else {
  index = [];
  // the ESCO search API treats `offset` as a page number (offset=1 is the second page of `limit` results)
  for (let page = 0; ; page++) {
    const r = await getJson(`${API}/search?language=en&type=occupation&limit=200&offset=${page}`);
    if (r.error) throw new Error(`index page ${page}: ${r.error}`);
    const rows = r.data._embedded?.results ?? [];
    index.push(...rows.map((x) => ({ uri: x.uri, title: x.title })));
    process.stdout.write(`index ${index.length}/${r.data.total}\r`);
    if (rows.length < 200 || index.length >= r.data.total) break;
    await sleep(200);
  }
  index = [...new Map(index.map((x) => [x.uri, x])).values()].sort((a, b) => a.uri.localeCompare(b.uri));
  fs.writeFileSync(listFile, JSON.stringify(index, null, 0));
}
console.log(`\nESCO ${VERSION}: ${index.length} occupation URIs`);

// 2. details, resumable
const todo = index.filter((x) => !fs.existsSync(path.join(occDir, x.uri.split("/").pop() + ".json")));
console.log(`to fetch: ${todo.length}`);
const failures = [];
let done = index.length - todo.length;
let cursor = 0;
async function worker() {
  while (cursor < todo.length) {
    const item = todo[cursor++];
    const id = item.uri.split("/").pop();
    const r = await getJson(`${API}/resource/occupation?uri=${encodeURIComponent(item.uri)}&language=en`);
    if (r.error) failures.push({ uri: item.uri, error: r.error });
    else fs.writeFileSync(path.join(occDir, id + ".json"), JSON.stringify(r.data));
    done++;
    if (done % 50 === 0) {
      fs.writeFileSync(path.join(root, "checkpoint.json"), JSON.stringify({ version: VERSION, total: index.length, done, failures: failures.length, at: new Date().toISOString() }));
      process.stdout.write(`fetched ${done}/${index.length} (failures ${failures.length})\r`);
    }
    await sleep(120);
  }
}
await Promise.all(Array.from({ length: CONC }, worker));
fs.writeFileSync(path.join(root, "failures.json"), JSON.stringify(failures, null, 1));
const files = fs.readdirSync(occDir).filter((f) => f.endsWith(".json")).sort();
const manifest = files.map((f) => `${crypto.createHash("sha256").update(fs.readFileSync(path.join(occDir, f))).digest("hex")}  occupations/${f}`).join("\n") + "\n";
fs.writeFileSync(path.join(root, "SHA256SUMS.txt"), manifest);
fs.writeFileSync(path.join(root, "checkpoint.json"), JSON.stringify({ version: VERSION, total: index.length, done: files.length, failures: failures.length, at: new Date().toISOString(), complete: failures.length === 0 && files.length === index.length }));
console.log(`\ndone: ${files.length}/${index.length} on disk, ${failures.length} failures`);
