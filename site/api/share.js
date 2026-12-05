/* GET /g/:id (rewritten here): a tiny page whose tags give X/Telegram/Discord a giveaway card,
   then sends people on to the giveaway page in the app. */
const { cardFor, SITE } = require('./_card');

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

module.exports = async (req, res) => {
  const raw = String(req.query?.id ?? '');
  const id = /^\d{1,9}$/.test(raw) ? Number(raw) : null;
  const c = id === null ? null : await cardFor(id);
  const to = id === null ? '/' : `/#/g/${id}`;
  const title = c ? (c.title.toLowerCase().includes(c.prize.split(' ').pop().toLowerCase()) ? c.title : `${c.prize}: ${c.title}`) : 'Luckwire: luck you can check';
  const desc = c ? c.desc : 'X giveaways where the prize is locked onchain and a circuit picks the winner. Anyone can re-run the draw.';
  // the version makes X fetch a fresh picture when the giveaway moves on (entries close, winner drawn)
  const img = c ? `${SITE}/api/og?id=${id}&v=${c.status}-${c.drawn}` : `${SITE}/api/og`;
  const url = c ? c.url : SITE;
  res.statusCode = 200;
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.setHeader('Cache-Control', 'public, max-age=0, s-maxage=60, stale-while-revalidate=300');
  res.end(`<!doctype html><html lang="en"><head><meta charset="utf-8">
<title>${esc(title)}</title>
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="description" content="${esc(desc)}">
<link rel="canonical" href="${esc(url)}">
<meta property="og:type" content="website"><meta property="og:site_name" content="Luckwire">
<meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(desc)}">
<meta property="og:url" content="${esc(url)}"><meta property="og:image" content="${esc(img)}">
<meta property="og:image:width" content="1200"><meta property="og:image:height" content="630">
<meta name="twitter:card" content="summary_large_image"><meta name="twitter:site" content="@luck_wire">
<meta name="twitter:title" content="${esc(title)}"><meta name="twitter:description" content="${esc(desc)}"><meta name="twitter:image" content="${esc(img)}">
<meta http-equiv="refresh" content="0;url=${esc(to)}">
<script>location.replace(${JSON.stringify(to)})</script>
</head><body><a href="${esc(to)}">Open the giveaway</a></body></html>`);
};
