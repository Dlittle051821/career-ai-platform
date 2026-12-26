/**
 * Free Tools — the one catalogue of the agreed tools (NEXTWISE-FREE-TOOLS-V1,
 * extended by NW-FT03 with the Study Loan Calculator and the International
 * Grade Converter).
 *
 * Ids, slugs and routes are stable and never change; the catalogue count is
 * always derived from this list (FREE_TOOL_COUNT), never typed by hand. Each
 * tool now has a fixed route under /tools and a `release` state:
 *
 *   - "ready"          the tool is built and its acceptance tests pass in this
 *                      repository (src/lib/free-tools/**.test.ts and the tool's
 *                      own tests). Only a ready tool can ever be shown as
 *                      available.
 *   - "in_development" not finished; never shown as available, its route
 *                      redirects to the catalogue.
 *
 * Whether a ready tool is actually switched on for an environment is decided
 * on the server by src/lib/free-tools/availability.ts (NEXTWISE_FREE_TOOLS).
 * Production defaults to none, so the approved Coming Soon catalogue stays
 * exactly as it is until each tool is verified and switched on.
 *
 * The header, phone menu and footer link only to the catalogue itself
 * (FREE_TOOLS_PATH); nothing else in the codebase lists tools.
 */
export const FREE_TOOLS_PATH = "/tools";

export type UpcomingToolIcon = "cv" | "calculator" | "checklist" | "profile" | "letter" | "scholarship" | "eligibility" | "reality" | "loan" | "grade";

/** The filter tabs on /tools. */
export type FreeToolCategory = "career" | "study_abroad" | "applications" | "finance" | "academic";

export const FREE_TOOL_CATEGORY_LABEL: Record<FreeToolCategory, string> = {
  career: "Career",
  study_abroad: "Study Abroad",
  applications: "Applications",
  finance: "Finance",
  academic: "Academic",
};

/** The filter order on /tools. */
export const FREE_TOOL_CATEGORIES: readonly FreeToolCategory[] = ["career", "study_abroad", "applications", "finance", "academic"];

export type FreeToolRelease = "ready" | "in_development";

export interface UpcomingTool {
  /** Stable identifier; never shown and never used as a URL. */
  id: string;
  /** The last path segment of the tool's route. */
  slug: string;
  /** The tool's fixed route — always `${FREE_TOOLS_PATH}/${slug}`. */
  route: string;
  name: string;
  /** What the tool does for the student, in one sentence. */
  description: string;
  /** Shown while the tool is not switched on — the original planned wording. */
  plannedDescription: string;
  category: FreeToolCategory;
  phase: 1 | 2 | 3 | 4;
  /** Kept for compatibility: every tool is "coming_soon" until it is switched on (availability.ts). */
  status: "coming_soon";
  release: FreeToolRelease;
  icon: UpcomingToolIcon;
  /** What the tool produces, for the catalogue card. */
  outputs: readonly string[];
}

export const UPCOMING_TOOL_STATUS_LABEL = "Coming Soon";
export const AVAILABLE_TOOL_STATUS_LABEL = "Available";

const tool = (t: Omit<UpcomingTool, "route" | "status">): UpcomingTool => Object.freeze({ ...t, route: `${FREE_TOOLS_PATH}/${t.slug}`, status: "coming_soon" as const });

