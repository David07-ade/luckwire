/* What a giveaway's X card says. Shared by /api/og (the picture) and /api/share (the link page). */
const { shape, readGiveaway } = require('./_lib');

const SITE = 'https://luckwire.vercel.app';
const shortAddr = (a) => a.slice(0, 6) + '…' + a.slice(-4);
const trimNum = (s) => (s.includes('.') ? s.replace(/0+$/, '').replace(/\.$/, '') : s);
function until(iso) {
  const s = Math.max(0, Math.round((Date.parse(iso) - Date.now()) / 1000));
  if (s >= 86400) return `${Math.round(s / 86400)} ${Math.round(s / 86400) === 1 ? 'day' : 'days'}`;
  if (s >= 3600) return `${Math.round(s / 3600)}h`;
  return `${Math.max(1, Math.round(s / 60))} min`;
}

/** Card facts for giveaway `id`, or null when it doesn't exist / the chain can't be read. */
async function cardFor(id) {
  let x;
  try { const r = await readGiveaway(id); x = shape(id, r.g, r.entries, r.drawn, r.picks); } catch { return null; }
  const prize = `${trimNum(x.prize.formatted)} ${x.prize.symbol || 'tokens'}`;
  const entries = `${x.entries.toLocaleString('en-US')} ${x.entries === 1 ? 'entry' : 'entries'}`;
  const winners = x.picks.map((p) => ({ who: shortAddr(p.winner), amount: `${trimNum(p.formatted)} ${x.prize.symbol || ''}`.trim() }));
  let badge, line, desc;
  if (x.status === 'open') { badge = 'Entries open'; line = `Closes in ${until(x.closesAt)}`; desc = `${entries} so far. The prize is locked onchain and a TapeOut circuit picks the winner. Enter with your wallet.`; }
  else if (x.status === 'done') {
    badge = x.winnersWanted === 1 ? 'Winner picked' : 'Winners picked';
    line = x.winnersWanted === 1 ? `Won by ${winners[0].who}` : `${winners.length} winners paid`;
    desc = `${x.winnersWanted === 1 ? `${winners[0].who} won and was paid` : `${winners.length} winners were paid`} in the same transaction as the draw. Anyone can re-run the circuit and get the same result.`;
  }
  else if (x.status === 'cancelled') { badge = 'Cancelled'; line = 'Prize returned to the host'; desc = 'Nobody entered, so the host took the prize back.'; }
  else { badge = 'Drawing soon'; line = 'Anyone can press draw'; desc = `Entries are closed with ${entries}. The winner comes from a block nobody knew in advance.`; }
  return { id, title: x.title || `Giveaway #${id}`, prize, entries, badge, line, desc, winners, status: x.status, drawn: x.drawn, seed: x.entriesHash, url: `${SITE}/g/${id}` };
}

module.exports = { cardFor, SITE };
