# Google Ads gambling certification: the application, prepared

Written 2026-12-14 from Google's own policy pages (read that day; links at
the end). Google changes these pages often, so re-read the two policy pages
the morning you apply.

## The short version

- Apply **inside the Google Ads account**, not a Help Center form: since
  2026-11-19 online-gambling applications are taken only in the account,
  under Admin, Policy, Account, "Apply for certification". One application
  per country. Category: **online gambling-promoting content** (Google's
  name for aggregator and affiliate sites that "provide information about,
  or a comparison of, other gambling services").
- The site already carries most of what the reviewer looks for: 21+ in
  every footer, the helpline and `/responsible-gambling`, Terms, Privacy
  naming the data controller, and no "risk-free" or "guaranteed" copy. The
  one missing footer item, the outbound-links statement, ships with this
  document.
- **The real risk is the prediction-market half of the site.** Google has a
  separate Prediction Markets policy. Only CFTC-designated exchanges and
  NFA-registered brokers may advertise prediction markets, and it
  explicitly prohibits ads from informational sites that give "trading
  signals, tips or speculative trading information" and "affiliate sites
  containing related content". MarketSlap cannot be certified for that
  content, so **ads must only ever sell the sportsbook-promo side** (the
  calculator, the promos page, the guides), and the application must be
  honest that the domain also compares prediction markets. Google's pages
  do not say how a mixed site is judged. Expect a question or a rejection
  on it; the fallback is in "If it is refused".

## What Google requires of an aggregator (US)

From the Gambling and games policy, United States specifics:

1. Must not offer gambling itself or link to gambling services it owns.
   True: MarketSlap operates nothing and owns no venue.
2. Must link exclusively to "fully licensed and authorized gambling
   entities in the targeted geographic region", with a prominent footer
   statement saying so. The nine sportsbooks are state-licensed. The four
   exchanges are CFTC-designated contract markets, which is a federal
   authorization, not a state gambling licence, and their sports contracts
   are contested in some states (a New York court sided with the state
   against Novig in November 2026; Novig is blocked in AZ, MI, NV). So the
   footer statement is written as what is true, naming the two regulators,
   and never claims authorization in the reader's own state.
3. Ads must not target anyone under 21 or anyone outside the states where
   the linked operators are licensed. See the state list below.
4. The landing page must carry a warning about addictive and compulsive
   gambling with assistance information, an age warning, terms and
   conditions, and a footer with the entity name and a privacy policy that
   identifies the data controller. All present.
5. Not hosted on a free platform or a third party's sub-domain.
   marketslap.com is a Vercel-hosted custom domain, which is fine.
6. Recertify on any material change to what was declared. Submitting
   false information suspends the account.
7. A licence is required "for every region you intend to target" where the
   law requires one. MarketSlap takes no payment from any sportsbook, so it
   is not an affiliate under the state affiliate-licensing regimes, which
   license marketing paid by operators. Say so plainly in the application.
   **Have counsel confirm this reading before submitting**: Google asks for
   documentation of "the relationship between the advertising entity, the
   gambling entity, and the associated domain" when it is not obvious, and
   a one-page letter answers that.

## The form, answer by answer

The in-account form's fields are not published; these cover every item
Google's pages say an application needs. Fill from `lib/legal.js`, not from
memory, so the site and the form agree.

| Item | Answer |
|---|---|
| Advertiser entity | MarketSlap LLC, a Virginia limited liability company |
| Website | https://marketslap.com |
| Country | United States (one application; no other country) |
| Category | Online gambling-promoting content (aggregator / comparison site) |
| Operator? | No. MarketSlap offers no gambling and owns no venue. |
| Licence | None held and none required: MarketSlap is not paid by any sportsbook or exchange, so it is not an operator-paid affiliate. Attach the relationship letter (below). |
| What the site does | Compares published sportsbook odds and promotions and shows what a bonus bet is worth in cash; information only, no bets placed on the site, no affiliate links. |
| Business contact | support@marketslap.com |
| States to target | The list below |
| Age | Ads and site are 21+ only |
| Landing pages for ads | https://marketslap.com/bonus-bet-calculator, https://marketslap.com/promos, https://marketslap.com/convert/<book> |

**Relationship letter** (one page, on the LLC's name, signed): MarketSlap
LLC operates marketslap.com, an independent odds and promotion comparison
service. It has no commercial relationship with any sportsbook or exchange
it shows: no affiliate agreement, no referral payment, no advertising from
them. Its revenue is subscriptions paid by readers. Outbound links go to
sportsbooks licensed by state gaming regulators and to exchanges designated
by the Commodity Futures Trading Commission. The site is 21+ only and
carries the National Problem Gambling Helpline on every page.

**Do not** describe the prediction-market comparison as a trading-signal
service or mention arbitrage in the application. Describe it as what it is,
a price comparison across regulated venues, and state that ads will promote
only the sportsbook-promotion pages. Nothing in the application may be
untrue, so do not omit that the site has that section either.

## States to target

Start from the states the board itself lists (the state picker in the app):
AZ, CO, CT, DC, IA, IL, IN, KS, KY, LA, MA, MD, MI, MO, NC, NJ, NV, NY, OH,
PA, TN, VA, VT, WV, WY. Then:

- **Remove Indiana**: Google paused new certification applications for
  aggregators in Indiana from 2026-03-31, with no end date given.
- Before the first campaign, check each remaining state against the books
  the ads' landing pages link to. The promos page links to DraftKings' and
  Bally Bet's offer pages; both are licensed in most of these states but
  not all (Bally Bet is not in many). The guides link to each book's offer
  page only when the feed carries one. A state where a linked book is not
  licensed is a state to leave out of the ad's targeting, not a reason to
  drop the state from the application.

## What the reviewer will see on the site

Checked 2026-12-14, signed out (what a reviewer sees first):

- `/` (the landing): board blurred with placeholder rows, live counts only,
  the value points, 21+ and the helpline in the footer.
- `/bonus-bet-calculator`, `/promos`, `/convert/<book>`: maths and the
  books' own public offers. Outbound links only to sportsbook promotion
  pages (`rel="nofollow noopener"`), none to an exchange. Copy says "60% to
  75% on a game line at +200 to +500", "converted correctly, you profit
  whichever side wins"; no "risk-free", "guaranteed", or "make up to".
- `/responsible-gambling`: 1-800-MY-RESET (1-800-697-3738), chat and
  help-by-state links, self-exclusion, 21+.
- `/terms`, `/privacy`: drafts, Privacy names MarketSlap LLC as the data
  controller. The lawyer review of both is still open.
- Footer on every page (site and board app): the information-only line,
  the outbound-links statement, 21+, the helpline, and the legal links.
- `/pricing`, `/signup`: Pro at $39 a month, the $5 day pass, the $1 trial,
  with the renewal consent box.

Signed in (a reviewer may create a free account): the board lists arbs and
+EV prices across the sportsbooks and the four exchanges, with bet-slip
links to all of them; `/markets` compares Kalshi against Polymarket. That is
the content the Prediction Markets policy will not let us advertise, and
the links that make "exclusively licensed gambling entities" a judgement
call. Nothing here hides it from the reviewer, and nothing should.

## How to apply, step by step

1. In the Google Ads account (a real account on the business's domain,
   billing set up, no past policy strikes), open Admin, then Policy, then
   Account. If "Apply for certification" is not shown, the account has not
   been given the feature yet; the page says the Help Center form stays
   available until it is, but the policy page says the form closed on
   2026-11-19, so if neither is available, contact Google Ads support from
   the account.
2. Choose Online gambling, country United States. Answer per the table
   above. Attach the relationship letter and, if asked for a licence, state
   that none is required and why.
3. Submit. Google does not publish a review time for certifications.
4. On approval, every gambling ad must still pass ad review: 21+ age
   targeting, state targeting, and a landing page with the helpline.
5. Keep a copy of the application text. A material change to the site
   (a new venue type, an affiliate deal, a new domain) means recertifying.

## Rules for the ads themselves

- Promote only the bonus-bet calculator, the promos page, and the guides.
  Never a prediction-market comparison, never an arb or +EV price, never a
  specific bet.
- 21+ and the helpline on anything paid, per the house rules; no venue
  counts; "converted correctly, you profit whichever side wins"; never
  "risk-free", "guaranteed", "no limits", or "make up to"; any earnings
  figure carries its bankroll, dates, and "past results".
- Search only to start, on bonus-bet and promo phrases; no Performance Max
  or Demand Gen until there is data.

## If it is refused

A refusal is not a suspension, and the reason Google gives decides the next
step. If the reason is the exchange links or the prediction-market content,
the clean fix is a **separate domain for the promo product**: the
calculator, the promos page, and the guides, linking only to state-licensed
sportsbooks, certified on its own, with Pro sold from there. The maths and
pages already live in `lib/promoMath.js`, `lib/promoPublic.js`, and the
three page files, so that is a deploy of existing code under a second
domain, not a rebuild. Decide that only on a refusal that names it.

## Sources

- Gambling and games policy: https://support.google.com/adspolicy/answer/15132179
- Certification process change (October 2026): https://support.google.com/adspolicy/answer/18765613
- How to apply in the account: https://support.google.com/adspolicy/answer/16908635
- Global update (August 2026): https://support.google.com/adspolicy/answer/17258294
- Indiana pause (March 2026): https://support.google.com/adspolicy/answer/16927310
- Prediction Markets policy: https://support.google.com/adspolicy/answer/16757872
- Prediction Markets updates: Connecticut (October 2026) https://support.google.com/adspolicy/answer/18712810 and Utah (December 2026) https://support.google.com/adspolicy/answer/19017372
