import { readFileSync } from "node:fs";
import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import nextConfig from "../../next.config";
import robots from "../app/robots";
import { classifyPublicMarketingRequest } from "../lib/launch/launch-mode";
import { careerSearchDescription, careerSearchTitle } from "../lib/seo/career-metadata";
import { careersListSearchIdentity } from "../lib/seo/careers-list-metadata";
import { getBreadcrumbListJsonLd, getItemListJsonLd, getOrganizationJsonLd, getWebsiteJsonLd, ORGANIZATION_ID } from "../lib/seo/structured-data";
import { entityPageMetadata, publicPageMetadata, SEO_BRAND_NAME, SEO_ORIGIN } from "./seo";

/**
 * SEO & GEO V1 — crawling, indexing and search identity.
 * These tests describe what search engines are served. They do not touch
 * the design, the pricing, sign-in or any student data.
 */

const ROOT = path.resolve(__dirname, "../..");
const read = (rel: string) => readFileSync(path.join(ROOT, rel), "utf8");

const careers = vi.hoisted(() => ({ entries: vi.fn(), universities: vi.fn(), courses: vi.fn() }));
vi.mock("@/lib/supabase/careers", () => ({ getCareerSitemapEntries: careers.entries }));
vi.mock("@/lib/supabase/education/universities", () => ({ getPublishedUniversitySlugsForSitemap: careers.universities }));
vi.mock("@/lib/supabase/education/courses", () => ({ getPublishedCourseSlugPairsForSitemap: careers.courses }));

async function buildSitemap() {
  const sitemap = (await import("../app/sitemap")).default;
  return sitemap();
}

afterEach(() => {
  careers.entries.mockReset();
  careers.universities.mockReset();
  careers.courses.mockReset();
});

describe("ads.txt", () => {
  const body = read("public/ads.txt");

  it("is one plain-text Google seller record and nothing else", () => {
    // Line endings are normalised first: a Windows checkout may hold CRLF, which ads.txt readers accept.
    const lines = body.split(/\r?\n/).filter((line) => line.trim() !== "");
    expect(lines).toHaveLength(1);
    expect(lines[0]).toMatch(/^google\.com, pub-\d{16}, DIRECT, f08c47fec0942fa0$/);
    expect(body).not.toMatch(/[<>]/);
    expect(body.endsWith("\n")).toBe(true);
  });

  it("is reachable in every launch mode and is not blocked for crawlers", () => {
    expect(classifyPublicMarketingRequest("GET", "/ads.txt", new Headers())).toEqual({ action: "allow" });
    const rules = robots().rules;
    if (Array.isArray(rules)) throw new Error("Expected shared crawler rules");
    expect((rules?.disallow as string[]).some((prefix) => "/ads.txt".startsWith(prefix))).toBe(false);
  });
});

