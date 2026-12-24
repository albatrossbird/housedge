# X ad: settings to rebuild the campaign

The owner chose these on 2026-12-22, in the first ads account. That account had
the wrong country, so the campaign has to be built again in the new one
(@MarketSlap [New], United States, New York time, USD, card added 2026-12-23).

**Status, 2026-12-24: cleared to run.** X answered on Dec 23 (POLICY-33381)
that the @MarketSlap handle "is already eligible to advertise" Gambling
Content - Aggregators & Affiliates in the United States. The approval follows
the handle, so it covers the new ads account.

## Campaign

| Field | Setting |
|---|---|
| Objective | Website traffic |
| Budget | Daily $12.50, total $25. X asks for both, and a $25 daily budget can spend it all on day one. |
| Start and end | Start 9 AM ET, end 9 AM ET two days later. Set the end yourself: the first build said "Run indefinitely". |
| Bid | Auto bid, goal "Link clicks", pay by "Link clicks (CPC)" (X offered both on 2026-12-24) |
| Pacing | Standard |
| Google tag boxes | Blank |

## Audience

| Field | Setting |
|---|---|
| Location | The 24 states below. Remove "United States" if it's there. |
| Age | 21+, or the range that starts closest above 21. Never one that starts at 18. |
| Gender | Any |
| Interests, custom audiences, retargeting, app | Blank |
| Optimized targeting | Off. It adds people beyond the keywords. |

States:

```
Arizona, Colorado, Connecticut, Illinois, Indiana, Iowa, Kansas, Kentucky, Louisiana, Maryland, Massachusetts, Michigan, Missouri, Nevada, New Jersey, New York, North Carolina, Ohio, Pennsylvania, Tennessee, Vermont, Virginia, West Virginia, Wyoming
```

Keywords (not "betting" alone, it's too broad):

```
bonus bet, sportsbook promo, sports betting, DraftKings, FanDuel, BetMGM, sportsbook, free bet, parlay, prop bets, bet365, Caesars Sportsbook, Fanatics Sportsbook, arbitrage betting, positive EV
```

Follower look-alikes:

```
@DKSportsbook, @FDSportsbook, @BetMGM, @ActionNetworkHQ
```

The first build (2026-12-24) had @DKSports and @FanaticsSports in place of the
first two. No search result says who runs those accounts. If X doesn't list the
right handle, leave it out.

Optimized targeting doesn't show on the review page, so check it on this step.

Aim for an audience of about 200K to a few million. Past 5 million, remove the
look-alikes and keep the keywords.

## Placements

Home timeline, search, replies, and profiles. Media viewer off (it's for video).
X Audience Platform off if it's offered: it shows ads in other apps, where age
limits don't always work.

## Ad

Use the existing post, not a new one: "+ Use existing post", then "Use as-is".
"Clone & edit" makes a copy, so likes and replies wouldn't show on the profile.

| Order | Name | Post starts with | Live |
|---|---|---|---|
| 1 | Win or lose | "Got a sportsbook bonus bet? Turn it into profit, win or lose." | Dec 22 |
| 2 | Hedge it | "Most people just bet their bonus bet and hope." | Dec 23 |
| 3 | Any promo | "Bonus bet, no-sweat, or profit boost?" | Dec 24, 9 AM |

Destination for all three:

```
https://marketslap.com/bonus-bet-calculator
```

## Before Publish

Check the review page for the 24 states, the age range, $25 total, and the end
date. Use the same settings for all three ads, one at a time in the order above.
After 2 days each, the lowest cost per link click wins. If X is still
reviewing an ad when it is due to start, move the end date back so it gets
its full 2 days.

## Log

- **Ad 1, "Win or lose": published 2026-12-24, about 1:14 AM ET**, by the
  owner. Campaign "Bonus bet calculator - Dec 2026" suggested. Set to end Sat
  Dec 26, 9 AM ET if the owner made the three review-page changes (end date,
  $12.50 a day, right handles); not confirmed. X reviews it before it runs.
- **Next:** on Sat Dec 26, ask the owner for the two screenshots below, then
  decide on ad 2, "Hedge it".

## Reading the result

- **X** shows the ad's own link clicks and cost per click. That picks the
  winner.
- **Vercel, Analytics tab** shows visits from `t.co` and the "Signed up" and
  "First payment" events. Ads and posts are counted together there, but the
  posts got 0 to 4 views each from Dec 22 to 23, so nearly all of it is the
  ad. The $10 a month add-on isn't needed.

An ad that opens `/promos` or a `/convert` guide needs the site session's check
first (see `brief.md`).
