// Each sportsbook's own bonus bet expiry and minimum odds, for its guide
// (/convert/<book>). Every line is from that book's OWN terms, read on
// CHECKED, never from a review site: those disagreed with each other and with
// the books on most of these. Terms are per promo and per state, so the page
// says which terms these are and links them.
//
// "odds" keeps two rules apart, because review sites mix them up: a minimum on
// the bet you place WITH the bonus bet, and one on the cash bet that EARNS it.
//
// "note" is anything else in those terms a reader should know before
// converting. Only DraftKings' named betting both sides (2026-12-23); FanDuel's
// and bet365's full promo terms were not read, so say nothing about them.
//
// A source without a url is named, not linked (2026-12-24): the footer says we
// link only to sportsbooks and exchanges, and these two copies of a book's terms
// sit on neither. Where to find them is in the comment beside each.
//
// How each was read (2026-12-23): in full, except bet365, whose site refuses
// automated reads; its lines are the wording a search engine indexed from its
// offer page, so check that one by hand first.
// Re-read these when CHECKED is a few months old, and move CHECKED with them.
export const CHECKED = "December 23, 2026";

export const BOOK_TERMS = {
  draftkings: {
    lasts: "7 days",
    expiry: "DraftKings bonus bets are good for 7 days (168 hours) from when they are credited, and one you do not use in time is gone.",
    odds: "Its new-customer terms set no minimum odds on the bonus bet itself. Other DraftKings promos can set their own.",
    note: "DraftKings' terms let it withhold bonus rewards from an account it thinks is abusing a promo, and one example they give is \"betting both sides of a game or matchup to complete play-through or promotion requirements\". Read the terms of your own promo before you hedge a bet there.",
    // foxsports.com/draftkings-osb-terms
    sources: [{ label: "DraftKings new-customer offer terms, June 2026, as published by FOX Sports" }],
  },
  fanduel: {
    lasts: "7 days",
    expiry: "FanDuel bonus bets expire in 7 days unless the promo says otherwise.",
    odds: "FanDuel's guide names no general minimum. It does say each bonus bet is either all-purpose or tied to a sport, game, or bet type, so check which kind you have before you pick a line.",
    sources: [{ label: "FanDuel Sportsbook guide to promos", url: "https://www.fanduel.com/sports-betting-guide/navigating-fanduel-sportsbook" }],
  },
  betmgm: {
    lasts: "7 days",
    expiry: "BetMGM bonus bets must be used within 7 days of being credited, or they are forfeited. The exact time is under My Account, then Promotions.",
    odds: "Its First Bet Offer terms set no minimum odds on the bonus bets. Each one goes on a single straight bet or parlay and cannot be split.",
    sources: [{ label: "BetMGM First Bet Offer terms, Arizona", url: "https://www.az.betmgm.com/en/engage/lan/sports/first-bet-offer" }],
  },
  williamhill_us: {
    lasts: "7 days, or 14 or 30 on some offers",
    expiry: "Caesars bonus bets last 7 days unless the offer says otherwise, and several do: its current welcome offer in Kentucky, Maine, and North Carolina gives 14 days, and its refer-a-friend bonus bets give 30.",
    odds: "Caesars says a bonus bet may carry minimum odds, set by each promo. The expiry and any odds rule are in the bonus's details under My Account.",
    // massgaming.com/wp-content/uploads/Caesars-House-Rules-11.5.26.pdf
    sources: [{ label: "Caesars Sportsbook house rules, Massachusetts, November 2026, as published by the Massachusetts Gaming Commission" },
      { label: "Caesars welcome offer terms, North Carolina", url: "https://caesars.com/sportsbook-and-casino/nc/promo-details/" },
      { label: "Caesars refer-a-friend offer", url: "https://www.caesars.com/sportsbook-and-casino/referral" }],
  },
  bet365: {
    lasts: "7 days",
    expiry: "bet365 bonus bets expire 7 days after they are added. If more are added before then, the whole balance expires 7 days after the last addition.",
    odds: "The minimum in its new-customer offer is on the bets that earn the bonus: at least one selection at -500 or longer. Teasers and if bets cannot use bonus bets.",
    sources: [{ label: "bet365 new-customer offer terms", url: "https://www.bet365.com/promos/en-us/home/open-account-global-offer" }],
  },
  fanatics: {
    lasts: "7 days",
    expiry: "At Fanatics you turn FanCash into bonus bets yourself, and a bonus bet expires 7 days after you redeem it. So redeem FanCash when you are ready to bet, not before.",
    odds: "The FanCash terms set no minimum odds on the bonus bet. Single promos can set their own.",
    sources: [{ label: "Fanatics FanCash program terms, Pennsylvania, September 2026", url: "https://sportsbook.fanatics.com/legal/pa/fancash-program-terms" }],
  },
  hardrockbet: {
    lasts: "7 days",
    expiry: "Hard Rock Bet bonus bets expire 7 days after they are issued. Its no-sweat tokens are much shorter: each one expires at 11:59 PM the day you get it.",
    odds: "The minimum in its welcome offer is on the cash bet that earns the bonus: -500 or longer. Its terms set none on the bonus bet itself.",
    sources: [{ label: "Hard Rock Bet welcome offer terms, December 2026", url: "https://www.hardrock.bet/promo-code/" }],
  },
  betrivers: {
    lasts: "30 days",
    expiry: "BetRivers bonus bets generally last 30 days from when they are issued, far longer than the usual week. The exact date shows on the bet slip.",
    odds: "BetRivers does set a minimum on the bonus bet: odds longer than -200. Any line at +200 to +500 clears it.",
    sources: [{ label: "BetRivers terms of service, Michigan, section 10.5", url: "https://mi.betrivers.com/?page=eula&tos=RESPONSIBLEGAMBLING" }],
  },
  ballybet: {
    lasts: "7 days",
    expiry: "Bally Bet bonus bets expire 7 days after they are issued.",
    odds: "The minimum in its welcome offer is on the cash bet that earns the bonus: -250 or longer. Its terms set none on the bonus bet itself.",
    sources: [{ label: "Bally Bet welcome offer terms, Indiana, 2026", url: "https://www.ballybet.com/in" }],
  },
};
