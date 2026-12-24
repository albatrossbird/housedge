// The frame for /terms and /privacy: the site header and a readable column.
import Head from "next/head";
import { T, THEME_CSS, ShellHeader } from "./AccountShell.js";
import { SiteFooter } from "./SiteHeader.js";
import { LEGAL } from "../lib/legal.js";

export const h2 = { font: "750 18px/1.3 var(--display)", margin: "28px 0 8px" };
export const p = { margin: "0 0 10px", fontSize: 15, lineHeight: 1.65, color: T.text };
export const li = { margin: "0 0 6px", fontSize: 15, lineHeight: 1.6 };

export default function LegalPage({ title, children, active = null, effective = LEGAL.effective, description = null, metaTitle = null, head = null }) {
  return (
    <div className="ms-page" style={{ minHeight: "100vh", background: T.bg, fontFamily: T.ui, color: T.text }}>
      <Head><title>{metaTitle || `${title} · MarketSlap`}</title>{description && <meta name="description" content={description} />}{head}</Head>
      <style dangerouslySetInnerHTML={{ __html: THEME_CSS }} />
      <ShellHeader width={760} active={active} />
      <main style={{ maxWidth: 760, margin: "0 auto", padding: "28px clamp(16px, 4vw, 24px) 48px" }}>
        <h1 style={{ font: "800 30px/1.15 var(--display)", letterSpacing: "-0.02em", margin: "0 0 6px" }}>{title}</h1>
        {effective ? <p style={{ margin: "0 0 20px", fontSize: 13, color: T.muted }}>Effective {effective}</p> : <div style={{ height: 14 }} />}
        {children}
      </main>
      <SiteFooter width={760} />
    </div>
  );
}
