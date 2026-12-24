import { UPCOMING_TOOLS, type UpcomingTool } from "@/config/upcoming-tools";

/**
 * Which Free Tools are switched on in this environment.
 *
 * A tool is available only when BOTH are true:
 *   1. its catalogue `release` is "ready" (built, acceptance tests passing), and
 *   2. this environment switches it on through NEXTWISE_FREE_TOOLS.
 *
 * NEXTWISE_FREE_TOOLS (server-only, read when pages render):
 *   unset, VERCEL_ENV=production -> no tool (the approved Coming Soon catalogue)
 *   unset, anywhere else          -> every ready tool (local, Preview/QA)
 *   "none"                        -> no tool
 *   "all"                         -> every ready tool
 *   "cv-studio,scholarships"      -> those ready tools, by slug (or id)
 *   anything unrecognised in a list is ignored (fail closed)
 *
 * It is not a NEXT_PUBLIC_ variable: nothing in the browser can switch a tool
 * on, and the value is read on the server where the page renders.
 */
export const FREE_TOOLS_ENV = "NEXTWISE_FREE_TOOLS";

type EnvLike = Readonly<Record<string, string | undefined>>;

export function enabledToolIds(env: EnvLike = process.env): ReadonlySet<string> {
  const ready = UPCOMING_TOOLS.filter((t) => t.release === "ready");
  const raw = env[FREE_TOOLS_ENV]?.trim().toLowerCase();
  if (raw === undefined || raw === "") {
    return new Set(env.VERCEL_ENV === "production" ? [] : ready.map((t) => t.id));
  }
  if (raw === "none") return new Set();
  if (raw === "all") return new Set(ready.map((t) => t.id));
  const wanted = new Set(raw.split(",").map((s) => s.trim()).filter(Boolean));
  return new Set(ready.filter((t) => wanted.has(t.slug) || wanted.has(t.id)).map((t) => t.id));
}

export function isToolAvailable(tool: Pick<UpcomingTool, "id">, env: EnvLike = process.env): boolean {
  return enabledToolIds(env).has(tool.id);
}

export type CatalogueEntry = UpcomingTool & { available: boolean };

export function catalogueWithAvailability(env: EnvLike = process.env): CatalogueEntry[] {
  const on = enabledToolIds(env);
  return UPCOMING_TOOLS.map((t) => ({ ...t, available: on.has(t.id) }));
}
