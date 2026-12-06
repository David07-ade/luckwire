// Records the "share cards" demo on a local fork of X Layer mainnet (real Luckwire contract, real TapeOut circuit, test wallets).
// Saves the real X card (/api/og) at each stage of one giveaway and films a stranger drawing and sharing the result.
// Needs: FORK=1 DEMO=1 npx hardhat node (8545) and XLAYER_RPC=http://127.0.0.1:8545 node scripts/dev-server.js 8790
// Out:   brand/demo/share/footage/{page.mp4, card-*.png, log.json}
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const { chromium } = require('playwright');
const { ethers } = require('ethers');
global.window = {}; require('../../site/config.js'); const C = window.LUCKWIRE;

const RPC = 'http://127.0.0.1:8545', SITE = 'http://localhost:8790';
const OUT = path.join(__dirname, '../../brand/demo/share/footage');
fs.mkdirSync(OUT, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const p = new ethers.JsonRpcProvider(RPC, undefined, { staticNetwork: true, pollingInterval: 250 });
const LW = new ethers.Interface(['function create(address,uint256,uint8,uint64,string,string) payable returns (uint256)', 'function enter(uint256)', 'function close(uint256)', 'function count() view returns (uint256)',
  'function giveaway(uint256) view returns (tuple(address host,address token,uint128 prize,uint64 closesAt,uint64 seedBlock,uint16 fee,uint8 winnersWanted,uint8 status,bytes32 entriesHash,string title,string link) g, uint256 entries, uint256 drawn)',
  'function picks(uint256) view returns (tuple(address winner,uint32 position,uint256 seed,uint16 pool,uint16 output,bool circuitVerified,uint128 amount)[])']);
const lw = new ethers.Contract(C.luckwire, LW, p);
const log = { startedAt: new Date().toISOString(), contract: C.luckwire, cards: [], markers: {}, facts: {} };
const save = () => fs.writeFileSync(path.join(OUT, 'log.json'), JSON.stringify(log, null, 2));
async function send(from, fn, args, value) {
  const hash = await p.send('eth_sendTransaction', [{ from, to: C.luckwire, data: LW.encodeFunctionData(fn, args), gas: '0xF42400', ...(value ? { value: ethers.toQuantity(value) } : {}) }]);
  const rc = await p.waitForTransaction(hash); if (rc.status !== 1) throw new Error(fn + ' failed'); return rc;
}
async function card(id, name) {
  const res = await fetch(`${SITE}/api/og?id=${id}`); const buf = Buffer.from(await res.arrayBuffer());
  const file = path.join(OUT, `card-${name}.png`); fs.writeFileSync(file, buf);
  const html = await (await fetch(`${SITE}/g/${id}`)).text();
  const meta = (k) => (html.match(new RegExp(`(?:property|name)="${k}" content="([^"]*)"`)) || [])[1];
  log.cards.push({ name, file: path.basename(file), title: meta('og:title'), desc: meta('og:description'), image: meta('og:image'), at: mark.now() }); save();
  console.log(`  card ${name}: ${meta('og:title')} | ${meta('og:image')}`);
}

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

const mark = { t0: Date.now() / 1000, now() { return +(Date.now() / 1000 - this.t0).toFixed(2); }, set(k) { log.markers[k] = this.now(); console.log(`  [mark] ${k} @ ${log.markers[k]}s`); save(); } };

(async () => {
  const accts = await p.send('eth_accounts', []);
  const host = accts[0], stranger = accts[11], entrants = accts.slice(1, 15).filter((a) => a !== stranger);
  const id = Number(await lw.count()); Object.assign(log.facts, { id, host, stranger });
  await p.send('evm_setIntervalMining', [1000]);
  const now = (await p.getBlock('latest')).timestamp;
  await send(host, 'create', [ethers.ZeroAddress, ethers.parseEther('5'), 1, now + 6 * 3600 + 60, '5 OKB for one follower', ''], ethers.parseEther('5'));
  console.log(`giveaway #${id} created`);
  await card(id, 'open-0');

  const browser = await chromium.launch({ args: ['--disable-renderer-backgrounding', '--disable-background-timer-throttling'] });
  const S = await openAs(browser, stranger, 'stranger');
  const shares = [];
  S.ctx.on('page', async (pg) => { shares.push(pg.url()); log.facts.shares = shares; save(); await pg.close().catch(() => {}); });
  await S.ctx.route(/x\.com\/intent/, (r) => { shares.push(r.request().url()); log.facts.shares = shares; save(); r.fulfill({ status: 204, body: '' }); });
  await S.page.goto(SITE + `/#/g/${id}`); await S.page.waitForSelector('.prize'); await sleep(1500);
  const rec = await recorder(S.page, 'page'); mark.t0 = rec.t0;
  mark.set('page_open'); await sleep(1500);

  // entries arrive live; cards saved along the way
  mark.set('entries_start');
  for (const [i, a] of entrants.entries()) {
    await send(a, 'enter', [id]); await sleep(550);
    if (i + 1 === 4 || i + 1 === 9) await card(id, `open-${i + 1}`);
  }
  await card(id, `open-${entrants.length}`); mark.set('entries_done');
  await sleep(1500);
  await moveTo(S.page, 'a[href*="intent"]'); await sleep(500); mark.set('share_open_click');
  await click(S.page, 'a[href*="intent"]'); await sleep(1200);

  // entries close (host), the seed block follows
  await send(host, 'close', [id]); const [g1] = await lw.giveaway(id); Object.assign(log.facts, { seedBlock: Number(g1.seedBlock) });
  mark.set('closed'); await card(id, 'drawing');
  await S.page.waitForSelector('#draw:not([disabled])', { timeout: 30000 }); await sleep(1500); mark.set('ready');

  // a stranger draws
  mark.set('draw_click'); await click(S.page, '#draw');
  await S.page.waitForSelector('#board.landed', { timeout: 90000 }); mark.set('landed');
  const [pk] = await lw.picks(id); Object.assign(log.facts, { winner: pk.winner, position: Number(pk.position), amount: ethers.formatEther(pk.amount) }); save();
  await sleep(3200);
  await card(id, 'winner');
  await moveTo(S.page, 'a[href*="intent"]'); await sleep(500); mark.set('share_result_click');
  await click(S.page, 'a[href*="intent"]'); await sleep(1800); mark.set('end');
  log.facts.page = await rec.stop(); save(); await browser.close();
  console.log('done', JSON.stringify(log.facts, null, 1));
})().catch((e) => { console.error(e); save(); process.exit(1); });
