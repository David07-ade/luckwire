// Records the "we tried to rig it" demo on a local fork of X Layer mainnet.
// Real Luckwire contract (same address as mainnet), real TapeOut circuit, test wallets.
// Every cheat is a real transaction that gets mined and rejected by the contract.
//
// Needs: FORK=1 DEMO=1 npx hardhat node   (port 8545)   and   node scripts/dev-server.js 8790
// Run:   node scripts/demo/record.js
// Out:   brand/demo/footage/{host,stranger}.mp4 and log.json (cheats, markers, facts)
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const { chromium } = require('playwright');
const { ethers } = require('ethers');
global.window = {}; require('../../site/config.js'); const C = window.LUCKWIRE;

const RPC = 'http://127.0.0.1:8545', SITE = 'http://localhost:8790';
const OUT = path.join(__dirname, '../../brand/demo/footage');
fs.mkdirSync(OUT, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const p = new ethers.JsonRpcProvider(RPC, undefined, { staticNetwork: true, pollingInterval: 250 });
const LW = new ethers.Interface([
  'function cancel(uint256)', 'function enter(uint256)', 'function addEntries(uint256,address[])', 'function close(uint256)', 'function draw(uint256)',
  'function count() view returns (uint256)',
  'function giveaway(uint256) view returns (tuple(address host,address token,uint128 prize,uint64 closesAt,uint64 seedBlock,uint16 fee,uint8 winnersWanted,uint8 status,bytes32 entriesHash,string title,string link) g, uint256 entries, uint256 drawn)',
  'function picks(uint256) view returns (tuple(address winner,uint32 position,uint256 seed,uint16 pool,uint16 output,bool circuitVerified,uint128 amount)[])',
  'error NotHost()', 'error NotOwner()', 'error BadParams()', 'error WrongStatus()', 'error TooEarly()', 'error EntriesClosed()', 'error Full()', 'error AlreadyEntered()', 'error TransferFailed()', 'error Reentrancy()', 'error LowGas()',
]);
const lw = new ethers.Contract(C.luckwire, LW, p);

const log = { startedAt: new Date().toISOString(), contract: C.luckwire, circuits: C.circuits, drawCircuitId: C.drawCircuitId, cheats: [], markers: {}, facts: {} };
const save = () => fs.writeFileSync(path.join(OUT, 'log.json'), JSON.stringify(log, null, 2));

// ---------- real transactions, including ones the contract rejects ----------
async function tx(from, fn, args, label) {
  const data = LW.encodeFunctionData(fn, args);
  const before = await p.getBlockNumber();
  let hash = null, error = null;
  try {
    hash = await p.send('eth_sendTransaction', [{ from, to: C.luckwire, data, gas: '0xF42400' }]); // 16M, no estimate: send it for real
  } catch (e) {
    const raw = e?.error?.data?.data || e?.error?.data || e?.data || e?.info?.error?.data;
    try { error = LW.parseError(typeof raw === 'string' ? raw : raw?.data).name; } catch {}
    if (!error) { const m = String(e?.error?.message || e?.message).match(/custom error '(\w+)\(/); error = m ? m[1] : String(e?.error?.message || e?.message).slice(0, 120); }
    hash = e?.error?.data?.txHash || e?.error?.data?.transactionHash || null;
  }
  // find the mined transaction (hardhat mines reverted txs too)
  let rc = hash ? await p.getTransactionReceipt(hash) : null;
  if (!rc) {
    for (let b = before + 1, tries = 0; tries < 20 && !rc; tries++) {
      const blk = await p.getBlock(b, true).catch(() => null);
      if (blk) { const t = blk.prefetchedTransactions.find((x) => x.from.toLowerCase() === from.toLowerCase() && x.data === data); if (t) { hash = t.hash; rc = await p.getTransactionReceipt(t.hash); } else b++; }
      else await sleep(150);
    }
  }
  const out = { label, from, fn, args: args.map(String), ok: !!rc && rc.status === 1, error, hash, block: rc?.blockNumber ?? null, status: rc?.status ?? null, at: Date.now() };
  console.log(`  ${out.ok ? 'OK  ' : 'FAIL'} ${label}: ${fn}(${out.args.join(', ')}) from ${from.slice(0, 8)} block ${out.block} ${error || ''} ${hash}`);
  return out;
}
const cheat = async (...a) => { const r = await tx(...a); r.marker = mark.now(); log.cheats.push(r); save(); return r; };

// ---------- recording: CDP screencast -> sharp CFR mp4 ----------
async function recorder(page, name) {
  const cdp = await page.context().newCDPSession(page);
  const dir = path.join(OUT, name + '-frames'); fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir);
  const frames = [];
  cdp.on('Page.screencastFrame', async (f) => {
    const file = path.join(dir, `f${String(frames.length).padStart(6, '0')}.jpg`);
    fs.writeFileSync(file, Buffer.from(f.data, 'base64')); frames.push({ file, t: f.metadata.timestamp });
    cdp.send('Page.screencastFrameAck', { sessionId: f.sessionId }).catch(() => {});
  });
  await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 95, maxWidth: 1920, maxHeight: 1080, everyNthFrame: 1 });
  const t0 = Date.now() / 1000;
  return {
    t0,
    async stop() {
      await cdp.send('Page.stopScreencast'); await sleep(300);
      const list = frames.map((f, i) => `file '${f.file.replace(/\\/g, '/')}'\nduration ${Math.max(1 / 60, ((frames[i + 1]?.t ?? f.t + 1 / 30) - f.t)).toFixed(4)}`).join('\n') + `\nfile '${frames.at(-1).file.replace(/\\/g, '/')}'\n`;
      const lf = path.join(dir, 'list.txt'); fs.writeFileSync(lf, list);
      const mp4 = path.join(OUT, name + '.mp4');
      execFileSync('ffmpeg', ['-y', '-v', 'error', '-f', 'concat', '-safe', '0', '-i', lf, '-vf', 'fps=30,scale=1920:1080:flags=lanczos', '-c:v', 'libx264', '-preset', 'slow', '-crf', '14', '-pix_fmt', 'yuv420p', mp4]);
      return { mp4, firstFrameT: frames[0].t, frames: frames.length };
    },
  };
}

