import type { NextConfig } from "next";

/**
 * NW-FT03 — retired calculator addresses (removed in e3477fa) that have a real
 * successor now redirect permanently (308) to it. Every other retired or
 * guessed /tools/… address still goes to the catalogue through
 * src/app/(site)/tools/[...retired]. If the successor is switched off in an
 * environment, its own route sends the visitor on to /tools.
 */
export const RETIRED_TOOL_REDIRECTS: ReadonlyArray<{ source: string; destination: string; permanent: true }> = [
  { source: "/tools/cgpa-to-gpa", destination: "/tools/international-grade-converter", permanent: true },
  { source: "/tools/sgpa-to-percentage", destination: "/tools/international-grade-converter", permanent: true },
];

const nextConfig: NextConfig = {
  reactStrictMode: true,
  async redirects() {
    return [...RETIRED_TOOL_REDIRECTS];
  },
  experimental: {
    // CC-22B: branded 404 for unmatched top-level URLs (src/app/global-not-found.tsx).
    globalNotFound: true,
    serverActions: {
      // The CSV import pipeline (src/lib/education/csv.ts) enforces a
      // 10MB file-size limit of its own; the Server Action default (1MB)
      // is well under that, so a multipart upload posted via
      // src/app/admin/education/imports/new's form would be rejected by
      // the framework before ever reaching that check. Leave headroom for
      // multipart boundaries/field metadata on top of the 10MB CSV itself.
      bodySizeLimit: "12mb",
    },
  },
};

export default nextConfig;
