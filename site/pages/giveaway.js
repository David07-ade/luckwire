/* Giveaway pages: create a giveaway, and the giveaway page (enter, host
   tools, draw, results, proof, winner card). Installed by app.js. */
(() => {
  'use strict';
  window.LWGiveawayPages = function install(L) {
    const { main, C, ethers, read, lwRead, lwIface, coder, runCircuit, Theatre } = L;
    const { $, esc, short, tokenOf, fmt, addrUrl, pageUrl, until, errText, confetti } = window.LWU;
    const W = window.LWWallet, S = window.LWStore, N = window.LWNotify;
    const ZERO = ethers.ZeroAddress;
    const toast = (m, bad) => N.toast(m, bad ? 'bad' : 'info');
    const ERC20_ABI = L.ERC20_ABI, LW_ABI = L.LW_ABI;
    const render = () => L.render();
    let tick, unlive, liveT, busy = false;
    const clear = () => { clearInterval(tick); unlive?.(); unlive = null; };

    // ---- create ------------------------------------------------------------
    function createView() {
      // feature flag: new giveaways can be paused without a redeploy
      if (!window.LWFlags.on('create')) { main.innerHTML = `<div class="page"><h1>New giveaways are paused</h1><p class="lede">We're making a quick fix. Giveaways already running are safe in the contract and still draw as normal.</p><a class="btn" href="#/giveaways">See running giveaways</a></div>`; return; }
      main.innerHTML = `
        <div class="split">
          <div>
            <h1>Start a giveaway</h1>
            <p class="lede">The prize is locked when you create it. After that, the circuit decides.</p>
            <form id="create" class="card" novalidate>
              <label>What are you giving away?<input name="title" maxlength="120" required placeholder="10 USD₮0 for one follower"></label>
              <div><span style="font-weight:750">Prize</span>
                <div class="row2" style="margin-top:.35rem">
                  <input name="amount" inputmode="decimal" required placeholder="10" aria-label="Prize amount">
                  <select name="token" aria-label="Prize token">${C.tokens.map((t) => `<option value="${t.address}">${t.symbol}</option>`).join('')}</select>
                </div>
              </div>
              <label>Number of winners <span class="hint">The prize is split equally.</span><input name="winners" type="number" min="1" max="20" value="1" required></label>
              <fieldset style="border:0;padding:0;margin:0"><legend style="font-weight:750;margin-bottom:.4rem">Entries close in</legend>
                <div class="choice">${[['1h', 3600], ['6h', 21600], ['24h', 86400], ['3 days', 259200], ['7 days', 604800]].map(([l, s], i) => `<input type="radio" name="dur" id="d${s}" value="${s}" ${i === 2 ? 'checked' : ''}><label for="d${s}">${l}</label>`).join('')}</div>
              </fieldset>
              <label>Link to your X post <span class="hint">Optional. Shown on the giveaway page.</span><input name="link" type="url" maxlength="200" placeholder="https://x.com/you/status/…"></label>
              <p class="muted" id="feeline" style="margin:0"></p>
              <p class="err" id="formerr" role="alert" style="margin:0"></p>
              <div><button class="btn big" type="submit">Lock prize and create</button></div>
            </form>
          </div>
          <div class="stack" style="padding-top:5.5rem">
            <div class="note"><b>Why lock the prize?</b> Your followers can see it's really there, and it pays the winner automatically. No more "did anyone actually get paid?"</div>
            <div class="note"><b>Collecting entries from replies?</b> After creating, paste the replies on your giveaway page. Luckwire pulls out every wallet address and skips duplicates.</div>
          </div>
        </div>`;
      lwRead.feeBps().then((b) => { $('#feeline').textContent = Number(b) ? `Luckwire keeps ${Number(b) / 100}% of each payout. Entering is free apart from network gas.` : 'No platform fee.'; }).catch(() => {});
      $('#create').addEventListener('submit', onCreate);
    }
    async function onCreate(ev) {
      ev.preventDefault();
      const f = ev.target; const err = $('#formerr'); err.textContent = '';
      const btn = f.querySelector('button[type=submit]');
      const title = f.title.value.trim(), link = f.link.value.trim();
      const token = tokenOf(f.token.value), winners = Number(f.winners.value);
      let amount; try { amount = ethers.parseUnits(f.amount.value.trim().replace(',', '.'), token.decimals); } catch { amount = 0n; }
      if (!title) return (err.textContent = 'Give the giveaway a title so entrants know what it is.');
      if (amount <= 0n) return (err.textContent = `Enter the prize amount in ${token.symbol}.`);
      if (!(winners >= 1 && winners <= 20)) return (err.textContent = 'Pick between 1 and 20 winners.');
      if (link && !/^https:\/\/(x|twitter)\.com\//i.test(link)) return (err.textContent = 'The link should be an x.com post link.');
      const closesAt = Math.floor(Date.now() / 1000) + Number(f.dur.value);
      btn.disabled = true;
      try {
        const s = await W.signer(); const lw = new ethers.Contract(C.luckwire, LW_ABI, s);
        if (token.address === ZERO && (await s.provider.getBalance(W.account())) < amount + ethers.parseEther('0.0005')) throw new Error(`Not enough OKB. You need ${fmt(amount, ZERO)} for the prize plus a little for gas.`);
        if (token.address !== ZERO) {
          const erc = new ethers.Contract(token.address, ERC20_ABI, s);
          if ((await erc.balanceOf(W.account())) < amount) throw new Error(`This wallet doesn't hold ${fmt(amount, token.address)}.`);
          if ((await erc.allowance(W.account(), C.luckwire)) < amount) await W.send('Allow the prize transfer', () => erc.approve(C.luckwire, amount));
        }
        const rc = await W.send('Create giveaway', () => lw.create(token.address, amount, winners, closesAt, title, link, { value: token.address === ZERO ? amount : 0n }));
        const log = rc.logs.map((l) => { try { return lwIface.parseLog(l); } catch { return null; } }).find((x) => x && x.name === 'Created');
        N.follow(Number(log.args.id), 'host'); S.invalidate(Number(log.args.id)); toast('Giveaway created. Share it on X.');
        location.hash = `#/g/${log.args.id}`;
      } catch (e) { if (e.message !== 'no wallet') err.textContent = errText(e); } finally { btn.disabled = false; }
    }

    // ---- giveaway page -----------------------------------------------------

    // quiet: a live refresh (someone entered...) updates in place, no loading flash, scroll kept
    async function giveawayView(id, justDrew = false, quiet = false) {
      const keepY = quiet ? scrollY : null;
      if (!justDrew && !quiet) main.innerHTML = `<p class="muted">Loading giveaway #${id}…</p>`;
      // live: re-render when a chain event touches this giveaway (someone enters, draws...)
      unlive?.(); unlive = window.LWLive.on('event', (e) => {
        if (busy || Number(e.args.id) !== id || location.hash !== `#/g/${id}`) return;
        clearTimeout(liveT); liveT = setTimeout(() => giveawayView(id, e.name === 'Drawn', true), 400);
      });
      let g, entries, drawn, picks, head;
      try { ({ g, entries, drawn, picks } = await S.getOne(id, { force: justDrew })); head = await read.getBlockNumber(); }
      catch { main.innerHTML = `<h1>Giveaway not found</h1><p class="lede">There's no giveaway #${esc(id)} on Luckwire yet.</p><a class="btn" href="#/">See all giveaways</a>`; return; }
      const s = Number(g.status), n = Number(entries), wanted = Number(g.winnersWanted);
      const open = s === 0 && Number(g.closesAt) * 1000 > Date.now();
      const isHost = W.account() && W.account().toLowerCase() === g.host.toLowerCase();
      const myIndex = W.account() && n ? await myPosition(id, n) : -1;
      // small giveaways: show who is in the draw on the draw card (positions match entrants until the 2nd pick)
      const names = n && n <= 24 && picks.length <= 1 ? await lwRead.entrants(id, 0, n).then((l) => l.map((a) => short(a))).catch(() => null) : null;

      let status, cls;
      if (open) { status = `Entries open, closing in <span id="cd">${until(g.closesAt)}</span>`; cls = 'open'; }
      else if (s === 0) { status = 'Entries closed. Lock them to start the draw.'; cls = 'ready'; }
      else if (s === 1 && head <= Number(g.seedBlock)) { status = `Waiting for seed block ${g.seedBlock}`; cls = 'ready'; }
      else if (s === 1) { status = `Ready to draw winner ${Number(drawn) + 1} of ${wanted}`; cls = 'ready'; }
      else if (s === 2) { status = wanted === 1 ? 'Winner picked and paid' : 'Winners picked and paid'; cls = 'done'; }
      else { status = 'Cancelled. The prize went back to the host.'; cls = ''; }

      // /g/{id} is a share link: X shows a card with the prize, entries and (after the draw) the winner
      const shareUrl = `${location.origin}/g/${id}`;
      const shareText = s !== 2 ? `I'm giving away ${fmt(g.prize, g.token)}. The prize is locked onchain and a TapeOut circuit picks the winner. Enter here:`
        : picks.length === 1 ? `${short(picks[0].winner)} won ${fmt(picks[0].amount, g.token)} in "${g.title}". Paid in the same transaction as the draw, and anyone can re-run it and get the same winner:`
        : `${picks.length} winners just got paid in "${g.title}". Each one was picked by a circuit on X Layer, and anyone can re-run the draw:`;
      const share = `https://x.com/intent/post?text=${encodeURIComponent(shareText)}&url=${encodeURIComponent(shareUrl)}`;

      main.innerHTML = `
        <div class="gv">
          <div>
            <p class="status ${cls}">${status}</p>
            <h1>${esc(g.title || 'Giveaway #' + id)}</h1>
            <div class="prize">${fmt(g.prize, g.token)}</div>
            <dl class="facts">
              <div><dt>Entries</dt><dd>${n.toLocaleString('en')}</dd></div>
              <div><dt>Winners</dt><dd>${wanted}</dd></div>
              <div><dt>Host</dt><dd><a class="mono" href="${addrUrl(g.host)}" rel="noopener">${short(g.host)}</a></dd></div>
            </dl>
            ${g.link ? `<p><a href="${esc(g.link)}" rel="noopener nofollow">See the X post</a></p>` : ''}
            <div id="ticket"></div>
            <div class="actions" id="act"></div>
            <div id="host"></div>
            <div id="result"></div>
            <section class="card" style="margin-top:1.6rem">
              <h2>Entries</h2>
              <ol class="mono" id="entrants"></ol>
              <p class="muted" style="margin:.8rem 0 0;font-size:.88rem">Entry list fingerprint <span class="mono">${g.entriesHash}</span></p>
            </section>
          </div>
          <div><div id="board"></div><p class="muted" id="board-note" style="margin-top:.8rem;font-size:.92rem"></p></div>
        </div>`;

      // the lucky ticket
      if (myIndex >= 0 && s !== 3) {
        const won = picks.find((p) => p.winner.toLowerCase() === W.account().toLowerCase());
        const left = wanted - picks.length;
        const odds = won ? 'Winner' : s === 2 ? 'Not this time' : `1 in ${Math.max(1, Math.round((n - picks.length) / Math.max(1, left)))}`;
        $('#ticket').innerHTML = `<div class="ticket" style="${won ? 'background:var(--ink);color:var(--paper)' : ''}"><div class="no">#${String(myIndex + 1).padStart(4, '0')}</div><div class="odds">${won ? 'You' : 'Your odds'}<b>${odds}</b></div><div>Your lucky ticket</div></div>`;
      }

      const act = $('#act');
      if (open) {
        act.innerHTML = myIndex >= 0 ? `<a class="btn" href="${share}" target="_blank" rel="noopener">Tell your followers</a>`
          : `<button class="btn big" id="enter">Enter with OKX Wallet</button><a class="btn ghost" href="${share}" target="_blank" rel="noopener">Share on X</a>`;
        $('#enter')?.addEventListener('click', () => run(async () => { await doTx('Enter', (lw) => lw.enter(id)); N.follow(id, 'entrant'); }, id));
        clearInterval(tick);
        tick = setInterval(() => { const cd = $('#cd'); if (!cd) return clearInterval(tick); cd.textContent = until(g.closesAt); if (Number(g.closesAt) * 1000 <= Date.now()) { clearInterval(tick); render(); } }, 1000);
      } else if (s === 0) {
        act.innerHTML = `<button class="btn big" id="close">Lock entries</button><span class="muted">Anyone can do this now.</span>`;
        $('#close').addEventListener('click', () => run(() => doTx('Lock entries', (lw) => lw.close(id)), id));
      } else if (s === 1) {
        const ready = head > Number(g.seedBlock);
        act.innerHTML = `<button class="btn big" id="draw" ${ready ? '' : 'disabled'}>Draw winner ${Number(drawn) + 1} of ${wanted}</button><span class="muted">${ready ? 'Anyone can run the draw. It costs about $0.03 in gas.' : 'The seed block arrives in a few seconds.'}</span>`;
        $('#draw').addEventListener('click', () => run(() => doTx('Draw', (lw) => lw.draw(id, { gasLimit: 15_000_000 })), id, true));
        if (!ready) setTimeout(() => location.hash === `#/g/${id}` && render(), 3000);
      } else if (s === 2) {
        act.innerHTML = `<a class="btn" href="${share}" target="_blank" rel="noopener">Share the result on X</a>`;
      }

      if (isHost && open) hostPanel(id, n);
      if (isHost && s === 0 && !open && n === 0) {
        $('#host').innerHTML = `<section class="card"><h2>Nobody entered</h2><p>You can cancel and take the prize back.</p><button class="btn" id="cancel">Cancel and refund</button></section>`;
        $('#cancel').addEventListener('click', () => run(() => doTx('Cancel', (lw) => lw.cancel(id)), id));
      }

      // the board: latest draw, or an idle preview
      const last = picks[picks.length - 1];
      if (last) {
        const th = Theatre.mount($('#board'), { seed: Number(last.seed), pool: Number(last.pool), caption: `winner ${picks.length} of ${wanted}`, names: picks.length === 1 ? names : null });
        $('#board-note').textContent = 'Each of the 24 seed bits is one step of the TapeOut circuit. The highlight shows the running position; where it stops is the winner.';
        if (justDrew) { $('#board').scrollIntoView({ behavior: 'smooth', block: 'center' }); th.play().then(confetti); } else th.show();
        results(id, g, picks);
      } else {
        Theatre.mount($('#board'), { seed: 0, pool: Math.max(1, n), caption: 'waiting for the draw', names });
        $('#board-note').textContent = 'When the draw runs, the circuit reads the 24 seed bits one step at a time and stops on the winner.';
      }
      const le = loadEntrants(id, n, picks.map((p) => p.winner.toLowerCase()));
      if (keepY != null) { await le.catch(() => {}); scrollTo(0, keepY); }
    }

    async function myPosition(id, n) {
      if (!(await lwRead.entered(id, W.account()))) return -1;
      const list = await lwRead.entrants(id, 0, Math.min(n, 2000));
      return list.findIndex((a) => a.toLowerCase() === W.account().toLowerCase());
    }

    function hostPanel(id, n) {
      $('#host').innerHTML = `
        <section class="card">
          <h2>You're the host</h2>
          <p>Paste the replies to your X post. Luckwire picks out every 0x address and skips duplicates.</p>
          <textarea id="paste" aria-label="Replies or wallet addresses" placeholder="Paste replies here, as they are"></textarea>
          <div class="actions" style="margin-bottom:0">
            <button class="btn" id="add">Add entries</button>
            <button class="btn ghost" id="closenow">Close entries now</button>
            ${n === 0 ? '<button class="btn ghost" id="cancel">Cancel and refund</button>' : ''}
          </div>
        </section>`;
      $('#add').addEventListener('click', () => {
        const found = [...new Set(($('#paste').value.match(/0x[a-fA-F0-9]{40}/g) || []).map((a) => ethers.getAddress(a.toLowerCase())))];
        if (!found.length) return toast('No wallet addresses found in that text.', true);
        run(async () => { for (let i = 0; i < found.length; i += 200) { const c = found.slice(i, i + 200); await doTx(`Add ${c.length} entries`, (lw) => lw.addEntries(id, c)); } }, id);
      });
      $('#closenow').addEventListener('click', () => run(() => doTx('Close entries', (lw) => lw.close(id)), id));
      $('#cancel')?.addEventListener('click', () => run(() => doTx('Cancel', (lw) => lw.cancel(id)), id));
    }

    async function loadEntrants(id, n, won = []) {
      const ol = $('#entrants');
      if (!n) { ol.outerHTML = '<p class="muted" style="margin:0">No entries yet.</p>'; return; }
      const list = await lwRead.entrants(id, 0, 500);
      ol.innerHTML = list.map((a) => { const l = a.toLowerCase(); const c = won.includes(l) ? 'won' : W.account() && l === W.account().toLowerCase() ? 'me' : ''; return `<li${c ? ` class="${c}"` : ''}>${a}${c === 'won' ? ' (winner)' : ''}</li>`; }).join('') + (n > 500 ? `<li>…and ${n - 500} more</li>` : '');
    }

    function results(id, g, picks) {
      $('#result').innerHTML = `
        <section class="card" style="margin-top:1.6rem">
          <h2>${picks.length === 1 ? 'Winner' : 'Winners'}</h2>
          <ol class="winners">${picks.map((p, k) => `
            <li class="winner" data-k="${k}">
              <div class="winner-head"><a class="winner-addr" href="${addrUrl(p.winner)}" rel="noopener">${short(p.winner)}</a><span class="winner-amt">${fmt(p.amount, g.token)}</span></div>
              <span class="muted" style="font-size:.92rem">Entry #${Number(p.position) + 1}, picked from the ${Number(p.pool)} still in the draw</span>
              <div class="actions" style="margin:.7rem 0 0"><button class="btn small ghost" data-card>Download winner card</button></div>
              <details class="proof">
                <summary>Check this draw yourself</summary>
                <dl>
                  <dt>Seed block</dt><dd class="mono">${g.seedBlock}</dd>
                  <dt>Block hash</dt><dd class="mono" data-f="bh">loading…</dd>
                  <dt>Seed</dt><dd class="mono">keccak(block hash, ${id}, ${k}, entry fingerprint) → ${Number(p.seed)} <span class="check" data-f="seedok"></span></dd>
                  <dt>Circuit</dt><dd>TapeOut DRAW circuit #${C.drawCircuitId} ${C.circuits ? `<a class="mono" href="${addrUrl(C.circuits)}" rel="noopener">${short(C.circuits)}</a>` : ''}</dd>
                  <dt>Output</dt><dd class="mono">${Number(p.output)} = winner's position <span class="check ${p.circuitVerified ? 'yes' : 'no'}">${p.circuitVerified ? 'circuit agreed at draw time' : 'circuit was unavailable at draw time'}</span></dd>
                </dl>
                <button class="btn small" data-run>Run the circuit again now</button>
                <p class="check" data-f="rerun" style="margin:.75rem 0 0"></p>
              </details>
            </li>`).join('')}</ol>
        </section>`;
      read.getBlock(Number(g.seedBlock)).then((b) => {
        document.querySelectorAll('[data-f=bh]').forEach((el) => (el.textContent = b?.hash || 'pruned by this RPC'));
        if (!b) return;
        picks.forEach((p, k) => {
          const seed = L.fair.drawSeed(b.hash, id, k, g.entriesHash);
          const el = document.querySelector(`.winner[data-k="${k}"] [data-f=seedok]`);
          el.textContent = seed === Number(p.seed) ? 'matches' : 'does not match'; el.classList.add(seed === Number(p.seed) ? 'yes' : 'no');
        });
      }).catch(() => {});
      document.querySelectorAll('[data-run]').forEach((btn) => btn.addEventListener('click', async () => {
        const li = btn.closest('.winner'); const p = picks[Number(li.dataset.k)]; const out = li.querySelector('[data-f=rerun]');
        btn.disabled = true; out.className = 'check'; out.textContent = 'Running 5,160 NAND gates on X Layer…';
        const th = Theatre.mount($('#board'), { seed: Number(p.seed), pool: Number(p.pool), caption: `winner ${Number(li.dataset.k) + 1}` });
        if (innerWidth < 900) $('#board').scrollIntoView({ behavior: 'smooth', block: 'center' });
        const [r] = await Promise.all([runCircuit(Number(p.seed), Number(p.pool)), th.play()]);
        const ok = r.out === Number(p.output);
        out.className = 'check ' + (ok ? 'yes' : 'no');
        out.textContent = ok ? `The circuit returned ${r.out} again. Same winner.` : `The circuit returned ${r.out}, not ${Number(p.output)}.`;
        btn.disabled = false;
      }));
      document.querySelectorAll('[data-card]').forEach((btn) => btn.addEventListener('click', () => {
        const p = picks[Number(btn.closest('.winner').dataset.k)];
        winnerCard({ who: short(p.winner), amount: fmt(p.amount, g.token), title: g.title, url: pageUrl(`#/g/${id}`).replace(/^https?:\/\//, '') });
      }));
    }

    async function doTx(label, fn) { const s = await W.signer(); const lw = new ethers.Contract(C.luckwire, LW_ABI, s); await W.send(label, () => fn(lw)); toast(`${label}: done.`); }
    async function run(fn, id, drew = false) {
      const clicked = document.activeElement;
      if (clicked && clicked.tagName === 'BUTTON') clicked.textContent = drew ? 'Running the circuit…' : 'Working…';
      if (drew) { $('#board')?.classList.add('busy'); const n = $('#board-note'); if (n) n.textContent = 'Running 5,160 NAND gates on X Layer. Confirm in your wallet, then the circuit picks.'; }
      document.querySelectorAll('#act button, #host button').forEach((b) => (b.disabled = true));
      let ok = true; busy = true;
      try { await fn(); } catch (e) { ok = false; if (e.message !== 'no wallet') toast(errText(e), true); }
      busy = false; S.invalidate(id);
      if (location.hash === `#/g/${id}`) giveawayView(id, drew && ok, true); // refresh in place, no loading flash
    }

    // ---- winner card (PNG for X) --------------------------------------------
    function winnerCard({ who, amount, title, url }) {
      const W = 1200, H = 675, cv = document.createElement('canvas'); cv.width = W; cv.height = H;
      const x = cv.getContext('2d'); const INK = '#1A1038';
      x.fillStyle = '#F5F3FA'; x.fillRect(0, 0, W, H);
      x.fillStyle = INK; x.beginPath(); x.arc(980, 330, 300, 0, Math.PI * 2); x.fill();
      // clover
      x.save(); x.translate(960, 320); x.scale(1.9, 1.9); x.lineWidth = 8; x.strokeStyle = INK; x.lineJoin = 'round';
      [[-45, '#FFFFFF'], [45, '#FF6A1F'], [135, '#FFFFFF'], [225, '#FFFFFF']].forEach(([r, c]) => {
        x.save(); x.rotate(r * Math.PI / 180); x.fillStyle = c; x.beginPath(); x.moveTo(-33, -26); x.lineTo(-33, -48); x.arc(0, -48, 33, Math.PI, 0); x.lineTo(33, -26); x.closePath(); x.fill(); x.stroke();
        x.beginPath(); x.arc(0, -89, 10, 0, Math.PI * 2); x.fill(); x.stroke(); x.restore();
      });
      x.fillStyle = '#fff'; x.beginPath(); x.arc(0, 0, 13, 0, Math.PI * 2); x.fill(); x.stroke(); x.restore();
      x.fillStyle = INK; x.font = "800 44px 'Bricolage Grotesque', sans-serif"; x.fillText(who, 80, 150);
      x.font = "800 112px 'Bricolage Grotesque', sans-serif"; x.fillText('won', 80, 270);
      x.font = "800 96px 'Bricolage Grotesque', sans-serif";
      const tw = x.measureText(amount).width; x.fillStyle = '#FF6A1F'; x.strokeStyle = '#FF6A1F'; x.lineWidth = 6;
      x.beginPath(); x.roundRect(70, 300, tw + 40, 120, 22); x.fill(); x.stroke(); x.fillStyle = INK; x.fillText(amount, 90, 395);
      x.font = "600 34px 'Bricolage Grotesque', sans-serif"; x.fillText((title || '').slice(0, 44), 80, 500);
      x.font = "500 26px 'Bricolage Grotesque', sans-serif"; x.fillStyle = '#5B5577';
      x.fillText('Picked by a TapeOut circuit on X Layer. Anyone can re-run the draw.', 80, 560);
      x.fillText(url.slice(0, 70), 80, 600);
      cv.toBlob((b) => { const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = 'luckwire-winner.png'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); });
    }

      return { createView, giveawayView, clear };
    };
})();
