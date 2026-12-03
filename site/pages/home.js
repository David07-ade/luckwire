/* Page views: home carousel, giveaways, how it works, dashboard and the
   staged free picker. Installed by app.js. Data comes from LWStore (cached),
   live block/events from LWLive, fairness maths from LWFair. */
(() => {
  'use strict';
  const PAL = ['#FF6A1F', '#1A1038', '#FFFFFF']; // the whole palette: orange, ink, white
  const DEMO_NAMES = ['@ada', '@bayo', '@cleo', '@dami', '@eli', '@femi', '@gus', '@hana', '@ife', '@jun', '@kemi', '@lia', '@mo', '@nora'];
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const reduce = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  const bitsOf = (seed) => Array.from({ length: 24 }, (_, i) => (seed >> (23 - i)) & 1);

  window.LWPages = function install(L) {
    const { $, main, esc, short, fmt, fmtN, tokenOf, addrUrl, read, lwRead, C, ethers, coder, Theatre, GateGrid, toast, errText, confetti, runCircuit, loadAll, stateOf, totals, renderHosts, packInput } = L;
    const timers = new Set();
    const every = (fn, ms) => { const t = setInterval(fn, ms); timers.add(t); return t; };
    const offs = new Set(); // live-bus unsubscribers, cleared on navigation
    const clearTimers = () => { timers.forEach(clearInterval); timers.clear(); offs.forEach((f) => f()); offs.clear(); };

    // ---------------- home: carousel + live strip ----------------
    async function home() {
      main.innerHTML = `
        <div class="page">
          <section class="carousel" aria-roledescription="carousel" aria-label="What Luckwire does">
            <div class="slides">
              <article class="slide on" aria-label="1 of 3">
                <div class="slide-copy">
                  <h1>Giveaways nobody can rig.</h1>
                  <p class="lede">Lock the prize onchain, let your followers enter, and a TapeOut circuit on X Layer picks the winner. Anyone can re-run the draw.</p>
                  <div class="actions"><a class="btn big" href="#/new">Start a giveaway</a><a class="btn big ghost" href="#/pick">Pick a winner for free</a></div>
                </div>
                <div class="slide-art" id="s1-art"></div>
              </article>
              <article class="slide" aria-label="2 of 3">
                <div class="slide-copy">
                  <h1>The prize is locked first.</h1>
                  <p class="lede">No more "did anyone actually get paid?" The prize sits in the contract before anyone enters, and the winner is paid in the same transaction as the draw.</p>
                  <div class="actions"><a class="btn big" href="#/new">Lock a prize</a><a class="btn big ghost" href="#/how">How it works</a></div>
                </div>
                <div class="slide-art"><div class="vault-wrap" id="vault">${vaultSVG()}<ol class="vsteps" aria-hidden="true"><li>Prize locked</li><li>Circuit draws</li><li>Winner paid</li></ol></div></div>
              </article>
              <article class="slide" aria-label="3 of 3">
                <div class="slide-copy">
                  <h1>5,160 gates. Zero favourites.</h1>
                  <p class="lede">The draw is a circuit of NAND gates on TapeOut. Same inputs, same winner, every time. Run it yourself, right now, on mainnet.</p>
                  <div class="actions"><button class="btn big" id="s3-run">Run the circuit live</button><a class="btn big ghost" href="#/dashboard">Open the dashboard</a></div>
                  <p class="label" id="s3-out">No wallet needed. It's a free read from X Layer.</p>
                </div>
                <div class="slide-art"><div class="gatebox"><div id="s3-grid"></div><div class="gate-legend"><span>24 bands, one per circuit step</span><span><span class="gate-key"><i></i>bit 1</span> &nbsp;<span class="gate-key"><i class="zero"></i>bit 0</span></span></div></div></div>
              </article>
            </div>
            <div class="car-nav">
              <div class="car-tabs" role="tablist" aria-label="Slides">
                <button class="car-tab on" role="tab" aria-selected="true" aria-label="Slide 1: the fair draw"><i></i><span>The fair draw</span><small>Watch a demo pick</small></button>
                <button class="car-tab" role="tab" aria-selected="false" aria-label="Slide 2: the locked prize"><i></i><span>The locked prize</span><small>Paid in the same transaction</small></button>
                <button class="car-tab" role="tab" aria-selected="false" aria-label="Slide 3: the open circuit"><i></i><span>The open circuit</span><small>Run it on mainnet</small></button>
              </div>
              <div class="car-arrows"><button class="car-arrow" id="prev" aria-label="Previous slide"><svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12.5 4.5 7 10l5.5 5.5"/></svg></button><button class="car-arrow next" id="next" aria-label="Next slide"><svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7.5 4.5 13 10l-5.5 5.5"/></svg></button></div>
            </div>
          </section>

          <section class="strip" aria-label="Live numbers">
            <div class="stat"><b id="w-g">…</b>giveaways</div>
            <div class="stat"><b id="w-e">…</b>entries</div>
            <div class="stat"><b id="w-p">…</b>paid out</div>
            <div class="stat live"><b id="w-b">…</b><span class="pulse"></span>live X Layer block</div>
          </section>
          <div class="ticker" id="ticker" hidden><div class="ticker-track" id="ticker-track"></div></div>

          <section class="cta2">
            <div class="card dark"><h2>Picking from replies?</h2><p class="muted">Paste them into the free picker. Watch the circuit pick, then post a link anyone can check.</p><a class="btn" href="#/pick">Open the free picker</a></div>
            <div class="card"><h2>See it running</h2><p class="muted">Live blocks, every draw, and the 5,160 gates lighting up on the dashboard.</p><a class="btn ghost" href="#/dashboard">Open the dashboard</a></div>
          </section>
        </div>`;

      // slide art
      const th = Theatre.mount($('#s1-art'), { seed: 11295915, pool: 14, caption: 'demo draw', names: DEMO_NAMES });
      const grid = GateGrid.mount($('#s3-grid'), { cols: 110 });
      grid.shimmer(7);
      $('#s3-run').addEventListener('click', () => liveRun(grid, $('#s3-out'), $('#s3-run')));

      // carousel: labelled tabs fill while a slide plays. It holds still while you
      // hover it, while it's off screen and while the tab is hidden, so an idle page
      // never moves. All slides share one grid cell, so its height never changes.
      const car = $('.carousel'), slides = [...document.querySelectorAll('.slide')], tabs = [...document.querySelectorAll('.car-tab')];
      const vault = $('#vault');
      const DUR = 7000; car.style.setProperty('--dur', DUR + 'ms');
      let cur = 0, auto = 0, left = DUR, startedAt = 0;
      const hold = new Set();
      const go = (n, dir = n > cur ? 1 : -1) => {
        const prev = cur; cur = (n + slides.length) % slides.length;
        car.style.setProperty('--dir', dir);
        slides.forEach((sl, i) => { sl.classList.toggle('on', i === cur); sl.setAttribute('aria-hidden', i !== cur); });
        tabs.forEach((t, i) => { t.classList.remove('on'); t.classList.toggle('seen', i < cur); t.setAttribute('aria-selected', i === cur); });
        void tabs[cur].offsetWidth; tabs[cur].classList.add('on'); // restart the fill
        if (cur === prev) return;
        if (cur === 0) th.play();
        if (cur === 1) { vault.classList.remove('run'); void vault.offsetWidth; vault.classList.add('run'); }
        if (cur === 2 && !$('#s3-run').disabled) grid.run(bitsOf(crypto.getRandomValues(new Uint32Array(1))[0] & 0xffffff), 2000);
      };
      const schedule = (ms) => { clearTimeout(auto); timers.delete(auto); startedAt = performance.now(); left = ms; auto = setTimeout(() => { auto = 0; go(cur + 1, 1); left = DUR; sync(); }, ms); timers.add(auto); };
      const sync = () => {
        const stop = hold.size > 0 || reduce();
        car.classList.toggle('paused', stop); car.classList.toggle('still', reduce());
        if (stop) { if (auto) { clearTimeout(auto); auto = 0; left = Math.max(500, left - (performance.now() - startedAt)); } }
        else if (!auto) schedule(left);
      };
      // a tap: show the new slide; on a phone, scroll only if its top is hidden under the header
      const reveal = () => {
        if (innerWidth > 832) return;
        const r = car.getBoundingClientRect(), top = (document.querySelector('.bar')?.offsetHeight || 64) + 8;
        if (r.top < top - 24) scrollTo({ top: scrollY + r.top - top, behavior: reduce() ? 'auto' : 'smooth' }); // only when the slide's top is really hidden
      };
      const user = (n, dir) => { go(n, dir); clearTimeout(auto); auto = 0; left = DUR; hold.delete('focus'); sync(); reveal(); };
      tabs.forEach((t, i) => t.addEventListener('click', () => user(i)));
      $('#prev').addEventListener('click', () => user(cur - 1, -1));
      $('#next').addEventListener('click', () => user(cur + 1, 1));
      car.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') { hold.add('hover'); sync(); } });
      car.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse') { hold.delete('hover'); sync(); } });
      car.addEventListener('focusin', (e) => { if (e.target.matches(':focus-visible')) { hold.add('focus'); sync(); } });
      car.addEventListener('focusout', (e) => { if (!car.contains(e.relatedTarget)) { hold.delete('focus'); sync(); } });
      car.addEventListener('keydown', (e) => { if ((e.key === 'ArrowRight' || e.key === 'ArrowLeft') && e.target.closest('.car-tabs, .car-arrows')) user(cur + (e.key === 'ArrowRight' ? 1 : -1), e.key === 'ArrowRight' ? 1 : -1); });
      const io = new IntersectionObserver(([en]) => { if (en.isIntersecting) hold.delete('away'); else hold.add('away'); sync(); }, { threshold: 0.35 });
      io.observe(car); offs.add(() => io.disconnect());
      const vis = () => { if (document.hidden) hold.add('hidden'); else hold.delete('hidden'); sync(); };
      document.addEventListener('visibilitychange', vis); offs.add(() => document.removeEventListener('visibilitychange', vis));
      let x0 = null, y0 = null;
      $('.slides').addEventListener('touchstart', (e) => { x0 = e.touches[0].clientX; y0 = e.touches[0].clientY; }, { passive: true });
      $('.slides').addEventListener('touchend', (e) => { if (x0 == null) return; const dx = e.changedTouches[0].clientX - x0, dy = e.changedTouches[0].clientY - y0; if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.3) user(cur + (dx < 0 ? 1 : -1), dx < 0 ? 1 : -1); x0 = null; });
      slides.forEach((sl, i) => sl.setAttribute('aria-hidden', i !== 0));
      th.play(); sync();

      // live strip
      liveBlock($('#w-b'));
      fillStrip();
      offs.add(window.LWLive.on('event', () => location.hash.length <= 2 && fillStrip()));
    }
    async function fillStrip() {
      try {
        const { count, list } = await loadAll();
        if (!$('#w-g')) return; // left the page while loading
        const t = totals(list);
        countUp($('#w-g'), count); countUp($('#w-e'), t.entries);
        $('#w-p').textContent = Object.keys(t.paid).length ? Object.entries(t.paid).map(([k, v]) => `${fmtN(v)} ${k}`).join(' + ') : '0';
        const recent = list.flatMap((x) => x.picks.map((p) => ({ x, p }))).slice(0, 12);
        if (recent.length) {
          const items = recent.map(({ x, p }) => `<span>${short(p.winner)} won <b>${fmt(p.amount, x.g.token)}</b> in “${esc(x.g.title)}”</span>`).join('');
          $('#ticker-track').innerHTML = items + items; $('#ticker').hidden = false;
        }
      } catch { ['#w-g', '#w-e', '#w-p'].forEach((s) => { const el = $(s); if (el) el.textContent = '–'; }); }
    }

    function vaultSVG() {
      return `<svg class="vault" viewBox="0 0 440 300" role="img" aria-label="A 100 USD₮0 prize drops into the vault and locks, the circuit draws, and the prize goes straight to the winner">
        <path class="v-ground" d="M20 282H420"/>
        <g class="v-coin"><circle cx="150" cy="40" r="30" fill="#FF6A1F"/><circle cx="150" cy="40" r="23" fill="none" stroke="#1A1038" stroke-opacity=".22" stroke-width="2.5"/><text x="150" y="47" text-anchor="middle" class="v-coin-t">100</text></g>
        <rect class="v-body" x="40" y="96" width="220" height="186" rx="24"/>
        <rect class="v-slot" x="112" y="90" width="76" height="12" rx="6"/>
        <circle class="v-dial-o" cx="150" cy="190" r="50"/>
        <g class="v-dial"><circle class="v-dial-i" cx="150" cy="190" r="35"/><path class="v-tick" d="M150 160v12M150 208v12M120 190h12M168 190h12"/><circle cx="150" cy="190" r="6" fill="#FF6A1F"/></g>
        <g transform="translate(222 52)"><path class="v-shackle" d="M13 46V29a16 16 0 0 1 32 0v17" fill="none" stroke-width="8" stroke-linecap="round"/><rect class="v-lockbody" x="0" y="42" width="58" height="46" rx="12"/><circle cx="29" cy="61" r="6" fill="#FF6A1F"/><rect x="26" y="63" width="6" height="12" rx="3" fill="#FF6A1F"/></g>
        <path class="v-path" d="M150 190 Q 255 100 360 191" fill="none"/>
        <g class="v-win"><rect class="v-chip" x="300" y="168" width="120" height="46" rx="14"/><text x="360" y="197" text-anchor="middle" class="v-chip-t">@bayo</text></g>
        <g class="v-pay"><circle cx="150" cy="190" r="15" fill="#FF6A1F" stroke="#1A1038" stroke-opacity=".25" stroke-width="2"/></g>
      </svg>`;
    }

    function countUp(el, to) {
      if (reduce() || !to) { el.textContent = Number(to).toLocaleString('en'); return; }
      const t0 = performance.now(), d = 900;
      const f = (t) => { const p = Math.min(1, (t - t0) / d); el.textContent = Math.round(to * (1 - Math.pow(1 - p, 3))).toLocaleString('en'); if (p < 1) requestAnimationFrame(f); };
      requestAnimationFrame(f);
    }
    function liveBlock(el) {
      const paint = (n) => { if (n) el.innerHTML = `<span class="flip">${n.toLocaleString('en')}</span>`; };
      paint(window.LWLive.head());
      offs.add(window.LWLive.on('block', (b) => document.body.contains(el) && paint(b.number)));
    }

    // a live, read-only run of the real DRAW circuit with a fresh random seed
    async function liveRun(grid, out, btn) {
      const seed = crypto.getRandomValues(new Uint32Array(1))[0] & 0xffffff;
      const pool = 2 + (crypto.getRandomValues(new Uint32Array(1))[0] % 999);
      btn.disabled = true; out.textContent = `Asking circuit #${C.drawCircuitId}: ${seed.toLocaleString('en')} mod ${pool}…`;
      const t0 = performance.now();
      const [r] = await Promise.all([runCircuit(seed, pool), grid.run(bitsOf(seed), 2200)]);
      const ms = Math.round(performance.now() - t0);
      out.innerHTML = r.onchain
        ? `Circuit #${C.drawCircuitId} answered <b>${r.out}</b> from 5,160 gates on X Layer. ${seed.toLocaleString('en')} mod ${pool} is ${seed % pool} <span class="check yes">${r.out === seed % pool ? '✓ correct' : '✗'}</span>`
        : `Couldn't reach the circuit just now. Try again in a moment.`;
      btn.disabled = false;
      return { seed, pool, r, ms };
    }

    // ---------------- giveaways ----------------
    async function giveaways() {
      main.innerHTML = `<div class="page"><h1>Giveaways</h1><p class="lede">Every giveaway on Luckwire, newest first. Prizes are locked in the contract until the circuit picks.</p>
        <div class="split" style="margin-top:2rem"><div><ul class="tickets" id="list"><li class="empty">Loading from X Layer…</li></ul></div>
        <div><h2 style="margin-top:0">Hall of Hosts</h2><ol class="hosts" id="hosts"><li>Loading…</li></ol></div></div></div>`;
      try {
        const { list } = await loadAll();
        $('#list').innerHTML = list.length ? list.map((x) => { const [cls, line] = stateOf(x); return `<li><a href="#/g/${x.id}"><span class="t-dot ${cls}"></span><span class="t-title">${esc(x.g.title || 'Giveaway #' + x.id)}</span><span class="t-prize">${fmt(x.g.prize, x.g.token)}</span><span class="t-meta">${line}</span></a></li>`; }).join('')
          : `<li class="empty">No giveaways yet. The first one drops soon. <a href="#/new">Or start one yourself.</a></li>`;
        renderHosts($('#hosts'), list, 10);
      } catch (e) { $('#list').innerHTML = `<li class="empty">Couldn't reach X Layer: ${esc(errText(e))}</li>`; }
    }

    // ---------------- how it works ----------------
    function how() {
      main.innerHTML = `<div class="page"><h1>How the draw works</h1><p class="lede">Four steps. None of them depend on trusting the host, or us.</p>
        <ol class="steps" style="margin-top:2rem">
          <li><h3>The prize is locked</h3><p>OKB, USD₮0 or USDC goes into the Luckwire contract first. Once someone enters, the host can't take it back.</p></li>
          <li><h3>People enter</h3><p>With OKX Wallet, or the host pastes the replies from X and Luckwire pulls out the wallets. Every entry is public.</p></li>
          <li><h3>A future block sets the seed</h3><p>When entries close, Luckwire waits for a block that doesn't exist yet. Its hash, mixed with the entry list, is the seed.</p></li>
          <li><h3>A circuit picks</h3><p>The DRAW circuit on TapeOut, 24 chained steps and 5,160 NAND gates, computes seed mod entries. The winner is paid in the same transaction.</p></li>
        </ol>
        <div class="split" style="margin-top:2.5rem">
          <div class="gatebox" id="how-grid"></div>
          <div class="stack">
            <div class="card"><h2>Why a circuit?</h2><p class="muted" style="margin:0">A script can be swapped. A circuit taped out on TapeOut is fixed forever: anyone can call it with the same seed and get the same winner. Luckwire also checks the answer itself, so a prize can never get stuck.</p></div>
            <div class="card"><h2>What's onchain</h2>
              <dl class="kv" style="margin:0"><dt>DRAW circuit</dt><dd>#${C.drawCircuitId}, 40 inputs, 16 outputs, 5,160 gates</dd>
              <dt>Processor</dt><dd>${C.circuits ? `<a class="mono" href="${addrUrl(C.circuits)}" rel="noopener">${short(C.circuits)}</a>` : 'not set'}</dd>
              <dt>Contract</dt><dd>${C.luckwire ? `<a class="mono" href="${addrUrl(C.luckwire)}" rel="noopener">${short(C.luckwire)}</a>` : 'not set'}</dd>
              <dt>Fee</dt><dd>1% of each payout. Entering is free.</dd></dl></div>
          </div>
        </div></div>`;
      const g = GateGrid.mount($('#how-grid'), { cols: 72 }); g.shimmer(3);
    }

    // ---------------- dashboard ----------------
    async function dashboard() {
      main.innerHTML = `<div class="page">
        <h1>Dashboard</h1><p class="lede">Luckwire, live on X Layer.</p>
        <div class="dash" style="margin-top:1.6rem">
          <div class="tile"><div class="label"><span class="pulse"></span>Latest block</div><div class="big" id="d-block">…</div><div class="label" id="d-bt">&nbsp;</div></div>
          <div class="tile"><div class="label">Giveaways</div><div class="big" id="d-g">…</div><div class="label" id="d-open">&nbsp;</div></div>
          <div class="tile"><div class="label">Entries</div><div class="big" id="d-e">…</div><div class="label">across all giveaways</div></div>
          <div class="tile" style="background:var(--acc);color:#1A1038;border-color:var(--acc)"><div class="label" style="color:#1A1038;opacity:.75">Paid to winners</div><div class="big" id="d-p" style="font-size:clamp(1.4rem,2.6vw,2rem)">…</div><div class="label" style="color:#1A1038;opacity:.75" id="d-draws">&nbsp;</div></div>

          <div class="tile wide tall">
            <div style="display:flex;justify-content:space-between;align-items:center;gap:1rem;flex-wrap:wrap"><div><div class="label">The DRAW circuit, #${C.drawCircuitId}</div><h2 style="margin:.2rem 0 .6rem;font-size:1.5rem">5,160 NAND gates</h2></div><button class="btn small" id="d-run">Run a live draw</button></div>
            <div id="d-grid"></div>
            <div class="gate-legend"><span>24 bands = 24 steps</span><span><span class="gate-key"><i></i>seed bit 1</span> &nbsp;<span class="gate-key"><i class="zero"></i>seed bit 0</span></span></div>
            <pre class="record" id="d-rec">Press "Run a live draw" to call the real circuit on mainnet.
No wallet, no gas: it's a read.</pre>
          </div>
          <div class="tile wide"><div class="label">Giveaways by stage</div><div class="bars" id="d-bars"></div></div>
          <div class="tile wide"><div class="label">Activity</div><ul class="feed" id="d-feed"><li><i style="background:var(--soft)"></i>Loading…</li></ul></div>
        </div></div>`;
      const grid = GateGrid.mount($('#d-grid'), { cols: 86 }); grid.shimmer(11);
      // live block + time since
      const paintBlock = () => {
        if (!$('#d-block')) return;
        const n = window.LWLive.head(), at = window.LWLive.headAt();
        if (n && $('#d-block').dataset.n !== String(n)) { $('#d-block').dataset.n = n; $('#d-block').innerHTML = `<span class="flip">${n.toLocaleString('en')}</span>`; }
        $('#d-bt').textContent = at ? `${Math.round((Date.now() - at) / 1000)}s ago` : 'connecting…';
      };
      paintBlock(); every(paintBlock, 1000); offs.add(window.LWLive.on('block', paintBlock));
      // live: new chain events land in the feed and refresh the numbers
      offs.add(window.LWLive.on('event', () => { clearTimeout(dashT); dashT = setTimeout(() => location.hash === '#/dashboard' && fillDash(), 600); }));
      $('#d-run').addEventListener('click', async () => {
        const btn = $('#d-run'); btn.disabled = true;
        const seed = crypto.getRandomValues(new Uint32Array(1))[0] & 0xffffff, pool = 2 + (crypto.getRandomValues(new Uint32Array(1))[0] % 4999);
        $('#d-rec').textContent = `calling circuits.eval(${C.drawCircuitId}, ${packInput(seed, pool)}) on X Layer…`;
        const t0 = performance.now();
        const [r] = await Promise.all([runCircuit(seed, pool), grid.run(bitsOf(seed), 2400)]);
        $('#d-rec').textContent = JSON.stringify({ circuit: Number(C.drawCircuitId), processor: C.circuits ? short(C.circuits) : null, seed, entries: pool, input: packInput(seed, pool), output: r.out, check: `${seed} mod ${pool} = ${seed % pool}`, agrees: r.out === seed % pool, source: r.onchain ? 'X Layer mainnet, read live' : 'local fallback', ms: Math.round(performance.now() - t0) }, null, 2);
        btn.disabled = false;
      });
      fillDash();
    }
    let dashT;
    async function fillDash() {
      try {
        const { count, list } = await loadAll();
        if (!$('#d-g')) return; // left the page while loading
        const t = totals(list);
        countUp($('#d-g'), count); countUp($('#d-e'), t.entries);
        $('#d-p').textContent = Object.keys(t.paid).length ? Object.entries(t.paid).map(([k, v]) => `${fmtN(v)} ${k}`).join(' + ') : '0';
        $('#d-draws').textContent = `${t.draws} ${t.draws === 1 ? 'draw' : 'draws'} by the circuit`;
        const by = { open: 0, ready: 0, done: 0, cancelled: 0 };
        list.forEach((x) => { const c = stateOf(x)[0]; by[c || 'cancelled']++; });
        $('#d-open').textContent = `${by.open} open now`;
        const max = Math.max(1, ...Object.values(by));
        const rows = [['Open', by.open, 'var(--acc)'], ['Drawing', by.ready, 'var(--ink)'], ['Paid', by.done, 'var(--acc)'], ['Cancelled', by.cancelled, 'var(--muted)']];
        $('#d-bars').innerHTML = rows.map(([l, n, c]) => `<div class="bar-row"><span>${l}</span><div class="bar-track"><div class="bar-fill" style="background:${c}" data-w="${(n / max) * 100}"></div></div><b>${n}</b></div>`).join('');
        requestAnimationFrame(() => document.querySelectorAll('.bar-fill').forEach((b) => (b.style.width = b.dataset.w + '%')));
        const ev = [];
        list.forEach((x) => {
          ev.push({ k: x.id * 100, c: 'var(--ink)', t: `Giveaway “${esc(x.g.title)}” locked ${fmt(x.g.prize, x.g.token)}`, h: `#/g/${x.id}` });
          x.picks.forEach((p, i) => ev.push({ k: x.id * 100 + i + 1, c: 'var(--acc)', t: `${short(p.winner)} won ${fmt(p.amount, x.g.token)}`, h: `#/g/${x.id}` }));
        });
        ev.sort((a, b) => b.k - a.k);
        const liveText = (e) => ({ Entered: `${short(e.args.entrant)} entered giveaway #${e.args.id}`, Closed: `Entries locked on #${e.args.id} (${e.args.entries})`, Drawn: `${short(e.args.winner)} was drawn on #${e.args.id}`, Created: `New giveaway #${e.args.id}: “${esc(e.args.title)}”`, Cancelled: `Giveaway #${e.args.id} cancelled`, Rearmed: `Draw re-armed on #${e.args.id}`, CircuitFallback: `Circuit fallback on #${e.args.id}`, Owed: 'A payout is held for withdrawal' }[e.name] || e.name);
        const live = window.LWLive.feed().filter((e) => e.name !== 'Drawn' && e.name !== 'Created').slice(0, 8).map((e) => ({ c: 'var(--acc)', t: '<b>live</b> ' + liveText(e), h: e.args.id !== undefined ? `#/g/${e.args.id}` : '#/dashboard' }));
        ev.unshift(...live);
        $('#d-feed').innerHTML = ev.length ? ev.slice(0, 30).map((e, i) => `<li style="animation-delay:${i * 60}ms"><i style="background:${e.c}"></i><a href="${e.h}" style="color:inherit;text-decoration:none">${e.t}</a></li>`).join('')
          : `<li><i style="background:var(--acc)"></i>No giveaways yet. The circuit is live and waiting.</li>`;
      } catch (e) { const f = $('#d-feed'); if (f) f.innerHTML = `<li>${esc(errText(e))}</li>`; }
    }

    // ---------------- staged free picker ----------------
    const pack = (obj) => L.fair.encodeProof(obj.e, obj.w);
    const unpack = (str) => L.fair.decodeProof(str);
    const parseEntries = L.fair.parseEntries;
    const pickWinners = (entries, winners, blockHash) => L.fair.pickWinners(entries, winners, blockHash, runCircuit);
    const stepper = (n) => `<ol class="stepper">${['Drop entries', 'Seal the list', 'Catch a block', 'Circuit picks'].map((t, i) => `<li class="${i < n ? 'done' : i === n ? 'on' : ''}">${t}</li>`).join('')}</ol>`;
    const setStep = (n) => document.querySelectorAll('.stepper li').forEach((li, i) => { li.className = i < n ? 'done' : i === n ? 'on' : ''; });
    const chipHTML = (name, i) => `<span class="chip" style="animation-delay:${Math.min(i, 40) * 25}ms"><i style="background:${PAL[i % 3]}"></i>${esc(name)}</span>`;

    function pickForm() {
      if (!window.LWFlags.on('picker')) { main.innerHTML = '<div class="page"><h1>The free picker is taking a break</h1><p class="lede">Back shortly. Proof links you already have still work.</p></div>'; return; }
      main.innerHTML = `<div class="page">
        <h1>Pick a winner, provably.</h1>
        <p class="lede">Free, no wallet. Drop in your replies and watch the TapeOut circuit pick from a block nobody saw coming.</p>
        ${stepper(0)}
        <div class="split stage" id="stage">
          <form id="pick" class="card pk" novalidate>
            <div class="pk-head"><label for="pk-add">Add entries</label><span class="pk-count" id="pk-count" aria-live="polite">0 entries</span></div>
            <div class="pk-add"><input id="pk-add" type="text" placeholder="@handle or wallet" autocomplete="off" autocapitalize="none" autocorrect="off" spellcheck="false" enterkeyhint="enter"><button type="button" class="btn ink" id="pk-addbtn">Add</button></div>
            <p class="pk-hint">Type one, tap Add, type the next. Got a list? <button type="button" class="linkish" id="pk-paste">Paste it</button> or drop it in the box below.</p>
            <label class="pk-list">Your list <span class="hint">One per line. Duplicates are removed. Edit it freely.</span><textarea name="list" rows="6" required autocapitalize="none" autocorrect="off" spellcheck="false" placeholder="@ade_onchain&#10;@marble_mia&#10;@0xkofi"></textarea></label>
            <div class="pk-win"><span id="pk-wl">Winners</span><div class="num" role="group" aria-labelledby="pk-wl"><button type="button" data-d="-1" aria-label="Fewer winners">−</button><input name="winners" type="number" inputmode="numeric" min="1" max="20" value="1" aria-label="Number of winners"><button type="button" data-d="1" aria-label="More winners">+</button></div></div>
            <p class="err" id="perr" role="alert" style="margin:0"></p>
            <button class="btn big pk-go" type="submit">Seal the list and pick</button>
          </form>
          <div class="hopper" id="hopper"><div class="empty-h">Your entries drop in here as you type.</div></div>
        </div></div>`;
      const ta = $('textarea[name=list]'), hop = $('#hopper');
      let shown = [];
      const sync = () => {
        const e = parseEntries(ta.value);
        $('#pk-count').textContent = `${e.length.toLocaleString('en')} ${e.length === 1 ? 'entry' : 'entries'}`;
        if (!e.length) { hop.innerHTML = '<div class="empty-h">Your entries drop in here as you type.</div>'; shown = []; return; }
        if (e.length < shown.length || e.slice(0, shown.length).some((x, i) => x !== shown[i])) { hop.innerHTML = ''; shown = []; }
        const add = e.slice(shown.length, shown.length + 120);
        hop.querySelector('.empty-h')?.remove();
        hop.insertAdjacentHTML('beforeend', add.map((n, i) => chipHTML(n, i)).join(''));
        shown = e.slice(0, shown.length + add.length);
        let c = hop.querySelector('.count'); if (!c) { hop.insertAdjacentHTML('afterbegin', '<span class="count"></span>'); c = hop.querySelector('.count'); }
        c.textContent = e.length;
      };
      ta.addEventListener('input', sync);
      // quick add: one name at a time; the keyboard stays open between names
      const addIn = $('#pk-add');
      const splitNames = (v) => v.split(/[\n,;]+/).flatMap((p) => { p = p.trim(); return /^(?:[@]\S+|0x[0-9a-fA-F]+)(?:\s+(?:[@]\S+|0x[0-9a-fA-F]+))+$/.test(p) ? p.split(/\s+/) : [p]; }).filter(Boolean);
      const append = (names) => { if (!names.length) return; const cur = ta.value.replace(/\s+$/, ''); ta.value = (cur ? cur + '\n' : '') + names.join('\n'); sync(); };
      const addNow = () => { const names = splitNames(addIn.value); addIn.value = ''; append(names); addIn.focus(); };
      addIn.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); addNow(); } });
      addIn.addEventListener('paste', (e) => { const t = e.clipboardData && e.clipboardData.getData('text'); if (t && /[\n,]/.test(t)) { e.preventDefault(); append(splitNames(t)); } });
      const addBtn = $('#pk-addbtn');
      addBtn.addEventListener('pointerdown', (e) => e.preventDefault()); // keep the keyboard up
      addBtn.addEventListener('click', addNow);
      const pasteBtn = $('#pk-paste');
      if (!(navigator.clipboard && navigator.clipboard.readText)) pasteBtn.replaceWith('paste it');
      else pasteBtn.addEventListener('click', async () => { try { const t = await navigator.clipboard.readText(); if (t.trim()) { append(t.split(/\r?\n/).map((x) => x.trim()).filter(Boolean)); toast('Pasted from your clipboard.'); } else toast('Your clipboard is empty.'); } catch { toast('Allow clipboard access, or paste into the box below.', true); } });
      document.querySelectorAll('.pk-win [data-d]').forEach((b) => b.addEventListener('click', () => { const w = $('#pick').winners; w.value = Math.max(1, Math.min(20, (Number(w.value) || 1) + Number(b.dataset.d))); }));
      $('#pick').addEventListener('submit', async (ev) => {
        ev.preventDefault();
        const f = ev.target, err = $('#perr'); err.textContent = '';
        const entries = parseEntries(f.list.value), winners = Math.max(1, Math.min(20, Number(f.winners.value) || 1));
        if (entries.length < 2) return (err.textContent = 'Paste at least two entries, one per line.');
        if (entries.length > 2000) return (err.textContent = 'The free picker takes up to 2,000 entries. Start a full giveaway for more.');
        try { await runShow(entries, winners); } catch (e) { toast(errText(e), true); pickForm(); }
      });
    }

    async function runShow(entries, winners) {
      const listHash = ethers.keccak256(ethers.toUtf8Bytes(entries.join('\n')));
      // stage 2: seal
      setStep(1);
      $('#stage').innerHTML = `<div class="card"><div style="display:flex;align-items:center;gap:1rem"><span class="lock" id="lock">🔓</span><div><h2 style="margin:0">Sealing ${entries.length} entries</h2><p class="muted" style="margin:0">After this, nobody can add or remove a name.</p></div></div>
        <p class="label" style="margin:1.2rem 0 .4rem">List fingerprint</p><div class="seal" id="seal"><span class="cursor">&nbsp;</span></div></div>
        <div class="hopper" id="hopper">${entries.slice(0, 120).map(chipHTML).join('')}<span class="count">${entries.length}</span></div>`;
      const seal = $('#seal');
      for (let i = 2; i <= listHash.length; i += reduce() ? listHash.length : 2) { seal.innerHTML = esc(listHash.slice(0, i)) + '<span class="cursor">&nbsp;</span>'; await sleep(18); }
      seal.textContent = listHash; $('#lock').textContent = '🔒'; $('#lock').classList.add('shut');
      await sleep(600);
      // stage 3: catch a block
      setStep(2);
      const start = await read.getBlockNumber(); const target = start + 2;
      $('#stage').innerHTML = `<div class="card"><h2>Catching a fresh block</h2><p class="muted">The list is sealed at block ${start.toLocaleString('en')}. The seed comes from block ${target.toLocaleString('en')}, which doesn't exist yet. Nobody can know its hash in advance.</p>
        <div class="blocks" id="blocks"><div class="blk"><small>sealed at</small>${start.toLocaleString('en')}</div><div class="blk wait" id="b1"><small>next</small>…</div><div class="blk wait target" id="b2"><small>seed block</small>${target.toLocaleString('en')}</div></div>
        <p class="label">Block hash</p><div class="seal" id="bh">waiting…</div></div>
        <div class="gatebox" id="pgrid"></div>`;
      const grid = GateGrid.mount($('#pgrid'), { cols: 110 }); grid.shimmer(5);
      let block = null;
      for (let i = 0; i < 45 && !block; i++) {
        const n = await read.getBlockNumber().catch(() => start);
        if (n >= start + 1 && $('#b1').classList.contains('wait')) { $('#b1').classList.remove('wait'); $('#b1').innerHTML = `<small>mined</small>${(start + 1).toLocaleString('en')}`; }
        if (n >= target) block = await read.getBlock(target).catch(() => null);
        if (!block) await sleep(900);
      }
      if (!block) throw new Error('X Layer did not produce the seed block in time. Try again.');
      $('#b2').classList.remove('wait'); $('#b2').innerHTML = `<small>seed block, mined</small>${target.toLocaleString('en')}`;
      const bh = $('#bh');
      for (let k = 0; k < (reduce() ? 1 : 14); k++) { bh.textContent = '0x' + Array.from({ length: 64 }, () => '0123456789abcdef'[Math.floor(Math.random() * 16)]).join(''); await sleep(45); }
      bh.textContent = block.hash;
      await sleep(400);
      const data = await pack({ v: 1, e: entries, w: winners });
      sessionStorage.setItem('lw-show', `${target}/${data}`);
      grid.stopShimmer();
      location.hash = `#/pick/${target}/${data}`;
    }

    async function pickResult(blockNo, data) {
      const fresh = sessionStorage.getItem('lw-show') === `${blockNo}/${data}`; sessionStorage.removeItem('lw-show');
      main.innerHTML = `<div class="page">${stepper(3)}<p class="muted">Loading the draw…</p></div>`;
      let obj, block;
      try { obj = await unpack(data); block = await read.getBlock(blockNo); } catch { obj = null; }
      if (!obj || !block) { main.innerHTML = `<div class="page"><h1>This pick link is broken</h1><p class="lede">It may have been cut off when it was copied. Ask for the full link.</p><a class="btn" href="#/pick">Make a new pick</a></div>`; return; }
      const when = new Date(Number(block.timestamp) * 1000).toLocaleString('en', { dateStyle: 'medium', timeStyle: 'short' });
      main.innerHTML = `<div class="page">
        ${fresh ? stepper(3) : ''}
        <p class="status done">Picked at X Layer block ${blockNo.toLocaleString('en')}, ${esc(when)}</p>
        <div class="gv" style="margin-top:1rem">
          <div>
            <h1 id="r-h">The circuit is picking…</h1>
            <div class="reel" id="reel"><div class="reel-track" id="reel-track"></div></div>
            <div id="more"></div>
            <div class="actions" id="r-act" hidden>
              <a class="btn" id="r-tweet" target="_blank" rel="noopener">Post the result on X</a>
              <button class="btn ghost" id="copy">Copy proof link</button>
              <a class="btn ghost" href="#/pick">New pick</a>
            </div>
            <section class="card" id="r-proof" hidden></section>
          </div>
          <div class="stack"><div class="gatebox" id="r-grid"></div><div id="board"></div></div>
        </div>
        <section class="card" style="margin-top:1.6rem"><h2>All ${obj.e.length} entries</h2><ol class="mono" id="entrants"></ol></section></div>`;
      const grid = GateGrid.mount($('#r-grid'), { cols: 100 });
      const { listHash, picks, allOnchain } = await pickWinners(obj.e, obj.w, block.hash);
      const first = picks[0];
      // the reel: spins through the entries and lands on the winner
      const pool = obj.e.length, rows = [];
      const spin = reduce() ? 1 : Math.min(40, 18 + pool);
      for (let i = 0; i < spin; i++) rows.push(obj.e[(first.position + 7 * i + 3) % pool]);
      rows.push(first.name);
      $('#reel-track').innerHTML = rows.map((n) => `<div>${esc(n)}</div>`).join('');
      await grid.run(bitsOf(first.seed), fresh ? 2400 : 1400);
      const track = $('#reel-track'), h = track.firstElementChild.getBoundingClientRect().height;
      const dist = (rows.length - 1) * h, dur = reduce() ? 0 : fresh ? 3200 : 2000, t0 = performance.now();
      await new Promise((res) => { const f = (t) => { const p = Math.min(1, (t - t0) / (dur || 1)); const e = 1 - Math.pow(1 - p, 4); track.style.transform = `translateY(${-dist * e}px)`; if (p < 1) requestAnimationFrame(f); else res(); }; requestAnimationFrame(f); });
      $('#r-h').textContent = picks.length === 1 ? 'The winner is' : 'The winners are';
      confetti();
      if (picks.length > 1) $('#more').innerHTML = picks.slice(1).map((p, i) => `<div class="prize" style="font-size:clamp(1.6rem,5vw,2.6rem);background:var(--card);color:var(--ink);border-color:var(--edge);margin-top:1rem">${i + 2}. ${esc(p.name)}</div>`).join('');
      Theatre.mount($('#board'), { seed: first.seed, pool: first.pool, caption: `entry #${first.position + 1}`, names: obj.e }).play();
      const tweet = `picked ${picks.length === 1 ? 'the winner' : picks.length + ' winners'} from ${pool} entries with @luck_wire, anyone can check the draw:`;
      $('#r-tweet').href = `https://x.com/intent/post?text=${encodeURIComponent(tweet)}&url=${encodeURIComponent(location.href)}`;
      $('#r-act').hidden = false;
      $('#copy').addEventListener('click', () => navigator.clipboard.writeText(location.href).then(() => toast('Proof link copied.')));
      const pr = $('#r-proof'); pr.hidden = false;
      pr.innerHTML = `<h2>Check it yourself</h2><dl class="kv">
        <dt>Entries</dt><dd>${pool}, sealed before the seed block existed</dd>
        <dt>Fingerprint</dt><dd class="mono">${listHash}</dd>
        <dt>Seed block</dt><dd class="mono">${blockNo}: ${block.hash}</dd>
        <dt>Seed</dt><dd class="mono">${first.seed.toLocaleString('en')} mod ${first.pool} = ${first.out}</dd>
        <dt>Circuit</dt><dd>${allOnchain ? `TapeOut DRAW circuit #${C.drawCircuitId}, run live on X Layer just now <span class="check yes">✓</span>` : 'seed mod entries (the circuit was not reachable, so this used the same rule locally)'}</dd></dl>
        <p class="muted" style="margin:0;font-size:.92rem">A free pick proves the math. It can't prove the host didn't try again with a fresh link, so compare the time above with the giveaway post. A full Luckwire giveaway locks entries onchain first, which rules that out.</p>`;
      $('#entrants').innerHTML = obj.e.map((e, i) => `<li${picks.some((p) => p.position === i) ? ' class="won"' : ''}>${esc(e)}</li>`).join('');
    }

    return { home, giveaways, how, dashboard, pickForm, pickResult, clearTimers };
  };
})();
