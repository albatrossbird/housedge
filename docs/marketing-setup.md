# Marketing: the arb log and the daily post drafts

Two Vercel cron jobs (`vercel.json`):

| Job | When | What |
|---|---|---|
| `/api/arb-record` | every 2 minutes | Logs every arb the sports scanner reports into `arb_episodes` (migration 0036), so posts can quote measured figures: how many, median return, how long open. |
| `/api/marketing/drafts` | 12:07 UTC daily (7:07 ET) | Two sections, each up to 3 X posts and 1 longer post, checked and **emailed to you** together. **Sports**: the scanner's facts.json (line moves, timing, key numbers, props, prediction markets against the books, closing lines, the next slate) plus the arb log's counts. **Prediction markets**: moves, most traded and venue gaps. It posts nothing anywhere. |

## Setup

1. Run [`0036_arb_log.sql`](https://github.com/albatrossbird/housedge/blob/main/supabase/migrations/0036_arb_log.sql) in the Supabase SQL editor.
2. Vercel → Settings → Environment Variables (Production):
   - `CRON_SECRET`: a long random string you generate (a password manager's
     generator, 32+ characters). Vercel's cron sends it automatically. The
     drafts job refuses to run without it, because every run spends API
     credits.
   - `ANTHROPIC_API_KEY`: needed by the drafts job. Check that it is set.
   - `RESEND_API_KEY`: the same key the subscription email uses.
   - `MARKETING_EMAIL_TO` (optional): where drafts go. The default is the
     support address.
   - `SUPABASE_SERVICE_ROLE_KEY`: already set for accounts.
   - `SPORTS_FACTS_URL`: `https://board.marketslap.com/facts.json`, once the
     scanner confirms it is live. It uses the same `SPORTS_BOARD_TOKEN` as
     the board. Without it, the Sports section is the arb log's counts alone.
3. Redeploy. Crons register on a production deploy; **Settings → Cron
   Jobs** should list both.

## Checking it

- After a few minutes, `select count(*) from arb_scans;` in Supabase climbs
  by about one every 5 minutes (one per scanner scan).
- A dry run of the drafts, in a browser, sends no email:
  `https://marketslap.com/api/marketing/drafts?dry=1&key=<CRON_SECRET>`.
  It returns the facts count, each draft and its `flags`.

## The rule for every post

Trends and line movement only: never a specific arb or +EV bet, and never a
price to take (the owner's rule, 2026-12-04). The drafting instructions say
so, the arb facts carry the count and the median time open, never the return, and the scanner's facts
reach a draft only if their kind is on the list in `lib/marketing/facts.js`.

## Reading the email

Each draft lists the facts it used and either "Checks passed" or a
**CHECK** line. A CHECK means one of these:

- a number that is not in the facts it cites (invented, rounded or borrowed)
- a banned phrase (guaranteed, risk-free, free or easy money, lock...)
- too long for X
- an arb figure not framed as a past result

Fix or skip those. The facts are at the bottom with links, so any number
can be traced to the market it came from.

## What it does not do yet

- Post. Approved drafts are copied by hand until a platform is chosen;
  auto-posting comes after that.
- Images. Planned: a card image per post, drawn from the same facts.
- Weekly arb figures appear only once the log covers 7 days, so "this
  week" never describes a shorter stretch.
