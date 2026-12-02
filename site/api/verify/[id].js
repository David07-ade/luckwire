/* GET /api/verify/{id}: re-derive every draw of a giveaway from the chain.
   For each pick: the seed from the seed block's hash, the circuit's answer
   (re-run now), the Fisher-Yates position and the winner's address. */
const { lw, provider, fair, runCircuit, handler, intParam, readGiveaway, HttpError } = require('../_lib');

module.exports = handler(async (req) => {
  const id = intParam(req.query.id, 'id');
  const { g, entries, picks } = await readGiveaway(id);
  if (!picks.length) return { id, verified: null, reason: 'No draws yet', picks: [] };
  const seedBlock = Number(g.seedBlock);
  const block = await provider().getBlock(seedBlock);
  if (!block) throw new HttpError(502, 'Seed block not available from the RPC');
  const n = Number(entries);
  const swap = new Map(); const at = (i) => (swap.has(i) ? swap.get(i) : i);
  const out = [];
  for (let k = 0; k < picks.length; k++) {
    const p = picks[k];
    const pool = n - k;
    const seed = fair.drawSeed(block.hash, id, k, g.entriesHash);
    const r = await runCircuit(seed, pool);
    const position = at(r.out); swap.set(r.out, at(pool - 1));
    const [who] = await lw().entrants(id, position, 1);
    const checks = {
      seed: seed === Number(p.seed),
      pool: pool === Number(p.pool),
      circuit: r.onchain && r.out === Number(p.output),
      math: r.out === seed % pool,
      position: position === Number(p.position),
      winner: !!who && who.toLowerCase() === p.winner.toLowerCase(),
    };
    out.push({ k, winner: p.winner, seed, pool, output: r.out, position, circuitRanNow: r.onchain, circuitVerifiedAtDraw: p.circuitVerified, checks, ok: Object.values(checks).every(Boolean) });
  }
  return {
    id, verified: out.every((x) => x.ok), seedBlock, seedBlockHash: block.hash, entriesHash: g.entriesHash, entries: n,
    rule: 'seed_k = uint24(keccak256(abi.encode(blockhash(seedBlock), id, k, entriesHash))); output = DRAW circuit(seed_k, entries - k) = seed_k mod (entries - k); winner by sparse Fisher-Yates without replacement',
    picks: out,
  };
}, { sMaxAge: 30 });
