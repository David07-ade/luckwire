/* Client telemetry: every RPC call (latency, ok/failed, method), uncaught
   errors, and a session uptime clock. Kept in memory with a small persisted
   tail so the Ops page can show this device's history. Errors are beaconed to
   /api/log (shows up in Vercel runtime logs) when the telemetry flag is on. */
(() => {
  'use strict';
  const KEY = 'lw-metrics-v1', MAX_CALLS = 400, MAX_ERRORS = 50;
  const started = Date.now();
  let calls = [], errors = [];
  try { const s = JSON.parse(localStorage.getItem(KEY) || '{}'); calls = s.calls || []; errors = s.errors || []; } catch { /* fresh */ }
  const subs = new Set();
  let saveT = 0;
  const save = () => { clearTimeout(saveT); saveT = setTimeout(() => { try { localStorage.setItem(KEY, JSON.stringify({ calls: calls.slice(-MAX_CALLS), errors: errors.slice(-MAX_ERRORS) })); } catch { /* full */ } }, 800); };
  const emit = () => subs.forEach((f) => { try { f(); } catch { /* ignore */ } });

  function call(rec) { // { method, ms, ok, url, err?, retry? }
    calls.push({ t: Date.now(), ...rec }); if (calls.length > MAX_CALLS * 1.5) calls = calls.slice(-MAX_CALLS);
    save(); emit();
  }
  let beaconBudget = 10; // per page load
  function error(kind, message, extra) {
    const e = { t: Date.now(), kind, message: String(message).slice(0, 300), route: location.hash || '#/', ...extra };
    errors.push(e); if (errors.length > MAX_ERRORS) errors = errors.slice(-MAX_ERRORS);
    save(); emit();
    if (beaconBudget > 0 && (!window.LWFlags || window.LWFlags.on('telemetry')) && location.protocol === 'https:') {
      beaconBudget--;
      try { navigator.sendBeacon?.('/api/log', new Blob([JSON.stringify({ ...e, ua: navigator.userAgent.slice(0, 120), v: window.LW_VERSION })], { type: 'application/json' })); } catch { /* best effort */ }
    }
  }
  addEventListener('error', (ev) => { if (/ResizeObserver loop/.test(ev.message || '')) return; error('error', ev.message || 'script error', { src: (ev.filename || '').split('/').pop(), line: ev.lineno }); }); // the ResizeObserver note is a harmless browser warning
  addEventListener('unhandledrejection', (ev) => error('rejection', ev.reason?.shortMessage || ev.reason?.message || String(ev.reason)));

  const pct = (arr, p) => { if (!arr.length) return 0; const s = [...arr].sort((a, b) => a - b); return s[Math.min(s.length - 1, Math.floor((p / 100) * s.length))]; };
  /** Summary over the last `windowMs` (default 15 min). */
  function summary(windowMs = 15 * 60e3) {
    const since = Date.now() - windowMs;
    const win = calls.filter((c) => c.t >= since);
    const ok = win.filter((c) => c.ok), ms = ok.map((c) => c.ms);
    const byMethod = {};
    for (const c of win) { const m = (byMethod[c.method] ||= { n: 0, fail: 0, ms: [] }); m.n++; if (!c.ok) m.fail++; else m.ms.push(c.ms); }
    for (const k in byMethod) { const m = byMethod[k]; m.p50 = pct(m.ms, 50); delete m.ms; }
    const last20 = calls.slice(-20), fail20 = last20.filter((c) => !c.ok).length;
    return {
      calls: win.length, failed: win.length - ok.length,
      errorRate: win.length ? (win.length - ok.length) / win.length : 0,
      p50: pct(ms, 50), p95: pct(ms, 95), byMethod,
      degraded: last20.length >= 5 && fail20 / last20.length > 0.3,
      uptimeMs: Date.now() - started, errors: errors.slice(-20).reverse(),
      series: win.slice(-60).map((c) => ({ t: c.t, ms: c.ok ? c.ms : null })),
    };
  }
  window.LWMetrics = { call, error, summary, subscribe: (f) => (subs.add(f), () => subs.delete(f)), clear: () => { calls = []; errors = []; save(); emit(); } };
})();