describe("sitemap", () => {
  it("gives each career its record's own change date, and no date when there is none", async () => {
    careers.entries.mockResolvedValue([
      { slug: "data-scientist", updatedAt: "2026-11-17T09:30:00.000Z" },
      { slug: "nurse", updatedAt: null },
      { slug: "teacher", updatedAt: "not a date" },
    ]);
    careers.universities.mockResolvedValue([]);
    careers.courses.mockResolvedValue([]);
    const entries = await buildSitemap();
    const byUrl = new Map(entries.map((entry) => [entry.url, entry]));
    expect(byUrl.get(`${SEO_ORIGIN}/careers/data-scientist`)?.lastModified).toEqual(new Date("2026-11-17T09:30:00.000Z"));
    expect(byUrl.get(`${SEO_ORIGIN}/careers/nurse`)).toBeDefined();
    expect(byUrl.get(`${SEO_ORIGIN}/careers/nurse`)).not.toHaveProperty("lastModified");
    expect(byUrl.get(`${SEO_ORIGIN}/careers/teacher`)).not.toHaveProperty("lastModified");
  });

  it("never dates a fixed page with the time the sitemap was generated", async () => {
    careers.entries.mockResolvedValue([]);
    careers.universities.mockResolvedValue([]);
    careers.courses.mockResolvedValue([]);
    const entries = await buildSitemap();
    expect(entries.length).toBeGreaterThan(15);
    for (const entry of entries) expect(entry, entry.url).not.toHaveProperty("lastModified");
  });

  it("lists the A to Z career index and every URL once, on the canonical host, outside private areas", async () => {
    careers.entries.mockResolvedValue([
      { slug: "data-scientist", updatedAt: null },
      { slug: "data-scientist", updatedAt: null },
    ]);
    careers.universities.mockResolvedValue([]);
    careers.courses.mockResolvedValue([]);
    const entries = await buildSitemap();
    const urls = entries.map((entry) => entry.url);
    expect(urls).toContain(`${SEO_ORIGIN}/careers/a-z`);
    expect(new Set(urls).size).toBe(urls.length);
    const rules = robots().rules;
    if (Array.isArray(rules)) throw new Error("Expected shared crawler rules");
    const excluded = rules?.disallow as string[];
    for (const url of urls) {
      const parsed = new URL(url);
      expect(parsed.origin).toBe(SEO_ORIGIN);
      expect(parsed.search).toBe("");
      expect(excluded.some((prefix) => parsed.pathname === prefix || parsed.pathname.startsWith(`${prefix}/`)), url).toBe(false);
    }
    // Pages that are deliberately noindex, placeholders or account screens.
    for (const absent of ["/compare", "/courses/compare", "/tools", "/login", "/register", "/saved", "/career/report"]) {
      expect(urls).not.toContain(`${SEO_ORIGIN}${absent}`);
    }
  });

  it("is still served when a data source throws", async () => {
    careers.entries.mockRejectedValue(new Error("database unavailable"));
    careers.universities.mockRejectedValue(new Error("database unavailable"));
    careers.courses.mockResolvedValue([]);
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      const entries = await buildSitemap();
      expect(entries.map((entry) => entry.url)).toContain(`${SEO_ORIGIN}/`);
      expect(entries.some((entry) => entry.url.includes("/careers/") && !entry.url.endsWith("/a-z"))).toBe(false);
    } finally {
      error.mockRestore();
    }
  });

  it("does not swallow the framework's render-per-request signal (the sitemap must never be frozen at build time)", async () => {
    const signal = Object.assign(new Error("Dynamic server usage: cookies"), { digest: "DYNAMIC_SERVER_USAGE" });
    careers.entries.mockRejectedValue(signal);
    careers.universities.mockResolvedValue([]);
    careers.courses.mockResolvedValue([]);
    await expect(buildSitemap()).rejects.toBe(signal);
  });

  it("includes university and course pages only when the data layer returns them", async () => {
    careers.entries.mockResolvedValue([]);
    careers.universities.mockResolvedValue([{ slug: "example-university", lastVerifiedAt: "2026-10-01T00:00:00.000Z" }]);
    careers.courses.mockResolvedValue([{ universitySlug: "example-university", courseSlug: "msc-example", lastVerifiedAt: null }]);
    const entries = await buildSitemap();
    const byUrl = new Map(entries.map((entry) => [entry.url, entry]));
    expect(byUrl.get(`${SEO_ORIGIN}/universities/example-university`)?.lastModified).toEqual(new Date("2026-10-01T00:00:00.000Z"));
    expect(byUrl.get(`${SEO_ORIGIN}/courses/example-university/msc-example`)).not.toHaveProperty("lastModified");
  });

  it("the university and course readers still check access before any query (records stay behind Verified access)", () => {
    const universities = read("src/lib/supabase/education/universities.ts");
    const courses = read("src/lib/supabase/education/courses.ts");
    expect(universities).toMatch(/getPublishedUniversitySlugsForSitemap\(\)[^{]*\{\s*\/\/[^\n]*\n\s*if \(!\(await hasUniversityDirectoryAccess\(\)\)\) return \[\];/);
    expect(courses).toMatch(/getPublishedCourseSlugPairsForSitemap\(\)[^{]*\{\s*\/\/[^\n]*\n\s*if \(!\(await hasInternalCourseAccess\(\)\)\) return \[\];/);
  });
});

describe("robots.txt", () => {
  const rules = robots().rules;
  if (Array.isArray(rules)) throw new Error("Expected shared crawler rules");
  const excluded = rules?.disallow as string[];

  it("keeps every private area out of the crawl and names the sitemap", () => {
    for (const prefix of ["/admin", "/counsellor", "/dashboard", "/studio", "/discovery-session", "/welcome", "/payments", "/pricing/checkout", "/pay", "/auth", "/api", "/profile", "/saved", "/applications"]) {
      expect(excluded, prefix).toContain(prefix);
    }
    expect(robots().sitemap).toBe(`${SEO_ORIGIN}/sitemap.xml`);
  });

  it("leaves the public pages crawlable", () => {
    for (const page of ["/", "/careers", "/careers/a-z", "/careers/data-scientist", "/career", "/universities", "/courses", "/abroad", "/study-europe", "/pricing", "/about", "/contact", "/tools", "/compare", "/ads.txt", "/sitemap.xml"]) {
      expect(excluded.some((prefix) => page === prefix || page.startsWith(`${prefix}/`)), page).toBe(false);
    }
    expect(rules?.allow).toBe("/");
  });

  it("every private area also carries its own noindex, so robots.txt is never the only control", () => {
    const privateEntryFiles = [
      "src/app/admin/layout.tsx",
      "src/app/counsellor/layout.tsx",
      "src/app/dashboard/layout.tsx",
      "src/app/studio/layout.tsx",
      "src/app/profile/layout.tsx",
      "src/app/recommendations/layout.tsx",
      "src/app/(site)/payments/layout.tsx",
      "src/app/(site)/applications/layout.tsx",
      "src/app/(site)/agreements/layout.tsx",
      "src/app/(site)/discovery-session/layout.tsx",
      "src/app/(site)/pricing/checkout/layout.tsx",
      "src/app/(site)/pay/[token]/page.tsx",
      "src/app/(site)/welcome/page.tsx",
      "src/app/(site)/saved/page.tsx",
      "src/app/(site)/roadmap/page.tsx",
      "src/app/(site)/login/page.tsx",
      "src/app/(site)/register/page.tsx",
      "src/app/(site)/profile/onboarding/page.tsx",
    ];
    for (const file of privateEntryFiles) expect(read(file), file).toMatch(/robots:\s*\{\s*index:\s*false|const robots = \{ index: false/);
  });
});

describe("career profile search titles and descriptions", () => {
  const dataScientist = {
    title: "Data Scientist",
    familyName: "Data & AI",
    summary: "Builds statistical and machine learning models to uncover patterns in data and predict future outcomes.",
    skills: [
      { skillKey: "communication", importance: 3, recommendedLevel: "intermediate" as const },
      { skillKey: "statistics", importance: 5, recommendedLevel: "advanced" as const },
      { skillKey: "programming", importance: 5, recommendedLevel: "advanced" as const },
      { skillKey: "data_analysis", importance: 4, recommendedLevel: "advanced" as const },
    ],
    educationRoutes: [
      { educationLevel: "masters", fieldKey: "data_science", specializationKey: null, relevance: "common" as const, notes: null },
      { educationLevel: "bachelors", fieldKey: "computer_science", specializationKey: null, relevance: "primary" as const, notes: null },
    ],
  };
  const nurse = { title: "Nurse", familyName: "Healthcare", summary: "Cares for patients and supports their recovery", skills: [], educationRoutes: [] };

  it("names the career and what the page covers", () => {
    expect(careerSearchTitle(dataScientist)).toBe("Data Scientist: Career Path, Skills & Education");
    const metadata = entityPageMetadata("/careers/data-scientist", careerSearchTitle(dataScientist), careerSearchDescription(dataScientist));
    expect(metadata.title).toEqual({ absolute: `Data Scientist: Career Path, Skills & Education | ${SEO_BRAND_NAME}` });
    expect(metadata.alternates?.canonical).toBe("/careers/data-scientist");
    expect(metadata.openGraph).toMatchObject({ type: "article", url: `${SEO_ORIGIN}/careers/data-scientist` });
    expect((metadata.openGraph as { images: { url: string }[] }).images[0].url).toMatch(/^https:\/\/www\.nextwise\.world\/brand\/.+\.png$/);
  });

  it("builds the description from the career's own summary, top skills, main route and field", () => {
    const description = careerSearchDescription(dataScientist);
    expect(description.startsWith(dataScientist.summary)).toBe(true);
    expect(description).toMatch(/Key skills: [a-z ]+, [a-z ]+ and [a-z ]+\./);
    expect(description).not.toContain("communication");
    expect(description.length).toBeLessThanOrEqual(200);
  });

  it("is different for different careers and adds a full stop to a summary that lacks one", () => {
    expect(careerSearchDescription(nurse)).toBe("Cares for patients and supports their recovery. Field: Healthcare.");
    expect(careerSearchDescription(nurse)).not.toBe(careerSearchDescription(dataScientist));
  });

  it("keeps a long summary whole and makes no claim about pay or demand", () => {
    const long = { ...nurse, summary: `${"Plans and delivers care across many settings ".repeat(6).trim()}.` };
    expect(careerSearchDescription(long)).toBe(long.summary);
    for (const career of [dataScientist, nurse]) {
      expect(careerSearchDescription(career)).not.toMatch(/₹|\$|salary|lakh|LPA|high[- ]demand|guarantee/i);
    }
    expect(read("src/lib/seo/career-metadata.ts")).not.toMatch(/salaryPotential|scores\./);
  });
});

describe("career catalogue pages", () => {
  it("page 1, filtered and searched views keep the clean list address", () => {
    for (const params of [{}, { page: "1" }, { family: "data_ai", page: "2" }, { q: "engineer" }, { tag: "x" }, { industry: "y", page: "3" }]) {
      expect(careersListSearchIdentity(params).path, JSON.stringify(params)).toBe("/careers");
    }
  });

  it("each plain numbered page is its own canonical page with its own title", () => {
    const two = careersListSearchIdentity({ page: "2" });
    expect(two.path).toBe("/careers?page=2");
    expect(two.title).toContain("Page 2");
    expect(publicPageMetadata(two.path, two.title, two.description).alternates?.canonical).toBe("/careers?page=2");
    expect(careersListSearchIdentity({ page: "5" }).title).not.toBe(two.title);
  });

  it("ignores page values that are not a sensible page number", () => {
    for (const page of ["0", "-3", "abc", "2abc", "1e3", "99999", "51", " 2", "2.5"]) {
      expect(careersListSearchIdentity({ page }).path, page).toBe("/careers");
    }
  });

  it("the catalogue links to the A to Z index and its pagination stays plain links", () => {
    const page = read("src/app/(site)/careers/page.tsx");
    expect(page).toContain('<Link href="/careers/a-z">');
    expect(page).toMatch(/<Link href=\{listHref\(current, page \+ 1\)\}[^>]*rel="next"/);
    const index = read("src/app/(site)/careers/a-z/page.tsx");
    expect(index).toContain("<Link href={`/careers/${career.slug}`}");
    expect(index).not.toMatch(/"use client"|onClick|redirect\(|getMyProductEntitlements/);
  });
});

describe("structured data", () => {
  it("describes one organisation and one website under the approved name", () => {
    const organization = getOrganizationJsonLd();
    const website = getWebsiteJsonLd();
    expect(organization["@id"]).toBe(ORGANIZATION_ID);
    expect(organization.name).toBe("Nextwise");
    expect(organization.alternateName).toBe("NextWise");
    expect(organization.url).toBe(SEO_ORIGIN);
    expect(organization.logo).toMatch(/^https:\/\/www\.nextwise\.world\/brand\//);
    expect(website.name).toBe("Nextwise");
    expect(website.publisher).toEqual({ "@id": ORGANIZATION_ID });
  });

  it("claims nothing that has not been approved", () => {
    const text = JSON.stringify([getOrganizationJsonLd(), getWebsiteJsonLd()]);
    expect(text).not.toMatch(/aggregateRating|review|address|foundingDate|founder"|award|sameAs|SearchAction/i);
  });

  it("breadcrumbs and item lists use absolute addresses on the canonical host, in order", () => {
    const crumbs = getBreadcrumbListJsonLd([
      { name: "Home", path: "/" },
      { name: "Career Explorer", path: "/careers" },
      { name: "Data & AI", path: "/careers?family=data_ai" },
      { name: "Data Scientist", path: "/careers/data-scientist" },
    ]);
    expect(crumbs.itemListElement.map((item) => item.position)).toEqual([1, 2, 3, 4]);
    expect(crumbs.itemListElement[3]).toMatchObject({ name: "Data Scientist", item: `${SEO_ORIGIN}/careers/data-scientist` });
    const list = getItemListJsonLd("All careers A to Z", [{ name: "Actuary", path: "/careers/actuary" }]);
    expect(list).toMatchObject({ "@type": "ItemList", numberOfItems: 1 });
    expect(list.itemListElement[0]).toEqual({ "@type": "ListItem", position: 1, name: "Actuary", url: `${SEO_ORIGIN}/careers/actuary` });
  });

  it("the career profile's breadcrumb data follows the trail the page shows", () => {
    const page = read("src/app/(site)/careers/[slug]/page.tsx");
    const jsonLd = page.slice(page.indexOf("getBreadcrumbListJsonLd(["), page.indexOf("<div className=\"ce-wrap\">"));
    expect(jsonLd.indexOf('"Career Explorer"')).toBeLessThan(jsonLd.indexOf("career.familyName"));
    expect(jsonLd.indexOf("career.familyName")).toBeLessThan(jsonLd.indexOf("career.title"));
  });
});

describe("search identity", () => {
  it("uses the approved brand spelling in titles and share cards", () => {
    const metadata = publicPageMetadata("/about", "About", "About Nextwise.");
    expect(metadata.title).toEqual({ absolute: "About | Nextwise" });
    expect(metadata.openGraph).toMatchObject({ siteName: "Nextwise" });
    expect(read("src/app/(site)/layout.tsx")).toContain("template: `%s | ${SEO_BRAND_NAME}`");
  });

  it("marks copies of the site on vercel.app addresses as not for indexing, and never the Nextwise domain", async () => {
    const rules = await nextConfig.headers!();
    expect(rules).toHaveLength(1);
    const [rule] = rules;
    expect(rule.source).toBe("/:path*");
    expect(rule.headers).toEqual([{ key: "X-Robots-Tag", value: "noindex, nofollow" }]);
    const host = rule.has?.[0];
    if (!host || host.type !== "host") throw new Error("Expected a host condition");
    const pattern = new RegExp(`^${host.value}$`);
    for (const copy of ["nextwise-world-sta.vercel.app", "nextwise-world-jrffapt7x-nextwise.vercel.app"]) expect(pattern.test(copy), copy).toBe(true);
    for (const real of ["www.nextwise.world", "nextwise.world", "vercel.app.nextwise.world", "localhost:3000"]) expect(pattern.test(real), real).toBe(false);
  });
});
