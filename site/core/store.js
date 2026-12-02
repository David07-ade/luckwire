/* Giveaway snapshot cache: the app's "database".
   - Finished (2) and cancelled (3) giveaways are immutable onchain, so once
     read they are never read again.
   - Live giveaways are re-read when older than 15 s or when a live event
     touches them (LWLive calls invalidate).
   - Persisted to localStorage per chain+contract; a new visit only fetches
     what changed. Values are stored as strings/numbers (no BigInt). */
(() => {
  'use strict';
  const { C, lwRead } = window.LW;
  const KEY = `lw-store-v1:${C.chainId}:${(C.luckwire || '').toLowerCase()}`;
  const TTL = 15000, FIRST_LOAD_MAX = 500, CHUNK = 25;
  let db = { count: 0, items: {} };
  try { const s = JSON.parse(localStorage.getItem(KEY) || 'null'); if (s && s.items) db = s; } catch { /* fresh */ }
  const fetchedAt = new Map(); // id -> ms, in-memory only (forces one refresh per load for live items)
  const stats = { hits: 0, misses: 0, lastSyncMs: 0, lastSyncAt: 0 };
  const subs = new Set();
  let saveT = 0;
  const save = () => { clearTimeout(saveT); saveT = setTimeout(() => { try { localStorage.setItem(KEY, JSON.stringify(db)); } catch { /* full: memory only */ } }, 300); };
  const isFinal = (x) => x && (x.g.status === 2 || x.g.status === 3);

  function plain(id, g, entries, drawn, picks) {
    return {
      id,
      g: { host: g.host, token: g.token, prize: g.prize.toString(), closesAt: Number(g.closesAt), seedBlock: Number(g.seedBlock), fee: Number(g.fee), winnersWanted: Number(g.winnersWanted), status: Number(g.status), entriesHash: g.entriesHash, title: g.title, link: g.link },
      entries: Number(entries), drawn: Number(drawn),
      picks: picks.map((p) => ({ winner: p.winner, position: Number(p.position), seed: Number(p.seed), pool: Number(p.pool), output: Number(p.output), circuitVerified: !!p.circuitVerified, amount: p.amount.toString() })),
    };
  }
  async function fetchOne(id) {
    const [g, entries, drawn] = await lwRead.giveaway(id);
    const picks = Number(drawn) ? await lwRead.picks(id) : [];
    const x = plain(id, g, entries, drawn, picks);
    db.items[id] = x; fetchedAt.set(id, Date.now()); stats.misses++;
    return x;
  }
  const fresh = (id) => { const x = db.items[id]; return x && (isFinal(x) || Date.now() - (fetchedAt.get(id) || 0) < TTL); };

  async function getOne(id, { force = false } = {}) {
    if (!force && fresh(id)) { stats.hits++; return db.items[id]; }
    const x = await fetchOne(id); save(); return x;
  }

  let inflight = null;
  async function loadAll({ force = false } = {}) {
    if (inflight) return inflight;
    inflight = (async () => {
      const t0 = performance.now();
      const n = Number(await lwRead.count());
      db.count = n;
      const ids = [];
      for (let id = n - 1; id >= Math.max(0, n - FIRST_LOAD_MAX); id--) ids.push(id);
      const need = ids.filter((id) => force ? !isFinal(db.items[id]) : !fresh(id));
      stats.hits += ids.length - need.length;
      for (let i = 0; i < need.length; i += CHUNK) await Promise.all(need.slice(i, i + CHUNK).map(fetchOne));
      save();
      stats.lastSyncMs = Math.round(performance.now() - t0); stats.lastSyncAt = Date.now();
      const list = ids.map((id) => db.items[id]).filter(Boolean);
      subs.forEach((f) => f(list));
      return { at: Date.now(), count: n, list };
    })();
    try { return await inflight; } finally { inflight = null; }
  }

  function invalidate(id) { fetchedAt.delete(Number(id)); if (db.items[id] && isFinal(db.items[id])) delete db.items[id]; }
  function info() {
    const items = Object.values(db.items);
    let bytes = 0; try { bytes = (localStorage.getItem(KEY) || '').length; } catch { /* n/a */ }
    return { cached: items.length, final: items.filter(isFinal).length, count: db.count, bytes, ...stats, hitRate: stats.hits + stats.misses ? stats.hits / (stats.hits + stats.misses) : 0 };
  }
  window.LWStore = { loadAll, getOne, invalidate, info, isFinal, subscribe: (f) => (subs.add(f), () => subs.delete(f)), clear: () => { db = { count: 0, items: {} }; fetchedAt.clear(); save(); } };
})();
