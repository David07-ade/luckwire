/* Luckwire front end: bootstrap + router. Plain JS + ethers v6 UMD, no build
   step, so it can be served from any static host (DeWEB / TapeKit included).
   Modules (load order in index.html):
     core/metrics  telemetry         core/rpc     monitored JSON-RPC transport
     core/flags    feature flags     core/fair    seed + pick maths (shared with API/tests)
     core/chain    ABIs, providers   core/util    view helpers
     core/store    giveaway cache    core/live    real-time events
     core/notify   toasts/inbox      core/wallet  OKX Wallet
     pages/*       views                                                     */
(() => {
  'use strict';
  window.LW_VERSION = '2026.12.02';
  const LW = window.LW, U = window.LWU, W = window.LWWallet, N = window.LWNotify, S = window.LWStore, F = window.LWFlags;
  const { $ } = U;
  const main = $('#main');

  // ---- shared context for the page modules ----
  const ctx = {
    ...LW, ...U, main, Theatre: window.Theatre, GateGrid: window.GateGrid,
    toast: (m, bad) => N.toast(m, bad ? 'bad' : 'info'),
    loadAll: () => S.loadAll(), packInput: LW.fair.packInput,
    render: () => render(),
  };
  const P = window.LWPages(ctx);
  const G = window.LWGiveawayPages(ctx);
  const A = window.LWAdminPage(ctx);

  // ---- theme ----
  const themeBtn = $('#theme');
  const syncTheme = () => { const d = document.documentElement.dataset.theme === 'dark'; themeBtn.setAttribute('aria-label', d ? 'Switch to light mode' : 'Switch to dark mode'); document.querySelector('meta[name=theme-color]').content = d ? '#110D22' : '#F5F3FA'; };
  // the click itself is handled by the inline script in index.html (works before this file loads)
  syncTheme();
  // phones: hide the bottom tab bar while the keyboard is up, so it never covers what you type
  const isField = (el) => el && el.matches && el.matches('input:not([type=checkbox]):not([type=radio]):not([type=button]), textarea, select');
  document.addEventListener('focusin', (e) => { if (isField(e.target)) document.body.classList.add('typing'); });
  document.addEventListener('focusout', () => setTimeout(() => document.body.classList.toggle('typing', isField(document.activeElement)), 60));
  addEventListener('scroll', () => $('#bar').classList.toggle('scrolled', scrollY > 8), { passive: true });

  // ---- wallet ----
  $('#connect').addEventListener('click', () => W.connect().then(render).catch((e) => e.message !== 'no wallet' && N.toast(U.errText(e), 'bad')));
  W.onChange((a) => { N.setAccount(a); render(); });
  W.init();

  // ---- flags: banner + gated nav ----
  function applyFlags() {
    const b = $('#flag-banner'), text = F.get('banner');
    if (b) { b.hidden = !text; b.textContent = text || ''; }
    document.querySelectorAll('.start, [data-r=new]').forEach((el) => (el.hidden = !F.on('create')));
  }
  F.subscribe(() => { applyFlags(); });
  applyFlags();

  // ---- notifications + live ----
  N.mount(); N.wire();

  // ---- online/offline ----
  const net = () => { document.body.classList.toggle('offline', !navigator.onLine); if (!navigator.onLine) N.toast('You are offline. Saved pages still work; live data resumes when you reconnect.', 'bad'); };
  addEventListener('online', () => { net(); N.toast('Back online.'); render(); }); addEventListener('offline', net);

  const needsChain = (fn) => (...a) => (LW.lwRead ? fn(...a) : (main.innerHTML = `<div class="page"><h1>Almost wired up</h1><p class="lede">Giveaways go live on X Layer shortly. The free picker works right now.</p><a class="btn big" href="#/pick">Open the free picker</a></div>`));

  // ---- router ----
  function render() {
    P.clearTimers(); G.clear(); A.clear();
    const h = location.hash || '#/';
    const route = (h.match(/^#\/([a-z]*)/) || [])[1] || 'home';
    document.querySelectorAll('[data-r]').forEach((a) => a.classList.toggle('on', a.dataset.r === route || (route === 'g' && a.dataset.r === 'giveaways')));
    let m;
    try {
      if ((m = h.match(/^#\/pick\/(\d+)\/([A-Za-z0-9_-]+)$/))) return P.pickResult(Number(m[1]), m[2]);
      if (h === '#/pick') return P.pickForm();
      if (h === '#/dashboard') return P.dashboard();
      if (h === '#/how') return P.how();
      if (h === '#/admin' || h === '#/ops') return needsChain(A.view)();
      if (h === '#/giveaways' || h === '#/hosts') return needsChain(P.giveaways)();
      if ((m = h.match(/^#\/g\/(\d+)$/))) return needsChain(G.giveawayView)(Number(m[1]));
      if (h === '#/new') return needsChain(G.createView)();
      return P.home();
    } catch (e) {
      window.LWMetrics.error('render', e.message, { route: h });
      main.innerHTML = `<div class="page"><h1>Something broke on this page</h1><p class="lede">It's been logged. Try again, or head home.</p><a class="btn" href="#/">Home</a></div>`;
    }
  }
  window.addEventListener('hashchange', () => { render(); main.focus({ preventScroll: true }); window.scrollTo(0, 0); });
  // footer: onchain chips + live status pill
  const chip = (label, addr) => `<a class="chip-addr" href="${U.addrUrl(addr)}" rel="noopener" target="_blank"><span>${label}</span><code>${U.short(addr)}</code></a>`;
  if (LW.C.luckwire) $('#foot-chain').innerHTML = chip('Contract', LW.C.luckwire) + chip(`Circuit #${LW.C.drawCircuitId}`, LW.C.circuits) + `<span class="chip-addr"><span>Chain</span><code>X Layer · ${LW.C.chainId}</code></span>`;
  const footStatus = () => fetch('/api/health', { cache: 'no-store' }).then((r) => r.json()).then((h) => {
    const el = $('#foot-status'); el.className = 'status-pill ' + h.status;
    el.innerHTML = `<i></i>${h.status === 'ok' ? 'All systems go' : h.status === 'degraded' ? 'Running degraded' : 'Chain unreachable'} · block ${Number(h.checks.rpc.head || 0).toLocaleString('en')}`;
  }).catch(() => { $('#foot-status').innerHTML = '<i></i>Status page'; });
  render();

  // ---- after first paint: everything the first screen doesn't need ----
  const later = window.requestIdleCallback || ((f) => setTimeout(f, 200));
  later(() => {
    window.LWLive.start();
    F.load().then(applyFlags); setInterval(() => F.load(), 5 * 60e3);
    // footer status only when the footer is actually near the screen
    const foot = document.querySelector('.foot');
    let footT = 0;
    new IntersectionObserver((es) => {
      if (es[0].isIntersecting && !footT) { footStatus(); footT = setInterval(footStatus, 60000); }
      else if (!es[0].isIntersecting && footT) { clearInterval(footT); footT = 0; }
    }, { rootMargin: '300px' }).observe(foot);
  }, { timeout: 1500 });

  // ---- PWA ----
  if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('/sw.js').catch((e) => window.LWMetrics.error('sw', e.message));
})();
