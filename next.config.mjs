/** @type {import('next').NextConfig} */
const nextConfig = {
  /* config options here */
  reactStrictMode: true,
  // The sign-up page was /signin first; old links and bookmarks still land.
  // Next carries the query string (?next=, ?error=) across on its own.
  // /sports is the Pro board app itself (public/sports-app/index.html, built by
  // scripts/build-sports-app.mjs from the scanner's board), so free and Pro
  // are one product. It reads /api/sports-board, which does the plan cut.
  //
  // Since 2026-12-03 the board IS the home page: proxy.js rewrites "/" to it
  // (or to the signed-out landing), and /sports, the old address, redirects
  // there so links already shared keep working.
  async redirects() {
    return [
      // The old address served a full copy of the site (2026-12-23). Its pages
      // go to marketslap.com for good (308), path and query kept. /api/ stays:
      // crons and webhooks may still call it there. Only this exact host, so
      // preview deployments still open.
      ...["/", "/:path((?!api/|_next/).+)"].map(source => ({
        source, has: [{ type: "host", value: "housedge.vercel.app" }],
        destination: source === "/" ? "https://marketslap.com/" : "https://marketslap.com/:path", permanent: true,
      })),
      { source: "/signin", destination: "/signup", permanent: false },
      { source: "/sports", destination: "/", permanent: false },
    ];
  },
};

export default nextConfig;
