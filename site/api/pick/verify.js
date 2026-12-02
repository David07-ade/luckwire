/* GET /api/pick/verify?block=<n>&data=<proof>: re-run a free-picker proof link
   (#/pick/<block>/<data>) server-side and return the winners. */
const { provider, fair, runCircuit, handler, intParam, HttpError } = require('../_lib');

module.exports = handler(async (req) => {
  const blockNo = intParam(req.query.block, 'block', { min: 1 });
  let proof;
  try { proof = await fair.decodeProof(String(req.query.data || '')); } catch (e) { throw new HttpError(400, `data is not a valid proof link payload (${e.message || "unreadable"})`); }
  if (proof.e.length > 5000) throw new HttpError(413, 'Too many entries for the API (max 5,000)');
  const block = await provider().getBlock(blockNo);
  if (!block) throw new HttpError(404, `Block ${blockNo} does not exist yet`);
  const r = await fair.pickWinners(proof.e, proof.w, block.hash, runCircuit);
  return {
    block: blockNo, blockHash: block.hash, blockTime: new Date(block.timestamp * 1000).toISOString(),
    entries: proof.e.length, winnersWanted: proof.w, listHash: r.listHash,
    circuitRanOnchain: r.allOnchain, agreesWithRule: r.agrees,
    winners: r.picks,
  };
}, { sMaxAge: 300 });
