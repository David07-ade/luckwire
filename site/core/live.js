/* Real-time layer: one poller per tab.
   Every 3 s (paused while the tab is hidden) it reads the head block, then
   eth_getLogs for the Luckwire contract over only the new blocks (the X Layer
   RPC caps a call at ~100 blocks, so it walks in windows). Decoded events go
   out on a bus; touched giveaways are invalidated in LWStore. Seen events are
   kept as a local audit trail (last 300). */
(() => {
  'use strict';
  const { C, read, lwIface } = window.LW;
  const POLL = 3000, WINDOW = 90, MAX_CATCHUP = 900, FEED_MAX = 300;
  const FEED_KEY = `lw-feed-v1:${C.chainId}:${(C.luckwire || '').toLowerCase()}`;
  const bus = new EventTarget();
  let head = 0, headAt = 0, scanned = 0, timer = 0, running = false, gaps = 0;
  let feed = [];
  try { feed = JSON.parse(localStorage.getItem(FEED_KEY) || '[]'); } catch { /* fresh */ }

  const fire = (type, detail) => bus.dispatchEvent(new CustomEvent(type, { detail }));
  function toPlain(args, frag) {
    const o = {};
    frag.inputs.forEach((inp, i) => { const v = args[i]; o[inp.name] = typeof v === 'bigint' ? (v <= BigInt(Number.MAX_SAFE_INTEGER) ? Number(v) : v.toString()) : v; });
    return o;
  }
  async function scan(from, to) {
    if (!C.luckwire || from > to) return;
    const logs = await read.getLogs({ address: C.luckwire, fromBlock: from, toBlock: to });
    for (const log of logs) {
      let p; try { p = lwIface.parseLog(log); } catch { continue; }
      if (!p) continue;
      const ev = { name: p.name, block: log.blockNumber, tx: log.transactionHash, idx: log.index, t: Date.now(), args: toPlain(p.args, p.fragment) };
      if (feed.some((f) => f.tx === ev.tx && f.idx === ev.idx)) continue;
      feed.push(ev); if (feed.length > FEED_MAX) feed = feed.slice(-FEED_MAX);
      if (ev.args.id !== undefined) window.LWStore?.invalidate(ev.args.id);
      fire('event', ev); fire(ev.name, ev);
    }
    if (logs.length) { try { localStorage.setItem(FEED_KEY, JSON.stringify(feed)); } catch { /* full */ } }
  }
  async function tick() {
    if (!running) return;
    try {
      const n = await read.getBlockNumber();
      if (n !== head) { head = n; headAt = Date.now(); fire('block', { number: n }); }
      if (!scanned) scanned = n - 1;
      if (n - scanned > MAX_CATCHUP) { gaps++; scanned = n - WINDOW; fire('gap', { skippedTo: scanned }); } // asleep too long: store re-reads anyway
      while (scanned < n) { const to = Math.min(n, scanned + WINDOW); await scan(scanned + 1, to); scanned = to; }
      fire('status', status());
    } catch (e) { fire('status', { ...status(), error: e.shortMessage || e.message }); }
    if (running) timer = setTimeout(tick, POLL);
  }
  function start() { if (running) return; running = true; tick(); }
  function stop() { running = false; clearTimeout(timer); }
  document.addEventListener('visibilitychange', () => (document.hidden ? stop() : start()));
  const status = () => ({ head, headAt, scanned, running, gaps, lagBlocks: head - scanned });

  /** on('Drawn', fn) | on('event', fn) | on('block', fn); returns an unsubscribe. */
  function on(type, fn) { const h = (e) => fn(e.detail); bus.addEventListener(type, h); return () => bus.removeEventListener(type, h); }
  window.LWLive = { start, stop, on, status, feed: () => feed.slice().reverse(), head: () => head, headAt: () => headAt };
})();
