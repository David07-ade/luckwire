/* Notifications, all through one module:
   - toast(msg, kind): the transient message at the bottom
   - push({ title, body, href, kind, important }): adds to the inbox (bell),
     shows a toast, and fires a browser notification when allowed + important
   - rules: live events for giveaways you host or entered, wins, payouts
     owed, and system alerts when X Layer stops answering. */
(() => {
  'use strict';
  const KEY = 'lw-inbox-v1', WATCH = 'lw-watch-v1', MAX = 60;
  let inbox = [], watch = {};
  try { inbox = JSON.parse(localStorage.getItem(KEY) || '[]'); watch = JSON.parse(localStorage.getItem(WATCH) || '{}'); } catch { /* fresh */ }
  let account = null;
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(inbox.slice(0, MAX))); localStorage.setItem(WATCH, JSON.stringify(watch)); } catch { /* full */ } };
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const enabled = () => !window.LWFlags || window.LWFlags.on('notifications');

  // ---- toast ----
  let toastTimer;
  function toast(msg, kind = 'info') {
    const t = document.getElementById('toast'); if (!t) return;
    const bad = kind === true || kind === 'bad';
    t.textContent = msg; t.className = 'show' + (bad ? ' bad' : '');
    clearTimeout(toastTimer); toastTimer = setTimeout(() => (t.className = ''), bad ? 7000 : 4000);
  }

  // ---- inbox ----
  function push({ title, body = '', href = '', kind = 'info', important = false, key }) {
    if (!enabled()) return;
    if (key && inbox.some((n) => n.key === key)) return; // dedupe (same event seen twice)
    const n = { id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6), t: Date.now(), title, body, href, kind, key, read: false };
    inbox.unshift(n); inbox = inbox.slice(0, MAX); save(); paint();
    toast(body ? `${title}: ${body}` : title, kind === 'bad' ? 'bad' : 'info');
    if (important && 'Notification' in window && Notification.permission === 'granted' && document.hidden) {
      try { const bn = new Notification(title, { body, icon: 'icons/icon-192.png', tag: key || n.id }); bn.onclick = () => { focus(); if (href) location.hash = href; }; } catch { /* some mobile browsers need the SW */ }
    }
  }
  const unread = () => inbox.filter((n) => !n.read).length;
  function markAll() { inbox.forEach((n) => (n.read = true)); save(); paint(); }

  // ---- bell UI ----
  let bell, panel;
  function mount() {
    const tools = document.querySelector('.tools'); if (!tools || bell) return;
    bell = document.createElement('button');
    bell.className = 'bell'; bell.type = 'button'; bell.id = 'bell';
    bell.setAttribute('aria-haspopup', 'true'); bell.setAttribute('aria-expanded', 'false');
    tools.insertBefore(bell, tools.firstChild);
    panel = document.createElement('div'); panel.className = 'inbox'; panel.hidden = true; panel.setAttribute('role', 'dialog'); panel.setAttribute('aria-label', 'Notifications');
    document.body.appendChild(panel);
    bell.addEventListener('click', (e) => { e.stopPropagation(); panel.hidden = !panel.hidden; bell.setAttribute('aria-expanded', String(!panel.hidden)); if (!panel.hidden) { place(); paint(); } });
    document.addEventListener('click', (e) => { if (!panel.hidden && !panel.contains(e.target)) { panel.hidden = true; bell.setAttribute('aria-expanded', 'false'); } });
    addEventListener('resize', () => !panel.hidden && place());
    paint();
  }
  // Keep the panel fully on screen: a sheet under the header on phones, anchored to the bell on wider screens
  function place() {
    const r = bell.getBoundingClientRect(), gap = 8;
    panel.style.top = Math.round(r.bottom + 10) + 'px';
    if (innerWidth < 640) { panel.style.left = gap + 'px'; panel.style.right = gap + 'px'; panel.style.width = 'auto'; return; }
    const w = Math.min(368, innerWidth - 2 * gap);
    const left = Math.min(Math.max(gap, r.right - w), innerWidth - w - gap);
    panel.style.width = w + 'px'; panel.style.left = Math.round(left) + 'px'; panel.style.right = 'auto';
  }
  const ago = (t) => { const s = Math.round((Date.now() - t) / 1000); return s < 60 ? 'just now' : s < 3600 ? `${Math.floor(s / 60)}m ago` : s < 86400 ? `${Math.floor(s / 3600)}h ago` : `${Math.floor(s / 86400)}d ago`; };
  function paint() {
    if (!bell) return;
    const u = unread();
    bell.innerHTML = `<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 13.5V9a5 5 0 0 1 10 0v4.5l1.5 2h-13zM8.3 17.5a1.9 1.9 0 0 0 3.4 0"/></svg>${u ? `<b>${u > 9 ? '9+' : u}</b>` : ''}`;
    bell.setAttribute('aria-label', u ? `Notifications, ${u} unread` : 'Notifications');
    if (panel.hidden) return;
    const perm = 'Notification' in window ? Notification.permission : 'unsupported';
    panel.innerHTML = `<div class="inbox-head"><b>Notifications</b>${inbox.length ? '<button type="button" class="linkish" data-a="read">Mark all read</button>' : ''}</div>
      <ul>${inbox.length ? inbox.map((n) => `<li class="${n.read ? '' : 'new'} k-${esc(n.kind)}"><a href="${esc(n.href || '#/')}" data-id="${n.id}"><b>${esc(n.title)}</b>${n.body ? `<span>${esc(n.body)}</span>` : ''}<time>${ago(n.t)}</time></a></li>`).join('')
        : '<li class="empty">Nothing yet. Enter or host a giveaway and updates land here, live.</li>'}</ul>
      <div class="inbox-foot">${perm === 'default' ? '<button type="button" class="btn small" data-a="perm">Alert me when I win</button>' : perm === 'granted' ? '<span class="muted">Browser alerts are on.</span>' : perm === 'denied' ? '<span class="muted">Browser alerts are blocked in this browser.</span>' : ''}
      ${account ? '' : '<span class="muted">Connect a wallet to follow your giveaways.</span>'}</div>`;
    panel.querySelector('[data-a=read]')?.addEventListener('click', (e) => { e.stopPropagation(); markAll(); });
    panel.querySelector('[data-a=perm]')?.addEventListener('click', async (e) => { e.stopPropagation(); await Notification.requestPermission(); paint(); });
    panel.querySelectorAll('a[data-id]').forEach((a) => a.addEventListener('click', () => { const n = inbox.find((x) => x.id === a.dataset.id); if (n) n.read = true; save(); panel.hidden = true; paint(); }));
  }

  // ---- rules ----
  const me = (a) => account && a && String(a).toLowerCase() === account.toLowerCase();
  function follow(id, role) { watch[id] = { role, at: Date.now() }; save(); }
  const watching = (id) => !!watch[id];
  const lastEntryPing = {};
  function wire() {
    const L = window.LWLive; if (!L) return;
    L.on('Created', (e) => { if (me(e.args.host)) follow(e.args.id, 'host'); });
    L.on('Entered', (e) => {
      if (me(e.args.entrant)) { follow(e.args.id, 'entrant'); return; }
      if (watch[e.args.id]?.role === 'host' && Date.now() - (lastEntryPing[e.args.id] || 0) > 60e3) {
        lastEntryPing[e.args.id] = Date.now();
        push({ title: `New entry on giveaway #${e.args.id}`, body: `${e.args.count} ${e.args.count === 1 ? 'entry' : 'entries'} so far`, href: `#/g/${e.args.id}`, kind: 'info', key: `en:${e.tx}:${e.idx}` });
      }
    });
    L.on('Closed', (e) => watching(e.args.id) && push({ title: `Entries locked on #${e.args.id}`, body: `${e.args.entries} entries. The draw is next.`, href: `#/g/${e.args.id}`, kind: 'info', key: `cl:${e.tx}` }));
    L.on('Drawn', (e) => {
      if (me(e.args.winner)) return push({ title: 'You won! 🎉', body: `You were picked on giveaway #${e.args.id}. The prize is already in your wallet.`, href: `#/g/${e.args.id}`, kind: 'win', important: true, key: `dr:${e.tx}:${e.idx}` });
      if (watching(e.args.id)) push({ title: `Winner ${Number(e.args.k) + 1} drawn on #${e.args.id}`, body: 'See who the circuit picked.', href: `#/g/${e.args.id}`, kind: 'info', important: watch[e.args.id].role === 'host', key: `dr:${e.tx}:${e.idx}` });
    });
    L.on('Cancelled', (e) => watching(e.args.id) && push({ title: `Giveaway #${e.args.id} was cancelled`, body: 'The prize went back to the host.', href: `#/g/${e.args.id}`, key: `ca:${e.tx}` }));
    L.on('Owed', (e) => me(e.args.to) && push({ title: 'A payout is waiting for you', body: 'The transfer bounced, so it is held for you. Withdraw it from the giveaway page.', kind: 'win', important: true, key: `ow:${e.tx}:${e.idx}` }));
    L.on('CircuitFallback', (e) => watching(e.args.id) && push({ title: `Circuit check on #${e.args.id}`, body: 'The circuit did not answer during the draw, so the contract used its built-in copy of the rule. The winner is the same.', href: `#/g/${e.args.id}`, kind: 'warn', key: `cf:${e.tx}` }));
    // system health: RPC degraded / recovered (at most one alert per 5 minutes)
    let degraded = false, lastAlert = 0;
    window.LWMetrics?.subscribe(() => {
      const s = window.LWMetrics.summary(5 * 60e3);
      if (s.degraded && !degraded && Date.now() - lastAlert > 300e3) { degraded = true; lastAlert = Date.now(); push({ title: 'X Layer is slow to answer', body: 'Retrying on a backup connection. Your funds are safe in the contract.', kind: 'bad', href: '#/admin' }); }
      else if (!s.degraded && degraded) { degraded = false; push({ title: 'Back to normal', body: 'X Layer is answering again.', kind: 'info' }); }
    });
  }

  window.LWNotify = { toast, push, mount, wire, follow, watching, setAccount: (a) => { account = a; paint(); }, inbox: () => inbox.slice(), unread, markAll };
})();
