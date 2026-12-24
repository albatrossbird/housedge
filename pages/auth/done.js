// A new account passes through here once, for a moment, so the sign-up is
// counted (lib/analytics.js), then goes where it was headed. Nobody waits on
// the counter: a blocked or missing script costs at most a second.
import { useEffect, useRef } from "react";
import { useRouter } from "next/router";
import AccountShell, { T } from "../../components/AccountShell.js";
import { safeNext } from "../../lib/auth/config.js";
import { SIGNED_UP, track } from "../../lib/analytics.js";

export default function Done() {
  const router = useRouter();
  const sent = useRef(false);
  useEffect(() => {
    if (!router.isReady || sent.current) return;
    sent.current = true;
    const next = safeNext(router.query.next), start = Date.now();
    track(SIGNED_UP);
    // The event queues until the script has loaded (window.vai); leaving
    // sooner would lose it. Its request then outlives the page.
    const t = setInterval(() => {
      if (!window.vai && Date.now() - start < 1000) return;
      clearInterval(t);
      setTimeout(() => window.location.replace(next), 50);
    }, 50);
  }, [router.isReady]); // eslint-disable-line react-hooks/exhaustive-deps
  return <AccountShell title="Welcome"><p role="status" style={{ color: T.muted, margin: 0 }}>Your account is ready. Taking you in…</p></AccountShell>;
}
