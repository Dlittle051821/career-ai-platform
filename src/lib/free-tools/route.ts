import "server-only";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { FREE_TOOLS_PATH, findToolBySlug, type UpcomingTool } from "@/config/upcoming-tools";
import { publicPageMetadata } from "@/config/seo";
import { isToolAvailable } from "./availability";

/**
 * Every tool route calls this first. A tool that is not switched on in this
 * environment (availability.ts) behaves exactly like a retired tool address:
 * it redirects to the /tools catalogue. So an unfinished tool can never be
 * reached, and a working one is never shadowed by the [...retired] route
 * (Next.js always prefers the specific folder over the catch-all).
 */
export function requireAvailableTool(slug: string): UpcomingTool {
  const tool = findToolBySlug(slug);
  if (!tool || !isToolAvailable(tool)) redirect(FREE_TOOLS_PATH);
  return tool;
}

export function toolMetadata(slug: string): Metadata {
  const tool = findToolBySlug(slug);
  if (!tool || !isToolAvailable(tool)) return { robots: { index: false, follow: false } };
  return publicPageMetadata(tool.route, `${tool.name} — Free Tool`, tool.description);
}
