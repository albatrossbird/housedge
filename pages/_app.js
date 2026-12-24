import Head from "next/head";
import { useEffect } from "react";
import { useRouter } from "next/router";
import { Analytics } from "@vercel/analytics/next";
import { beforeSend } from "../lib/analytics.js";
import { COVERAGE, TITLE, OG_IMAGE } from "../lib/coverage.js";
import { CATALOG, dollars } from "../lib/billing/plans.js";

import "@/styles/globals.css";

// An affiliate link (?ref=CODE, on any page) is remembered server-side in an
// httpOnly cookie, then dropped from the address bar so it is not shared on.
// Nothing happens while accounts are off: the route answers 404.
function useReferral() {
  const router = useRouter();
  useEffect(() => {
    if (!router.isReady || typeof router.query.ref !== "string") return;
    const { ref, ...rest } = router.query;
    fetch("/api/auth/ref", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ code: ref }) }).catch(() => {});
    router.replace({ pathname: router.pathname, query: rest }, undefined, { shallow: true, scroll: false });
  }, [router.isReady]); // eslint-disable-line react-hooks/exhaustive-deps
}

// One address per page for search engines. "/" serves the signed-out
// landing (/welcome) through a rewrite, so /welcome names "/" as its own.
function canonicalPath(asPath) {
  const path = (asPath || "/").split(/[?#]/)[0] || "/";
  return path === "/welcome" ? "/" : path;
}

export default function App({ Component, pageProps }) {
  useReferral();
  const router = useRouter();
  const canonical = `https://marketslap.com${canonicalPath(router.asPath)}`;
  return (
    <>
      <Head>
        {/* Without this a phone lays the page out at ~980px and scales
            the result down: every card fits, and every word is too small
            to read. It is the whole reason the site was unusable on the
            device most people will open it on.

            It lives here rather than in _document, which Next rejects —
            a viewport tag there is not merged per-page and it warns. */}
        <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />

        {/* There was no <title> in the app at all, so the browser tab
            rendered the bare URL and a bookmark saved as the hostname. */}
        <title>{TITLE}</title>
        <meta
          name="description"
          content="Sports arbitrage and +EV prices across Kalshi, Polymarket US, Novig, ProphetX, and the sportsbooks, after fees, plus prediction markets compared."
        />
        {/* The tab icon, for every browser. favicon.ico was Next's stock
            file (the Vercel triangle) until 2026-12-05, and Safari, so every
            iPhone, uses it or the touch icon rather than the SVG. Both are
            rendered from favicon.svg. */}
        <link rel="icon" href="/favicon.ico" sizes="any" />
        <link rel="icon" href="/favicon.svg" type="image/svg+xml" />
        <link rel="apple-touch-icon" href="/apple-touch-icon.png" />
        <link rel="manifest" href="/site.webmanifest" />
        <meta name="theme-color" content="#040F29" />

        {/* Share cards. A link posted to X or sent in a DM renders as a
            bare URL without these, which wastes the impression. og:image
            must be an ABSOLUTE url — crawlers do not resolve relative
            paths against the page. */}
        <meta property="og:title" content={TITLE} />
        <meta
          property="og:description"
          content={`Arbs, +EV prices, and a promo converter across ${COVERAGE}, after fees, for ${dollars(CATALOG.pro.amount)} a month.`}
        />
        {/* A NEW file name, not og.png overwritten: iMessage, X and Slack cache
            a preview by the image URL, so the old card would keep showing. */}
        <meta property="og:image" content={`https://marketslap.com${OG_IMAGE}`} />
        <meta name="twitter:image" content={`https://marketslap.com${OG_IMAGE}`} />
        <meta property="og:image:width" content="1200" />
        <meta property="og:image:height" content="630" />
        <meta property="og:url" content={canonical} key="og:url" />
        <link rel="canonical" href={canonical} key="canonical" />
        <meta property="og:type" content="website" />
        <meta property="og:site_name" content="MarketSlap" />
        <meta name="twitter:card" content="summary_large_image" />
        <meta name="twitter:site" content="@MarketSlap" />
      </Head>
      <Component {...pageProps} />
      <Analytics beforeSend={beforeSend} />
    </>
  );
}
