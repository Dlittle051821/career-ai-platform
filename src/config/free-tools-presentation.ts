/**
 * Free Tools UX V2.0 — how each tool is presented in the /tools gallery.
 *
 * The registry (upcoming-tools.ts) stays the source of truth for ids, routes,
 * names, release state and availability. This file only adds presentation,
 * keyed by the stable tool id: display order, one short practical line, the
 * card surface and the illustration. validateToolPresentation() (and its test)
 * guarantee a one-to-one mapping with the registry: no tool missing, no extra
 * id, no duplicate order, route or image.
 *
 * Order is the approved design order (row-major on every device): the two
 * priority tools first, then the eight gallery tools.
 */
import manifest from "../../public/free-tools/art/manifest.json";
import { UPCOMING_TOOLS, type UpcomingTool } from "./upcoming-tools";

export type ToolSurface = "priority-navy" | "priority-ice" | "ice" | "mist";

export interface ToolPresentation {
  /** 1-based position in the gallery. */
  order: number;
  /** One short practical sentence shown on the card. */
  tagline: string;
  surface: ToolSurface;
}

export const TOOL_PRESENTATION: Readonly<Record<string, ToolPresentation>> = Object.freeze({
  "international-grade-converter": { order: 1, tagline: "Convert grades, marks and percentages.", surface: "priority-navy" },
  "study-loan-calculator": { order: 2, tagline: "Estimate repayments and total interest.", surface: "priority-ice" },
  "scholarship-explorer": { order: 3, tagline: "Find scholarships and funding.", surface: "ice" },
  "career-reality-check": { order: 4, tagline: "Compare careers, entry routes and skills.", surface: "mist" },
  "academic-profile-builder": { order: 5, tagline: "Build your academic profile.", surface: "mist" },
  "study-cost-calculator": { order: 6, tagline: "Plan tuition and living expenses.", surface: "ice" },
  "country-cv-studio": { order: 7, tagline: "Create a country-specific CV.", surface: "mist" },
  "university-eligibility-pre-check": { order: 8, tagline: "Pre-check admission eligibility.", surface: "ice" },
  "application-checklist-generator": { order: 9, tagline: "Organise your application tasks.", surface: "mist" },
  "sop-motivation-letter-studio": { order: 10, tagline: "Write a stronger motivation letter.", surface: "ice" },
});

export interface ToolArt {
  avif: string;
  webp: string;
  width: number;
  height: number;
}

const ART_BASE = "/free-tools/art";
const ART = new Map(manifest.items.map((i) => [i.id, { avif: `${ART_BASE}/${i.id}.avif`, webp: `${ART_BASE}/${i.id}.webp`, width: i.width, height: i.height }]));

export function toolArt(id: string): ToolArt | undefined {
  return ART.get(id);
}

/** The registry tools in gallery order (unknown ids, if any, go last in registry order). */
export function inGalleryOrder<T extends Pick<UpcomingTool, "id">>(tools: readonly T[]): T[] {
  const pos = (t: T) => TOOL_PRESENTATION[t.id]?.order ?? Number.MAX_SAFE_INTEGER;
  return [...tools].sort((a, b) => pos(a) - pos(b));
}

/** Problems with the mapping; empty when every registry tool has exactly one presentation and one image. */
export function validateToolPresentation(tools: readonly UpcomingTool[] = UPCOMING_TOOLS): string[] {
  const problems: string[] = [];
  const ids = new Set(tools.map((t) => t.id));
  for (const t of tools) {
    if (!TOOL_PRESENTATION[t.id]) problems.push(`no presentation for ${t.id}`);
    if (!ART.has(t.id)) problems.push(`no illustration for ${t.id}`);
  }
  for (const id of Object.keys(TOOL_PRESENTATION)) if (!ids.has(id)) problems.push(`presentation for unknown tool ${id}`);
  const orders = Object.values(TOOL_PRESENTATION).map((p) => p.order).sort((a, b) => a - b);
  if (orders.join() !== tools.map((_, i) => i + 1).join()) problems.push(`orders must be 1..${tools.length} exactly once`);
  if (new Set(tools.map((t) => t.route)).size !== tools.length) problems.push("duplicate route");
  if (new Set(manifest.items.map((i) => i.webp.sha256)).size !== manifest.items.length) problems.push("duplicate illustration");
  const priority = Object.values(TOOL_PRESENTATION).filter((p) => p.surface.startsWith("priority"));
  if (priority.length !== 2 || priority.some((p) => p.order > 2)) problems.push("exactly the first two tools are priority cards");
  return problems;
}
