import type { Metadata } from "next";
import { BRAND_LOGO } from "./site";

// Public search identity is independent of app/auth/payment redirect origins.
// Preview access and indexing controls belong to the deployment environment.
export const SEO_ORIGIN = "https://www.nextwise.world";

/**
 * SEO & GEO V1 — the brand as search engines and AI systems should read it.
 * The approved spelling is "Nextwise". Page titles, share cards and
 * structured data use this value; on-page copy keeps using BRAND_NAME from
 * ./site and is not rewritten by this release.
 */
export const SEO_BRAND_NAME = "Nextwise";
/** The spelling still present in on-page copy, declared to search engines as the same entity. */
export const SEO_BRAND_ALTERNATE_NAME = "NextWise";
export const SEO_BRAND_DESCRIPTION =
  "Nextwise helps students explore careers, discover universities and courses, manage applications, receive counselling, and make informed education decisions.";

function shareImage() {
  return {
    url: new URL(BRAND_LOGO.socialShare, SEO_ORIGIN).href,
    width: BRAND_LOGO.socialShareWidth,
    height: BRAND_LOGO.socialShareHeight,
    alt: SEO_BRAND_NAME,
  };
}

export function publicPageMetadata(path: string, title: string, description: string): Metadata {
  const brandedTitle = `${title} | ${SEO_BRAND_NAME}`;
  return {
    title: { absolute: brandedTitle },
    description,
    alternates: { canonical: path },
    openGraph: {
      title: brandedTitle,
      description,
      url: new URL(path, SEO_ORIGIN).href,
      siteName: SEO_BRAND_NAME,
      type: "website",
      locale: "en_IN",
      images: [shareImage()],
    },
    twitter: {
      card: "summary_large_image",
      title: brandedTitle,
      description,
      images: [new URL(BRAND_LOGO.socialShare, SEO_ORIGIN).href],
    },
  };
}

/**
 * SEO & GEO V1 — metadata for one record's own page (a career profile).
 * Same shape as publicPageMetadata, as an article, and with the share image:
 * a page-level `openGraph` object replaces the layout's, so without `images`
 * here the page would be shared with no picture at all.
 */
export function entityPageMetadata(path: string, title: string, description: string): Metadata {
  const base = publicPageMetadata(path, title, description);
  return { ...base, openGraph: { ...base.openGraph, type: "article" } };
}