// ---------- the browser: injected test wallet + visible cursor ----------
async function openAs(browser, account, name) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1.5, serviceWorkers: 'block', reducedMotion: 'no-preference' });
  await ctx.addInitScript(({ account, rpc }) => {
    localStorage.setItem('lw-theme', 'light');
    window.LUCKWIRE_LOCAL = { rpc, rpcFallbacks: [] };
    // a minimal EIP-1193 wallet for one test account; the fork node signs (accounts are unlocked)
    let id = 0; const listeners = {};
    const call = async (method, params = []) => { const r = await fetch(rpc, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: ++id, method, params }) }).then((x) => x.json()); if (r.error) { const e = new Error(r.error.message); e.code = r.error.code; e.data = r.error.data; throw e; } return r.result; };
    window.ethereum = {
      isMetaMask: false,
      async request({ method, params }) {
        if (method === 'eth_requestAccounts' || method === 'eth_accounts') return [account];
        if (method === 'wallet_switchEthereumChain' || method === 'wallet_addEthereumChain') return null;
        if (method === 'eth_sendTransaction') { const t = { ...params[0], from: account }; return call(method, [t]); }
        return call(method, params);
      },
      on(ev, f) { (listeners[ev] ||= []).push(f); }, removeListener() {},
    };
    // cursor
    addEventListener('DOMContentLoaded', () => {
      const c = document.createElement('div'); c.id = '__cur';
      c.innerHTML = '<svg width="30" height="30" viewBox="0 0 24 24"><path d="M4 2.5 19.5 12 12.4 13.6 9.2 20.5z" fill="#1A1038" stroke="#fff" stroke-width="1.6" stroke-linejoin="round"/></svg>';
      c.style.cssText = 'position:fixed;left:0;top:0;z-index:2147483647;pointer-events:none;transform:translate(-100px,-100px);transition:none;filter:drop-shadow(0 2px 3px rgba(26,16,56,.25))';
      document.body.appendChild(c);
      addEventListener('mousemove', (e) => { c.style.transform = `translate(${e.clientX - 5}px,${e.clientY - 3}px)`; }, true);
      addEventListener('mousedown', (e) => {
        const r = document.createElement('div');
        r.style.cssText = `position:fixed;left:${e.clientX - 22}px;top:${e.clientY - 22}px;width:44px;height:44px;border-radius:50%;border:3px solid #FF6A1F;z-index:2147483646;pointer-events:none;opacity:.9;transform:scale(.3);transition:transform .45s cubic-bezier(.2,.8,.2,1),opacity .45s`;
        document.body.appendChild(r); requestAnimationFrame(() => { r.style.transform = 'scale(1.15)'; r.style.opacity = '0'; }); setTimeout(() => r.remove(), 600);
      }, true);
    });
  }, { account, rpc: RPC });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => console.log(`  [${name} page error]`, e.message));
  page.__pos = { x: 1040, y: 560 };
  return { ctx, page };
}
async function moveTo(page, sel, opts = {}) {
  const el = page.locator(sel).first();
  await el.evaluate((n) => n.scrollIntoView({ behavior: 'smooth', block: 'center' })); await sleep(opts.scrollWait ?? 650);
  const b = await el.boundingBox();
  const x = b.x + b.width * (opts.fx ?? 0.5), y = b.y + b.height * (opts.fy ?? 0.5);
  const { x: x0, y: y0 } = page.__pos, n = opts.steps ?? 28;
  for (let i = 1; i <= n; i++) { const t = i / n, e = t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; await page.mouse.move(x0 + (x - x0) * e, y0 + (y - y0) * e); await sleep(12); }
  page.__pos = { x, y };
}
async function click(page, sel, opts) { await moveTo(page, sel, opts); await sleep(180); await page.mouse.down(); await sleep(70); await page.mouse.up(); await sleep(250); }
async function typeIn(page, sel, text) { await click(page, sel); await page.keyboard.type(text, { delay: 55 }); await sleep(250); }

