import type { MetadataRoute } from "next";
import { unstable_rethrow } from "next/navigation";
import { SEO_ORIGIN } from "@/config/seo";
import { getCareerSitemapEntries } from "@/lib/supabase/careers";
import { getPublishedUniversitySlugsForSitemap } from "@/lib/supabase/education/universities";
import { getPublishedCourseSlugPairsForSitemap } from "@/lib/supabase/education/courses";

// Published public URLs only; private and combinatorial routes stay excluded.
type ChangeFrequency = NonNullable<MetadataRoute.Sitemap[number]["changeFrequency"]>;

interface StaticEntry {
  path: string;
  changeFrequency: ChangeFrequency;
  priority: number;
}

// Priorities/frequencies are hints, not ranking mechanisms — kept sensible
// and restrained per the task's own instruction, not maximized.
const STATIC_ENTRIES: StaticEntry[] = [
  { path: "/", changeFrequency: "weekly", priority: 1.0 },

  // NW04.6 — the two top-level product front doors (NW03.2/NW04.2-04),
  // each with its own `alternates.canonical` and no `robots` override (see
  // docs/milestones/NW04/NW04_01_UX_AUDIT.md §6) — genuinely indexable,
  // genuinely public, and missing from this file until now. Same priority
  // tier as the other primary discovery/service entry points below.
  { path: "/career", changeFrequency: "weekly", priority: 0.8 },
  { path: "/abroad", changeFrequency: "weekly", priority: 0.8 },

  // Primary discovery/service entry points.
  { path: "/career-discovery", changeFrequency: "weekly", priority: 0.8 },
  { path: "/careers", changeFrequency: "weekly", priority: 0.8 },
  // SEO & GEO V1 — the A–Z index: one page of plain links to every career profile.
  { path: "/careers/a-z", changeFrequency: "weekly", priority: 0.6 },
  { path: "/courses", changeFrequency: "weekly", priority: 0.8 },
  { path: "/universities", changeFrequency: "weekly", priority: 0.8 },

  // Secondary service/informational pages.
  { path: "/pricing", changeFrequency: "monthly", priority: 0.7 },
  { path: "/how-it-works", changeFrequency: "monthly", priority: 0.7 },
  { path: "/book-counselling", changeFrequency: "monthly", priority: 0.7 },
  { path: "/study-options", changeFrequency: "monthly", priority: 0.7 },
  { path: "/study-europe", changeFrequency: "monthly", priority: 0.7 },

  // Lower-priority informational/trust pages.
  { path: "/about", changeFrequency: "monthly", priority: 0.5 },
  { path: "/contact", changeFrequency: "monthly", priority: 0.5 },
  { path: "/parents", changeFrequency: "monthly", priority: 0.5 },
  { path: "/trust", changeFrequency: "monthly", priority: 0.5 },

  // Legal boilerplate — rarely changes, lowest priority.
  { path: "/privacy", changeFrequency: "yearly", priority: 0.3 },
  { path: "/terms", changeFrequency: "yearly", priority: 0.3 },
  { path: "/refund-policy", changeFrequency: "yearly", priority: 0.3 },
];

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  // No `lastModified` is set on the static entries above: none of these
  // pages has a real, tracked "last changed" timestamp available at this
  // layer, and guessing "today" for all of them would misrepresent how
  // often they actually change (the task's own instruction: don't pretend
  // every page changed today when that isn't actually known). Next.js's
  // sitemap type treats `lastModified` as optional; omitting it is the
  // honest choice here, not an oversight.
  const staticUrls: MetadataRoute.Sitemap = STATIC_ENTRIES.map(({ path, changeFrequency, priority }) => ({
    url: `${SEO_ORIGIN}${path}`,
    changeFrequency,
    priority,
  }));

  // SEO & GEO V1 — each source is read on its own and a failure in one
  // (a thrown error as well as a returned one) leaves the others in place:
  // the sitemap is still served, shorter, instead of answering with an error.
  const [careerEntries, universityEntries, courseEntries] = await Promise.all([
    safely(getCareerSitemapEntries),
    // University Discovery V3 keeps institution and course records behind
    // Verified access, and the sitemap is generated without a signed-in
    // visitor, so these two lists are empty by design today. Their pages
    // show a locked preview with a noindex tag to anyone without access,
    // and such pages do not belong in a sitemap. If that access rule is
    // ever changed, the published records appear here with no further work.
    safely(getPublishedUniversitySlugsForSitemap),
    safely(getPublishedCourseSlugPairsForSitemap),
  ]);

  // lastModified is the career row's own updated_at (a real change time).
  // It is left out when the value is missing or unreadable, never guessed.
  const careerUrls: MetadataRoute.Sitemap = careerEntries.map(({ slug, updatedAt }) => {
    const lastModified = toValidDate(updatedAt);
    return {
      url: `${SEO_ORIGIN}/careers/${slug}`,
      ...(lastModified ? { lastModified } : {}),
      changeFrequency: "monthly",
      priority: 0.6,
    };
  });

  const universityUrls: MetadataRoute.Sitemap = universityEntries.map(({ slug, lastVerifiedAt }) => ({
    url: `${SEO_ORIGIN}/universities/${slug}`,
    ...(toValidDate(lastVerifiedAt) ? { lastModified: toValidDate(lastVerifiedAt)! } : {}),
    changeFrequency: "monthly",
    priority: 0.6,
  }));

  const courseUrls: MetadataRoute.Sitemap = courseEntries.map(({ universitySlug, courseSlug, lastVerifiedAt }) => ({
    url: `${SEO_ORIGIN}/courses/${universitySlug}/${courseSlug}`,
    ...(toValidDate(lastVerifiedAt) ? { lastModified: toValidDate(lastVerifiedAt)! } : {}),
    changeFrequency: "monthly",
    priority: 0.5,
  }));

  // One entry per URL, even if a source ever returns a repeat.
  const seen = new Set<string>();
  return [...staticUrls, ...careerUrls, ...universityUrls, ...courseUrls].filter((entry) => {
    if (seen.has(entry.url)) return false;
    seen.add(entry.url);
    return true;
  });
}

async function safely<T>(read: () => Promise<T[]>): Promise<T[]> {
  try {
    return await read();
  } catch (error) {
    // Next.js signals "render this route per request" by throwing from cookies().
    // That signal must pass through untouched, or the sitemap would be frozen
    // at build time without any database-backed pages.
    unstable_rethrow(error);
    console.error("[sitemap] a source could not be read; continuing without it:", error);
    return [];
  }
}

function toValidDate(value: string | null | undefined): Date | null {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}
