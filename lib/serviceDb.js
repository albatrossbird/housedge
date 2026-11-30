// A Supabase REST call with the service-role key, for server routes that
// write tables closed to anon (the arb log, 0036). Throws with the HTTP
// status and body on failure: a failed read must never look like an empty
// table. Server-side only; the key is never a NEXT_PUBLIC_ variable.
import { writeHeaders } from "./supabaseHeaders.js";

export async function db(path, { method = "GET", body, prefer, env = process.env } = {}) {
  const key = env.SUPABASE_SERVICE_ROLE_KEY;
  if (!env.SUPABASE_URL || !key) throw new Error("needs SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY");
  const r = await fetch(`${env.SUPABASE_URL.replace(/\/+$/, "")}/rest/v1${path}`, {
    method, headers: writeHeaders(key, { prefer }), body: body == null ? undefined : JSON.stringify(body), signal: AbortSignal.timeout(10000),
  });
  const text = await r.text();
  if (!r.ok) throw new Error(`${method} ${path.split("?")[0]}: HTTP ${r.status} ${text.slice(0, 200)}`);
  return text ? JSON.parse(text) : null;
}
