# Reddit plan (2026-12-23)

The owner posts. I can't open Reddit, so every rule below comes from other
sites or an old archive: read the live sidebar before the first comment.

**The idea:** one daily thread is full of people asking what a promo is
worth. Answer them with the numbers. The profile does the selling.

## Where

| Community | Size | Do |
|---|---|---|
| r/sportsbook | 616K | Home base. Its daily promo thread, then one post |
| r/EVbetting | 11K | Talks about promos. Ask the mods, then post there |
| r/gambling | 324K | Reportedly allows your own links if about nine in ten of your comments aren't promotion |
| r/arbitragebetting | 39K | Answer only. It bans every outside tool and link, so never mention us |
| r/sportsbetting | 581K | Answer only. It bans people's own channels and blogs |

The thread is "Sportsbook and Apps Promos & Bonuses Daily Discussion", new
each day in r/sportsbook. Posts outside the daily threads get removed
quickly, so everything goes in that one.

## Set up (10 minutes)

**The account is `NicoSlaps`** (created 2026-12-23).

1. One account for posting, with a normal username, not MarketSlap: a brand
   name on every comment reads as an ad. It can't be changed later.
   Also register MarketSlap so nobody else takes it, then never comment or
   vote with it.
2. Put the bio below in the profile and add the calculator as the link.
3. Open r/sportsbook and r/EVbetting, read the rules, and send me a
   screenshot of each.

```
I run MarketSlap. I do the math on sportsbook promos.
```

```
https://marketslap.com/bonus-bet-calculator
```

## Until 20 comments (about Jan 2 at two a day)

- 15 minutes a day: open the day's promo thread, sort by new, answer two
  questions. No links, no mention of MarketSlap.
- Write it yourself. Pasted AI text gets called out there.
- After each comment, open it in a private window. If it isn't there, it
  was removed: usually because the account is too new. Comment in your
  team's subreddit for a few days, then come back.

What to say, in your own words. Example odds: +200 on the promo side, -220
on the other side at another book.

| They ask | The answer |
|---|---|
| "What do I use a $100 bonus bet on?" | A longshot, not a favorite, because you don't get the stake back. At +200, put $137.50 on the other side and you profit $62.50 whichever side wins. On a -200 favorite (+180 on the other side) you'd keep about $32 |
| "Is a no-sweat bet as good?" | No. $100 of it is worth about $38 at the same odds, because you only get the bonus bet if you lose |
| "Is this 50% boost worth it?" | On a $50 bet at +200, yes: about $12.50 of profit, with $137.50 on the other side |
| "Can I do this at DraftKings?" | Its terms let it hold back a bonus for betting both sides, so read them first |

The no-sweat figure counts the refunded $100 bonus bet as worth $65.

## Then one comment with the calculator

Same promo thread. Every number is in the comment, so nobody has to click.
Reword it first.

```
What a $100 bonus bet is actually worth at different odds:

You don't get the stake back on a bonus bet, so using it on a favorite wastes most of it. If you bet the other side at another book, this is what you keep whichever side wins (example odds):

+100, other side -110: bet $52 on the other side, profit $48
+200, other side -220: bet $138, profit $62
+300, other side -350: bet $233, profit $67
+500, other side -650: bet $433, profit $67

Past +300 you're putting up a lot more money for the same profit, so I stay around +200 to +300. Check the expiry and the minimum odds first, and read what your book says about betting both sides.

I made a free calculator for this, no account needed: https://marketslap.com/bonus-bet-calculator

Disclosure: I own the site, and there's a paid product on it.
```

If the live rules no longer allow a link at the end, replace the link line
with "I made a free calculator for this, it's in my profile."

## Then every Thursday

A comment with that week's bonus bet value at each book, from the drafts
email. I write the numbers, the owner posts. No link: the profile has it.
I found nobody doing this every week.

## Message to the r/EVbetting mods

```
Hi, I built a free bonus bet calculator, no account needed. I own the site and it also has a paid product. Would one post about it be OK here, and is there a format you'd want? If not, no problem.
```

No reply means no.

## What gets the account banned

- Any `?ref=` link: r/sportsbook, r/sportsbetting, and r/arbitragebetting
  all ban referral links.
- Asking friends, creators, or the recruiter to post or upvote.
- A second account after a ban.
- Talking about MarketSlap as if you were a customer.
- Pasting the same comment in several places.

## What to expect

- Tens of people trying the calculator in the first month, and few Pro
  sales. The most successful tool like ours reportedly got its first
  customers from Reddit posts and $6 plans, so it is worth the 15 minutes.
- **Stop** if two comments are removed after the first week, or a mod says
  no. **Keep going** if people reply, ask questions, or upvote.
- The site counts no visitors, so today we can't see what Reddit brings.
  The block for the site session is below.

```
MARKETING -> SITE: count visitors (2026-12-23)

Nothing on the site counts visitors, so we can't see what Reddit, X ads, or creators bring.

1. Please turn on Vercel Web Analytics (no third-party cookies, $0.03 per 1,000 events on Pro). I need visits and where they came from for /, /bonus-bet-calculator, /promos, /convert/*, /pricing, and /signup.
2. Send one event when someone signs up and one when someone first pays, with no personal details in either.
3. Privacy page, section 1, add this line right after "Technical information":

Visitor counts: we count page visits and which site you came from with Vercel Web Analytics. It uses no third-party cookies, and visitor sessions are discarded after 24 hours.
```

## Sources (read 2026-12-23)

- Rules, sizes (counted 2026-08-17), and the promo thread:
  https://sportsbooks.ag/reddit/r-sportsbook-rules-explained/ ,
  https://sportsbooks.ag/reddit/best-sports-betting-subreddits/ ,
  https://sportsbooks.ag/reddit/reddit-sportsbook-promo-threads/ ,
  https://sportsbooks.ag/reddit/arbitrage-betting-subreddit/ . The site
  earns money from sportsbooks.
- r/sportsbook's own rule text, "You are allowed to plug your
  twitter/website/donation link at the end of that content", is from an
  archive copy dated January 2025.
- First customers from Reddit (reported):
  https://www.starterstory.com/businesses/oddsjam/growth-channels
- The numbers match the site's own formula (`lib/promoMath.js`).
