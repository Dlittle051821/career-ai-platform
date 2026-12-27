import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { catalogueWithAvailability } from "@/lib/free-tools/availability";
import { ToolCatalogue, catalogueCards } from "@/components/free-tools/ToolCatalogue";

const listed = catalogueWithAvailability({ NEXTWISE_FREE_TOOLS: "all" });
const links = (html: string) =>
  [...html.matchAll(/<a\s[^>]*>/g)].map((m) => [/\shref="([^"]+)"/.exec(m[0])?.[1] ?? "", /\saria-label="([^"]+)"/.exec(m[0])?.[1] ?? ""]);

describe("UX V2.0 gallery — honest availability", () => {
  it("normal state: ten Open tool links in the approved order, no status badges", () => {
    const html = renderToStaticMarkup(createElement(ToolCatalogue, { cards: catalogueCards(listed, true) }));
    const l = links(html);
    expect(l).toHaveLength(10);
    expect(l[0]).toEqual(["/tools/international-grade-converter", "Open tool: International Grade Converter"]);
    expect(l[9]).toEqual(["/tools/sop-studio", "Open tool: SOP &amp; Motivation Letter Studio"]);
    expect(new Set(l.map((x) => x[0])).size).toBe(10);
    expect(html).not.toMatch(/>Available<|>Coming soon<|Temporarily unavailable/);
  });
  it("scholarship data unreachable: that card says so and has no link; the other nine still work", () => {
    const html = renderToStaticMarkup(createElement(ToolCatalogue, { cards: catalogueCards(listed, false) }));
    const l = links(html);
    expect(l).toHaveLength(9);
    expect(l.some(([href]) => href === "/tools/scholarships")).toBe(false);
    expect(html).toContain("Temporarily unavailable. Please try again later.");
  });
  it("nothing switched on (production default without NEXTWISE_FREE_TOOLS): no links, every card says Coming soon", () => {
    const off = catalogueWithAvailability({ VERCEL_ENV: "production" });
    const html = renderToStaticMarkup(createElement(ToolCatalogue, { cards: catalogueCards(off, true) }));
    expect(links(html)).toHaveLength(0);
    expect(html.match(/Coming soon/g)).toHaveLength(10);
  });
});
