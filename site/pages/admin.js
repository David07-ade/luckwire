/* Ops: admin analytics, monitoring and the audit trail.
   Everything shown is public chain data or this device's own telemetry, so
   anyone can open it; the owner wallet gets the "owner" badge and the cache
   and telemetry tools. Server health comes from /api/health. */
(() => {
  'use strict';
  window.LWAdminPage = function install(L) {
    const { main, C, lwRead } = L;
    const { $, esc, short, fmt, addrUrl, txUrl, totals, joinAmounts, errText } = window.LWU;
    const M = window.LWMetrics, S = window.LWStore, Live = window.LWLive, F = window.LWFlags, W = window.LWWallet, N = window.LWNotify;
    let offs = [], timers = [];
    const clear = () => { offs.forEach((f) => f()); offs = []; timers.forEach(clearInterval); timers = []; };

    const badge = (state, text) => {
      const m = { good: ['✓', 'var(--ink)', 'var(--paper)'], warn: ['!', 'var(--acc)', '#1A1038'], bad: ['✕', 'var(--acc)', '#1A1038'], idle: ['…', 'var(--soft)', 'var(--ink)'] }[state];
      return `<span class="st st-${state}"><i style="background:${m[1]};color:${m[2]};border-color:transparent">${m[0]}</i>${esc(text)}</span>`;
    };
    const ms = (v) => (v ? `${Math.round(v).toLocaleString('en')} ms` : '–');
    const pct = (v) => `${(v * 100).toFixed(v && v < 0.1 ? 1 : 0)}%`;
    const dur = (t) => { const s = Math.floor(t / 1000); const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60); return h ? `${h}h ${m}m` : `${m}m ${s % 60}s`; };

    async function view() {
      clear();
      main.innerHTML = `<div class="page ops">
        <div class="ops-head"><div><h1>Ops</h1><p class="lede">Health, usage and the audit trail for Luckwire on X Layer.</p></div><div id="o-who"></div></div>
        <h2 class="ops-h">Health</h2>
        <div class="dash">
          <div class="tile"><div class="label">API and chain (server)</div><div class="big" id="o-srv">…</div><div class="label" id="o-srv2">&nbsp;</div></div>
          <div class="tile"><div class="label">RPC from this device, last 15 min</div><div class="big" id="o-p50">…</div><div class="label" id="o-p95">&nbsp;</div></div>
          <div class="tile"><div class="label">Failed requests</div><div class="big" id="o-err">…</div><div class="label" id="o-err2">&nbsp;</div></div>
          <div class="tile"><div class="label">Live listener</div><div class="big" id="o-live">…</div><div class="label" id="o-live2">&nbsp;</div></div>
          <div class="tile wide"><div class="label">RPC latency, last 60 calls (ms)</div><div id="o-spark" class="spark" role="img" aria-label="RPC latency for the last 60 calls"></div><div class="label" id="o-spark2">Gaps are failed calls.</div></div>
          <div class="tile wide"><div class="label">Calls by method</div><table class="otable" id="o-methods"></table></div>
        </div>
        <h2 class="ops-h">Usage</h2>
        <div class="dash">
          <div class="tile"><div class="label">Giveaways</div><div class="big" id="u-g">…</div><div class="label" id="u-g2">&nbsp;</div></div>
          <div class="tile"><div class="label">Entries</div><div class="big" id="u-e">…</div><div class="label" id="u-e2">&nbsp;</div></div>
          <div class="tile"><div class="label">Paid to winners</div><div class="big small" id="u-p">…</div><div class="label" id="u-d">&nbsp;</div></div>
          <div class="tile"><div class="label">Fees earned</div><div class="big small" id="u-f">…</div><div class="label" id="u-f2">&nbsp;</div></div>
          <div class="tile wide"><div class="label">Circuit health: draws the TapeOut circuit answered</div><div class="big" id="u-c">…</div><div class="label" id="u-c2">If the circuit fails, the contract still pays using its own copy of the rule, and the draw is flagged.</div></div>
          <div class="tile wide"><div class="label">Cache (the local "database")</div><table class="otable" id="u-cache"></table><div class="actions" style="margin:.6rem 0 0"><button class="btn small ghost" id="u-clear">Clear cache and re-sync</button></div></div>
        </div>
        <h2 class="ops-h">Audit trail</h2>
        <div class="split">
          <div class="tile"><div class="label">Contract settings, read now</div><dl class="kv" id="a-cfg"></dl>
            <p class="muted" style="font-size:.88rem;margin:.6rem 0 0">Fee and owner changes don't emit events in this contract version, so they are shown as current state. Every giveaway, entry, draw and payout below comes from contract events and storage.</p></div>
          <div class="tile"><div class="label">Events, newest first</div><ul class="audit" id="a-log"></ul></div>
        </div>
        <h2 class="ops-h">Feature flags</h2>
        <div class="split">
          <div class="tile"><table class="otable" id="f-tab"></table><p class="muted" style="font-size:.88rem;margin:.6rem 0 0" id="f-src"></p></div>
          <div class="tile"><div class="label">Errors on this device</div><ul class="audit" id="e-log"></ul>
            <div class="actions" style="margin:.6rem 0 0"><button class="btn small ghost" id="e-clear">Clear telemetry</button><button class="btn small ghost" id="n-test">Send a test notification</button></div></div>
        </div>
      </div>`;

      // buttons first: they work the moment the page appears, chain reads fill in after
      $('#u-clear').addEventListener('click', () => { S.clear(); paintUsage(true); N.toast('Cache cleared. Re-syncing from X Layer.'); });
      $('#e-clear').addEventListener('click', () => { M.clear(); paintClient(); paintErrors(); });
      $('#n-test').addEventListener('click', () => N.push({ title: 'Test notification', body: 'The notification pipeline works.', href: '#/admin', key: 'test:' + Date.now() }));

      let owner = null;
      const paintWho = () => { const a = W.account(); const isOwner = a && owner && a.toLowerCase() === owner.toLowerCase(); $('#o-who') && ($('#o-who').innerHTML = isOwner ? badge('good', 'Owner wallet') : badge('idle', a ? 'Public view (not the owner wallet)' : 'Public view')); };
      paintWho(); offs.push(W.onChange(paintWho));
      paintClient(); paintLive(); paintFlags(); paintErrors(); health(); paintUsage();
      let raf = 0;
      offs.push(M.subscribe(() => { if (!raf) raf = setTimeout(() => { raf = 0; if ($('#o-p50')) { paintClient(); paintErrors(); } }, 800); }));
      offs.push(Live.on('status', paintLive));
      offs.push(Live.on('event', () => { paintAudit(owner); paintUsage(); }));
      timers.push(setInterval(health, 30000), setInterval(paintLive, 1000));
      lwRead?.owner().then((o) => { owner = o; paintWho(); }).catch(() => {}).finally(() => paintAudit(owner));
    }

    async function health() {
      const el = $('#o-srv'); if (!el) return;
      const t0 = performance.now();
      try {
        const r = await fetch('/api/health', { cache: 'no-store' });
        const j = await r.json();
        const rt = Math.round(performance.now() - t0);
        el.innerHTML = badge(j.status === 'ok' ? 'good' : j.status === 'degraded' ? 'warn' : 'bad', j.status === 'ok' ? 'Healthy' : j.status);
        $('#o-srv2').textContent = `API ${rt} ms · RPC ${ms(j.checks?.rpc?.ms)} · circuit ${j.checks?.circuit?.ok ? 'answered' : 'no answer'} · block ${j.checks?.rpc?.head?.toLocaleString('en') || '–'}`;
      } catch (e) {
        el.innerHTML = badge('bad', 'Unreachable');
        $('#o-srv2').textContent = location.protocol === 'https:' ? errText(e) : 'The API runs on the deployed site (not on a static local server).';
      }
    }
    function paintClient() {
      const s = M.summary();
      $('#o-p50').textContent = ms(s.p50);
      $('#o-p95').textContent = `p95 ${ms(s.p95)} · ${s.calls} calls · up ${dur(s.uptimeMs)}`;
      $('#o-err').innerHTML = badge(s.degraded ? 'bad' : s.errorRate > 0.05 ? 'warn' : 'good', pct(s.errorRate));
      $('#o-err2').textContent = `${s.failed} of ${s.calls} failed${s.degraded ? ' · degraded, failing over' : ''}`;
      // sparkline: one series, bars, a hover title per bar, gaps for failures
      const pts = s.series, max = Math.max(200, ...pts.map((p) => p.ms || 0));
      const w = 600, h = 90, bw = w / 60;
      $('#o-spark').innerHTML = pts.length ? `<svg viewBox="0 0 ${w} ${h + 16}" preserveAspectRatio="none">
        <line x1="0" x2="${w}" y1="${h}" y2="${h}" class="axis"/>
        ${pts.map((p, i) => p.ms == null
          ? `<g><rect x="${(60 - pts.length + i) * bw}" y="0" width="${bw}" height="${h}" class="hit"/><text x="${(60 - pts.length + i) * bw + bw / 2}" y="${h - 4}" class="fail">×</text><title>${new Date(p.t).toLocaleTimeString()}: failed</title></g>`
          : `<g><rect x="${(60 - pts.length + i) * bw}" y="0" width="${bw}" height="${h}" class="hit"/><rect x="${(60 - pts.length + i) * bw + 1}" y="${h - (p.ms / max) * h}" width="${Math.max(1, bw - 2)}" height="${(p.ms / max) * h}" rx="2" class="bar"/><title>${new Date(p.t).toLocaleTimeString()}: ${p.ms} ms</title></g>`).join('')}
        <text x="0" y="${h + 14}" class="tick">0</text><text x="${w}" y="${h + 14}" class="tick" text-anchor="end">max ${Math.round(max)} ms</text></svg>` : '<p class="muted">No calls yet.</p>';
      const rows = Object.entries(s.byMethod).sort((a, b) => b[1].n - a[1].n).slice(0, 8);
      $('#o-methods').innerHTML = `<tr><th>Method</th><th>Calls</th><th>Failed</th><th>p50</th></tr>` + (rows.map(([m, r]) => `<tr><td class="mono">${esc(m)}</td><td>${r.n}</td><td>${r.fail}</td><td>${ms(r.p50)}</td></tr>`).join('') || '<tr><td colspan="4" class="muted">No calls yet.</td></tr>');
    }
    function paintLive() {
      const st = Live.status(); if (!$('#o-live')) return;
      const age = st.headAt ? Math.round((Date.now() - st.headAt) / 1000) : null;
      $('#o-live').innerHTML = !st.running ? badge('idle', 'Paused') : age == null ? badge('idle', 'Connecting') : age > 20 ? badge('bad', `Stale ${age}s`) : badge('good', 'Following');
      $('#o-live2').textContent = st.head ? `block ${st.head.toLocaleString('en')} · ${age}s ago · lag ${st.lagBlocks} · gaps ${st.gaps}` : 'waiting for the first block';
    }
    async function paintUsage(force) {
      try {
        const { count, list } = await S.loadAll({ force });
        const t = totals(list);
        const open = list.filter((x) => x.g.status === 0 && x.g.closesAt * 1000 > Date.now()).length;
        $('#u-g').textContent = count.toLocaleString('en'); $('#u-g2').textContent = `${open} open now`;
        $('#u-e').textContent = t.entries.toLocaleString('en'); $('#u-e2').textContent = count ? `${(t.entries / count).toFixed(1)} per giveaway` : '–';
        $('#u-p').textContent = joinAmounts(t.paid); $('#u-d').textContent = `${t.draws} draws`;
        $('#u-f').textContent = joinAmounts(t.fees); $('#u-f2').textContent = 'to the fee recipient';
        $('#u-c').innerHTML = t.draws ? badge(t.verified === t.draws ? 'good' : 'warn', `${pct(t.verified / t.draws)} (${t.verified}/${t.draws})`) : badge('idle', 'No draws yet');
      } catch (e) { $('#u-g') && ($('#u-g').textContent = '–'); }
      const ci = S.info();
      $('#u-cache') && ($('#u-cache').innerHTML = `<tr><td>Giveaways cached</td><td>${ci.cached} (${ci.final} final, never re-read)</td></tr><tr><td>Hit rate this session</td><td>${pct(ci.hitRate)} (${ci.hits} hits, ${ci.misses} reads)</td></tr><tr><td>Last sync</td><td>${ci.lastSyncAt ? `${ci.lastSyncMs} ms, ${new Date(ci.lastSyncAt).toLocaleTimeString()}` : '–'}</td></tr><tr><td>Stored</td><td>${(ci.bytes / 1024).toFixed(1)} KB</td></tr>`);
    }
    async function paintAudit(owner) {
      const cfg = $('#a-cfg'); if (!cfg) return;
      const [rec, bps] = await Promise.all([lwRead?.feeRecipient().catch(() => null), lwRead?.feeBps().catch(() => null)]);
      cfg.innerHTML = `<dt>Contract</dt><dd><a class="mono" href="${addrUrl(C.luckwire)}" rel="noopener">${short(C.luckwire)}</a></dd>
        <dt>Owner</dt><dd>${owner ? `<a class="mono" href="${addrUrl(owner)}" rel="noopener">${short(owner)}</a>` : '–'}</dd>
        <dt>Fee</dt><dd>${bps != null ? `${Number(bps) / 100}%` : '–'} to ${rec ? `<a class="mono" href="${addrUrl(rec)}" rel="noopener">${short(rec)}</a>` : '–'}</dd>
        <dt>Circuit</dt><dd>DRAW #${C.drawCircuitId} on <a class="mono" href="${addrUrl(C.circuits)}" rel="noopener">${short(C.circuits)}</a></dd>`;
      const live = Live.feed().map((e) => ({ t: e.t, block: e.block, text: describe(e), href: txUrl(e.tx), src: 'event' }));
      let state = [];
      try {
        const { list } = await S.loadAll();
        state = list.flatMap((x) => [
          { t: 0, block: null, text: `#${x.id} created by ${short(x.g.host)}: ${fmt(x.g.prize, x.g.token)}, ${x.g.winnersWanted} winner(s)`, href: `#/g/${x.id}`, src: 'state' },
          ...x.picks.map((p, k) => ({ t: 0, block: null, text: `#${x.id} winner ${k + 1}: ${short(p.winner)} got ${fmt(p.amount, x.g.token)}${p.circuitVerified ? '' : ' (circuit fallback)'}`, href: `#/g/${x.id}`, src: 'state' })),
          ...(x.g.status === 3 ? [{ t: 0, block: null, text: `#${x.id} cancelled, prize refunded`, href: `#/g/${x.id}`, src: 'state' }] : []),
        ]);
      } catch { /* offline */ }
      const rows = [...live, ...state].slice(0, 80);
      $('#a-log').innerHTML = rows.length ? rows.map((r) => `<li><span class="tag ${r.src}">${r.src === 'event' ? `block ${r.block}` : 'storage'}</span><a href="${r.href}" ${r.href.startsWith('http') ? 'rel="noopener" target="_blank"' : ''}>${esc(r.text)}</a></li>`).join('') : '<li class="muted">Nothing yet. Events show up here the moment they hit the chain.</li>';
    }
    function describe(e) {
      const a = e.args;
      switch (e.name) {
        case 'Created': return `#${a.id} created by ${short(a.host)}: “${a.title}”`;
        case 'Entered': return `#${a.id} entry ${a.count} from ${short(a.entrant)}`;
        case 'Closed': return `#${a.id} entries locked (${a.entries}), seed block ${a.seedBlock}`;
        case 'Rearmed': return `#${a.id} draw re-armed, new seed block ${a.seedBlock}`;
        case 'Drawn': return `#${a.id} winner ${Number(a.k) + 1}: ${short(a.winner)} (seed ${a.seed} mod ${a.pool} = ${a.output})`;
        case 'Cancelled': return `#${a.id} cancelled`;
        case 'CircuitFallback': return `#${a.id} circuit fallback on draw ${Number(a.k) + 1}`;
        case 'Owed': return `Payout held for ${short(a.to)}`;
        default: return e.name;
      }
    }
    function paintFlags() {
      const all = F.all(), ov = F.overrides();
      $('#f-tab').innerHTML = `<tr><th>Flag</th><th>Value</th></tr>` + Object.keys(all).map((k) => `<tr><td class="mono">${esc(k)}</td><td>${typeof all[k] === 'boolean' ? (all[k] ? badge('good', 'on') : badge('bad', 'off')) : esc(all[k] || '(empty)')}${k in ov ? ' <span class="tag">URL override</span>' : ''}</td></tr>`).join('');
      $('#f-src').textContent = `Source: ${F.source()}. Flags live in Vercel Edge Config, so they change without a redeploy. Test one on this device with ?flag.create=off in the URL.`;
    }
    function paintErrors() {
      const s = M.summary(24 * 3600e3); const el = $('#e-log'); if (!el) return;
      el.innerHTML = s.errors.length ? s.errors.map((e) => `<li><span class="tag">${esc(e.kind)}</span>${esc(e.message)} <span class="muted">${new Date(e.t).toLocaleTimeString()} ${esc(e.route)}</span></li>`).join('') : '<li class="muted">No errors recorded. 🎉</li>';
    }
    return { view, clear };
  };
})();
