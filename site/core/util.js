/* Shared view helpers: formatting, error text, confetti, giveaway state. */
(() => {
  'use strict';
  const { C, ethers, lwIface } = window.LW;
  const $ = (s, el = document) => el.querySelector(s);
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const short = (a) => a.slice(0, 6) + '…' + a.slice(-4);
  const tokenOf = (addr) => C.tokens.find((t) => t.address.toLowerCase() === String(addr).toLowerCase()) || { symbol: 'tokens', address: addr, decimals: 18 };
  const num = (amount, token) => Number(ethers.formatUnits(amount, tokenOf(token).decimals));
  const fmtN = (n) => (n >= 100 ? n.toLocaleString('en', { maximumFractionDigits: 2 }) : n.toLocaleString('en', { maximumSignificantDigits: 4 }));
  const fmt = (amount, token) => `${fmtN(num(amount, token))} ${tokenOf(token).symbol}`;
  const addrUrl = (a) => `${C.explorer}/address/${a}`;
  const txUrl = (h) => `${C.explorer}/tx/${h}`;
  const pageUrl = (hash) => `${location.origin}${location.pathname}${hash}`;
  function until(ts) {
    let s = Math.max(0, Number(ts) - Math.floor(Date.now() / 1000));
    const d = Math.floor(s / 86400); s -= d * 86400;
    const h = Math.floor(s / 3600); s -= h * 3600;
    const m = Math.floor(s / 60); s -= m * 60;
    if (d) return `${d}d ${h}h`;
    if (h) return `${h}h ${m}m`;
    return `${m}m ${String(s).padStart(2, '0')}s`;
  }
  const ERR_TEXT = {
    NotHost: 'Only the host of this giveaway can do that.',
    NotOwner: 'Only the Luckwire owner can do that.',
    BadParams: 'Check the prize, winners and end time and try again.',
    WrongStatus: 'This giveaway has moved on. Refresh to see where it is now.',
    TooEarly: 'Too early. Wait a few seconds for the next block and try again.',
    EntriesClosed: 'Entries for this giveaway are closed.',
    Full: 'This giveaway has reached 65,535 entries.',
    AlreadyEntered: 'This wallet is already entered.',
    TransferFailed: 'The token transfer failed. Check your balance and approval.',
    LowGas: 'The draw needs more gas. Raise the gas limit to at least 14.5M and try again.',
  };
  function errText(e) {
    const data = e?.data || e?.info?.error?.data || e?.error?.data;
    if (data && typeof data === 'string') { try { const p = lwIface.parseError(data); if (p && ERR_TEXT[p.name]) return ERR_TEXT[p.name]; } catch { /* not ours */ } }
    const m = e?.shortMessage || e?.reason || e?.message || String(e);
    for (const k of Object.keys(ERR_TEXT)) if (m.includes(k)) return ERR_TEXT[k];
    if (/user (rejected|denied)|ACTION_REJECTED/i.test(m)) return 'You cancelled the request in your wallet.';
    const inner = e?.info?.error?.message || e?.error?.message || '';
    if (/insufficient funds|OutOfFunds/i.test(m + ' ' + inner) || /missing revert data/i.test(m)) return 'Not enough OKB in this wallet for the prize plus gas.';
    if (/timeout|Failed to fetch|NetworkError|HTTP 5\d\d/i.test(m)) return 'X Layer is not answering right now. Try again in a moment.';
    return m.length > 160 ? m.slice(0, 160) + '…' : m;
  }
  function confetti() {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const box = document.createElement('div'); box.className = 'confetti';
    const cols = ['#FF6A1F', '#1A1038', '#FF6A1F', '#FFFFFF', '#FF8A4F'];
    box.innerHTML = Array.from({ length: 70 }, (_, i) =>
      `<i style="left:${(i * 37) % 100}%;background:${cols[i % 5]};--dx:${((i * 53) % 200) - 100}px;--r:${(i * 97) % 720}deg;animation-delay:${(i % 10) * 40}ms"></i>`).join('');
    document.body.appendChild(box); setTimeout(() => box.remove(), 2600);
  }
  function stateOf(x) {
    const s = Number(x.g.status);
    if (s === 0 && Number(x.g.closesAt) * 1000 > Date.now()) return ['open', `${x.entries} ${x.entries === 1 ? 'entry' : 'entries'}, closes in ${until(x.g.closesAt)}`];
    if (s === 0) return ['ready', `${x.entries} entries, waiting for the draw`];
    if (s === 1) return ['ready', `${x.entries} entries, drawing ${x.drawn} of ${Number(x.g.winnersWanted)}`];
    if (s === 2) return ['done', `${x.entries} entries, ${Number(x.g.winnersWanted)} paid`];
    return ['', 'Cancelled, prize returned'];
  }
  /** Totals across giveaways. fee per pick = amount * bps / (10000 - bps) (the contract takes bps of the share). */
  function totals(list) {
    const paid = {}, fees = {}; let entries = 0, draws = 0, verified = 0;
    for (const x of list) {
      entries += x.entries;
      const sym = tokenOf(x.g.token).symbol;
      for (const p of x.picks) {
        draws++; if (p.circuitVerified) verified++;
        const amt = num(p.amount, x.g.token);
        paid[sym] = (paid[sym] || 0) + amt;
        if (x.g.fee) fees[sym] = (fees[sym] || 0) + (amt * Number(x.g.fee)) / (10000 - Number(x.g.fee));
      }
    }
    return { paid, fees, entries, draws, verified };
  }
  function renderHosts(el, list, limit) {
    const by = new Map();
    for (const x of list) {
      if (Number(x.g.status) === 3) continue;
      const h = by.get(x.g.host) || { host: x.g.host, n: 0, paid: {} };
      h.n++; const sym = tokenOf(x.g.token).symbol; h.paid[sym] = (h.paid[sym] || 0) + num(x.g.prize, x.g.token);
      by.set(x.g.host, h);
    }
    const rows = [...by.values()].sort((a, b) => b.n - a.n || Object.values(b.paid)[0] - Object.values(a.paid)[0]).slice(0, limit);
    el.innerHTML = rows.length ? rows.map((h) => `<li><a class="mono" href="${addrUrl(h.host)}" rel="noopener">${short(h.host)}</a><span><b>${h.n}</b> ${h.n === 1 ? 'giveaway' : 'giveaways'}, ${Object.entries(h.paid).map(([k, v]) => `${fmtN(v)} ${k}`).join(' + ')}</span></li>`).join('')
      : `<li>No hosts yet. Be the first.</li>`;
  }
  const joinAmounts = (o) => (Object.keys(o).length ? Object.entries(o).map(([k, v]) => `${fmtN(v)} ${k}`).join(' + ') : '0');
  window.LWU = { $, esc, short, tokenOf, num, fmtN, fmt, addrUrl, txUrl, pageUrl, until, errText, confetti, stateOf, totals, renderHosts, joinAmounts };
})();