// marker clock: seconds since the host recording started
const mark = { t0: 0, now() { return +(Date.now() / 1000 - this.t0).toFixed(2); }, set(k) { log.markers[k] = this.now(); console.log(`  [mark] ${k} @ ${log.markers[k]}s`); save(); } };

(async () => {
  const accts = await p.send('eth_accounts', []);
  const host = accts[0], friend = accts[1], others = accts.slice(2, 11), stranger = accts[11];
  const entrants = [others[0], others[1], others[2], friend, ...others.slice(3)]; // the friend is entry #4
  Object.assign(log.facts, { host, friend, stranger, entrants });
  const id = Number(await lw.count()); log.facts.id = id;
  console.log(`giveaway will be #${id}; host ${host}; friend ${friend}; stranger ${stranger}`);
  await p.send('evm_setIntervalMining', [1000]);

  const browser = await chromium.launch({ args: ['--disable-renderer-backgrounding', '--disable-background-timer-throttling'] });
  const H = await openAs(browser, host, 'host');
  await H.page.goto(SITE + '/#/new'); await H.page.waitForSelector('#create'); await sleep(1500);
  const recH = await recorder(H.page, 'host'); mark.t0 = recH.t0;

  // 1. create: lock 5 OKB
  mark.set('create_start');
  await typeIn(H.page, 'input[name=title]', '5 OKB for one follower');
  await typeIn(H.page, 'input[name=amount]', '5');
  await click(H.page, 'label[for=d3600]');
  await sleep(400);
  mark.set('create_submit');
  await click(H.page, '#create button[type=submit]');
  await H.page.waitForURL(/#\/g\/\d+/, { timeout: 60000 }); await H.page.waitForSelector('.prize'); mark.set('created');
  await sleep(2500);
  await H.page.mouse.move(1200, 690); H.page.__pos = { x: 1200, y: 690 };

  // 2. ten people enter (the friend is #4), the page updates live
  mark.set('entries_start');
  for (const [i, a] of entrants.entries()) { const r = await tx(a, 'enter', [id], `entry ${i + 1}${a === friend ? ' (friend)' : ''}`); if (!r.ok) throw new Error('entry failed'); await sleep(900); }
  await H.page.waitForFunction(() => /\b10\b/.test(document.querySelector('.facts dd')?.textContent || ''), null, { timeout: 30000 });
  mark.set('entries_done'); await sleep(2500);
  await H.page.locator('#entrants').evaluate((n) => n.scrollIntoView({ behavior: 'smooth', block: 'center' })); await sleep(2200); mark.set('entrants_list');
  await H.page.evaluate(() => scrollTo({ top: 0, behavior: 'smooth' })); await sleep(1500);

  // cheat 1: cancel now and restart until the friend wins
  await sleep(800); mark.set('cheat1');
  await cheat(host, 'cancel', [id], 'Cancel and restart until my friend wins');
  await sleep(1500);

  // 3. host closes entries early (allowed). Freeze block production first so the
  //    "draw before the seed block" attempt really lands before the seed block exists.
  await moveTo(H.page, '#closenow'); await sleep(300);
  await p.send('evm_setIntervalMining', [0]);
  mark.set('close_click');
  await click(H.page, '#closenow');
  for (let i = 0; i < 60; i++) { const [g] = await lw.giveaway(id); if (Number(g.status) === 1) break; await sleep(250); }
  const [g1] = await lw.giveaway(id);
  const closeBlock = await p.getBlockNumber();
  Object.assign(log.facts, { closeBlock, seedBlock: Number(g1.seedBlock), entriesHash: g1.entriesHash });
  mark.set('closed');
  await H.page.evaluate(() => scrollTo({ top: 0, behavior: 'smooth' })); await sleep(1500);

  // cheat 2 lands in the very next block, before the seed block exists
  mark.set('cheat2'); await cheat(host, 'draw', [id], 'Draw now, before the seed block exists'); await sleep(900);
  // blocks resume: the seed block is mined on its own (no host transaction in it), its hash appears only now
  await p.send('evm_setIntervalMining', [1000]); mark.set('blocks_resume');
  for (let i = 0; i < 40; i++) { if ((await p.getBlockNumber()) > log.facts.seedBlock) break; await sleep(250); }
  mark.set('seed_mined');
  // cheats 3-4: entries are locked for good
  mark.set('cheat3'); await cheat(host, 'addEntries', [id, [friend]], 'Sneak my friend in again after close'); await sleep(700);
  mark.set('cheat4'); await cheat(friend, 'enter', [id], 'Friend tries to enter after close'); await sleep(700);
  const sb = await p.getBlock(log.facts.seedBlock); log.facts.seedBlockHash = sb.hash; log.facts.seedBlockTime = sb.timestamp;
  log.facts.seedBlockTxs = sb.transactions.length;
  await H.page.waitForSelector('#draw:not([disabled])', { timeout: 30000 }); mark.set('ready_to_draw'); await sleep(2000);
  const host1 = await recH.stop(); log.facts.hostFootage = host1; save();

  // 4. a stranger (not the host) runs the draw
  const S = await openAs(browser, stranger, 'stranger');
  await S.page.goto(SITE + `/#/g/${id}`); await S.page.waitForSelector('#draw:not([disabled])', { timeout: 30000 }); await sleep(1500);
  const recS = await recorder(S.page, 'stranger'); const sOffset = recS.t0 - mark.t0; log.facts.strangerOffset = sOffset;
  const smark = (k) => { log.markers['s_' + k] = +(Date.now() / 1000 - recS.t0).toFixed(2); console.log(`  [smark] ${k} @ ${log.markers['s_' + k]}s`); save(); };
  await sleep(800); smark('draw_click');
  await click(S.page, '#draw');
  await S.page.waitForSelector('#board.landed', { timeout: 90000 }); smark('landed');
  await sleep(3500);
  const picks = await lw.picks(id); const pk = picks[0];
  Object.assign(log.facts, { winner: pk.winner, position: Number(pk.position), seed: Number(pk.seed), pool: Number(pk.pool), output: Number(pk.output), verified: pk.circuitVerified, amount: ethers.formatEther(pk.amount), friendWon: pk.winner.toLowerCase() === friend.toLowerCase() });
  save();
  console.log(`  winner ${pk.winner} (entry #${Number(pk.position) + 1}) seed ${pk.seed} mod ${pk.pool} = ${pk.output}; friend won: ${log.facts.friendWon}`);

  // cheat 5: host tries to draw again for a different winner
  mark.set('cheat5'); log.markers.s_cheat5 = +(Date.now() / 1000 - recS.t0).toFixed(2);
  await cheat(host, 'draw', [id], 'Draw again for a different winner');
  await sleep(1000);

  // 5. anyone can re-run the circuit: same winner
  await click(S.page, '.proof summary'); await sleep(1600); smark('proof_open');
  await click(S.page, '[data-run]'); smark('rerun_click');
  await S.page.waitForFunction(() => /again\. Same winner|returned/.test(document.querySelector('[data-f=rerun]')?.textContent || ''), null, { timeout: 60000 });
  await S.page.waitForFunction(() => document.querySelector('#board.landed'), null, { timeout: 30000 }).catch(() => {});
  smark('rerun_done'); await sleep(3500);
  log.facts.rerunText = await S.page.locator('[data-f=rerun]').textContent();
  const s1 = await recS.stop(); log.facts.strangerFootage = s1;
  // stills for the edit
  await S.page.locator('#result').evaluate((n) => n.scrollIntoView({ block: 'center' })); await sleep(500);
  await S.page.screenshot({ path: path.join(OUT, 'result.png') });
  save(); await browser.close();
  console.log('done', JSON.stringify(log.facts, null, 1));
})().catch((e) => { console.error(e); save(); process.exit(1); });
