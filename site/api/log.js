/* POST /api/log: client error beacons. Written as one JSON line to the
   function log (visible in Vercel runtime logs). No storage, no PII: the
   body is trimmed to known fields and wallet addresses are masked. */
const { handler, HttpError } = require('./_lib');

const mask = (s) => String(s ?? '').replace(/0x[a-fA-F0-9]{40}/g, (a) => a.slice(0, 6) + '…' + a.slice(-4)).slice(0, 300);

module.exports = handler(async (req, res) => {
  let body = req.body;
  if (typeof body === 'string' || Buffer.isBuffer(body)) { try { body = JSON.parse(String(body)); } catch { body = null; } }
  if (!body || typeof body !== 'object') throw new HttpError(400, 'Expected a JSON body');
  const rec = { level: 'client-error', kind: mask(body.kind), message: mask(body.message), route: mask(body.route), src: mask(body.src), line: Number(body.line) || undefined, v: mask(body.v), ua: mask(body.ua).slice(0, 120) };
  console.log(JSON.stringify(rec));
  res.statusCode = 202;
  return { ok: true };
}, { sMaxAge: 0, methods: ['POST'] });
