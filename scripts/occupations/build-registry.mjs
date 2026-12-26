#!/usr/bin/env node
/**
 * NW-GCKB-V1 — deterministic occupation pipeline (steps 2–12 of the brief).
 *
 *   node scripts/occupations/build-registry.mjs \
 *     --esco <dir>/esco/v1.2.1 --onet <dir>/db_31_1_text --crosswalk <file.csv> \
 *     --curated curated-careers.json --out <outdir> [--verified 2026-12-26]
 *
 * Input: ESCO occupation JSON (acquire-esco.mjs), the O*NET text database, the
 * official ESCO–O*NET crosswalk CSV and the curated Nextwise careers (JSON dump
 * of src/data/careers). Output, all deterministic (same input → byte-identical
 * output): registry.jsonl, report.json, and idempotent SQL batches for
 * 0031's tables. Nothing here calls an AI model or invents text: every profile
 * field is copied from a named source, or marked as not recorded.
 *
 * ESCO v1.2.1 is the canonical spine (one canonical occupation per ESCO
 * occupation concept). O*NET adds tasks, software examples and US job-zone
 * preparation ONLY where the official crosswalk says exactMatch or closeMatch.
 * ISCO-08 (from ESCO's hierarchy) gives the unit group and the ILO skill level.
 */
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";

const args = Object.fromEntries(process.argv.slice(2).reduce((acc, a, i, all) => (a.startsWith("--") ? [...acc, [a.slice(2), all[i + 1]]] : acc), []));
for (const k of ["esco", "onet", "crosswalk", "curated", "out"]) if (!args[k]) throw new Error(`missing --${k}`);
const VERIFIED = args.verified ?? "2026-12-26";
const ESCO_VERSION = "v1.2.1";
const ONET_VERSION = "31.1";
const OUT = path.resolve(args.out);
fs.mkdirSync(path.join(OUT, "sql"), { recursive: true });

// ---------------------------------------------------------------- helpers
const sha = (s) => crypto.createHash("sha256").update(s).digest("hex");
/** RFC 4122 UUID v5 (namespace = the ESCO occupation namespace below). */
const NS = Buffer.from("6ba7b8119dad11d180b400c04fd430c8", "hex"); // URL namespace
function uuidv5(name) {
  const h = crypto.createHash("sha1").update(Buffer.concat([NS, Buffer.from(name, "utf8")])).digest();
  h[6] = (h[6] & 0x0f) | 0x50;
  h[8] = (h[8] & 0x3f) | 0x80;
  const x = h.subarray(0, 16).toString("hex");
  return `${x.slice(0, 8)}-${x.slice(8, 12)}-${x.slice(12, 16)}-${x.slice(16, 20)}-${x.slice(20)}`;
}
export const normalize = (s) => s.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/&/g, " and ").replace(/[^a-z0-9]+/g, " ").trim();
const slugify = (s) => normalize(s).replace(/\s+/g, "-").slice(0, 90).replace(/-+$/g, "");
const sentenceCase = (s) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : s);
const lit = (v) => (v === null || v === undefined ? "null" : `'${String(v).replace(/'/g, "''")}'`);
const jsonLit = (o) => `${lit(JSON.stringify(o))}::jsonb`;
function tsv(file) {
  const lines = fs.readFileSync(file, "utf8").replace(/\r/g, "").split("\n").filter(Boolean);
  const head = lines.shift().split("\t");
  return lines.map((l) => Object.fromEntries(l.split("\t").map((v, i) => [head[i], v])));
}
function csvRows(text) {
  const rows = [];
  let row = [], cell = "", q = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (q) {
      if (ch === '"' && text[i + 1] === '"') { cell += '"'; i++; } else if (ch === '"') q = false; else cell += ch;
    } else if (ch === '"') q = true;
    else if (ch === ",") { row.push(cell); cell = ""; }
    else if (ch === "\n") { row.push(cell); rows.push(row); row = []; cell = ""; }
    else if (ch !== "\r") cell += ch;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows;
}
/** First sentences up to ~300 characters, never cut mid-sentence when avoidable. */
function summaryOf(text) {
  const t = text.replace(/\s+/g, " ").trim();
  if (t.length <= 300) return t;
  const parts = t.match(/[^.!?]+[.!?]+(\s|$)/g) ?? [t];
  let out = "";
  for (const p of parts) { if ((out + p).length > 300) break; out += p; }
  return (out || t.slice(0, 297) + "…").trim();
}

