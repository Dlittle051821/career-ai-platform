import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { FOOTER_NAV, FREE_TOOLS_NAV_LINK, HEADER_NAV, NAV_GROUPS } from "./site";
import { AVAILABLE_TOOL_STATUS_LABEL, FREE_TOOL_CATEGORY_LABEL, FREE_TOOLS_PATH, UPCOMING_TOOLS, UPCOMING_TOOL_STATUS_LABEL } from "./upcoming-tools";
import { catalogueWithAvailability, enabledToolIds, FREE_TOOLS_ENV } from "@/lib/free-tools/availability";
import { PUBLIC_EXACT_PATHS, PUBLIC_PATTERNS } from "@/lib/launch/launch-mode";

const SRC = path.resolve(import.meta.dirname, "..");
const read = (rel: string) => readFileSync(path.join(SRC, rel), "utf8");
const strip = (s: string) => s.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "").replace(/\{\/\*[\s\S]*?\*\/\}/g, "");

describe("Free Tools — the catalogue", () => {
  it("holds exactly the ten approved tools (eight from FREE-TOOLS-V1, two from NW-FT03), in the approved order and phases", () => {
    expect(UPCOMING_TOOLS.map((t) => [t.name, t.phase])).toEqual([
      ["Country-Specific CV Studio", 1],
      ["Study Cost Calculator", 1],
      ["Application Checklist Generator", 2],
      ["Academic Profile Builder", 2],
      ["SOP & Motivation Letter Studio", 2],
      ["Scholarship Explorer", 3],
      ["University Eligibility Pre-Check", 3],
      ["Career Reality Check", 3],
      ["Study Loan Calculator", 4],
      ["International Grade Converter", 4],
    ]);
  });

  it("every tool has a unique id and slug, a fixed route under /tools, an icon, outputs and a planned description", () => {
    expect(UPCOMING_TOOL_STATUS_LABEL).toBe("Coming Soon");
    expect(AVAILABLE_TOOL_STATUS_LABEL).toBe("Available");
    expect(new Set(UPCOMING_TOOLS.map((t) => t.id)).size).toBe(10);
    expect(new Set(UPCOMING_TOOLS.map((t) => t.slug)).size).toBe(10);
    for (const tool of UPCOMING_TOOLS) {
      expect(tool.route, tool.id).toBe(`${FREE_TOOLS_PATH}/${tool.slug}`);
      expect(["ready", "in_development"], tool.id).toContain(tool.release);
      expect(tool.plannedDescription, tool.id).toMatch(/^Planned: /);
      expect(tool.outputs.length, tool.id).toBeGreaterThan(0);
      expect(Object.keys(FREE_TOOL_CATEGORY_LABEL), tool.id).toContain(tool.category);
    }
  });

  it("promises no date or progress", () => {
    const text = JSON.stringify(UPCOMING_TOOLS) + strip(read("app/(site)/tools/page.tsx")) + strip(read("components/free-tools/ToolCatalogue.tsx"));
    expect(text).not.toMatch(/\b20\d\d\b|\bQ[1-4]\b|next (week|month)|launching|% (done|complete)|beta/i);
  });

  it("each card's status and link come from the server's availability, and only an available card links to its tool", () => {
    const page = strip(read("app/(site)/tools/page.tsx"));
    expect(page).toContain("catalogueWithAvailability()");
    expect(page).not.toContain('"use client"');
    const cat = strip(read("components/free-tools/ToolCatalogue.tsx"));
    expect(cat).toMatch(/c\.available \? \(\s*<Link/);
    expect(cat.match(/<Link\b/g)).toHaveLength(1);
    // UX V2.0: no "Available" badge in the normal state; an unavailable card says why, in words, and has no link.
    expect(cat).not.toContain("AVAILABLE_TOOL_STATUS_LABEL");
    expect(cat).toContain("UNAVAILABLE_TEXT[c.unavailableReason");
  });

  it("the catalogue page loads no tool code", () => {
    for (const rel of ["app/(site)/tools/page.tsx", "components/free-tools/ToolCatalogue.tsx"]) {
      const src = read(rel);
      expect(src, rel).not.toMatch(/components\/free-tools\/(cv|cost|checklist|academic|sop|eligibility|career)\/|lib\/free-tools\/(document|cost|cv|sop|checklist|eligibility|academic)\b/);
    }
  });

  it("every tool has its route, each guarded so a tool that is not available redirects to the catalogue", () => {
    const dir = path.join(SRC, "app/(site)/tools");
    expect(readdirSync(dir).sort()).toEqual(["[...retired]", "actions.ts", "page.tsx", ...UPCOMING_TOOLS.map((t) => t.slug)].sort());
    for (const tool of UPCOMING_TOOLS) {
      const page = strip(read(`app/(site)/tools/${tool.slug}/page.tsx`));
      expect(page, tool.slug).toContain(`requireAvailableTool("${tool.slug}")`);
      expect(page, tool.slug).toContain(`toolMetadata("${tool.slug}")`);
    }
    const guard = strip(read("lib/free-tools/route.ts"));
    expect(guard).toContain("redirect(FREE_TOOLS_PATH)");
    expect(existsSync(path.join(SRC, "app/api/tools"))).toBe(false);
  });

  it("old or guessed tool addresses still redirect to the catalogue, which cannot redirect to itself", () => {
    const retired = strip(read("app/(site)/tools/[...retired]/page.tsx"));
    expect(retired).toContain("redirect(FREE_TOOLS_PATH)");
    expect(FREE_TOOLS_PATH).toBe("/tools");
    expect(strip(read("app/(site)/tools/page.tsx"))).not.toContain("redirect(");
    expect(PUBLIC_EXACT_PATHS).toContain("/tools");
    for (const old of ["/tools/cgpa-to-gpa", "/tools/pte-to-ielts", "/tools/act-to-sat", "/tools/gre-to-gmat-focus", "/tools/sgpa-to-percentage", "/tools/a/b"]) {
      expect(PUBLIC_PATTERNS.some((p) => p.test(old)), old).toBe(true);
      expect(UPCOMING_TOOLS.some((t) => t.route === old), old).toBe(false);
    }
  });
});

describe("Free Tools — retired calculator redirects (NW-FT03)", () => {
  it("only the grade calculators with a real successor redirect permanently to it; the rest keep going to the catalogue", async () => {
    const { RETIRED_TOOL_REDIRECTS } = await import("../../next.config");
    expect(RETIRED_TOOL_REDIRECTS).toEqual([
      { source: "/tools/cgpa-to-gpa", destination: "/tools/international-grade-converter", permanent: true },
      { source: "/tools/sgpa-to-percentage", destination: "/tools/international-grade-converter", permanent: true },
    ]);
    for (const r of RETIRED_TOOL_REDIRECTS) expect(UPCOMING_TOOLS.some((t) => t.route === r.destination)).toBe(true);
  });
});

describe("Free Tools — availability switch", () => {
  const ready = UPCOMING_TOOLS.filter((t) => t.release === "ready").map((t) => t.id);
  it("production defaults to no tool; other environments default to every ready tool", () => {
    expect([...enabledToolIds({ VERCEL_ENV: "production" })]).toEqual([]);
    expect([...enabledToolIds({ VERCEL_ENV: "preview" })].sort()).toEqual([...ready].sort());
    expect([...enabledToolIds({})].sort()).toEqual([...ready].sort());
  });
  it("accepts none, all and lists by slug or id, ignores anything unknown, and never enables an unreleased tool", () => {
    expect([...enabledToolIds({ NEXTWISE_FREE_TOOLS: "none" })]).toEqual([]);
    expect([...enabledToolIds({ NEXTWISE_FREE_TOOLS: "all", VERCEL_ENV: "production" })].sort()).toEqual([...ready].sort());
    expect([...enabledToolIds({ NEXTWISE_FREE_TOOLS: "cv-studio, study-cost-calculator ,bogus", VERCEL_ENV: "production" })].sort()).toEqual(["country-cv-studio", "study-cost-calculator"].filter((id) => ready.includes(id)).sort());
    expect([...enabledToolIds({ NEXTWISE_FREE_TOOLS: "career-reality-check" })]).toEqual(ready.includes("career-reality-check") ? ["career-reality-check"] : []);
    const unreleased = UPCOMING_TOOLS.filter((t) => t.release !== "ready");
    for (const t of unreleased) expect(enabledToolIds({ NEXTWISE_FREE_TOOLS: t.slug }).has(t.id)).toBe(false);
    expect(catalogueWithAvailability({ VERCEL_ENV: "production" }).every((t) => !t.available)).toBe(true);
  });
  it("is a server-only variable", () => {
    expect(FREE_TOOLS_ENV).toBe("NEXTWISE_FREE_TOOLS");
    expect(FREE_TOOLS_ENV.startsWith("NEXT_PUBLIC_")).toBe(false);
  });
});

describe("Free Tools — navigation", () => {
  it("the header has one Free Tools link to the catalogue and no tools menu", () => {
    const tools = HEADER_NAV.filter((i) => (i.kind === "link" ? i.link.label : i.group.label) === "Free Tools");
    expect(tools).toEqual([{ kind: "link", link: FREE_TOOLS_NAV_LINK }]);
    expect(FREE_TOOLS_NAV_LINK.href).toBe(FREE_TOOLS_PATH);
    expect(NAV_GROUPS.map((g) => g.label)).toEqual(["Career Options", "Destination"]);
  });

  it("desktop and phone menus draw that link from the same list (no second tools list)", () => {
    for (const rel of ["components/navigation/NavMenus.tsx", "components/navigation/MobileNavGroups.tsx"]) {
      const src = strip(read(rel));
      expect(src, rel).toContain("HEADER_NAV.map(");
      expect(src, rel).not.toMatch(/UPCOMING_TOOLS|Calculator|Conversion/);
    }
  });

  it("the footer's Free tools group is the single catalogue link", () => {
    expect(FOOTER_NAV["Free tools"]).toEqual([{ label: "Free Tools", href: "/tools" }]);
  });

  it("no calculator or conversion tool is listed anywhere in the navigation, the footer or the homepage", () => {
    const pattern = /\b(CGPA|SGPA|PTE to IELTS|ACT to SAT|GRE to GMAT|GMAT Classic|GPA Conversion|Percentage Conversion)\b/;
    expect(JSON.stringify({ HEADER_NAV, FOOTER_NAV })).not.toMatch(pattern);
    const walk = (dir: string, out: string[] = []): string[] => {
      for (const name of readdirSync(dir)) {
        const full = path.join(dir, name);
        if (statSync(full).isDirectory()) walk(full, out);
        else if (/\.tsx$/.test(name)) out.push(full);
      }
      return out;
    };
    const offenders = [...walk(path.join(SRC, "components/navigation")), ...walk(path.join(SRC, "components/sections/home"))].filter((f) => pattern.test(readFileSync(f, "utf8")));
    expect(offenders.map((f) => path.relative(SRC, f))).toEqual([]);
  });

  it("the tools are listed in exactly one place (no other file names three or more of them)", () => {
    const names = UPCOMING_TOOLS.map((t) => t.name);
    const hits: string[] = [];
    const walk = (dir: string) => {
      for (const name of readdirSync(dir)) {
        const full = path.join(dir, name);
        if (statSync(full).isDirectory()) walk(full);
        else if (/\.tsx?$/.test(name) && !/\.test\./.test(name)) {
          const src = readFileSync(full, "utf8");
          if (names.filter((n) => src.includes(n)).length >= 3) hits.push(path.relative(SRC, full));
        }
      }
    };
    walk(SRC);
    expect(hits).toEqual(["config/upcoming-tools.ts"]);
  });

  it("existing working features stay reachable from the footer", () => {
    const explore = FOOTER_NAV.Explore.map((l) => l.href);
    for (const href of ["/careers", "/career", "/universities", "/courses", "/career-discovery", "/compare", "/study-options"]) expect(explore, href).toContain(href);
  });
});
