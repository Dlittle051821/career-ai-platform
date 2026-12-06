/**
 * SEO & GEO V1 — which address the Career Explorer catalogue declares as
 * canonical for a given request, and the search title that goes with it.
 *
 * Filtered and searched views keep the clean list URL (M17A Step 5). The
 * plain numbered pages of the full catalogue (/careers?page=2, 3, …) are
 * each their own canonical page: they are the crawlable route to the
 * careers that are not on page 1, and pointing all of them at page 1 told
 * search engines to disregard them and the links they carry.
 */

export const CAREERS_LIST_TITLE = "Explore Career Paths for Students in India";
export const CAREERS_LIST_DESCRIPTION =
  "Explore career profiles for Indian students. Understand the work, skills and education pathways, then compare careers that interest you.";

/** Above this, a page number in the address is treated as page 1 for search purposes (the catalogue is far shorter). */
const MAX_CANONICAL_PAGE = 50;

export interface CareersListParams {
  q?: string;
  family?: string;
  industry?: string;
  tag?: string;
  page?: string;
}

export function careersListSearchIdentity(params: CareersListParams): { path: string; title: string; description: string } {
  const filtered = Boolean(params.q?.trim() || params.family || params.industry || params.tag);
  const raw = params.page ?? "";
  const parsed = /^\d{1,4}$/.test(raw) ? Number.parseInt(raw, 10) : 1;
  const page = parsed > 1 && parsed <= MAX_CANONICAL_PAGE ? parsed : 1;
  if (filtered || page === 1) return { path: "/careers", title: CAREERS_LIST_TITLE, description: CAREERS_LIST_DESCRIPTION };
  return {
    path: `/careers?page=${page}`,
    title: `${CAREERS_LIST_TITLE}, Page ${page}`,
    description: `Page ${page} of the career catalogue. ${CAREERS_LIST_DESCRIPTION}`,
  };
}
