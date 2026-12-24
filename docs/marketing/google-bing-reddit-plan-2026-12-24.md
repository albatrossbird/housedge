# Google, Bing, and Reddit: plan for Thursday, December 24

| # | Do | Time | What you get |
|---|---|---|---|
| 1 | Paste the site block below | 1 min | Clears the way for the Google application |
| 2 | Google Search Console | 10 min | Google finds the site, and you see which searches bring people |
| 3 | Bing Webmaster Tools | 5 min | Same on Bing, copied from Google |
| 4 | Reddit: profile, rules, two answers | 25 min | Starts the count toward the first post with the calculator |
| 5 | Google Ads application | 1 hour | Google ads, and paying YouTube creators |
| 6 | Reddit Ads form | 5 min | A yes or no on Reddit ads |
| - | Bing Ads | Skip | See below |

Do 5 on a computer, and only after 1.

**Done (Dec 24, about noon ET):** steps 2 and 3. Search Console is verified
through Cloudflare, the sitemap is in, and the site is imported into Bing.
Look at both on Mon Dec 28: which pages Google has indexed, and whether the
sitemap still says "Couldn't fetch".

## 1. Site block

```
MARKETING -> SITE: remove polymarket.com links before the Google application (2026-12-24)

Our footer says "MarketSlap LLC links only to sportsbooks licensed by state gaming regulators and to exchanges designated by the CFTC". That isn't true yet: the markets page, search, and the movers list link to polymarket.com, the exchange US accounts can't use. Google requires this statement, and it suspends accounts for false information.

1. Please remove every link to polymarket.com (built in lib/titles.js, lib/movers.js, and pages/api/search.js). Keep the name and prices as plain text. Links to polymarket.us stay.

2. docs/google-ads-certification.md has the wrong states. Google's table has its own "Aggregator allowances" column, and for sports betting it lists 11: Arizona, Colorado, Louisiana, Maryland, Massachusetts, Michigan, New Jersey, Pennsylvania, Tennessee, Virginia, and West Virginia (support.google.com/adspolicy/answer/15132179, read 2026-12-24).

Tell me when the links are gone, so the owner can file.
```

## 2. Google Search Console

1. Open https://search.google.com/search-console and sign in with the
   MarketSlap Google account.
2. Add property, choose **Domain**, type `marketslap.com`.
3. If your DNS provider is in the list, choose it and click **Start
   verification**. If not, copy the TXT record and add it where the Resend
   email records went: type TXT, name `@`.
4. Sitemaps: paste the address below and submit.
5. URL inspection: paste each page and click **Request indexing**.

```
https://marketslap.com/sitemap.xml
```

```
https://marketslap.com/bonus-bet-calculator
https://marketslap.com/bonus-bet-value
https://marketslap.com/promos
https://marketslap.com/convert
```

Google says a crawl can take a few days to a few weeks.

If there's a minute left: in Vercel, Settings, Domains, set the redirect for
`www.marketslap.com` to 308 (permanent). It is still 307 (temporary).

## 3. Bing Webmaster Tools

Open https://www.bing.com/webmasters, sign in, choose **Import from Google
Search Console**, allow access, and pick `marketslap.com`. The sitemap comes
with it. Data shows after about 48 hours.

## 4. Reddit

Full plan: [`reddit-plan-2026-12-23.md`](reddit-plan-2026-12-23.md).

1. NicoSlaps: add the bio and the calculator link.
2. Register `MarketSlap` to hold the name. Never comment or vote with it.
3. Screenshot the rules of r/sportsbook and r/EVbetting.
4. Answer two questions in r/sportsbook's daily promo thread. No links, no
   mention of MarketSlap. Send a question to the marketing session for the
   numbers, then answer in your own words.

Two a day gets to 20 comments by about Jan 2.

## 5. Google Ads application

Google allows comparison sites ("aggregators") for sports betting in 11
states. Approval also opens YouTube, where creators have to check that a
gambling brand is certified by Google.

**It may be refused**, for one of two reasons, and each has a next step:

| If Google says | Then |
|---|---|
| We need a gambling license | The $300 lawyer's answer (creator plan) |
| The prediction markets are the problem | Put the calculator and promo pages on their own domain and apply with that |

Don't wait for the lawyer: the answers below only state facts. **If the form
makes you certify anything about licenses, stop and send a screenshot.**