// ---------------------------------------------------------------- ISCO → Nextwise family, and ILO skill levels
const FAMILY_BY_ISCO = [
  ["111", "government_public_policy"], ["1342", "healthcare_medicine"], ["1343", "healthcare_medicine"], ["1345", "education"], ["1330", "technology_computing"], ["133", "technology_computing"],
  ["131", "agriculture_fisheries"], ["132", "operations_supply_chain"], ["141", "hospitality_tourism"], ["142", "retail_customer_service"], ["11", "business_management"], ["12", "business_management"], ["13", "business_management"], ["14", "business_management"],
  ["212", "data_ai"], ["211", "physical_sciences"], ["213", "life_sciences"], ["2163", "design_creative"], ["2166", "design_creative"], ["216", "architecture_built_environment"], ["214", "engineering"], ["215", "engineering"],
  ["22", "healthcare_medicine"], ["231", "research_academia"], ["23", "education"], ["241", "finance_economics"], ["2422", "government_public_policy"], ["243", "sales_marketing"], ["24", "business_management"], ["25", "technology_computing"],
  ["261", "law_legal"], ["2631", "finance_economics"], ["2632", "research_academia"], ["2633", "research_academia"], ["2634", "psychology_human_services"], ["2635", "psychology_human_services"], ["2636", "psychology_human_services"],
  ["262", "media_communication"], ["264", "media_communication"], ["2656", "media_communication"], ["265", "arts_performance"],
  ["3131", "energy"], ["312", "manufacturing_production"], ["313", "manufacturing_production"], ["3142", "agriculture_fisheries"], ["3143", "agriculture_fisheries"], ["314", "life_sciences"], ["3151", "marine_maritime"], ["3152", "marine_maritime"], ["315", "aviation_aerospace"], ["311", "engineering"],
  ["32", "healthcare_medicine"], ["331", "finance_economics"], ["332", "sales_marketing"], ["333", "business_management"], ["334", "admin_office"], ["335", "government_public_policy"],
  ["3411", "law_legal"], ["341", "psychology_human_services"], ["342", "sports"], ["3431", "media_communication"], ["3432", "design_creative"], ["3434", "hospitality_tourism"], ["343", "arts_performance"], ["35", "technology_computing"],
  ["422", "retail_customer_service"], ["41", "admin_office"], ["42", "admin_office"], ["43", "admin_office"], ["44", "admin_office"],
  ["511", "hospitality_tourism"], ["512", "hospitality_tourism"], ["513", "hospitality_tourism"], ["51", "personal_care_services"], ["52", "retail_customer_service"], ["532", "healthcare_medicine"], ["53", "personal_care_services"], ["54", "protective_services"],
  ["61", "agriculture_fisheries"], ["62", "agriculture_fisheries"], ["63", "agriculture_fisheries"],
  ["7231", "automotive_mobility"], ["7232", "aviation_aerospace"], ["741", "skilled_trades"], ["71", "skilled_trades"], ["72", "skilled_trades"], ["73", "skilled_trades"], ["74", "skilled_trades"], ["75", "skilled_trades"],
  ["81", "manufacturing_production"], ["82", "manufacturing_production"], ["835", "marine_maritime"], ["83", "transport_driving"],
  ["91", "personal_care_services"], ["92", "agriculture_fisheries"], ["932", "manufacturing_production"], ["933", "operations_supply_chain"], ["93", "skilled_trades"], ["94", "hospitality_tourism"], ["95", "retail_customer_service"], ["96", "personal_care_services"],
  ["0", "armed_forces"],
].sort((a, b) => b[0].length - a[0].length);
export function familyFor(isco) {
  if (!isco) return null;
  return FAMILY_BY_ISCO.find(([p]) => isco.startsWith(p))?.[1] ?? null;
}
/** ILO ISCO-08 skill levels (isco.ilo.org): major groups, with managers and armed forces at sub-major level. */
export function skillLevelFor(isco) {
  if (!isco) return null;
  const m = isco[0];
  if (m === "1") return isco.startsWith("14") ? 3 : 4;
  if (m === "0") return isco.startsWith("01") ? 4 : isco.startsWith("02") ? 2 : 1;
  return { 2: 4, 3: 3, 4: 2, 5: 2, 6: 2, 7: 2, 8: 2, 9: 1 }[m] ?? null;
}
const SKILL_LEVEL_TEXT = {
  4: "Usually a university degree (bachelor's or higher) or equivalent experience.",
  3: "Usually post-secondary vocational education, a diploma or a short higher-education programme, or equivalent experience.",
  2: "Usually secondary education, often with vocational training or an apprenticeship.",
  1: "Usually a basic level of education; most skills are learnt on the job.",
};

