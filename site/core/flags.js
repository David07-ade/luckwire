/* Feature flags. Defaults ship in flags.json; /api/flags serves the live set
   from Vercel Edge Config, so a flag flips without a redeploy. A URL override
   (?flag.create=off) is for testing on one device. Cached 60 s. */
(() => {
  'use strict';
  const DEFAULTS = { create: true, picker: true, notifications: true, telemetry: true, banner: '' };
  const KEY = 'lw-flags-v1';
  let flags = { ...DEFAULTS }, source = 'defaults', loadedAt = 0;
  try { const s = JSON.parse(localStorage.getItem(KEY) || 'null'); if (s) { flags = { ...DEFAULTS, ...s.flags }; source = s.source + ' (cached)'; loadedAt = s.at; } } catch { /* fresh */ }
  const overrides = {};
  for (const [k, v] of new URLSearchParams(location.search)) if (k.startsWith('flag.')) overrides[k.slice(5)] = v === 'on' || v === 'true' ? true : v === 'off' || v === 'false' ? false : v;
  const subs = new Set();

  async function load(force) {
    if (!force && Date.now() - loadedAt < 60e3) return flags;
    for (const url of ['/api/flags', 'flags.json']) {
      try {
        const r = await fetch(url, { cache: 'no-store' });
        if (!r.ok) continue;
        const j = await r.json();
        flags = { ...DEFAULTS, ...(j.flags || j) }; source = j.source || url; loadedAt = Date.now();
        try { localStorage.setItem(KEY, JSON.stringify({ flags, source, at: loadedAt })); } catch { /* full */ }
        subs.forEach((f) => f(flags));
        return flags;
      } catch { /* try next */ }
    }
    return flags;
  }
  const get = (name) => (name in overrides ? overrides[name] : flags[name]);
  window.LWFlags = { load, get, on: (n) => get(n) !== false && get(n) !== undefined && get(n) !== '', all: () => ({ ...flags, ...overrides }), source: () => source, overrides: () => ({ ...overrides }), subscribe: (f) => (subs.add(f), () => subs.delete(f)), DEFAULTS };
})();