export const UPCOMING_TOOLS: readonly UpcomingTool[] = Object.freeze([
  tool({
    id: "country-cv-studio",
    slug: "cv-studio",
    name: "Country-Specific CV Studio",
    description: "Build a CV in the format expected in Germany, the Netherlands, Ireland, France, Sweden or Denmark, and download it as PDF or Word.",
    plannedDescription: "Planned: create CVs tailored to country-specific academic and professional expectations.",
    category: "career",
    phase: 1,
    release: "ready",
    icon: "cv",
    outputs: ["Live CV preview", "PDF and Word download"],
  }),
  tool({
    id: "study-cost-calculator",
    slug: "study-cost-calculator",
    name: "Study Cost Calculator",
    description: "Add up tuition, living and one-time costs, see your funding gap, and compare it with the official visa proof-of-funds amount.",
    plannedDescription: "Planned: plan tuition, living expenses, and other study-abroad costs.",
    category: "finance",
    phase: 1,
    release: "ready",
    icon: "calculator",
    outputs: ["Monthly, first-year and total budget", "PDF budget"],
  }),
  tool({
    id: "application-checklist-generator",
    slug: "application-checklist",
    name: "Application Checklist Generator",
    description: "Get a checklist of documents and milestones for your destination, degree and stage, with dates, notes and progress.",
    plannedDescription: "Planned: organize documents and milestones for university applications.",
    category: "applications",
    phase: 2,
    release: "ready",
    icon: "checklist",
    outputs: ["Personal checklist with dates", "PDF and Word checklist"],
  }),
  tool({
    id: "academic-profile-builder",
    slug: "academic-profile",
    name: "Academic Profile Builder",
    description: "Record your qualifications, grades on their original scale, tests, projects and goals in one structured profile you can reuse.",
    plannedDescription: "Planned: build a structured overview of academic qualifications and achievements.",
    category: "academic",
    phase: 2,
    release: "ready",
    icon: "profile",
    outputs: ["Structured academic profile", "PDF and Word export"],
  }),
  tool({
    id: "sop-motivation-letter-studio",
    slug: "sop-studio",
    name: "SOP & Motivation Letter Studio",
    description: "Plan and write a statement of purpose or motivation letter section by section, with word counts and a structure check.",
    plannedDescription: "Planned: prepare and refine structured application statements.",
    category: "applications",
    phase: 2,
    release: "ready",
    icon: "letter",
    outputs: ["Guided outline and draft", "PDF and Word letter"],
  }),
  tool({
    id: "scholarship-explorer",
    slug: "scholarships",
    name: "Scholarship Explorer",
    description: "Search scholarships recorded from official provider pages, each with its source and the date it was last checked.",
    plannedDescription: "Planned: discover scholarship opportunities and their requirements.",
    category: "study_abroad",
    phase: 3,
    release: "ready",
    icon: "scholarship",
    outputs: ["Filtered scholarship list", "Official links and verification dates"],
  }),
  tool({
    id: "university-eligibility-pre-check",
    slug: "eligibility-precheck",
    name: "University Eligibility Pre-Check",
    description: "Compare your qualifications with a programme's published requirements, point by point, with the official source for each.",
    plannedDescription: "Planned: understand programme requirements before applying.",
    category: "applications",
    phase: 3,
    release: "ready",
    icon: "eligibility",
    outputs: ["Requirement-by-requirement comparison", "PDF summary"],
  }),
  tool({
    id: "career-reality-check",
    slug: "career-reality-check",
    name: "Career Reality Check",
    description: "See what a career involves day to day, how people enter it and what skills it needs, compare up to three, and see where to check pay in each country.",
    plannedDescription: "Planned: explore the practical realities behind different career paths.",
    category: "career",
    phase: 3,
    release: "ready",
    icon: "reality",
    outputs: ["Structured career overview", "PDF summary"],
  }),
  tool({
    id: "study-loan-calculator",
    slug: "study-loan-calculator",
    name: "Study Loan Calculator",
    description: "Work out EMIs, total interest and repayment schedules — from a simple loan to an education loan with disbursements, a moratorium and extra repayments.",
    plannedDescription: "Planned: calculate education loan repayments and compare loan scenarios.",
    category: "finance",
    phase: 4,
    release: "ready",
    icon: "loan",
    outputs: ["EMI, interest and schedule", "PDF and CSV schedules"],
  }),
  tool({
    id: "international-grade-converter",
    slug: "international-grade-converter",
    name: "International Grade Converter",
    description: "See how your grade may be read in other countries, using published conversion methods with their sources — or learn what an official assessment needs.",
    plannedDescription: "Planned: understand how grades may be interpreted in other education systems.",
    category: "academic",
    phase: 4,
    release: "ready",
    icon: "grade",
    outputs: ["Method, steps and sources", "PDF summary"],
  }),
]);

/** The number of tools in the catalogue — use this, never a hand-typed count. */
export const FREE_TOOL_COUNT = UPCOMING_TOOLS.length;

export const FREE_TOOL_IDS = UPCOMING_TOOLS.map((t) => t.id);
export type FreeToolId = (typeof UPCOMING_TOOLS)[number]["id"];

export function findToolBySlug(slug: string): UpcomingTool | undefined {
  return UPCOMING_TOOLS.find((t) => t.slug === slug);
}

export function findToolById(id: string): UpcomingTool | undefined {
  return UPCOMING_TOOLS.find((t) => t.id === id);
}