// ---------------------------------------------------------------- 1. ESCO normalisation and schema validation
const rejected = [];
const escoFiles = fs.readdirSync(path.join(args.esco, "occupations")).filter((f) => f.endsWith(".json")).sort();
const esco = [];
const escoRawSums = [];
for (const f of escoFiles) {
  const rawText = fs.readFileSync(path.join(args.esco, "occupations", f), "utf8");
  escoRawSums.push(`${sha(rawText)}  ${f}`);
  let d;
  try { d = JSON.parse(rawText); } catch { rejected.push({ source: "esco", id: f, reason: "invalid JSON" }); continue; }
  const uri = d.uri;
  const title = d.preferredLabel?.en ?? d.title;
  const description = d.description?.en?.literal?.trim() ?? "";
  if (!uri || !/^http:\/\/data\.europa\.eu\/esco\/occupation\/[0-9a-f-]{36}$/.test(uri)) { rejected.push({ source: "esco", id: f, reason: "missing or invalid URI" }); continue; }
  if (!title) { rejected.push({ source: "esco", id: uri, reason: "no English preferred label" }); continue; }
  if (d.status && d.status !== "released") { rejected.push({ source: "esco", id: uri, reason: `status ${d.status}` }); continue; }
  const ancestors = d._embedded?.ancestors ?? [];
  const iscoAnc = ancestors.map((a) => a._links?.self?.uri ?? "").filter((u) => /\/isco\/C\d+$/.test(u));
  const iscoUnit = iscoAnc.map((u) => u.match(/C(\d+)$/)[1]).sort((a, b) => b.length - a.length)[0] ?? (d.code?.match(/^(\d{4})/)?.[1] ?? null);
  const iscoLabel = ancestors.find((a) => a._links?.self?.uri?.endsWith(`/isco/C${iscoUnit}`))?.title ?? null;
  const L = d._links ?? {};
  const skills = (k) => (Array.isArray(L[k]) ? L[k] : []).map((s) => ({ label: s.title, uri: s.uri, type: s.skillType?.endsWith("/knowledge") ? "knowledge" : "skill" })).filter((s) => s.label);
  const broader = (Array.isArray(L.broaderOccupation) ? L.broaderOccupation : []).filter((x) => /\/occupation\//.test(x.uri)).map((x) => x.uri);
  const narrower = (Array.isArray(L.narrowerOccupation) ? L.narrowerOccupation : []).map((x) => x.uri);
  const regulated = L.regulatedProfessionNote?.uri ? (/unregulated/.test(L.regulatedProfessionNote.uri) ? "unregulated" : "regulated") : "unknown";
  esco.push({
    uri, uuid: uri.split("/").pop(), title, description, code: d.code ?? null, isco: iscoUnit, iscoLabel,
    alt: [...new Set((d.alternativeLabel?.en ?? []).map((x) => x.trim()).filter(Boolean))],
    hidden: [...new Set((d.hiddenLabel?.en ?? []).map((x) => x.trim()).filter(Boolean))],
    essential: skills("hasEssentialSkill"), optional: skills("hasOptionalSkill"), broader, narrower, regulated,
  });
}
const byUri = new Map(esco.map((o) => [o.uri, o]));

// ---------------------------------------------------------------- 2. O*NET
const onetOcc = new Map(tsv(path.join(args.onet, "Occupation Data.txt")).map((r) => [r["O*NET-SOC Code"], { code: r["O*NET-SOC Code"], title: r.Title, description: r.Description }]));
const onetTasks = new Map();
for (const r of tsv(path.join(args.onet, "Task Statements.txt"))) {
  if (r["Task Type"] !== "Core") continue;
  const list = onetTasks.get(r["O*NET-SOC Code"]) ?? [];
  list.push({ id: r["Task ID"], text: r.Task, n: Number(r["Incumbents Responding"]) || 0 });
  onetTasks.set(r["O*NET-SOC Code"], list);
}
const jobZone = new Map(tsv(path.join(args.onet, "Job Zones.txt")).map((r) => [r["O*NET-SOC Code"], Number(r["Job Zone"])]));
const jzRef = new Map(tsv(path.join(args.onet, "Job Zone Reference.txt")).map((r) => [Number(r["Job Zone"]), { name: r.Name, education: r.Education }]));
const software = new Map();
for (const r of tsv(path.join(args.onet, "Software Skills.txt"))) {
  if (r["Hot Technology"] !== "Y") continue;
  const list = software.get(r["O*NET-SOC Code"]) ?? [];
  if (!list.some((x) => x.name === r["Workplace Example"])) list.push({ name: r["Workplace Example"], category: r["Element Name"] });
  software.set(r["O*NET-SOC Code"], list);
}

// ---------------------------------------------------------------- 3. crosswalk
const cwRows = csvRows(fs.readFileSync(args.crosswalk, "utf8").replace(/^\uFEFF/, ""));
const hi = cwRows.findIndex((r) => r[0] === "O*NET Id");
const cw = new Map(); // esco uri → [{onet, type}]
let cwCount = 0;
for (const r of cwRows.slice(hi + 1)) {
  if (!r[0] || !r[3]) continue;
  const type = (r[6] ?? "").trim();
  const list = cw.get(r[3]) ?? [];
  list.push({ onet: r[0].trim(), type });
  cw.set(r[3], list);
  cwCount++;
}
const MATCH = { exactMatch: "exact", closeMatch: "close", broadMatch: "broad", narrowMatch: "narrow", relatedMatch: "related" };
const TYPE_RANK = { exactMatch: 0, closeMatch: 1, narrowMatch: 2, broadMatch: 3, relatedMatch: 4 };

// ---------------------------------------------------------------- 4. curated careers and matching
const curated = JSON.parse(fs.readFileSync(args.curated, "utf8"));
const curatedSlugs = new Set(curated.map((c) => c.slug));
const curatedKeys = new Set(curated.map((c) => c.careerKey));
const curatedByTitle = new Map();
for (const c of curated) for (const t of [c.title, c.shortTitle].filter(Boolean)) {
  const k = normalize(t);
  curatedByTitle.set(k, [...(curatedByTitle.get(k) ?? []), c]);
}
const curatedByAlias = new Map();
for (const c of curated) for (const t of c.aliases ?? []) {
  const k = normalize(t);
  curatedByAlias.set(k, [...(curatedByAlias.get(k) ?? []), c]);
}

// ---------------------------------------------------------------- 5. duplicates among ESCO (same normalised title)
const titleCount = new Map();
for (const o of esco) titleCount.set(normalize(o.title), (titleCount.get(normalize(o.title)) ?? 0) + 1);

// ---------------------------------------------------------------- 6. canonical records
const usedSlugs = new Set(curatedSlugs);
const registry = [];
const matchCandidates = [];
const sortedEsco = [...esco].sort((a, b) => a.uri.localeCompare(b.uri));
const keyOf = (o) => `esco_${o.uuid.replace(/-/g, "").slice(0, 16)}`;

// slugs first (deterministic, unique)
const slugByUri = new Map();
for (const o of sortedEsco) {
  let s = slugify(o.title) || `occupation-${o.uuid.slice(0, 8)}`;
  if (usedSlugs.has(s)) s = `${s}-${o.isco ?? "x"}`;
  if (usedSlugs.has(s)) s = `${s}-${o.uuid.slice(0, 6)}`;
  usedSlugs.add(s);
  slugByUri.set(o.uri, s);
}

for (const o of sortedEsco) {
  const id = uuidv5(o.uri);
  const key = keyOf(o);
  const family = familyFor(o.isco);
  const level = skillLevelFor(o.isco);
  const xw = (cw.get(o.uri) ?? []).filter((x) => onetOcc.has(x.onet)).sort((a, b) => (TYPE_RANK[a.type] ?? 9) - (TYPE_RANK[b.type] ?? 9) || a.onet.localeCompare(b.onet));
  const best = xw.find((x) => x.type === "exactMatch" || x.type === "closeMatch") ?? null;
  const tasks = best ? (onetTasks.get(best.onet) ?? []).sort((a, b) => b.n - a.n || Number(a.id) - Number(b.id)).slice(0, 12).map((t) => ({ text: t.text, source: "onet", onetTaskId: t.id })) : [];
  const tech = best ? (software.get(best.onet) ?? []).slice(0, 12) : [];
  const jz = best ? jobZone.get(best.onet) : undefined;
  const title = sentenceCase(o.title);
  const kind = o.broader.some((u) => byUri.has(u)) ? "specialisation" : "occupation";
  const parent = o.broader.map((u) => byUri.get(u)).find(Boolean) ?? null;

  // related: broader, narrower, then same ISCO unit group (explainable, capped)
  const related = [];
  const pushRel = (r, reason) => { if (r && r.uri !== o.uri && !related.some((x) => x.key === keyOf(r)) && related.length < 8) related.push({ key: keyOf(r), slug: slugByUri.get(r.uri), title: sentenceCase(r.title), reason }); };
  for (const u of o.broader) pushRel(byUri.get(u), "broader occupation");
  for (const u of o.narrower) pushRel(byUri.get(u), "specialisation");
  for (const r of sortedEsco) { if (related.length >= 8) break; if (r.isco && r.isco === o.isco) pushRel(r, `same ISCO-08 group ${o.isco}`); }

  const essential = o.essential.slice(0, 25);
  const knowledge = o.essential.filter((s) => s.type === "knowledge").slice(0, 12);
  const activities = o.essential.filter((s) => s.type === "skill").slice(0, 15);
  const altTitles = o.alt.filter((t) => normalize(t) !== normalize(o.title)).slice(0, 15);

  const sources = [
    { id: "esco", title: `ESCO ${ESCO_VERSION} — ${o.title}`, url: `https://esco.ec.europa.eu/en/classification/occupation?uri=${encodeURIComponent(o.uri)}`, conceptUri: o.uri, licence: "European Commission, ESCO — reuse under Commission Decision 2011/833/EU" },
    ...(o.isco ? [{ id: "isco08", title: `ISCO-08 unit group ${o.isco}${o.iscoLabel ? ` — ${o.iscoLabel}` : ""}`, url: "https://isco.ilo.org/en/isco-08", licence: "International Labour Organization" }] : []),
    ...(best ? [{ id: "onet", title: `O*NET ${ONET_VERSION} — ${onetOcc.get(best.onet).title} (${best.onet}), ${MATCH[best.type]} match in the official ESCO–O*NET crosswalk`, url: `https://www.onetonline.org/link/summary/${best.onet}`, licence: "O*NET 31.1 Database by USDOL/ETA, CC BY 4.0" }] : []),
  ];
  const education = level ? {
    iscoSkillLevel: level,
    summary: `Typical skill level ${level} of 4 (ILO ISCO-08). ${SKILL_LEVEL_TEXT[level]}`,
    text: SKILL_LEVEL_TEXT[level],
    ...(jz && jzRef.get(jz) ? { onetJobZone: { zone: jz, name: jzRef.get(jz).name, education: jzRef.get(jz).education, country: "United States" } } : {}),
    mandatory: null,
  } : null;

  const profile = {
    version: 1,
    summary: summaryOf(o.description),
    description: o.description,
    altTitles,
    isco: o.isco ? { code: o.isco, label: o.iscoLabel } : null,
    escoCode: o.code,
    kind,
    parent: parent ? { key: keyOf(parent), slug: slugByUri.get(parent.uri), title: sentenceCase(parent.title) } : null,
    regulated: o.regulated,
    activities: activities.map((s) => ({ label: sentenceCase(s.label), uri: s.uri })),
    knowledge: knowledge.map((s) => ({ label: sentenceCase(s.label), uri: s.uri })),
    essentialSkills: essential.map((s) => ({ label: sentenceCase(s.label), uri: s.uri, type: s.type })),
    optionalSkills: o.optional.slice(0, 15).map((s) => ({ label: sentenceCase(s.label), uri: s.uri, type: s.type })),
    tasks,
    technology: tech,
    education,
    related,
    sources,
    missing: ["deliverables", "progression", "environment", "salary", ...(tasks.length ? [] : ["tasks"]), ...(education ? [] : ["education"])],
    searchText: [o.title, ...altTitles, o.iscoLabel ?? "", ...activities.slice(0, 10).map((s) => s.label), ...knowledge.slice(0, 6).map((s) => s.label)].join(" ").slice(0, 4000),
    datasetVersions: { esco: ESCO_VERSION, ...(best ? { onet: ONET_VERSION } : {}) },
    verified: VERIFIED,
  };

  // quality gate (field-level)
  const completeness = {
    title: Boolean(title), classification: Boolean(o.isco), source: true, description: o.description.length >= 80,
    responsibilities: tasks.length >= 5 || activities.length >= 8, skills: essential.length >= 5, education: Boolean(education), family: Boolean(family),
    tasks: tasks.length, activities: activities.length, essentialSkills: essential.length, altTitles: altTitles.length, technology: tech.length, related: related.length,
  };
  const failures = Object.entries({ title: completeness.title, classification: completeness.classification, description: completeness.description, responsibilities: completeness.responsibilities, skills: completeness.skills, education: completeness.education, family: completeness.family })
    .filter(([, ok]) => !ok).map(([k]) => k);
  const indexable = failures.length === 0 && o.description.length >= 120 && (tasks.length >= 5 || activities.length >= 10);
  let status = failures.length === 0 ? "ready" : "review";
  const reasons = [...failures.map((f) => `missing ${f}`)];

  // duplicate identity and existing curated careers
  if (titleCount.get(normalize(o.title)) > 1) { status = "review"; reasons.push("duplicate ESCO title"); }
  const exact = curatedByTitle.get(normalize(o.title)) ?? [];
  const aliasHits = [...new Set([...(curatedByAlias.get(normalize(o.title)) ?? []), ...o.alt.flatMap((t) => curatedByTitle.get(normalize(t)) ?? [])])].filter((c) => !exact.includes(c));
  if (exact.length === 1) {
    status = "linked";
    matchCandidates.push({ occupationId: id, careerKey: exact[0].careerKey, score: 1, reason: "exact preferred-title match", status: "accepted" });
  } else if (exact.length > 1 || aliasHits.length) {
    status = "review";
    reasons.push("possible match with a curated career — held for review");
    for (const c of [...exact, ...aliasHits]) matchCandidates.push({ occupationId: id, careerKey: c.careerKey, score: exact.includes(c) ? 0.95 : 0.8, reason: exact.includes(c) ? "ambiguous exact title" : "alternative-title match", status: "pending" });
  }
  if (curatedKeys.has(key)) { status = "held_duplicate"; reasons.push("key collides with a curated career"); }

  registry.push({
    id, occupationKey: key, slug: slugByUri.get(o.uri), title, description: o.description, kind, parentUri: parent?.uri ?? null, familyKey: family ?? "business_management",
    isco: o.isco, escoUri: o.uri, status, seoIndexable: indexable && status === "ready", profile, completeness, quality: { passed: failures.length === 0, failures, reasons, indexable },
    codes: [
      { scheme: "esco", code: o.uri, label: o.title, matchType: "exact", source: `ESCO ${ESCO_VERSION}` },
      ...(o.isco ? [{ scheme: "isco08", code: o.isco, label: o.iscoLabel, matchType: "exact", source: `ESCO ${ESCO_VERSION} hierarchy` }] : []),
      ...xw.map((x) => ({ scheme: "onet_soc", code: x.onet, label: onetOcc.get(x.onet).title, matchType: MATCH[x.type] ?? "related", source: "ESCO–O*NET crosswalk (v1, Sep 2022)" })),
    ].filter((c, i, all) => all.findIndex((d) => d.scheme === c.scheme && d.code === c.code) === i),
    titles: [
      { title: o.title, kind: "preferred" },
      ...altTitles.map((t) => ({ title: t, kind: "alternative" })),
      ...o.hidden.slice(0, 10).map((t) => ({ title: t, kind: "hidden" })),
    ].map((t) => ({ ...t, normalized: normalize(t.title) })).filter((t, i, all) => t.normalized && all.findIndex((u) => u.normalized === t.normalized && u.kind === t.kind) === i),
  });
}

// O*NET occupations with no ESCO equivalent in the crosswalk: staged, not canonical (reported honestly)
const mappedOnet = new Set([...cw.values()].flat().map((x) => x.onet));
const onetUnmapped = [...onetOcc.keys()].filter((c) => !mappedOnet.has(c)).sort();

// ---------------------------------------------------------------- 7. outputs
const byStatus = registry.reduce((a, r) => ((a[r.status] = (a[r.status] ?? 0) + 1), a), {});
const report = {
  generatedFor: "NW-GCKB-V1",
  verified: VERIFIED,
  sources: {
    esco: { version: ESCO_VERSION, apiIndexed: JSON.parse(fs.readFileSync(path.join(args.esco, "occupation-index.json"), "utf8")).length, filesOnDisk: escoFiles.length, normalised: esco.length, rejected: rejected.filter((r) => r.source === "esco").length },
    onet: { version: ONET_VERSION, occupations: onetOcc.size, coreTaskOccupations: onetTasks.size, mappedToEsco: onetOcc.size - onetUnmapped.length, notMappedToEsco: onetUnmapped.length },
    crosswalk: { rows: cwCount, escoConceptsWithOnet: [...cw.keys()].filter((u) => byUri.has(u)).length },
    curated: { careers: curated.length },
  },
  canonicalOccupations: registry.length,
  byStatus,
  readyToPublish: byStatus.ready ?? 0,
  linkedToCurated: byStatus.linked ?? 0,
  heldForReview: byStatus.review ?? 0,
  heldDuplicate: byStatus.held_duplicate ?? 0,
  indexable: registry.filter((r) => r.seoIndexable).length,
  withOnetTasks: registry.filter((r) => r.profile.tasks.length > 0).length,
  matchCandidates: { accepted: matchCandidates.filter((m) => m.status === "accepted").length, pending: matchCandidates.filter((m) => m.status === "pending").length },
  byFamily: registry.filter((r) => r.status === "ready").reduce((a, r) => ((a[r.familyKey] = (a[r.familyKey] ?? 0) + 1), a), {}),
  reviewReasons: registry.filter((r) => r.status === "review").flatMap((r) => r.quality.reasons).reduce((a, k) => ((a[k] = (a[k] ?? 0) + 1), a), {}),
  rejected,
  recommendationReady: 0,
};
fs.writeFileSync(path.join(OUT, "report.json"), JSON.stringify(report, null, 1));
fs.writeFileSync(path.join(OUT, "registry.jsonl"), registry.map((r) => JSON.stringify(r)).join("\n") + "\n");
fs.writeFileSync(path.join(OUT, "match-candidates.json"), JSON.stringify(matchCandidates, null, 1));
fs.writeFileSync(path.join(OUT, "onet-unmapped.json"), JSON.stringify(onetUnmapped.map((c) => ({ code: c, title: onetOcc.get(c).title })), null, 1));
fs.writeFileSync(path.join(OUT, "esco-raw-SHA256SUMS.txt"), escoRawSums.join("\n") + "\n");

// SQL — idempotent batches
const BATCH = 250;
const sqlFiles = [];
const write = (name, body) => { fs.writeFileSync(path.join(OUT, "sql", name), body); sqlFiles.push(name); };
const now = new Date(`${VERIFIED}T00:00:00Z`).toISOString();
write("000_datasets.sql", `-- NW-GCKB-V1 dataset register (idempotent)\nbegin;\n` + [
  ["esco:v1.2.1", "esco", ESCO_VERSION, "ESCO — European Skills, Competences, Qualifications and Occupations", "Commission Decision 2011/833/EU (reuse of Commission documents)", "https://eur-lex.europa.eu/eli/dec/2011/833/oj/eng", "Contains information from ESCO v1.2.1, © European Union. Reuse authorised under Commission Decision 2011/833/EU.", "https://esco.ec.europa.eu/en/use-esco/download", esco.length, sha(escoRawSums.join("\n"))],
  ["onet:31.1", "onet", ONET_VERSION, "O*NET 31.1 Database", "CC BY 4.0", "https://www.onetcenter.org/license_db.html", "Includes information from the O*NET 31.1 Database by the U.S. Department of Labor, Employment and Training Administration (USDOL/ETA). Used under the CC BY 4.0 license. O*NET® is a trademark of USDOL/ETA.", "https://www.onetcenter.org/database.html", onetOcc.size, null],
  ["esco-onet-crosswalk:1", "other", "1 (Sep 2022)", "ESCO–O*NET Crosswalk (Occupations)", "Commission Decision 2011/833/EU", "https://eur-lex.europa.eu/eli/dec/2011/833/oj/eng", "ESCO–O*NET crosswalk, ESCO Secretariat with USDOL/ETA.", "https://esco.ec.europa.eu/en/use-esco/other-crosswalks", cwCount, sha(fs.readFileSync(args.crosswalk))],
].map((d) => `insert into public.occupation_datasets (id, source, version, title, licence, licence_url, attribution, source_url, retrieved_at, record_count, checksum) values (${d.slice(0, 8).map(lit).join(", ")}, ${lit(now)}, ${d[8]}, ${lit(d[9])}) on conflict (id) do update set record_count = excluded.record_count, checksum = excluded.checksum, retrieved_at = excluded.retrieved_at;`).join("\n") + "\ncommit;\n");

for (let i = 0; i < registry.length; i += BATCH) {
  const part = registry.slice(i, i + BATCH);
  const lines = ["-- NW-GCKB-V1 occupations batch (idempotent upsert; never downgrades a published, linked or rejected record)", "begin;"];
  for (const r of part) {
    lines.push(`insert into public.occupation_source_records (source, source_id, dataset_id, title, payload, checksum) values ('esco', ${lit(r.escoUri)}, 'esco:v1.2.1', ${lit(r.title)}, ${jsonLit({ uri: r.escoUri, title: r.title, isco: r.isco, description: r.description })}, ${lit(sha(JSON.stringify(r.profile)))}) on conflict (source, source_id, dataset_id) do update set payload = excluded.payload, checksum = excluded.checksum, imported_at = now();`);
    lines.push(`insert into public.occupations (id, occupation_key, slug, title, description, kind, family_key, isco_code, esco_uri, status, seo_indexable, profile, completeness, quality, dataset_version, verified_at) values (${lit(r.id)}, ${lit(r.occupationKey)}, ${lit(r.slug)}, ${lit(r.title)}, ${lit(r.description)}, ${lit(r.kind)}, ${lit(r.familyKey)}, ${lit(r.isco)}, ${lit(r.escoUri)}, ${lit(r.status === "linked" ? "review" : r.status)}, ${r.seoIndexable}, ${jsonLit(r.profile)}, ${jsonLit(r.completeness)}, ${jsonLit(r.quality)}, 'esco:v1.2.1', ${lit(VERIFIED)}) on conflict (id) do update set title = excluded.title, description = excluded.description, kind = excluded.kind, family_key = excluded.family_key, isco_code = excluded.isco_code, seo_indexable = excluded.seo_indexable, profile = excluded.profile, completeness = excluded.completeness, quality = excluded.quality, verified_at = excluded.verified_at, updated_at = now(), status = case when public.occupations.status in ('published', 'linked', 'rejected', 'held_duplicate') then public.occupations.status else excluded.status end;`);
    for (const c of r.codes) lines.push(`insert into public.occupation_codes (occupation_id, scheme, code, label, match_type, source) values (${lit(r.id)}, ${lit(c.scheme)}, ${lit(c.code)}, ${lit(c.label)}, ${lit(c.matchType)}, ${lit(c.source)}) on conflict (occupation_id, scheme, code) do update set label = excluded.label, match_type = excluded.match_type, source = excluded.source;`);
    if (r.titles.length) lines.push(`insert into public.occupation_titles (occupation_id, title, normalized, lang, kind, source) values ${r.titles.map((t) => `(${lit(r.id)}, ${lit(t.title)}, ${lit(t.normalized)}, 'en', ${lit(t.kind)}, 'esco:v1.2.1')`).join(", ")} on conflict (occupation_id, normalized, lang, kind) do nothing;`);
  }
  lines.push("commit;", "");
  write(`${String(Math.floor(i / BATCH) + 1).padStart(3, "0")}_occupations.sql`, lines.join("\n"));
}
// parents (second pass, after every occupation exists)
write("900_parents.sql", "begin;\n" + registry.filter((r) => r.parentUri).map((r) => `update public.occupations set parent_occupation_id = ${lit(uuidv5(r.parentUri))} where id = ${lit(r.id)} and parent_occupation_id is distinct from ${lit(uuidv5(r.parentUri))};`).join("\n") + "\ncommit;\n");
write("910_match_candidates.sql", "begin;\n" + matchCandidates.map((m) => `insert into public.occupation_match_candidates (occupation_id, career_id, score, reason, status) select ${lit(m.occupationId)}, c.id, ${m.score}, ${lit(m.reason)}, ${lit(m.status)} from public.careers c where c.career_key = ${lit(m.careerKey)} and c.origin = 'curated' on conflict (occupation_id, career_id) do nothing;`).join("\n") + "\ncommit;\n");
write("990_publish.sql", "-- Run only after approval. Links accepted curated matches first (so related links to curated careers are\n-- created in the same pass), then publishes every 'ready' occupation in batches. Safe to re-run.\nselect public.apply_accepted_occupation_matches();\nselect public.publish_occupations(2000);\nselect public.publish_occupations(2000);\n");
fs.writeFileSync(path.join(OUT, "sql", "MANIFEST.txt"), sqlFiles.map((f) => `${sha(fs.readFileSync(path.join(OUT, "sql", f)))}  ${f}`).join("\n") + "\n");
console.log(JSON.stringify({ canonical: registry.length, byStatus, indexable: report.indexable, withOnetTasks: report.withOnetTasks, rejected: rejected.length, onetUnmapped: onetUnmapped.length, sqlFiles: sqlFiles.length }, null, 1));
