// The facts the Terms and Privacy pages are written around. Fill in the
// blanks here, not in the pages: one place, so the two cannot disagree.
//
// state: where MarketSlap LLC was formed (Virginia), for governing law. If null
// the pages say so visibly rather than inventing one.
export const LEGAL = {
  entity: "MarketSlap LLC",
  site: "marketslap.com",
  email: "support@marketslap.com",
  state: "the Commonwealth of Virginia",
  effective: "November 30, 2026",
};
// Who to point a reader to, on the responsible-gambling page and in every
// footer. The national helpline changed in 2026: a New Jersey court ended
// NCPG's use of 1-800-GAMBLER, and NCPG's own page now gives 1-800-MY-RESET
// (call or text, 24/7, free). Links are as NCPG's pages give them; its site
// refuses automated checks, so test them by hand after a change.
export const HELP = {
  name: "National Problem Gambling Helpline",
  phone: "1-800-MY-RESET",
  digits: "1-800-697-3738",
  tel: "tel:+18006973738",
  sms: "sms:+18006973738",
  chat: "https://www.ncpgambling.org/chat/",
  byState: "https://www.ncpgambling.org/help-treatment/help-by-state/",
  peer: "https://www.ncpgambling.org/help-treatment/peer-support-resources/",
  minAge: 21,
};
export const stateName = () => LEGAL.state || "[STATE OF FORMATION — to be filled in]";
