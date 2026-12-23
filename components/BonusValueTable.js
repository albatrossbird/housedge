// The scanner's bonusValue on a page: the whole table (/bonus-bet-value), and
// one sportsbook's own figures (/convert/<book>). Both come from bonusTable()
// in lib/promoPublic.js, which leaves out anything under the minimum number of
// games, so a gap reads as a gap and never as zero.
import { T, card } from "./AccountShell.js";
import { p } from "./LegalPage.js";
import { etTime } from "../lib/promoPublic.js";

const usd = n => `$${n}`;
const gamesText = n => `${n} game${n === 1 ? "" : "s"}`;
const th = { padding: "10px 12px", fontSize: 13, fontWeight: 700, color: T.muted, textAlign: "left", whiteSpace: "nowrap", borderBottom: `1px solid ${T.border}` };
const td = last => ({ padding: "10px 12px", fontSize: 15, borderBottom: last ? 0 : `1px solid ${T.border}`, whiteSpace: "nowrap", verticalAlign: "top" });
// The book's name stays put while the sports scroll sideways on a phone.
const pinned = { position: "sticky", left: 0, background: T.surface };

function Cell({ c, bold }) {
  if (!c) return <span style={{ color: T.muted }} aria-label="too few games">–</span>;
  return <><span className="num" style={{ fontWeight: bold ? 800 : 650 }}>{usd(c.cash)}</span><br /><span style={{ fontSize: 12.5, color: T.muted }}>{gamesText(c.games)}</span></>;
}

export function BonusValueTable({ table }) {
  return (
    <div style={{ ...card, padding: 0, overflowX: "auto", margin: "0 0 8px" }}>
      <table style={{ borderCollapse: "collapse", width: "100%" }}>
        <caption style={{ position: "absolute", width: 1, height: 1, overflow: "hidden", clip: "rect(0 0 0 0)" }}>Typical profit from a ${table.amount} bonus bet by sportsbook and sport</caption>
        <thead><tr>
          <th scope="col" style={{ ...th, ...pinned }}>Sportsbook</th><th scope="col" style={th}>All sports</th>
          {table.sports.map(s => <th scope="col" key={s.key} style={th}>{s.name}</th>)}
        </tr></thead>
        <tbody>{table.rows.map((r, i) => {
          const last = i === table.rows.length - 1;
          return (
            <tr key={r.slug}>
              <th scope="row" style={{ ...td(last), ...pinned, textAlign: "left", fontWeight: 700 }}><a href={`/convert/${r.slug}`} style={{ color: "var(--accent)" }}>{r.name}</a></th>
              <td style={td(last)}><Cell c={r.overall} bold /></td>
              {table.sports.map(s => <td key={s.key} style={td(last)}><Cell c={r.bySport[s.key]} /></td>)}
            </tr>
          );
        })}</tbody>
      </table>
    </div>
  );
}

// One sportsbook's rows, with the one thing worth saying about them: which
// sport pays most there now, when one does.
export function BookBonusValue({ table, venue, name }) {
  if (!table) return null;
  const row = table.rows.find(r => r.venue === venue), link = { color: "var(--accent)" };
  if (!row) return <p style={{ ...p, color: T.muted }}>{name} has too few games on the board right now for a typical figure. See <a href="/bonus-bet-value" style={link}>what a ${table.amount} bonus bet is worth at the others</a>.</p>;
  const sports = table.sports.filter(s => row.bySport[s.key]).map(s => ({ ...s, ...row.bySport[s.key] })).sort((a, b) => b.cash - a.cash);
  const top = sports.length > 1 && sports[0].cash > sports[1].cash ? sports[0] : null;
  const lines = [...sports, ...(row.overall ? [{ key: "all", name: "All sports", ...row.overall, bold: true }] : [])];
  return (
    <>
      <p style={p}>
        The typical profit from a ${table.amount} {name} bonus bet on game lines at +200 to +500 over the next five days, converted
        correctly{top ? <>. Right now it is highest on <b>{top.name}</b>, at {usd(top.cash)}</> : null}.
      </p>
      <div style={{ ...card, padding: "4px 16px", margin: "0 0 8px" }}>
        {lines.map((l, i) => (
          <div key={l.key} style={{ display: "flex", justifyContent: "space-between", gap: 12, padding: "9px 0", fontSize: 15, borderBottom: i === lines.length - 1 ? 0 : `1px solid ${T.border}`, fontWeight: l.bold ? 700 : 400 }}>
            <span>{l.name}</span>
            <span><b className="num">{usd(l.cash)}</b> <span style={{ fontSize: 13, color: T.muted, fontWeight: 400 }}>{gamesText(l.games)}</span></span>
          </div>
        ))}
      </div>
      <p style={{ ...p, fontSize: 13, color: T.muted }}>From the scan at {etTime(table.builtAt)}. <a href="/bonus-bet-value" style={link}>Compare every sportsbook</a>.</p>
    </>
  );
}
