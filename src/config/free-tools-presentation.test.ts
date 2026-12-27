import { existsSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import manifest from "../../public/free-tools/art/manifest.json";
import { TOOL_PRESENTATION, inGalleryOrder, toolArt, validateToolPresentation } from "./free-tools-presentation";
import { UPCOMING_TOOLS } from "./upcoming-tools";

const ROOT = path.resolve(__dirname, "../..");

// The approved UX V2.0 order (row-major on every device) and stable routes.
const APPROVED = [
  ["International Grade Converter", "/tools/international-grade-converter"],
  ["Study Loan Calculator", "/tools/study-loan-calculator"],
  ["Scholarship Explorer", "/tools/scholarships"],
  ["Career Reality Check", "/tools/career-reality-check"],
  ["Academic Profile Builder", "/tools/academic-profile"],
  ["Study Cost Calculator", "/tools/study-cost-calculator"],
  ["Country-Specific CV Studio", "/tools/cv-studio"],
  ["University Eligibility Pre-Check", "/tools/eligibility-precheck"],
  ["Application Checklist Generator", "/tools/application-checklist"],
  ["SOP & Motivation Letter Studio", "/tools/sop-studio"],
];

describe("Free Tools UX V2.0 presentation", () => {
  it("maps every registry tool exactly once, with one image each", () => {
    expect(validateToolPresentation()).toEqual([]);
    expect(Object.keys(TOOL_PRESENTATION).sort()).toEqual(UPCOMING_TOOLS.map((t) => t.id).sort());
  });

  it("puts the ten tools in the approved order with their stable routes", () => {
    expect(inGalleryOrder(UPCOMING_TOOLS).map((t) => [t.name, t.route])).toEqual(APPROVED);
  });

  it("reports a missing, extra or duplicated mapping", () => {
    const extra = [...UPCOMING_TOOLS, { ...UPCOMING_TOOLS[0], id: "new-tool", route: UPCOMING_TOOLS[0].route }];
    const problems = validateToolPresentation(extra);
    expect(problems.join("\n")).toMatch(/no presentation for new-tool/);
    expect(problems.join("\n")).toMatch(/duplicate route/);
  });

  it("ships small local AVIF and WebP art with explicit dimensions, no remote or atlas images", () => {
    expect(manifest.items).toHaveLength(10);
    for (const t of UPCOMING_TOOLS) {
      const art = toolArt(t.id)!;
      expect(art.width).toBeGreaterThan(80);
      expect(art.height).toBeGreaterThan(80);
      for (const f of [art.avif, art.webp]) {
        const file = path.join(ROOT, "public", f);
        expect(existsSync(file), f).toBe(true);
        expect(statSync(file).size, f).toBeLessThan(12_000);
      }
    }
    const cat = readFileSync(path.join(ROOT, "src/components/free-tools/ToolCatalogue.tsx"), "utf8");
    expect(cat).not.toMatch(/https?:\/\//);
    expect(cat).toContain('alt=""');
    expect(cat).not.toContain('"use client"');
  });

  it("uses one short line per tool and no availability badge, category badge or outputs list", () => {
    for (const p of Object.values(TOOL_PRESENTATION)) {
      expect(p.tagline.length).toBeLessThanOrEqual(48);
      expect(p.tagline).toMatch(/\.$/);
    }
    const cat = readFileSync(path.join(ROOT, "src/components/free-tools/ToolCatalogue.tsx"), "utf8");
    expect(cat).not.toMatch(/FREE_TOOL_CATEGORY_LABEL|outputs|AVAILABLE_TOOL_STATUS_LABEL|useState/);
    expect(cat.match(/<span>Open tool<\/span>/g)).toHaveLength(1);
    // the link's accessible name starts with its visible text (WCAG 2.5.3 label in name) and names the tool
    expect(cat).toContain("aria-label={`Open tool: ${c.name}`}");
  });

  it("only uses brand-derived colours in the gallery stylesheet", () => {
    const css = readFileSync(path.join(ROOT, "src/styles/free-tools-gallery.css"), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
    const allowed = new Set(["#fff", "#eaf7fc", "#eff3fa", "#f4f8fc", "#023e8a", "#f1fafe", "#b4e9f4", "#2b3352", "#14205a"]);
    const hexes = [...css.matchAll(/#[0-9a-f]{3,8}\b/gi)].map((m) => m[0].toLowerCase());
    expect(hexes.filter((h) => !allowed.has(h))).toEqual([]);
  });
});