1. Wait for the site session to say the polymarket.com links are gone.
2. Create an account at https://ads.google.com with the MarketSlap Google
   account. Choose to create it **without a campaign**. Billing: United
   States, Eastern time, USD, legal name MarketSlap LLC. Google may ask for
   a small prepayment, which it says is refundable.
3. Open https://ads.google.com/aw/policy/account and choose **Apply for
   certification**, then online gambling-promoting content (aggregator),
   United States. If the button isn't there, send a screenshot.
4. Paste the answers below and attach
   [`google-ads-letter.pdf`](google-ads-letter.pdf), signed and dated.

Website:

```
https://marketslap.com
```

Pages the ads will open (neither has an outside link):

```
https://marketslap.com/bonus-bet-calculator
https://marketslap.com/bonus-bet-value
```

What the business does:

```
MarketSlap is an information and comparison site for sportsbook odds and promotions. It has a free calculator that shows what a sportsbook bonus bet is worth, and a guide to each sportsbook's bonus bets. A paid plan shows price differences across sportsbooks and CFTC-regulated exchanges, and the site also compares prices on prediction-market exchanges.

MarketSlap takes no bets and offers no gambling. No sportsbook or exchange pays us. Our only income is paid plans bought by our readers. We hold no gambling license.

Our ads will promote only the free calculator and our sportsbook promotion pages. They will not promote prediction markets or exchanges. They will run only to people 21 and older, in the states Google lists for aggregators.
```

States:

```
Arizona, Colorado, Louisiana, Maryland, Massachusetts, Michigan, New Jersey, Pennsylvania, Tennessee, Virginia, West Virginia
```

Google doesn't say how long the answer takes.

### The first ad, once approved

Search only. 21+. The 11 states. $10 a day, and stop at $100 if nobody has
signed up. No brand names in the keywords or the text.

```
bonus bet calculator, bonus bet converter, free bet calculator, free bet converter, no sweat bet calculator, profit boost calculator, how to convert bonus bets, bonus bet hedge calculator
```

Headlines (30 characters or fewer):

```
Free Bonus Bet Calculator
What Is Your Bonus Bet Worth?
Turn a Bonus Bet Into Cash
Bonus Bet to Cash Calculator
No-Sweat and Boost Calculator
Free, No Account Needed
```

Descriptions (90 or fewer):

```
Enter your odds. See how much to hedge and how much cash you keep, whichever side wins.
A $100 bonus bet is usually worth $60 to $75 in cash at +200 to +500, hedged correctly.
For bonus bets, no-sweat bets, and boosts. 21+. Gambling problem? Call 1-800-MY-RESET.
```

## 6. Reddit Ads

Reddit lists "tips and advice for gambling, sports, betting" as needing
approval through its sales team, so ask. Form:
https://www.redditforbusiness.com/contact-us

```
Hi, I run MarketSlap (marketslap.com). It has a free calculator that shows what a sportsbook bonus bet is worth, and a paid plan that compares prices across sportsbooks and prediction markets. We take no bets, and no sportsbook pays us.

Your policy says ads for betting tips and advice need approval through sales. Can we be approved for US ads to people 21 and older? We'd promote only the free calculator, starting with a small test budget. X approved us for the same thing in December.
```

## Why not Bing Ads

Microsoft's form requires a copy of a gambling license, or proof of an
affiliate deal with a company that has one. It also takes applications only
from accounts with a payment method or active ads. We have neither document.
It opens up only if we sign an affiliate deal with a licensed sportsbook,
which brings state registration with it.

## Sources (read 2026-12-24)

- Google's gambling policy, US table, and what an application needs:
  https://support.google.com/adspolicy/answer/15132179
- Applying in the account: https://support.google.com/adspolicy/answer/16908635
- Creating an account without a campaign:
  https://support.google.com/google-ads/answer/6366720
- Search Console: https://support.google.com/webmasters/answer/9008080 and
  https://developers.google.com/search/docs/crawling-indexing/ask-google-to-recrawl
- Bing import: https://www.bing.com/webmasters/help/add-and-verify-site-12184f8b
- Microsoft's gambling policy (updated Dec 16, 2026):
  https://help.ads.microsoft.com/#apex/ads/en/60373/-1 and the form:
  https://about.ads.microsoft.com/en/forms/policies/gambling-and-contests-advertising-program-participation-form
- Reddit's gambling ad policy:
  https://business.reddithelp.com/s/article/gambling-and-gaming-related-services-policy
