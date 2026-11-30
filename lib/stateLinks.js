// Sportsbook links for the viewer's state, from the scanner's rules
// (SCANNER -> MARKETSLAP, checked 2026-11-29).
//
// The board sends every link WITHOUT a state: a link carrying one sends a
// bettor in Virginia to a New Jersey page they cannot bet from. Three books
// put the state in the url and open their app only on that shape, so when
// the viewer has chosen a state, their links are rewritten here. With no
// state chosen, every link is used exactly as sent.
//
// Each rule touches only its own book's links (keyed on the row's venue AND
// the url's shape), and a link that does not match is left alone, so a
// format the scanner changes later degrades to "as sent", never to a broken
// url. FanDuel, DraftKings and the rest take no state: FanDuel's state host
// opened the web page on a phone where the plain host opened the app.
//
// The state is chosen in the browser and kept there (localStorage). It is
// never sent to us. Which states each book is licensed in is NOT checked;
// a book with no licence in the chosen state shows its own page saying so.

export const STATES = {
  az: "Arizona", co: "Colorado", ct: "Connecticut", dc: "Washington, DC", ia: "Iowa", il: "Illinois", in: "Indiana",
  ks: "Kansas", ky: "Kentucky", la: "Louisiana", ma: "Massachusetts", md: "Maryland", mi: "Michigan", mo: "Missouri",
  nc: "North Carolina", nj: "New Jersey", nv: "Nevada", ny: "New York", oh: "Ohio", pa: "Pennsylvania", tn: "Tennessee",
  va: "Virginia", vt: "Vermont", wv: "West Virginia", wy: "Wyoming",
};

export const STATE_RULES = {
  // BetMGM's app opens only /<lang>/sportsapp/* links. Add sportsapp/ once,
  // never twice: the lookahead skips a link that already has it.
  betmgm: { match: /^https:\/\/(?:www\.|sports\.)?(?:[a-z]{2}\.)?betmgm\.com\/([a-z]{2})\/(?!sportsapp\/)/, rewrite: "https://www.<st>.betmgm.com/$1/sportsapp/" },
  // Caesars' app opens only /us/<st>/bet/* links (the game, not the slip).
  williamhill_us: { match: /^https:\/\/sportsbook\.caesars\.com\/(?!us\/|ca\/)/, rewrite: "https://sportsbook.caesars.com/us/<st>/bet/" },
  // bet365: the state is the host. Slip fill tested by hand on the VA host.
  bet365: { match: /^https:\/\/www\.(?:[a-z]{2}\.)?bet365\.com\//, rewrite: "https://www.<st>.bet365.com/" },
};

export const validState = st => (typeof st === "string" && Object.hasOwn(STATES, st.toLowerCase()) ? st.toLowerCase() : null);

// The link to open for this venue and state. No state, an unknown state, a
// book with no rule, or a link of another shape: the link as sent.
export function stateLink(venue, link, st) {
  const s = validState(st);
  const rule = s && STATE_RULES[venue];
  if (!link || !rule || !rule.match.test(link)) return link ?? null;
  return link.replace(rule.match, rule.rewrite.replace("<st>", s));
}
