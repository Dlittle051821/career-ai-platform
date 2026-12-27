import { FREE_TOOL_CATEGORY_LABEL, type FreeToolCategory, type UpcomingTool } from "@/config/upcoming-tools";

/**
 * Search and category filtering for the Free Tools catalogue, kept from NW-FT03
 * for when the catalogue grows beyond the ten-tool gallery. The UX V2.0 gallery
 * shows no search or filter controls, so nothing renders this today.
 */
export function filterCatalogue<T extends Pick<UpcomingTool, "name" | "description" | "category" | "outputs">>(tools: readonly T[], category: "all" | FreeToolCategory, query: string): T[] {
  const q = query.trim().toLowerCase();
  return tools
    .filter((t) => category === "all" || t.category === category)
    .filter((t) => !q || [t.name, t.description, FREE_TOOL_CATEGORY_LABEL[t.category], ...t.outputs].some((s) => s.toLowerCase().includes(q)));
}
