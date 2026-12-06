import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  experimental: {
    globalNotFound: true,
    serverActions: {
      bodySizeLimit: "12mb",
    },
  },
  /**
   * SEO & GEO V1 — the production deployment is also reachable on Vercel's
   * own *.vercel.app addresses. Those copies must not compete with
   * www.nextwise.world in search results, so every response served on a
   * vercel.app host carries a noindex header. Requests on the Nextwise
   * domain never match this rule. This is an indexing hint only; it is not
   * access control and changes nothing a visitor sees.
   */
  async headers() {
    return [
      {
        source: "/:path*",
        has: [{ type: "host", value: ".*\\.vercel\\.app" }],
        headers: [{ key: "X-Robots-Tag", value: "noindex, nofollow" }],
      },
    ];
  },
};

export default nextConfig;
