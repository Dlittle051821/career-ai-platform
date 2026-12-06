import type { CareerDetail } from "@/types/career";
import { educationLevelLabel, fieldLabel, skillLabel } from "@/lib/careers/labels";

/**
 * SEO & GEO V1 — search title and description for one career profile.
 *
 * Built only from the career's own published record: its title, its field,
 * its summary, its most important skills and its main education route. The
 * page already shows every one of these. Nothing is added that the page
 * does not say: no salary, no demand claim, no ranking.
 *
 * The body copy of the page is not changed by this file.
 */

const TITLE_SUFFIX = "Career Path, Skills & Education";
/** Search results usually show about this many characters of a description. */
const DESCRIPTION_LIMIT = 200;
const SKILLS_IN_DESCRIPTION = 3;

type CareerForMetadata = Pick<CareerDetail, "title" | "familyName" | "summary" | "skills" | "educationRoutes">;

export function careerSearchTitle(career: Pick<CareerDetail, "title">): string {
  return `${career.title}: ${TITLE_SUFFIX}`;
}

function sentence(text: string): string {
  const trimmed = text.trim().replace(/\s+/g, " ");
  if (!trimmed) return "";
  return /[.!?]$/.test(trimmed) ? trimmed : `${trimmed}.`;
}

function joinList(items: string[]): string {
  if (items.length <= 1) return items.join("");
  return `${items.slice(0, -1).join(", ")} and ${items[items.length - 1]}`;
}

export function careerSearchDescription(career: CareerForMetadata): string {
  const parts: string[] = [sentence(career.summary)];

  const skills = [...career.skills]
    .sort((a, b) => b.importance - a.importance)
    .slice(0, SKILLS_IN_DESCRIPTION)
    .map((skill) => skillLabel(skill.skillKey).toLowerCase());
  if (skills.length > 0) parts.push(`Key skills: ${joinList(skills)}.`);

  const order = { primary: 0, common: 1, alternative: 2 } as const;
  const route = [...career.educationRoutes].sort((a, b) => order[a.relevance] - order[b.relevance])[0];
  if (route) parts.push(`Main route: ${educationLevelLabel(route.educationLevel)} in ${fieldLabel(route.fieldKey)}.`);

  if (career.familyName) parts.push(`Field: ${career.familyName}.`);

  // Whole sentences only: add each part while it fits, and always keep the summary.
  let description = parts[0] ?? "";
  for (const part of parts.slice(1)) {
    if (!part) continue;
    const next = description ? `${description} ${part}` : part;
    if (next.length > DESCRIPTION_LIMIT) continue;
    description = next;
  }
  return description;
}
