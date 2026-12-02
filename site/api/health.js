/* GET /api/health: is the chain reachable, is the contract there, does the
   TapeOut circuit answer correctly right now? Used by the Ops page and uptime checks. */
const { C, provider, lw, runCircuit, handler } = require('./_lib');

module.exports = handler(async (req, res) => {
  const t0 = Date.now();
  const checks = {};
  const timed = async (name, fn) => {
    const s = Date.now();
    try { checks[name] = { ok: true, ...(await fn()), ms: Date.now() - s }; }
    catch (e) { checks[name] = { ok: false, error: (e.shortMessage || e.message || '').slice(0, 120), ms: Date.now() - s }; }
  };
  await Promise.all([
    timed('rpc', async () => {
      const b = await provider().getBlock('latest');
      const lagSeconds = Math.max(0, Math.round(Date.now() / 1000 - b.timestamp));
      return { head: b.number, lagSeconds, ok: lagSeconds < 180 }; // X Layer makes ~1 block/s; minutes of lag means the chain or RPC is stuck
    }),
    timed('contract', async () => ({ giveaways: Number(await lw().count()) })),
    timed('circuit', async () => {
      // a fixed known answer: 16,777,215 mod 65,535 = 255
      const r = await runCircuit(0xffffff, 65535);
      if (!r.onchain || r.out !== 255) throw new Error(`circuit returned ${r.out}`);
      return { id: C.drawCircuitId, answer: r.out };
    }),
  ]);
  const okCount = Object.values(checks).filter((c) => c.ok).length;
  const status = okCount === 3 ? 'ok' : checks.rpc.ok ? 'degraded' : 'down';
  if (status !== 'ok') { res.statusCode = 503; console.warn(JSON.stringify({ level: 'warn', health: status, checks })); }
  return { status, chainId: C.chainId, contract: C.luckwire, circuits: C.circuits, checks, ms: Date.now() - t0, time: new Date().toISOString() };
}, { sMaxAge: 5 });
