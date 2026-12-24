# Google Ads gambling certification: the application, prepared

Written 2026-12-14 from Google's own policy pages (read that day; links at
the end). States and links corrected 2026-12-24. Google changes these pages
often, so re-read the two policy pages the morning you apply.

## The short version

- Apply **inside the Google Ads account**, not a Help Center form: since
  2026-11-19 online-gambling applications are taken only in the account,
  under Admin, Policy, Account, "Apply for certification". One application
  per country. Category: **online gambling-promoting content** (Google's
  name for aggregator and affiliate sites that "provide information about,
  or a comparison of, other gambling services").
- The site already carries most of what the reviewer looks for: 21+ in
  every footer, the helpline and `/responsible-gambling`, Terms, Privacy
  naming the data controller, no "risk-free" or "guaranteed" copy, and the
  outbound-links statement in every footer. That statement is true since
  2026-12-24, when the last links to polymarket.com came out (item 2 below).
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
   statement "confirming that all outbound links are exclusively to gambling
   entities licensed and authorized in the relevant geographic location".
   The nine sportsbooks are state-licensed. The four exchanges are
   CFTC-designated contract markets (table below), which is a federal
   authorization, not a state gambling licence, and their sports contracts
   are contested in some states (a New York court sided with the state
   against Novig in November 2026). Novig's own help page says it is not
   available in AZ, MI, NV, or UT (updated 2026-12-03; an older page of
   theirs adds LA), and AZ and MI are both on Google's list. So the footer
   statement is written as what is true, naming the two regulators, and
   never claims authorization in the reader's own state.
   - **polymarket.com is named and never linked** (since 2026-12-24). It is
     a separate exchange from Polymarket US, US accounts cannot trade it,
     and it is neither state-licensed nor CFTC-designated. The markets page,
     search, and the movers lists linked to it until then.
   - **The one link that is not to a sportsbook or an exchange** is the
     National Council on Problem Gambling (ncpgambling.org) on
     `/responsible-gambling`, the help information item 4 asks for. Two
     guides name a source without linking it (FOX Sports, the Massachusetts
     Gaming Commission) for the same reason.
   - `scripts/outbound-links.test.mjs` fails if any of this changes.

   | Exchange | On the CFTC's list as | Designated |
   |---|---|---|
   | Kalshi | Kalshi | 2020-11-03 |
   | Polymarket US | QCX LLC d/b/a Polymarket US | 2025-07-09 |
   | ProphetX | ProphetX LLC | 2026-06-11 |
   | Novig | Ludlow Exchange, LLC, "doing business as Novig" in its filings | 2026-06-16 |

   Read 2026-12-24 from the CFTC's list of designated contract markets.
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
| Outbound links | The footer's sentence, word for word. Do **not** say every venue is licensed in the states listed: the board links all of them whatever state the reader is in, and Novig does not serve AZ or MI. |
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

**These 11 and no others**: Arizona, Colorado, Louisiana, Maryland,
Massachusetts, Michigan, New Jersey, Pennsylvania, Tennessee, Virginia, and
West Virginia. Google's US table has its own "Aggregator allowances" column,
and these are the states it lists there for sports betting (policy page
15132179, read 2026-12-24). An operator may advertise in more states than an
aggregator may, which is how this list was wrong until then: it started from
the states the board's own picker offers. Indiana is not in the column
(Google paused new aggregator applications there from 2026-03-31).

Before the first campaign, check each state against the books the ad's
landing page links to. A state where a linked book is not licensed is a
state to leave out of that ad's targeting, not a reason to drop it from the
application.

- **`/bonus-bet-calculator` links to no other site**, so all 11 are open.
- **`/promos` links to the books' own offers, and all 15 were Bally Bet's on
  2026-12-24.** Bally Bet's site says it runs in AZ, CO, IL, IA, IN, MA, MD,
  NJ, NY, OH, TN, and VA. So for `/promos` and `/convert/bally-bet`, leave out
  **Louisiana, Michigan, Pennsylvania, and West Virginia**. DraftKings'
  offers appear there too on some days; look again before a campaign.
- Each `/convert/<book>` guide links to that book's own terms and offers, so
  check that one book's states.

## What the reviewer will see on the site

Checked 2026-12-14, and the links and footers again 2026-12-24, signed out
(what a reviewer sees first):

- `/` (the landing): board blurred with placeholder rows, live counts only,
  the value points, 21+ and the helpline in the footer.
- `/bonus-bet-calculator`, `/promos`, `/convert/<book>`: maths, the books'
  own public offers, and each book's own terms. Outbound links only to
  those sportsbooks' pages, none to an exchange. Copy says "60% to
  75% on a game line at +200 to +500", "converted correctly, you profit
  whichever side wins"; no "risk-free", "guaranteed", or "make up to".
- `/responsible-gambling`: 1-800-MY-RESET (1-800-697-3738), chat and
  help-by-state links, self-exclusion, 21+.
- `/terms`, `/privacy`: drafts, Privacy names MarketSlap LLC as the data
  controller. The lawyer review of both is still open.
- Footer on every page (site and board app): the information-only line,
  the outbound-links statement, 21+, the helpline, and the legal links.
  Until 2026-12-24 the markets page's overview and search had no footer.
- `/pricing`, `/signup`: Pro at $39 a month, the $5 day pass, the $1 trial,
  with the renewal consent box.

Signed in (a reviewer may create a free account): the board lists arbs and
+EV prices across the sportsbooks and the four exchanges, with bet-slip
links to all of them; `/markets` compares Kalshi against Polymarket US,
which it links, and polymarket.com, whose prices it shows by name only. That
is the content the Prediction Markets policy will not let us advertise, and
the exchange links are what make "licensed and authorized in the relevant
geographic location" a judgement call: Novig is linked whatever state the
reader is in. Nothing here hides it from the reviewer, and nothing should.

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

If the reason is that a venue is linked in a state it does not serve, the
smaller fix is for the board to drop that venue's link when the reader's
state is not one of its own. That needs each venue's state list and a change
to the board app.

## Sources

- Gambling and games policy: https://support.google.com/adspolicy/answer/15132179
- Certification process change (October 2026): https://support.google.com/adspolicy/answer/18765613
- How to apply in the account: https://support.google.com/adspolicy/answer/16908635
- Global update (August 2026): https://support.google.com/adspolicy/answer/17258294
- Indiana pause (March 2026): https://support.google.com/adspolicy/answer/16927310
- Prediction Markets policy: https://support.google.com/adspolicy/answer/16757872
- CFTC list of designated contract markets: https://www.cftc.gov/IndustryOversight/IndustryFilings/TradingOrganizations
- Bally Bet's states: https://www.ballybet.com/terms
- Novig's states: https://support.novig.com/en/articles/16194031-eligibility-legality
- Prediction Markets updates: Connecticut (October 2026) https://support.google.com/adspolicy/answer/18712810 and Utah (December 2026) https://support.google.com/adspolicy/answer/19017372
