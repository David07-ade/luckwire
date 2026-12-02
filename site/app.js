/* Luckwire front end: plain JS + ethers v6 UMD. No build step, so it can be
   served from any static host (DeWEB / TapeKit included). */
(() => {
  'use strict';
  const C = window.LUCKWIRE;
  const { ethers } = window;
  const ZERO = ethers.ZeroAddress;
  const STATUS = ['Open', 'Closed', 'Done', 'Cancelled'];

  const LW_ABI = [
    'function count() view returns (uint256)',
    'function giveaway(uint256) view returns (tuple(address host,address token,uint128 prize,uint64 closesAt,uint64 seedBlock,uint16 fee,uint8 winnersWanted,uint8 status,bytes32 entriesHash,string title,string link) g, uint256 entries, uint256 drawn)',
    'function picks(uint256) view returns (tuple(address winner,uint32 position,uint24 seed,uint16 pool,uint16 output,bool circuitVerified,uint128 amount)[])',
    'function entrants(uint256,uint256,uint256) view returns (address[])',
    'function entered(uint256,address) view returns (bool)',
    'function owed(address,address) view returns (uint256)',
    'function feeBps() view returns (uint16)',
    'function circuitInput(uint256,uint256) pure returns (bytes)',
    'function create(address token,uint256 amount,uint8 winners,uint64 closesAt,string title,string link) payable returns (uint256)',
    'function enter(uint256)',
    'function addEntries(uint256,address[])',
    'function close(uint256)',
    'function draw(uint256) returns (address)',
    'function cancel(uint256)',
    'function withdraw(address)',
    'event Created(uint256 indexed id, address indexed host, address token, uint256 prize, uint8 winners, uint64 closesAt, string title, string link)',
    'error NotHost()', 'error NotOwner()', 'error BadParams()', 'error WrongStatus()', 'error TooEarly()',
    'error EntriesClosed()', 'error Full()', 'error AlreadyEntered()', 'error TransferFailed()', 'error Reentrancy()', 'error LowGas()',
  ];
  const CIRCUITS_ABI = ['function eval(uint256 id, bytes inputs) view returns (bytes)'];
  const ERC20_ABI = [
    'function approve(address,uint256) returns (bool)',
    'function allowance(address,address) view returns (uint256)',
    'function balanceOf(address) view returns (uint256)',
  ];
  const ERR_TEXT = {
    NotHost: 'Only the host of this giveaway can do that.',
    BadParams: 'Check the prize, winners and end time and try again.',
    WrongStatus: 'This giveaway has moved on. Refresh to see where it is now.',
    TooEarly: 'Too early. Wait for the next block and try again.',
    EntriesClosed: 'Entries for this giveaway are closed.',
    Full: 'This giveaway has reached 65,535 entries.',
    AlreadyEntered: 'This wallet is already entered.',
    TransferFailed: 'The token transfer failed. Check your balance and approval.',
    LowGas: 'The draw needs more gas. Raise the gas limit to at least 14.5M and try again.',
  };

  const read = new ethers.JsonRpcProvider(C.rpc, C.chainId, { staticNetwork: true });
  const lwRead = C.luckwire ? new ethers.Contract(C.luckwire, LW_ABI, read) : null;
  const circuitsRead = C.circuits ? new ethers.Contract(C.circuits, CIRCUITS_ABI, read) : null;
  const lwIface = new ethers.Interface(LW_ABI);

  // ---- tiny helpers ------------------------------------------------------
  const $ = (s, el = document) => el.querySelector(s);
  const main = $('#main');
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const short = (a) => a.slice(0, 6) + '…' + a.slice(-4);
  const tokenOf = (addr) => C.tokens.find((t) => t.address.toLowerCase() === addr.toLowerCase()) || { symbol: 'tokens', address: addr, decimals: 18 };
  const fmt = (amount, token) => {
    const t = tokenOf(token);
    const n = Number(ethers.formatUnits(amount, t.decimals));
    const s = n >= 100 ? n.toLocaleString('en', { maximumFractionDigits: 2 }) : n.toLocaleString('en', { maximumSignificantDigits: 4 });
    return `${s} ${t.symbol}`;
  };
  const txUrl = (h) => `${C.explorer}/tx/${h}`;
  const addrUrl = (a) => `${C.explorer}/address/${a}`;
  const pageUrl = (id) => `${location.origin}${location.pathname}#/g/${id}`;
  function until(ts) {
    let s = Math.max(0, Number(ts) - Math.floor(Date.now() / 1000));
    const d = Math.floor(s / 86400); s -= d * 86400;
    const h = Math.floor(s / 3600); s -= h * 3600;
    const m = Math.floor(s / 60); s -= m * 60;
    if (d) return `${d}d ${h}h`;
    if (h) return `${h}h ${m}m`;
    return `${m}m ${String(s).padStart(2, '0')}s`;
  }
  let toastTimer;
  function toast(msg, bad = false) {
    const t = $('#toast');
    t.textContent = msg; t.className = 'show' + (bad ? ' bad' : '');
    clearTimeout(toastTimer); toastTimer = setTimeout(() => (t.className = ''), bad ? 7000 : 4000);
  }
  function errText(e) {
    const data = e?.data || e?.info?.error?.data || e?.error?.data;
    if (data && typeof data === 'string') {
      try { const p = lwIface.parseError(data); if (p && ERR_TEXT[p.name]) return ERR_TEXT[p.name]; } catch { /* not ours */ }
    }
    const m = e?.shortMessage || e?.reason || e?.message || String(e);
    for (const k of Object.keys(ERR_TEXT)) if (m.includes(k)) return ERR_TEXT[k];
    if (/user (rejected|denied)|ACTION_REJECTED/i.test(m)) return 'You cancelled the request in your wallet.';
    if (/insufficient funds/i.test(m)) return 'Not enough OKB in this wallet for the prize plus gas.';
    return m.length > 160 ? m.slice(0, 160) + '…' : m;
  }

  // ---- wallet ------------------------------------------------------------
  let account = null;
  const injected = () => window.okxwallet || window.ethereum || null;

  async function connect() {
    const eth = injected();
    if (!eth) {
      toast('No wallet found. Install OKX Wallet, or open this page in the OKX Wallet app browser.', true);
      throw new Error('no wallet');
    }
    const [a] = await eth.request({ method: 'eth_requestAccounts' });
    const want = '0x' + C.chainId.toString(16);
    const have = await eth.request({ method: 'eth_chainId' });
    if (have !== want) {
      try {
        await eth.request({ method: 'wallet_switchEthereumChain', params: [{ chainId: want }] });
      } catch (e) {
        if (e.code !== 4902 && e?.data?.originalError?.code !== 4902) throw e;
        await eth.request({
          method: 'wallet_addEthereumChain',
          params: [{ chainId: want, chainName: C.chainName, rpcUrls: [C.rpc], blockExplorerUrls: [C.explorer], nativeCurrency: { name: 'OKB', symbol: 'OKB', decimals: 18 } }],
        });
      }
    }
    setAccount(ethers.getAddress(a));
    return account;
  }
  function setAccount(a) {
    account = a;
    $('#connect').textContent = a ? short(a) : 'Connect wallet';
  }
  async function signer() {
    if (!account) await connect();
    const bp = new ethers.BrowserProvider(injected(), 'any');
    return bp.getSigner(account);
  }
  async function send(label, fn) {
    toast(`${label}: confirm in your wallet…`);
    const tx = await fn();
    toast(`${label}: waiting for X Layer…`);
    const rc = await tx.wait();
    if (rc.status !== 1) throw new Error(`${label} failed`);
    return rc;
  }
  $('#connect').addEventListener('click', () => connect().then(render).catch((e) => e.message !== 'no wallet' && toast(errText(e), true)));
  const eth0 = injected();
  if (eth0?.on) {
    eth0.on('accountsChanged', (a) => { setAccount(a[0] ? ethers.getAddress(a[0]) : null); render(); });
  }
  if (eth0) eth0.request({ method: 'eth_accounts' }).then((a) => a[0] && setAccount(ethers.getAddress(a[0]))).catch(() => {});

  // ---- the draw tape -----------------------------------------------------
  // The DRAW circuit is 24 chained STEP circuits. Step i takes seed bit (23-i)
  // and computes rem = (2*rem + bit) mod pool. The last remainder is the winner.
  function tapeSteps(seed, pool) {
    const out = []; let rem = 0;
    for (let i = 23; i >= 0; i--) { const bit = (seed >> i) & 1; rem = (2 * rem + bit) % pool; out.push({ bit, rem }); }
    return out;
  }
  function tapeHTML(seed, pool, lit) {
    const steps = tapeSteps(seed, pool);
    return `<div class="tape" aria-label="The DRAW circuit: 24 steps, seed ${seed} mod ${pool}">
      <div class="tape-cells">${steps.map((s, i) => `<div class="cell${lit ? ' on' : ''}${i === 23 ? ' last' : ''}" data-i="${i}" title="step ${i + 1}: bit ${s.bit}, remainder ${s.rem}"><span class="bit">${s.bit}</span><span>${s.rem > 999 ? '…' : s.rem}</span></div>`).join('')}</div>
      <div class="tape-read"><span>seed <b>${seed}</b> mod entries <b>${pool}</b></span><span>position <b>${steps[23].rem}</b></span></div>
    </div>`;
  }
  async function playTape(root) {
    const cells = [...root.querySelectorAll('.cell')];
    cells.forEach((c) => c.classList.remove('on'));
    const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
    for (const c of cells) { c.classList.add('on'); if (!reduce) await new Promise((r) => setTimeout(r, 55)); }
  }

  // ---- views -------------------------------------------------------------
  function notDeployed() {
    main.innerHTML = `<h1>Giveaways nobody can rig.</h1><p class="lede">Luckwire is being wired up on X Layer. Check back shortly.</p>`;
  }

  async function home() {
    main.innerHTML = `
      <h1>Giveaways nobody can rig.</h1>
      <p class="lede">Lock the prize onchain, collect entries from your X post, and let a TapeOut circuit pick the winner. Anyone can re-run the draw and get the same answer.</p>
      <div class="actions">
        <a class="btn big" href="#/new">Start a giveaway</a>
        <a class="btn ghost" href="#how">How the draw works</a>
      </div>
      <div id="last-draw"></div>
      <h2>Giveaways</h2>
      <ul class="rows" id="list"><li class="empty">Loading giveaways from X Layer…</li></ul>
      <h2 id="how">How it works</h2>
      <ol class="steps">
        <li><div><h3>The host locks the prize</h3><p>OKB, USD₮0 or USDC goes into the Luckwire contract when the giveaway is created. Once anyone enters, the host can't take it back.</p></div></li>
        <li><div><h3>People enter</h3><p>Entrants join with OKX Wallet, or the host adds the wallets that replied to the X post. Every entry is public onchain.</p></div></li>
        <li><div><h3>Entries close and the seed is set</h3><p>The seed comes from the hash of a block that didn't exist yet when entries closed, mixed with the full entry list. Nobody can know it in advance.</p></div></li>
        <li><div><h3>A circuit picks the winner</h3><p>Luckwire's DRAW circuit on TapeOut, built from 5,160 NAND gates, computes seed mod entries. The prize goes to the winner automatically, and the proof stays onchain.</p></div></li>
      </ol>`;
    try {
      const n = Number(await lwRead.count());
      const ids = [...Array(Math.min(n, 25))].map((_, i) => n - 1 - i);
      const rows = await Promise.all(ids.map(async (id) => [id, await lwRead.giveaway(id)]));
      const list = $('#list');
      if (!rows.length) { list.innerHTML = `<li class="empty">No giveaways yet. <a href="#/new">Start the first one.</a></li>`; return; }
      list.innerHTML = rows.map(([id, [g, entries, drawn]]) => `
        <li><a href="#/g/${id}">
          <span class="r-title">${esc(g.title || 'Giveaway #' + id)}</span>
          <span class="r-prize">${fmt(g.prize, g.token)}</span>
          <span class="r-meta">${stateLine(g, entries, drawn)}</span>
        </a></li>`).join('');
      const done = rows.find(([, [g]]) => Number(g.status) === 2);
      if (done) {
        const [id] = done;
        const p = (await lwRead.picks(id))[0];
        const el = $('#last-draw');
        el.innerHTML = tapeHTML(Number(p.seed), Number(p.pool), false) +
          `<p class="small">The latest draw: <a href="#/g/${id}">${esc(done[1][0].title)}</a>. Each cell is one step of the circuit, and the last one is the winner's position.</p>`;
        playTape(el);
      }
    } catch (e) {
      $('#list').innerHTML = `<li class="empty">Couldn't reach X Layer: ${esc(errText(e))}. Refresh to try again.</li>`;
    }
  }

  function stateLine(g, entries, drawn) {
    const s = Number(g.status);
    const n = Number(entries);
    const who = `${n} ${n === 1 ? 'entry' : 'entries'}`;
    if (s === 0 && Number(g.closesAt) * 1000 > Date.now()) return `${who}, closes in ${until(g.closesAt)}`;
    if (s === 0) return `${who}, entries closed, waiting for the draw`;
    if (s === 1) return `${who}, drawing ${Number(drawn)} of ${Number(g.winnersWanted)} winners`;
    if (s === 2) return `${who}, ${Number(g.winnersWanted)} ${Number(g.winnersWanted) === 1 ? 'winner' : 'winners'} paid`;
    return 'Cancelled, prize returned to the host';
  }

  // ---- create ------------------------------------------------------------
  function createView() {
    main.innerHTML = `
      <h1>Start a giveaway</h1>
      <p class="lede">The prize is locked when you create it. After that, the circuit decides.</p>
      <form id="create" novalidate>
        <label>What are you giving away?
          <input name="title" maxlength="120" required placeholder="10 USD₮0 for one follower">
        </label>
        <div>
          <span style="font-weight:600">Prize</span>
          <div class="row2" style="margin-top:.35rem">
            <input name="amount" inputmode="decimal" required placeholder="10" aria-label="Prize amount">
            <select name="token" aria-label="Prize token">${C.tokens.map((t) => `<option value="${t.address}">${t.symbol}</option>`).join('')}</select>
          </div>
        </div>
        <label>Number of winners <span class="hint">The prize is split equally.</span>
          <input name="winners" type="number" min="1" max="20" value="1" required>
        </label>
        <fieldset style="border:0;padding:0;margin:0">
          <legend style="font-weight:600;margin-bottom:.35rem">Entries close in</legend>
          <div class="choice">
            ${[['1h', 3600], ['6h', 21600], ['24h', 86400], ['3 days', 259200], ['7 days', 604800]].map(([l, s], i) =>
              `<input type="radio" name="dur" id="d${s}" value="${s}" ${i === 2 ? 'checked' : ''}><label for="d${s}">${l}</label>`).join('')}
          </div>
        </fieldset>
        <label>Link to your X post <span class="hint">Optional. Shown on the giveaway page.</span>
          <input name="link" type="url" maxlength="200" placeholder="https://x.com/you/status/…">
        </label>
        <p class="small" id="feeline"></p>
        <p class="err" id="formerr" role="alert"></p>
        <div class="actions" style="margin-top:0"><button class="btn big" type="submit">Lock prize and create</button></div>
      </form>`;
    lwRead.feeBps().then((b) => {
      $('#feeline').textContent = Number(b) ? `Luckwire keeps ${Number(b) / 100}% of each payout. Entrants pay nothing beyond network gas.` : 'No platform fee.';
    }).catch(() => {});
    $('#create').addEventListener('submit', onCreate);
  }

  async function onCreate(ev) {
    ev.preventDefault();
    const f = ev.target; const err = $('#formerr'); err.textContent = '';
    const btn = f.querySelector('button[type=submit]');
    const title = f.title.value.trim();
    const link = f.link.value.trim();
    const token = tokenOf(f.token.value);
    const winners = Number(f.winners.value);
    let amount;
    try { amount = ethers.parseUnits(f.amount.value.trim().replace(',', '.'), token.decimals); } catch { amount = 0n; }
    if (!title) return (err.textContent = 'Give the giveaway a title so entrants know what it is.');
    if (amount <= 0n) return (err.textContent = `Enter the prize amount in ${token.symbol}.`);
    if (!(winners >= 1 && winners <= 20)) return (err.textContent = 'Pick between 1 and 20 winners.');
    if (link && !/^https:\/\/(x|twitter)\.com\//i.test(link)) return (err.textContent = 'The link should be an x.com post link.');
    const closesAt = Math.floor(Date.now() / 1000) + Number(f.dur.value);
    btn.disabled = true;
    try {
      const s = await signer();
      const lw = new ethers.Contract(C.luckwire, LW_ABI, s);
      if (token.address !== ZERO) {
        const erc = new ethers.Contract(token.address, ERC20_ABI, s);
        if ((await erc.balanceOf(account)) < amount) throw new Error(`This wallet doesn't hold ${fmt(amount, token.address)}.`);
        if ((await erc.allowance(account, C.luckwire)) < amount) await send('Allow the prize transfer', () => erc.approve(C.luckwire, amount));
      }
      const rc = await send('Create giveaway', () => lw.create(token.address, amount, winners, closesAt, title, link, { value: token.address === ZERO ? amount : 0n }));
      const log = rc.logs.map((l) => { try { return lwIface.parseLog(l); } catch { return null; } }).find((x) => x && x.name === 'Created');
      toast('Giveaway created. Share it on X.');
      location.hash = `#/g/${log.args.id}`;
    } catch (e) {
      if (e.message !== 'no wallet') err.textContent = errText(e);
    } finally { btn.disabled = false; }
  }

  // ---- giveaway page -----------------------------------------------------
  let tick;
  async function giveawayView(id) {
    main.innerHTML = `<p class="small">Loading giveaway #${id}…</p>`;
    let g, entries, drawn, picks, head;
    try {
      [[g, entries, drawn], picks, head] = await Promise.all([lwRead.giveaway(id), lwRead.picks(id), read.getBlockNumber()]);
    } catch {
      main.innerHTML = `<h1>Giveaway not found</h1><p class="lede">There's no giveaway #${esc(id)} on Luckwire yet.</p><a class="btn" href="#/">See all giveaways</a>`;
      return;
    }
    const s = Number(g.status);
    const n = Number(entries);
    const open = s === 0 && Number(g.closesAt) * 1000 > Date.now();
    const isHost = account && account.toLowerCase() === g.host.toLowerCase();
    const mine = account ? await lwRead.entered(id, account) : false;
    const wanted = Number(g.winnersWanted);

    let status, cls;
    if (open) { status = `Entries open, closing in <span id="cd">${until(g.closesAt)}</span>`; cls = 'open'; }
    else if (s === 0) { status = 'Entries closed. Lock them in to start the draw.'; cls = 'ready'; }
    else if (s === 1 && head <= Number(g.seedBlock)) { status = `Waiting for seed block ${g.seedBlock}`; cls = 'ready'; }
    else if (s === 1) { status = `Ready to draw winner ${Number(drawn) + 1} of ${wanted}`; cls = 'ready'; }
    else if (s === 2) { status = wanted === 1 ? 'Winner picked and paid' : 'Winners picked and paid'; cls = 'done'; }
    else { status = 'Cancelled. The prize went back to the host.'; cls = ''; }

    const shareText = s === 2
      ? `The winner of "${g.title}" was picked by a circuit on X Layer, and anyone can re-run the draw. #Luckwire @XLayerOfficial`
      : `I'm giving away ${fmt(g.prize, g.token)}. The prize is locked onchain and a TapeOut circuit picks the winner. Enter here:`;
    const share = `https://x.com/intent/post?text=${encodeURIComponent(shareText)}&url=${encodeURIComponent(pageUrl(id))}`;

    main.innerHTML = `
      <p class="status ${cls}">${status}</p>
      <h1 style="max-width:none">${esc(g.title || 'Giveaway #' + id)}</h1>
      <p class="prize">${fmt(g.prize, g.token)}</p>
      <dl class="facts">
        <div><dt>Entries</dt><dd>${n.toLocaleString('en')}</dd></div>
        <div><dt>Winners</dt><dd>${wanted}</dd></div>
        <div><dt>Host</dt><dd><a class="mono" href="${addrUrl(g.host)}" rel="noopener">${short(g.host)}</a></dd></div>
      </dl>
      ${g.link ? `<p><a href="${esc(g.link)}" rel="noopener nofollow">See the X post</a></p>` : ''}
      <div class="actions" id="act"></div>
      <div id="host"></div>
      <div id="result"></div>
      <section class="panel">
        <h2>Entries</h2>
        <ol class="small mono" id="entrants"></ol>
        <p class="small" style="margin:.75rem 0 0">Entry list fingerprint <span class="mono">${g.entriesHash}</span></p>
      </section>`;

    const act = $('#act');
    if (open) {
      act.innerHTML = mine
        ? `<p class="check yes" style="margin:0">You're in. Good luck.</p>`
        : `<button class="btn big gold" id="enter">Enter with OKX Wallet</button>`;
      act.insertAdjacentHTML('beforeend', `<a class="btn ghost" href="${share}" target="_blank" rel="noopener">Share on X</a>`);
      $('#enter')?.addEventListener('click', () => run(() => doTx('Enter', (lw) => lw.enter(id)), id));
      clearInterval(tick);
      tick = setInterval(() => { const cd = $('#cd'); if (!cd) return clearInterval(tick); cd.textContent = until(g.closesAt); if (Number(g.closesAt) * 1000 <= Date.now()) { clearInterval(tick); render(); } }, 1000);
    } else if (s === 0) {
      act.innerHTML = `<button class="btn big" id="close">Lock entries</button><span class="small">Anyone can do this now that entries are closed.</span>`;
      $('#close').addEventListener('click', () => run(() => doTx('Lock entries', (lw) => lw.close(id)), id));
    } else if (s === 1) {
      const ready = head > Number(g.seedBlock);
      act.innerHTML = `<button class="btn big gold" id="draw" ${ready ? '' : 'disabled'}>Draw winner ${Number(drawn) + 1} of ${wanted}</button><span class="small">${ready ? 'Anyone can run the draw. It costs about $0.03 in gas.' : 'The seed block arrives in a few seconds.'}</span>`;
      $('#draw').addEventListener('click', () => run(() => doTx('Draw', (lw) => lw.draw(id, { gasLimit: 15_000_000 })), id));
      if (!ready) setTimeout(() => location.hash === `#/g/${id}` && render(), 3000);
    } else if (s === 2) {
      act.innerHTML = `<a class="btn" href="${share}" target="_blank" rel="noopener">Share the result on X</a>`;
    }

    if (isHost && open) hostPanel(id, n);
    if (isHost && s === 0 && !open && n === 0) {
      $('#host').innerHTML = `<section class="panel"><h2>Nobody has entered yet</h2><p>You can cancel and take the prize back.</p><button class="btn" id="cancel">Cancel and refund</button></section>`;
      $('#cancel').addEventListener('click', () => run(() => doTx('Cancel', (lw) => lw.cancel(id)), id));
    }

    if (picks.length) results(id, g, picks);
    loadEntrants(id, n, picks.map((p) => p.winner.toLowerCase()));
  }

  function hostPanel(id, n) {
    $('#host').innerHTML = `
      <section class="panel">
        <h2>You're the host</h2>
        <p>Paste the wallet addresses people replied with. Luckwire picks out every 0x address and skips duplicates.</p>
        <textarea id="paste" aria-label="Wallet addresses" placeholder="0x… one per line, or paste the replies as they are"></textarea>
        <div class="actions">
          <button class="btn" id="add">Add entries</button>
          <button class="btn ghost" id="closenow">Close entries now</button>
          ${n === 0 ? '<button class="btn ghost" id="cancel">Cancel and refund</button>' : ''}
        </div>
      </section>`;
    $('#add').addEventListener('click', () => {
      const found = [...new Set(($('#paste').value.match(/0x[a-fA-F0-9]{40}/g) || []).map((a) => ethers.getAddress(a.toLowerCase())))];
      if (!found.length) return toast('No wallet addresses found in that text.', true);
      run(async () => {
        for (let i = 0; i < found.length; i += 200) {
          const chunk = found.slice(i, i + 200);
          await doTx(`Add ${chunk.length} entries`, (lw) => lw.addEntries(id, chunk));
        }
      }, id);
    });
    $('#closenow').addEventListener('click', () => run(() => doTx('Close entries', (lw) => lw.close(id)), id));
    $('#cancel')?.addEventListener('click', () => run(() => doTx('Cancel', (lw) => lw.cancel(id)), id));
  }

  async function loadEntrants(id, n, won = []) {
    const ol = $('#entrants');
    if (!n) { ol.outerHTML = '<p class="small" style="margin:0">No entries yet.</p>'; return; }
    const list = await lwRead.entrants(id, 0, 500);
    ol.innerHTML = list.map((a) => { const l = a.toLowerCase(); const c = won.includes(l) ? 'won' : account && l === account.toLowerCase() ? 'me' : ''; return `<li${c ? ` class="${c}"` : ''}>${a}${c === 'won' ? ' (winner)' : ''}</li>`; }).join('') +
      (n > 500 ? `<li>…and ${n - 500} more</li>` : '');
  }

  function results(id, g, picks) {
    $('#result').innerHTML = `
      <section class="panel">
        <h2>${picks.length === 1 ? 'Winner' : 'Winners'}</h2>
        <ol class="winners">${picks.map((p, k) => `
          <li class="winner" data-k="${k}">
            <div class="winner-head">
              <a class="winner-addr" href="${addrUrl(p.winner)}" rel="noopener">${short(p.winner)}</a>
              <span class="winner-amt">${fmt(p.amount, g.token)}</span>
            </div>
            <span class="small">Entry #${Number(p.position) + 1} of the ${Number(p.pool)} still in the draw</span>
            <details class="proof">
              <summary>Check this draw yourself</summary>
              ${tapeHTML(Number(p.seed), Number(p.pool), true)}
              <dl>
                <dt>Seed block</dt><dd class="mono">${g.seedBlock}</dd>
                <dt>Block hash</dt><dd class="mono" data-f="bh">loading…</dd>
                <dt>Seed</dt><dd class="mono">keccak(block hash, ${id}, ${k}, entry fingerprint) → ${Number(p.seed)} <span class="check" data-f="seedok"></span></dd>
                <dt>Circuit</dt><dd>TapeOut DRAW circuit #${C.drawCircuitId} <a class="mono" href="${addrUrl(C.circuits)}" rel="noopener">${short(C.circuits)}</a></dd>
                <dt>Output</dt><dd class="mono">${Number(p.output)} = winner's position <span class="check ${p.circuitVerified ? 'yes' : 'no'}">${p.circuitVerified ? 'circuit agreed at draw time' : 'circuit was unavailable at draw time'}</span></dd>
              </dl>
              <button class="btn ghost" data-run>Run the circuit again now</button>
              <p class="check" data-f="rerun" style="margin:.75rem 0 0"></p>
            </details>
          </li>`).join('')}
        </ol>
      </section>`;

    read.getBlock(Number(g.seedBlock)).then((b) => {
      document.querySelectorAll('[data-f=bh]').forEach((el) => (el.textContent = b?.hash || 'pruned by this RPC'));
      if (!b) return;
      picks.forEach((p, k) => {
        const h = ethers.keccak256(ethers.AbiCoder.defaultAbiCoder().encode(['bytes32', 'uint256', 'uint256', 'bytes32'], [b.hash, id, k, g.entriesHash]));
        const seed = Number(BigInt(h) & 0xffffffn);
        const el = document.querySelector(`.winner[data-k="${k}"] [data-f=seedok]`);
        el.textContent = seed === Number(p.seed) ? 'matches' : 'does not match';
        el.classList.add(seed === Number(p.seed) ? 'yes' : 'no');
      });
    }).catch(() => {});

    document.querySelectorAll('[data-run]').forEach((btn) => btn.addEventListener('click', async () => {
      const li = btn.closest('.winner'); const p = picks[Number(li.dataset.k)];
      const out = li.querySelector('[data-f=rerun]');
      btn.disabled = true; out.className = 'check'; out.textContent = 'Running 5,160 NAND gates on X Layer…';
      try {
        const input = await lwRead.circuitInput(p.seed, p.pool);
        const [o] = await Promise.all([circuitsRead.eval(C.drawCircuitId, input), playTape(li)]);
        const v = parseInt(o.slice(2, 4), 16) | (parseInt(o.slice(4, 6), 16) << 8);
        const ok = v === Number(p.output);
        out.className = 'check ' + (ok ? 'yes' : 'no');
        out.textContent = ok ? `The circuit returned ${v} again. Same winner.` : `The circuit returned ${v}, not ${Number(p.output)}.`;
      } catch (e) { out.className = 'check no'; out.textContent = errText(e); }
      btn.disabled = false;
    }));
  }

  async function doTx(label, fn) {
    const s = await signer();
    const lw = new ethers.Contract(C.luckwire, LW_ABI, s);
    await send(label, () => fn(lw));
    toast(`${label}: done.`);
  }
  async function run(fn, id) {
    document.querySelectorAll('#act button, #host button').forEach((b) => (b.disabled = true));
    try { await fn(); } catch (e) { if (e.message !== 'no wallet') toast(errText(e), true); }
    if (location.hash === `#/g/${id}`) giveawayView(id);
  }

  // ---- router ------------------------------------------------------------
  function render() {
    clearInterval(tick);
    if (!lwRead) return notDeployed();
    const h = location.hash;
    const m = h.match(/^#\/g\/(\d+)$/);
    if (m) return giveawayView(Number(m[1]));
    if (h === '#/new') return createView();
    return home().then(() => h === '#how' && $('#how')?.scrollIntoView());
  }
  window.addEventListener('hashchange', () => {
    if (location.hash === '#how') { $('#how')?.scrollIntoView({ behavior: 'smooth' }); return; }
    render(); main.focus({ preventScroll: true }); window.scrollTo(0, 0);
  });
  if (C.luckwire) $('#foot-addrs').innerHTML = `Contract <a class="mono" href="${addrUrl(C.luckwire)}" rel="noopener">${short(C.luckwire)}</a>.`;
  render();
})();
