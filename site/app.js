/* Luckwire front end: plain JS + ethers v6 UMD, no build step, so it can be
   served from any static host (DeWEB / TapeKit included). */
(() => {
  'use strict';
  const C = window.LUCKWIRE;
  const { ethers } = window;
  const ZERO = ethers.ZeroAddress;
  const coder = ethers.AbiCoder.defaultAbiCoder();

  const LW_ABI = [
    'function count() view returns (uint256)',
    'function giveaway(uint256) view returns (tuple(address host,address token,uint128 prize,uint64 closesAt,uint64 seedBlock,uint16 fee,uint8 winnersWanted,uint8 status,bytes32 entriesHash,string title,string link) g, uint256 entries, uint256 drawn)',
    'function picks(uint256) view returns (tuple(address winner,uint32 position,uint24 seed,uint16 pool,uint16 output,bool circuitVerified,uint128 amount)[])',
    'function entrants(uint256,uint256,uint256) view returns (address[])',
    'function entered(uint256,address) view returns (bool)',
    'function feeBps() view returns (uint16)',
    'function circuitInput(uint256,uint256) pure returns (bytes)',
    'function create(address token,uint256 amount,uint8 winners,uint64 closesAt,string title,string link) payable returns (uint256)',
    'function enter(uint256)',
    'function addEntries(uint256,address[])',
    'function close(uint256)',
    'function draw(uint256) returns (address)',
    'function cancel(uint256)',
    'event Created(uint256 indexed id, address indexed host, address token, uint256 prize, uint8 winners, uint64 closesAt, string title, string link)',
    'error NotHost()', 'error NotOwner()', 'error BadParams()', 'error WrongStatus()', 'error TooEarly()',
    'error EntriesClosed()', 'error Full()', 'error AlreadyEntered()', 'error TransferFailed()', 'error Reentrancy()', 'error LowGas()',
  ];
  const CIRCUITS_ABI = ['function eval(uint256 id, bytes inputs) view returns (bytes)'];
  const ERC20_ABI = ['function approve(address,uint256) returns (bool)', 'function allowance(address,address) view returns (uint256)', 'function balanceOf(address) view returns (uint256)'];
  const ERR_TEXT = {
    NotHost: 'Only the host of this giveaway can do that.',
    BadParams: 'Check the prize, winners and end time and try again.',
    WrongStatus: 'This giveaway has moved on. Refresh to see where it is now.',
    TooEarly: 'Too early. Wait a few seconds for the next block and try again.',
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

  // ---- helpers -----------------------------------------------------------
  const $ = (s, el = document) => el.querySelector(s);
  const main = $('#main');
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const short = (a) => a.slice(0, 6) + '…' + a.slice(-4);
  const tokenOf = (addr) => C.tokens.find((t) => t.address.toLowerCase() === addr.toLowerCase()) || { symbol: 'tokens', address: addr, decimals: 18 };
  const num = (amount, token) => Number(ethers.formatUnits(amount, tokenOf(token).decimals));
  const fmtN = (n) => (n >= 100 ? n.toLocaleString('en', { maximumFractionDigits: 2 }) : n.toLocaleString('en', { maximumSignificantDigits: 4 }));
  const fmt = (amount, token) => `${fmtN(num(amount, token))} ${tokenOf(token).symbol}`;
  const addrUrl = (a) => `${C.explorer}/address/${a}`;
  const pageUrl = (hash) => `${location.origin}${location.pathname}${hash}`;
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
    if (data && typeof data === 'string') { try { const p = lwIface.parseError(data); if (p && ERR_TEXT[p.name]) return ERR_TEXT[p.name]; } catch { /* not ours */ } }
    const m = e?.shortMessage || e?.reason || e?.message || String(e);
    for (const k of Object.keys(ERR_TEXT)) if (m.includes(k)) return ERR_TEXT[k];
    if (/user (rejected|denied)|ACTION_REJECTED/i.test(m)) return 'You cancelled the request in your wallet.';
    if (/insufficient funds/i.test(m)) return 'Not enough OKB in this wallet for the prize plus gas.';
    return m.length > 160 ? m.slice(0, 160) + '…' : m;
  }
  function confetti() {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const box = document.createElement('div'); box.className = 'confetti';
    const cols = ['#2F5BFF', '#FF7A1A', '#22D3A0', '#FFD23F', '#FF4F9A'];
    box.innerHTML = Array.from({ length: 70 }, (_, i) =>
      `<i style="left:${(i * 37) % 100}%;background:${cols[i % 5]};--dx:${((i * 53) % 200) - 100}px;--r:${(i * 97) % 720}deg;animation-delay:${(i % 10) * 40}ms"></i>`).join('');
    document.body.appendChild(box); setTimeout(() => box.remove(), 2600);
  }
  const outOf = (hex) => parseInt(hex.slice(2, 4), 16) | (parseInt(hex.slice(4, 6), 16) << 8);
  const packInput = (seed, pool) => { const v = BigInt(seed) | (BigInt(pool) << 24n); return '0x' + [0, 1, 2, 3, 4].map((i) => Number((v >> BigInt(8 * i)) & 0xffn).toString(16).padStart(2, '0')).join(''); };
  async function runCircuit(seed, pool) {
    if (!circuitsRead) return { out: seed % pool, onchain: false };
    try { return { out: outOf(await circuitsRead.eval(C.drawCircuitId, packInput(seed, pool))), onchain: true }; }
    catch { return { out: seed % pool, onchain: false }; }
  }

  // ---- wallet ------------------------------------------------------------
  let account = null;
  const injected = () => window.okxwallet || window.ethereum || null;
  async function connect() {
    const eth = injected();
    if (!eth) { toast('No wallet found. Open this page in the OKX Wallet app, or install OKX Wallet.', true); throw new Error('no wallet'); }
    const [a] = await eth.request({ method: 'eth_requestAccounts' });
    const want = '0x' + C.chainId.toString(16);
    if ((await eth.request({ method: 'eth_chainId' })) !== want) {
      try { await eth.request({ method: 'wallet_switchEthereumChain', params: [{ chainId: want }] }); }
      catch (e) {
        if (e.code !== 4902 && e?.data?.originalError?.code !== 4902) throw e;
        await eth.request({ method: 'wallet_addEthereumChain', params: [{ chainId: want, chainName: C.chainName, rpcUrls: [C.rpc], blockExplorerUrls: [C.explorer], nativeCurrency: { name: 'OKB', symbol: 'OKB', decimals: 18 } }] });
      }
    }
    setAccount(ethers.getAddress(a));
    return account;
  }
  function setAccount(a) { account = a; $('#connect').textContent = a ? short(a) : 'Connect'; }
  async function signer() { if (!account) await connect(); return new ethers.BrowserProvider(injected(), 'any').getSigner(account); }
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
  if (eth0?.on) eth0.on('accountsChanged', (a) => { setAccount(a[0] ? ethers.getAddress(a[0]) : null); render(); });
  if (eth0) eth0.request({ method: 'eth_accounts' }).then((a) => a[0] && setAccount(ethers.getAddress(a[0]))).catch(() => {});

  // ---- data --------------------------------------------------------------
  let cache = null;
  async function loadAll() {
    if (cache && Date.now() - cache.at < 15000) return cache;
    const n = Number(await lwRead.count());
    const ids = [...Array(Math.min(n, 60))].map((_, i) => n - 1 - i);
    const list = await Promise.all(ids.map(async (id) => {
      const [g, entries, drawn] = await lwRead.giveaway(id);
      const picks = Number(drawn) ? await lwRead.picks(id) : [];
      return { id, g, entries: Number(entries), drawn: Number(drawn), picks };
    }));
    cache = { at: Date.now(), count: n, list };
    return cache;
  }
  function stateOf(x) {
    const s = Number(x.g.status);
    if (s === 0 && Number(x.g.closesAt) * 1000 > Date.now()) return ['open', `${x.entries} ${x.entries === 1 ? 'entry' : 'entries'}, closes in ${until(x.g.closesAt)}`];
    if (s === 0) return ['ready', `${x.entries} entries, waiting for the draw`];
    if (s === 1) return ['ready', `${x.entries} entries, drawing ${x.drawn} of ${Number(x.g.winnersWanted)}`];
    if (s === 2) return ['done', `${x.entries} entries, ${Number(x.g.winnersWanted)} paid`];
    return ['', 'Cancelled, prize returned'];
  }
  function totals(list) {
    const paid = {}; let entries = 0, draws = 0;
    for (const x of list) {
      entries += x.entries;
      for (const p of x.picks) { draws++; const sym = tokenOf(x.g.token).symbol; paid[sym] = (paid[sym] || 0) + num(p.amount, x.g.token); }
    }
    return { paid, entries, draws };
  }

  // ---- views -------------------------------------------------------------
  function notDeployed() {
    main.innerHTML = `<section class="hero"><div><h1>Giveaways nobody can <span class="sticker">rig.</span></h1><p class="lede">Luckwire is being wired up on X Layer. Meanwhile, try the free picker.</p><div class="actions"><a class="btn big" href="#/pick">Pick a winner for free</a></div></div><div class="hero-art" id="hero-th"></div></section>`;
    const th = Theatre.mount($('#hero-th'), { seed: 11295915, pool: 14, caption: 'demo' }); th.play();
  }

  async function home() {
    main.innerHTML = `
      <section class="hero">
        <div>
          <h1>Giveaways nobody can <span class="sticker">rig.</span></h1>
          <p class="lede">Lock the prize onchain, let your X followers enter, and a TapeOut circuit picks the winner. Anyone can re-run the draw and get the same answer.</p>
          <div class="actions">
            <a class="btn big" href="#/new">Start a giveaway</a>
            <a class="btn big ghost" href="#/pick">Pick a winner for free</a>
          </div>
        </div>
        <div class="hero-art"><div id="hero-th"></div></div>
      </section>
      <section class="wall" id="wall" aria-label="Live numbers">
        <div class="stat"><b id="w-g">…</b>giveaways</div>
        <div class="stat"><b id="w-e">…</b>entries</div>
        <div class="stat"><b id="w-p">…</b>paid out</div>
      </section>
      <div class="ticker" id="ticker" hidden><div class="ticker-track" id="ticker-track"></div></div>
      <h2 id="how">How the draw works</h2>
      <ol class="steps">
        <li><h3>The prize is locked</h3><p>OKB, USD₮0 or USDC goes into the contract first. Once someone enters, the host can't take it back.</p></li>
        <li><h3>People enter</h3><p>With OKX Wallet, or the host adds the wallets that replied on X. Every entry is public.</p></li>
        <li><h3>A future block sets the seed</h3><p>Nobody knows it while entries are open. Not the host, not us.</p></li>
        <li><h3>A circuit picks</h3><p>5,160 NAND gates on TapeOut compute seed mod entries. The winner is paid in the same transaction.</p></li>
      </ol>
      <h2>Giveaways</h2>
      <ul class="tickets" id="list"><li class="empty">Loading giveaways from X Layer…</li></ul>
      <div class="split" style="margin-top:3.5rem">
        <section class="card" style="background:var(--mint)">
          <h2>Running a giveaway in the replies?</h2>
          <p>Paste the replies into the free picker. It picks a winner with the same circuit and gives you a link anyone can check.</p>
          <a class="btn ink" href="#/pick">Open the free picker</a>
        </section>
        <section><h2 style="margin-top:0">Hall of Hosts</h2><ol class="hosts" id="hosts"><li>Loading…</li></ol><p style="margin-top:1rem"><a href="#/hosts">See every host</a></p></section>
      </div>`;
    const heroEl = $('#hero-th');
    try {
      const { count, list } = await loadAll();
      const t = totals(list);
      $('#w-g').textContent = count.toLocaleString('en');
      $('#w-e').textContent = t.entries.toLocaleString('en');
      $('#w-p').textContent = Object.keys(t.paid).length ? Object.entries(t.paid).map(([k, v]) => `${fmtN(v)} ${k}`).join(' + ') : '0';
      const recent = list.flatMap((x) => x.picks.map((p) => ({ x, p }))).slice(0, 12);
      if (recent.length) {
        const items = recent.map(({ x, p }) => `<span>${short(p.winner)} won <b>${fmt(p.amount, x.g.token)}</b> in “${esc(x.g.title)}”</span>`).join('');
        $('#ticker-track').innerHTML = items + items; $('#ticker').hidden = false;
        const { x, p } = recent[0];
        const th = Theatre.mount(heroEl, { seed: Number(p.seed), pool: Number(p.pool), caption: `<a href="#/g/${x.id}">latest draw</a>` });
        th.play();
      } else {
        Theatre.mount(heroEl, { seed: 11295915, pool: 14, caption: 'demo draw' }).play();
      }
      const L = $('#list');
      L.innerHTML = list.length ? list.slice(0, 20).map((x) => {
        const [cls, line] = stateOf(x);
        return `<li><a href="#/g/${x.id}"><span class="t-dot ${cls}"></span><span class="t-title">${esc(x.g.title || 'Giveaway #' + x.id)}</span><span class="t-prize">${fmt(x.g.prize, x.g.token)}</span><span class="t-meta">${line}</span></a></li>`;
      }).join('') : `<li class="empty">No giveaways yet. <a href="#/new">Start the first one.</a></li>`;
      renderHosts($('#hosts'), list, 5);
    } catch (e) {
      Theatre.mount(heroEl, { seed: 11295915, pool: 14, caption: 'demo draw' }).play();
      $('#list').innerHTML = `<li class="empty">Couldn't reach X Layer: ${esc(errText(e))}. Refresh to try again.</li>`;
    }
  }

  function renderHosts(el, list, limit) {
    const by = new Map();
    for (const x of list) {
      if (Number(x.g.status) === 3) continue;
      const h = by.get(x.g.host) || { host: x.g.host, n: 0, paid: {} };
      h.n++; const sym = tokenOf(x.g.token).symbol; h.paid[sym] = (h.paid[sym] || 0) + num(x.g.prize, x.g.token);
      by.set(x.g.host, h);
    }
    const rows = [...by.values()].sort((a, b) => b.n - a.n || Object.values(b.paid)[0] - Object.values(a.paid)[0]).slice(0, limit);
    el.innerHTML = rows.length ? rows.map((h) => `<li><a class="mono" href="${addrUrl(h.host)}" rel="noopener">${short(h.host)}</a><span><b>${h.n}</b> ${h.n === 1 ? 'giveaway' : 'giveaways'}, ${Object.entries(h.paid).map(([k, v]) => `${fmtN(v)} ${k}`).join(' + ')}</span></li>`).join('')
      : `<li>No hosts yet. Be the first.</li>`;
  }

  async function hostsView() {
    main.innerHTML = `<h1>Hall of Hosts</h1><p class="lede">The hosts who locked real prizes on Luckwire, ranked by giveaways run.</p><ol class="hosts" id="hosts"><li>Loading…</li></ol>`;
    try { renderHosts($('#hosts'), (await loadAll()).list, 100); } catch (e) { $('#hosts').innerHTML = `<li>${esc(errText(e))}</li>`; }
  }

  // ---- create ------------------------------------------------------------
  function createView() {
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
      const s = await signer(); const lw = new ethers.Contract(C.luckwire, LW_ABI, s);
      if (token.address !== ZERO) {
        const erc = new ethers.Contract(token.address, ERC20_ABI, s);
        if ((await erc.balanceOf(account)) < amount) throw new Error(`This wallet doesn't hold ${fmt(amount, token.address)}.`);
        if ((await erc.allowance(account, C.luckwire)) < amount) await send('Allow the prize transfer', () => erc.approve(C.luckwire, amount));
      }
      const rc = await send('Create giveaway', () => lw.create(token.address, amount, winners, closesAt, title, link, { value: token.address === ZERO ? amount : 0n }));
      const log = rc.logs.map((l) => { try { return lwIface.parseLog(l); } catch { return null; } }).find((x) => x && x.name === 'Created');
      cache = null; toast('Giveaway created. Share it on X.');
      location.hash = `#/g/${log.args.id}`;
    } catch (e) { if (e.message !== 'no wallet') err.textContent = errText(e); } finally { btn.disabled = false; }
  }

  // ---- giveaway page -----------------------------------------------------
  let tick;
  async function giveawayView(id, justDrew = false) {
    if (!justDrew) main.innerHTML = `<p class="muted">Loading giveaway #${id}…</p>`;
    let g, entries, drawn, picks, head;
    try { [[g, entries, drawn], picks, head] = await Promise.all([lwRead.giveaway(id), lwRead.picks(id), read.getBlockNumber()]); }
    catch { main.innerHTML = `<h1>Giveaway not found</h1><p class="lede">There's no giveaway #${esc(id)} on Luckwire yet.</p><a class="btn" href="#/">See all giveaways</a>`; return; }
    const s = Number(g.status), n = Number(entries), wanted = Number(g.winnersWanted);
    const open = s === 0 && Number(g.closesAt) * 1000 > Date.now();
    const isHost = account && account.toLowerCase() === g.host.toLowerCase();
    const myIndex = account && n ? await myPosition(id, n) : -1;

    let status, cls;
    if (open) { status = `Entries open, closing in <span id="cd">${until(g.closesAt)}</span>`; cls = 'open'; }
    else if (s === 0) { status = 'Entries closed. Lock them to start the draw.'; cls = 'ready'; }
    else if (s === 1 && head <= Number(g.seedBlock)) { status = `Waiting for seed block ${g.seedBlock}`; cls = 'ready'; }
    else if (s === 1) { status = `Ready to draw winner ${Number(drawn) + 1} of ${wanted}`; cls = 'ready'; }
    else if (s === 2) { status = wanted === 1 ? 'Winner picked and paid' : 'Winners picked and paid'; cls = 'done'; }
    else { status = 'Cancelled. The prize went back to the host.'; cls = ''; }

    const shareText = s === 2 ? `The winner of "${g.title}" was picked by a circuit on X Layer, and anyone can re-run the draw.` : `I'm giving away ${fmt(g.prize, g.token)}. The prize is locked onchain and a TapeOut circuit picks the winner. Enter here:`;
    const share = `https://x.com/intent/post?text=${encodeURIComponent(shareText)}&url=${encodeURIComponent(pageUrl(`#/g/${id}`))}`;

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
      const won = picks.find((p) => p.winner.toLowerCase() === account.toLowerCase());
      const left = wanted - picks.length;
      const odds = won ? 'Winner' : s === 2 ? 'Not this time' : `1 in ${Math.max(1, Math.round((n - picks.length) / Math.max(1, left)))}`;
      $('#ticket').innerHTML = `<div class="ticket" style="${won ? 'background:var(--sun)' : ''}"><div class="no">#${String(myIndex + 1).padStart(4, '0')}</div><div class="odds">${won ? 'You' : 'Your odds'}<b>${odds}</b></div><div>Your lucky ticket</div></div>`;
    }

    const act = $('#act');
    if (open) {
      act.innerHTML = myIndex >= 0 ? `<a class="btn" href="${share}" target="_blank" rel="noopener">Tell your followers</a>`
        : `<button class="btn big sun" id="enter">Enter with OKX Wallet</button><a class="btn ghost" href="${share}" target="_blank" rel="noopener">Share on X</a>`;
      $('#enter')?.addEventListener('click', () => run(() => doTx('Enter', (lw) => lw.enter(id)), id));
      clearInterval(tick);
      tick = setInterval(() => { const cd = $('#cd'); if (!cd) return clearInterval(tick); cd.textContent = until(g.closesAt); if (Number(g.closesAt) * 1000 <= Date.now()) { clearInterval(tick); render(); } }, 1000);
    } else if (s === 0) {
      act.innerHTML = `<button class="btn big" id="close">Lock entries</button><span class="muted">Anyone can do this now.</span>`;
      $('#close').addEventListener('click', () => run(() => doTx('Lock entries', (lw) => lw.close(id)), id));
    } else if (s === 1) {
      const ready = head > Number(g.seedBlock);
      act.innerHTML = `<button class="btn big sun" id="draw" ${ready ? '' : 'disabled'}>Draw winner ${Number(drawn) + 1} of ${wanted}</button><span class="muted">${ready ? 'Anyone can run the draw. It costs about $0.03 in gas.' : 'The seed block arrives in a few seconds.'}</span>`;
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
      const th = Theatre.mount($('#board'), { seed: Number(last.seed), pool: Number(last.pool), caption: `winner ${picks.length} of ${wanted}` });
      $('#board-note').textContent = 'Each row of pegs is one step of the TapeOut circuit. Where the marble lands is the winner\'s position.';
      if (justDrew) { $('#board').scrollIntoView({ behavior: 'smooth', block: 'center' }); th.play().then(confetti); } else th.show();
      results(id, g, picks);
    } else {
      Theatre.mount($('#board'), { seed: 0, pool: Math.max(1, n), caption: 'waiting for the draw' });
      $('#board-note').textContent = 'When the draw runs, the marble falls through 24 rows, one for each step of the circuit.';
    }
    loadEntrants(id, n, picks.map((p) => p.winner.toLowerCase()));
  }

  async function myPosition(id, n) {
    if (!(await lwRead.entered(id, account))) return -1;
    const list = await lwRead.entrants(id, 0, Math.min(n, 2000));
    return list.findIndex((a) => a.toLowerCase() === account.toLowerCase());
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
    ol.innerHTML = list.map((a) => { const l = a.toLowerCase(); const c = won.includes(l) ? 'won' : account && l === account.toLowerCase() ? 'me' : ''; return `<li${c ? ` class="${c}"` : ''}>${a}${c === 'won' ? ' (winner)' : ''}</li>`; }).join('') + (n > 500 ? `<li>…and ${n - 500} more</li>` : '');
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
        const seed = Number(BigInt(ethers.keccak256(coder.encode(['bytes32', 'uint256', 'uint256', 'bytes32'], [b.hash, id, k, g.entriesHash]))) & 0xffffffn);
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

  async function doTx(label, fn) { const s = await signer(); const lw = new ethers.Contract(C.luckwire, LW_ABI, s); await send(label, () => fn(lw)); toast(`${label}: done.`); cache = null; }
  async function run(fn, id, drew = false) {
    const clicked = document.activeElement;
    if (clicked && clicked.tagName === 'BUTTON') clicked.textContent = drew ? 'Running the circuit…' : 'Working…';
    if (drew) { $('#board')?.classList.add('busy'); const n = $('#board-note'); if (n) n.textContent = 'Running 5,160 NAND gates on X Layer. Confirm in your wallet, then the marble drops.'; }
    document.querySelectorAll('#act button, #host button').forEach((b) => (b.disabled = true));
    let ok = true;
    try { await fn(); } catch (e) { ok = false; if (e.message !== 'no wallet') toast(errText(e), true); }
    if (location.hash === `#/g/${id}`) giveawayView(id, drew && ok);
  }

  // ---- winner card (PNG for X) --------------------------------------------
  function winnerCard({ who, amount, title, url }) {
    const W = 1200, H = 675, cv = document.createElement('canvas'); cv.width = W; cv.height = H;
    const x = cv.getContext('2d'); const INK = '#1A1038';
    x.fillStyle = '#F3EEFF'; x.fillRect(0, 0, W, H);
    x.fillStyle = '#22D3A0'; x.beginPath(); x.arc(980, 330, 300, 0, Math.PI * 2); x.fill();
    // clover
    x.save(); x.translate(960, 320); x.scale(1.9, 1.9); x.lineWidth = 8; x.strokeStyle = INK; x.lineJoin = 'round';
    [[-45, '#2F5BFF'], [45, '#FF7A1A'], [135, '#FF4F9A'], [225, '#FFD23F']].forEach(([r, c]) => {
      x.save(); x.rotate(r * Math.PI / 180); x.fillStyle = c; x.beginPath(); x.moveTo(-33, -26); x.lineTo(-33, -48); x.arc(0, -48, 33, Math.PI, 0); x.lineTo(33, -26); x.closePath(); x.fill(); x.stroke();
      x.beginPath(); x.arc(0, -89, 10, 0, Math.PI * 2); x.fill(); x.stroke(); x.restore();
    });
    x.fillStyle = '#fff'; x.beginPath(); x.arc(0, 0, 13, 0, Math.PI * 2); x.fill(); x.stroke(); x.restore();
    x.fillStyle = INK; x.font = "800 44px 'Bricolage Grotesque', sans-serif"; x.fillText(who, 80, 150);
    x.font = "800 112px 'Bricolage Grotesque', sans-serif"; x.fillText('won', 80, 270);
    x.font = "800 96px 'Bricolage Grotesque', sans-serif";
    const tw = x.measureText(amount).width; x.fillStyle = '#FF7A1A'; x.strokeStyle = INK; x.lineWidth = 6;
    x.beginPath(); x.roundRect(70, 300, tw + 40, 120, 22); x.fill(); x.stroke(); x.fillStyle = INK; x.fillText(amount, 90, 395);
    x.font = "600 34px 'Bricolage Grotesque', sans-serif"; x.fillText((title || '').slice(0, 44), 80, 500);
    x.font = "500 26px 'Bricolage Grotesque', sans-serif"; x.fillStyle = '#4E4479';
    x.fillText('Picked by a TapeOut circuit on X Layer. Anyone can re-run the draw.', 80, 560);
    x.fillText(url.slice(0, 70), 80, 600);
    cv.toBlob((b) => { const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = 'luckwire-winner.png'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); });
  }

  // ---- free fair picker ---------------------------------------------------
  const b64u = (bytes) => btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  const unb64u = (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
  async function pack(obj) { const s = new Blob([JSON.stringify(obj)]).stream().pipeThrough(new CompressionStream('deflate-raw')); return b64u(new Uint8Array(await new Response(s).arrayBuffer())); }
  async function unpack(str) { const s = new Blob([unb64u(str)]).stream().pipeThrough(new DecompressionStream('deflate-raw')); return JSON.parse(await new Response(s).text()); }
  function parseEntries(text) {
    const seen = new Set(), out = [];
    for (let line of text.split(/\r?\n/)) {
      line = line.trim(); if (!line) continue;
      const k = line.toLowerCase(); if (seen.has(k)) continue; seen.add(k); out.push(line.slice(0, 80));
    }
    return out;
  }
  async function pickWinners(entries, winners, blockHash) {
    const listHash = ethers.keccak256(ethers.toUtf8Bytes(entries.join('\n')));
    const swap = new Map(); const at = (i) => (swap.has(i) ? swap.get(i) : i);
    const picks = []; let allOnchain = true;
    for (let k = 0; k < Math.min(winners, entries.length); k++) {
      const pool = entries.length - k;
      const seed = Number(BigInt(ethers.keccak256(coder.encode(['bytes32', 'bytes32', 'uint256'], [blockHash, listHash, k]))) & 0xffffffn);
      const r = await runCircuit(seed, pool); allOnchain = allOnchain && r.onchain;
      const pos = at(r.out); swap.set(r.out, at(pool - 1));
      picks.push({ name: entries[pos], position: pos, seed, pool, out: r.out });
    }
    return { listHash, picks, allOnchain };
  }

  function pickForm() {
    main.innerHTML = `
      <div class="split">
        <div>
          <h1>Pick a winner, <span class="sticker" style="background:var(--mint)">provably.</span></h1>
          <p class="lede">Paste your giveaway replies, one per line. A future block on X Layer sets the seed and the TapeOut circuit picks. You get a link anyone can check.</p>
          <form id="pick" class="card" novalidate>
            <label>Entries <span class="hint">One per line: handles, wallets, anything. Duplicates are removed.</span><textarea name="list" required placeholder="@ade_onchain&#10;@marble_mia&#10;@0xkofi"></textarea></label>
            <label>Winners<input name="winners" type="number" min="1" max="20" value="1"></label>
            <p class="err" id="perr" role="alert" style="margin:0"></p>
            <div><button class="btn big" type="submit">Pick fairly</button></div>
          </form>
        </div>
        <div class="stack" style="padding-top:5.5rem">
          <div id="board"></div>
          <div class="note"><b>Free, and no wallet needed.</b> The list is fixed before the seed block exists, so the pick can't be predicted. For a prize that's locked and paid automatically, <a href="#/new">start a full giveaway</a>.</div>
        </div>
      </div>`;
    Theatre.mount($('#board'), { seed: 0, pool: 10, caption: 'waiting for entries' });
    $('#pick').addEventListener('submit', async (ev) => {
      ev.preventDefault();
      const f = ev.target, err = $('#perr'); err.textContent = '';
      const entries = parseEntries(f.list.value), winners = Math.max(1, Math.min(20, Number(f.winners.value) || 1));
      if (entries.length < 2) return (err.textContent = 'Paste at least two entries, one per line.');
      if (entries.length > 2000) return (err.textContent = 'The free picker takes up to 2,000 entries. Start a full giveaway for more.');
      const btn = f.querySelector('button'); btn.disabled = true;
      try {
        btn.textContent = 'Waiting for the seed block…';
        const start = await read.getBlockNumber(); const target = start + 2;
        let block = null;
        for (let i = 0; i < 40 && !block; i++) {
          if ((await read.getBlockNumber()) >= target) block = await read.getBlock(target).catch(() => null);
          if (!block) await new Promise((r) => setTimeout(r, 900));
        }
        if (!block) throw new Error('X Layer did not produce the seed block in time. Try again.');
        const data = await pack({ v: 1, e: entries, w: winners });
        location.hash = `#/pick/${target}/${data}`;
      } catch (e) { err.textContent = errText(e); btn.disabled = false; btn.textContent = 'Pick fairly'; }
    });
  }

  async function pickResult(blockNo, data) {
    main.innerHTML = `<p class="muted">Re-running the draw…</p>`;
    let obj, block;
    try { obj = await unpack(data); block = await read.getBlock(blockNo); } catch { obj = null; }
    if (!obj || !block) { main.innerHTML = `<h1>This pick link is broken</h1><p class="lede">It may have been cut off when it was copied. Ask for the full link.</p><a class="btn" href="#/pick">Make a new pick</a>`; return; }
    const { listHash, picks, allOnchain } = await pickWinners(obj.e, obj.w, block.hash);
    const when = new Date(Number(block.timestamp) * 1000).toLocaleString('en', { dateStyle: 'medium', timeStyle: 'short' });
    const tweet = `Picked ${picks.length === 1 ? 'the winner' : picks.length + ' winners'} from ${obj.e.length} entries with @luck_wire. Anyone can check the draw:`;
    main.innerHTML = `
      <div class="gv">
        <div>
          <p class="status done">Picked at X Layer block ${blockNo}, ${esc(when)}</p>
          <h1>${picks.length === 1 ? 'The winner is' : 'The winners are'}</h1>
          ${picks.map((p, i) => `<div class="prize" style="font-size:clamp(2rem,6vw,3.4rem);${i ? 'background:var(--card)' : ''}">${esc(p.name)}</div>`).join('<br>')}
          <div class="actions">
            <a class="btn" target="_blank" rel="noopener" href="https://x.com/intent/post?text=${encodeURIComponent(tweet)}&url=${encodeURIComponent(location.href)}">Post the result on X</a>
            <button class="btn ghost" id="copy">Copy proof link</button>
          </div>
          <section class="card">
            <h2>Check it yourself</h2>
            <dl class="proof" style="display:grid;grid-template-columns:max-content 1fr;gap:.35rem 1rem;margin:0">
              <dt>Entries</dt><dd>${obj.e.length}, fixed before the seed block existed</dd>
              <dt>List fingerprint</dt><dd class="mono">${listHash}</dd>
              <dt>Seed block</dt><dd class="mono">${blockNo}: ${block.hash}</dd>
              <dt>Circuit</dt><dd>${allOnchain ? `TapeOut DRAW circuit #${C.drawCircuitId}, run live on X Layer just now` : 'seed mod entries (the TapeOut circuit was not reachable, so this used the same rule locally)'}</dd>
            </dl>
            <p class="muted" style="margin:1rem 0 0;font-size:.92rem">A free pick proves the math. It can't prove the host didn't try again with a fresh link, so check the time above against the giveaway post. A full Luckwire giveaway locks entries onchain first, which rules that out.</p>
          </section>
          <section class="card" style="margin-top:1.6rem"><h2>All ${obj.e.length} entries</h2><ol class="mono" id="entrants">${obj.e.map((e, i) => `<li${picks.some((p) => p.position === i) ? ' class="won"' : ''}>${esc(e)}</li>`).join('')}</ol></section>
        </div>
        <div><div id="board"></div><p class="muted" style="margin-top:.8rem;font-size:.92rem">This is the circuit's real computation: 24 steps, one per row. The marble lands on the winner's position.</p></div>
      </div>`;
    const first = picks[0];
    Theatre.mount($('#board'), { seed: first.seed, pool: first.pool, caption: `entry #${first.position + 1}` }).play().then(confetti);
    $('#copy').addEventListener('click', () => navigator.clipboard.writeText(location.href).then(() => toast('Proof link copied.')));
  }

  // ---- router ------------------------------------------------------------
  function render() {
    clearInterval(tick);
    const h = location.hash;
    let m;
    if ((m = h.match(/^#\/pick\/(\d+)\/([A-Za-z0-9_-]+)$/))) return pickResult(Number(m[1]), m[2]);
    if (h === '#/pick') return pickForm();
    if (!lwRead) return notDeployed();
    if ((m = h.match(/^#\/g\/(\d+)$/))) return giveawayView(Number(m[1]));
    if (h === '#/new') return createView();
    if (h === '#/hosts') return hostsView();
    return home().then(() => h === '#how' && $('#how')?.scrollIntoView());
  }
  window.addEventListener('hashchange', () => {
    if (location.hash === '#how' && $('#how')) { $('#how').scrollIntoView({ behavior: 'smooth' }); return; }
    render(); main.focus({ preventScroll: true }); window.scrollTo(0, 0);
  });
  if (C.luckwire) $('#foot-addrs').innerHTML = `Contract <a class="mono" href="${addrUrl(C.luckwire)}" rel="noopener">${short(C.luckwire)}</a>.`;
  render();
})();
