/** @type {import('next').NextConfig} */
const nextConfig = {
  /* config options here */
  reactStrictMode: true,
  // The sign-up page was /signin first; old links and bookmarks still land.
  // Next carries the query string (?next=, ?error=) across on its own.
  // /sports is the Pro board app itself (public/sports-app/index.html, built by
  // scripts/build-sports-app.mjs from the scanner's board), so free and Pro
  // are one product. It reads /api/sports-board, which does the plan cut.
  async rewrites() {
    return [{ source: "/sports", destination: "/sports-app/index.html" }];
  },
  async redirects() {
    return [{ source: "/signin", destination: "/signup", permanent: false }];
  },
};

export default nextConfig;
