/* Shared plumbing for the read-only API: config, provider, contracts, the
   shared fairness module, JSON responses, CORS, caching and error handling.
   Stateless: every answer is re-derived from X Layer on request. */
const { ethers } = require('ethers');
const fs = require('fs');
const path = require('path');

// config.js is a browser file (window.LUCKWIRE = {...}); evaluate it in a tiny sandbox
function loadConfig() {
  const src = fs.readFileSync(path.join(__dirname, '..', 'config.js'), 'utf8');
  const window = {};
  new Function('window', src)(window);
  return window.LUCKWIRE;
}
const C = loadConfig();
const fair = require('../core/fair.js')(ethers);

const LW_ABI = [
  'function count() view returns (uint256)',
  'function giveaway(uint256) view returns (tuple(address host,address token,uint128 prize,uint64 closesAt,uint64 seedBlock,uint16 fee,uint8 winnersWanted,uint8 status,bytes32 entriesHash,string title,string link) g, uint256 entries, uint256 drawn)',
  'function picks(uint256) view returns (tuple(address winner,uint32 position,uint24 seed,uint16 pool,uint16 output,bool circuitVerified,uint128 amount)[])',
  'function entrants(uint256,uint256,uint256) view returns (address[])',
  'function feeBps() view returns (uint16)',
  'function owner() view returns (address)',
];
const CIRCUITS_ABI = ['function eval(uint256 id, bytes inputs) view returns (bytes)'];
const STATUS = ['open', 'drawing', 'done', 'cancelled'];

let _p;
/** The X Layer provider (override with XLAYER_RPC). Failover lives in the browser
    transport; here a failed call returns 502 and the client or CDN retries. */
function provider() {
  if (!_p) _p = new ethers.JsonRpcProvider(process.env.XLAYER_RPC || C.rpc, C.chainId, { staticNetwork: true });
  return _p;
}
const lw = () => new ethers.Contract(C.luckwire, LW_ABI, provider());
const circuits = () => new ethers.Contract(C.circuits, CIRCUITS_ABI, provider());

async function runCircuit(seed, pool) {
  try { return { out: fair.outOf(await circuits().eval(C.drawCircuitId, fair.packInput(seed, pool))), onchain: true }; }
  catch { return { out: seed % pool, onchain: false }; }
}

function tokenOf(addr) {
  return C.tokens.find((t) => t.address.toLowerCase() === addr.toLowerCase()) || { symbol: null, address: addr, decimals: 18 };
}

/** Plain JSON for a giveaway (amounts as base-unit strings plus formatted). */
function shape(id, g, entries, drawn, picks) {
  const t = tokenOf(g.token);
  const closesAt = Number(g.closesAt);
  let status = STATUS[Number(g.status)] || 'unknown';
  if (status === 'open' && closesAt * 1000 <= Date.now()) status = 'closing';
  return {
    id, title: g.title, link: g.link || null, host: g.host, status,
    prize: { token: g.token, symbol: t.symbol, decimals: t.decimals, amount: g.prize.toString(), formatted: ethers.formatUnits(g.prize, t.decimals) },
    winnersWanted: Number(g.winnersWanted), entries: Number(entries), drawn: Number(drawn),
    closesAt: new Date(closesAt * 1000).toISOString(), seedBlock: Number(g.seedBlock) || null,
    feeBps: Number(g.fee), entriesHash: g.entriesHash,
    picks: (picks || []).map((p, k) => ({ k, winner: p.winner, position: Number(p.position), seed: Number(p.seed), pool: Number(p.pool), output: Number(p.output), circuitVerified: p.circuitVerified, amount: p.amount.toString(), formatted: ethers.formatUnits(p.amount, t.decimals) })),
    url: `https://luckwire.vercel.app/#/g/${id}`,
  };
}

class HttpError extends Error { constructor(status, msg) { super(msg); this.status = status; } }

/**
 * Wrap a handler: CORS, method check, CDN caching (sMaxAge seconds), timing,
 * structured error logs. fn(req, res) returns the JSON body.
 */
function handler(fn, { sMaxAge = 10, methods = ['GET'] } = {}) {
  return async (req, res) => {
    const t0 = Date.now();
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', [...methods, 'OPTIONS'].join(', '));
    res.setHeader('Access-Control-Allow-Headers', 'content-type');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    if (req.method === 'OPTIONS') { res.statusCode = 204; return res.end(); }
    try {
      if (!methods.includes(req.method)) throw new HttpError(405, `Use ${methods.join(' or ')}`);
      res.statusCode = 200;
      const body = await fn(req, res);
      const cacheable = sMaxAge && res.statusCode < 300;
      res.setHeader('Cache-Control', cacheable ? `public, max-age=0, s-maxage=${sMaxAge}, stale-while-revalidate=${sMaxAge * 3}` : 'no-store');
      res.setHeader('Server-Timing', `total;dur=${Date.now() - t0}`);
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.end(JSON.stringify(body));
    } catch (e) {
      const status = e.status || 502;
      if (status >= 500) console.error(JSON.stringify({ level: 'error', route: req.url, message: e.shortMessage || e.message, ms: Date.now() - t0 }));
      res.statusCode = status;
      res.setHeader('Cache-Control', 'no-store');
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.end(JSON.stringify({ error: status >= 500 ? 'Upstream chain error. Try again shortly.' : e.message, status }));
    }
  };
}

/** Parse a non-negative integer query param, or throw 400. */
function intParam(v, name, { min = 0, max = Number.MAX_SAFE_INTEGER, def } = {}) {
  if (v === undefined || v === '') { if (def !== undefined) return def; throw new HttpError(400, `${name} is required`); }
  if (!/^\d+$/.test(String(v))) throw new HttpError(400, `${name} must be a whole number`);
  const n = Number(v);
  if (n < min || n > max) throw new HttpError(400, `${name} must be between ${min} and ${max}`);
  return n;
}

/** Read one giveaway; 404 when the id doesn't exist. */
async function readGiveaway(id) {
  const c = lw();
  const count = Number(await c.count());
  if (id >= count) throw new HttpError(404, `Giveaway ${id} does not exist (there are ${count})`);
  const [g, entries, drawn] = await c.giveaway(id);
  const picks = Number(drawn) ? await c.picks(id) : [];
  return { g, entries, drawn, picks, count };
}

/** Test hook: swap in a provider (e.g. a mock). */
function _setProvider(p) { _p = p; }

module.exports = { ethers, C, fair, provider, lw, circuits, runCircuit, shape, handler, HttpError, intParam, readGiveaway, tokenOf, _setProvider };
