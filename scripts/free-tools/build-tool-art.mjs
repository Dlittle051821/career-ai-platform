#!/usr/bin/env node
// Free Tools UX V2.0: builds the ten catalogue illustrations.
//
//   node scripts/free-tools/build-tool-art.mjs --atlas  <Nextwise_Tool_Illustrations_Atlas.png>
//   node scripts/free-tools/build-tool-art.mjs --mockup <Nextwise_Free_Tools_Final_Design.png>
//
// --atlas  cuts the approved 5 x 2 illustration atlas into ten equal cells
//          (row-major, in catalogue order), keeping an inset so no cell picks up
//          a neighbour's artwork.
// --mockup cuts the same illustrations from the approved final design mockup
//          (1670 x 1000), at the size they are drawn there. Used when the atlas
//          is not available; re-run with --atlas for higher-resolution art.
//
// Each image gets a soft elliptical edge so its studio background melts into
// the card tint, then is written as AVIF and WebP to public/free-tools/art/
// with a manifest (dimensions + SHA-256) that the catalogue and its tests read.
// Only local files are read and written; nothing is uploaded anywhere.

import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import sharp from "sharp";

// Catalogue order = atlas order (row 1: 1-5, row 2: 6-10).
export const ART_ORDER = [
  "international-grade-converter",
  "study-loan-calculator",
  "scholarship-explorer",
  "career-reality-check",
  "academic-profile-builder",
  "study-cost-calculator",
  "country-cv-studio",
  "university-eligibility-pre-check",
  "application-checklist-generator",
  "sop-motivation-letter-studio",
];

// Where each illustration is drawn in the 1670 x 1000 final mockup (laptop part).
const MOCKUP_BOXES = {
  "international-grade-converter": [462, 226, 610, 376],
  "study-loan-calculator": [1010, 222, 1180, 372],
  "scholarship-explorer": [118, 402, 268, 520],
  "career-reality-check": [405, 402, 555, 520],
  "academic-profile-builder": [693, 402, 843, 520],
  "study-cost-calculator": [980, 402, 1130, 520],
  "country-cv-studio": [118, 672, 268, 790],
  "university-eligibility-pre-check": [405, 672, 555, 790],
  "application-checklist-generator": [693, 672, 843, 790],
  "sop-motivation-letter-studio": [980, 672, 1130, 790],
};

const OUT = "public/free-tools/art";
const MAX_W = 360;

function featherMask(w, h) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}">
  <defs><radialGradient id="g" cx="50%" cy="50%" r="50%">
    <stop offset="72%" stop-color="#fff" stop-opacity="1"/>
    <stop offset="100%" stop-color="#fff" stop-opacity="0"/>
  </radialGradient></defs>
  <ellipse cx="${w / 2}" cy="${h / 2}" rx="${w * 0.56}" ry="${h * 0.56}" fill="url(#g)"/></svg>`;
  return Buffer.from(svg);
}

async function emit(id, region, source) {
  const { left, top, width, height } = region;
  let img = sharp(source).extract({ left, top, width, height });
  const w = Math.min(width, MAX_W);
  const h = Math.round((height * w) / width);
  img = img.resize(w, h, { kernel: "lanczos3" }).ensureAlpha().composite([{ input: featherMask(w, h), blend: "dest-in" }]);
  const png = await img.png().toBuffer();
  const avif = await sharp(png).avif({ quality: 60, effort: 6 }).toBuffer();
  const webp = await sharp(png).webp({ quality: 82, alphaQuality: 90, effort: 6 }).toBuffer();
  writeFileSync(join(OUT, `${id}.avif`), avif);
  writeFileSync(join(OUT, `${id}.webp`), webp);
  const sha = (b) => createHash("sha256").update(b).digest("hex");
  return { id, width: w, height: h, avif: { bytes: avif.length, sha256: sha(avif) }, webp: { bytes: webp.length, sha256: sha(webp) } };
}

async function main() {
  const [mode, file] = process.argv.slice(2);
  if (!["--atlas", "--mockup"].includes(mode) || !file) {
    console.error("usage: build-tool-art.mjs --atlas <atlas.png> | --mockup <mockup.png>");
    process.exit(2);
  }
  const source = readFileSync(file);
  const meta = await sharp(source).metadata();
  mkdirSync(OUT, { recursive: true });
  const regions = {};
  if (mode === "--atlas") {
    const cw = Math.floor(meta.width / 5);
    const ch = Math.floor(meta.height / 2);
    const inset = Math.round(Math.min(cw, ch) * 0.04);
    ART_ORDER.forEach((id, i) => {
      regions[id] = { left: (i % 5) * cw + inset, top: Math.floor(i / 5) * ch + inset, width: cw - 2 * inset, height: ch - 2 * inset };
    });
  } else {
    if (meta.width !== 1670 || meta.height !== 1000) throw new Error(`expected the 1670 x 1000 final mockup, got ${meta.width} x ${meta.height}`);
    for (const id of ART_ORDER) {
      const [x0, y0, x1, y1] = MOCKUP_BOXES[id];
      regions[id] = { left: x0, top: y0, width: x1 - x0, height: y1 - y0 };
    }
  }
  const items = [];
  for (const id of ART_ORDER) items.push(await emit(id, regions[id], source));
  const manifest = {
    source: mode === "--atlas" ? "illustration-atlas" : "final-design-mockup",
    sourceSha256: createHash("sha256").update(source).digest("hex"),
    sourceSize: [meta.width, meta.height],
    items,
  };
  writeFileSync(join(OUT, "manifest.json"), JSON.stringify(manifest, null, 2) + "\n");
  console.log(JSON.stringify({ source: manifest.source, images: items.length, totalAvifBytes: items.reduce((a, b) => a + b.avif.bytes, 0), totalWebpBytes: items.reduce((a, b) => a + b.webp.bytes, 0) }));
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
