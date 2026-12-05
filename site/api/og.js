/* GET /api/og?id=N: the 1200x630 X/OpenGraph picture for a giveaway (no id: the site card). */
const fs = require('fs');
const path = require('path');
const { cardFor } = require('./_card');

const INK = '#1A1038', ORANGE = '#FF6A1F', WHITE = '#FFFFFF', DIM = 'rgba(255,255,255,0.62)';
const font = (f) => fs.readFileSync(path.join(__dirname, '_fonts', f));
let fonts;
const h = (type, style, ...children) => ({ type, props: { style: { display: 'flex', ...style }, children: children.flat().filter((c) => c !== null && c !== undefined && c !== false) } });
const LOGO = 'data:image/svg+xml;base64,' + Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" viewBox="-130 -130 260 260"><g stroke="#1A1038" stroke-width="12" stroke-linejoin="round"><path transform="rotate(-45)" d="M-33-26V-48A33 33 0 0 1 33-48V-26Z" fill="#FFFFFF"/><path transform="rotate(45)" d="M-33-26V-48A33 33 0 0 1 33-48V-26Z" fill="#FF6A1F"/><path transform="rotate(135)" d="M-33-26V-48A33 33 0 0 1 33-48V-26Z" fill="#FFFFFF"/><path transform="rotate(225)" d="M-33-26V-48A33 33 0 0 1 33-48V-26Z" fill="#FFFFFF"/></g><circle r="16" fill="#fff" stroke="#1A1038" stroke-width="10"/></svg>').toString('base64');

/** 24 bits from a hex string (entries hash), the same strip the draw card shows. */
function bits(hex) {
  const b = BigInt(/^0x[0-9a-f]+$/i.test(hex || '') ? hex : '0x9e3779b97f4a7c15');
  return Array.from({ length: 24 }, (_, i) => Number((b >> BigInt(i * 7 % 250)) & 1n));
}

function brand(right) {
  return h('div', { justifyContent: 'space-between', alignItems: 'center', width: '100%' },
    h('div', { alignItems: 'center', gap: 16 },
      h('div', { width: 64, height: 64, borderRadius: 32, background: WHITE, alignItems: 'center', justifyContent: 'center' }, { type: 'img', props: { src: LOGO, width: 54, height: 54 } }),
      h('div', { fontSize: 38, fontWeight: 800, color: WHITE, letterSpacing: -1.2 }, 'Luckwire')),
    right);
}
const strip = (on) => h('div', { gap: 8 }, on.map((v) => h('div', { width: 30, height: 30, borderRadius: 7, background: v ? ORANGE : 'rgba(255,255,255,0.12)' })));

function giveawayCard(c) {
  const title = c.title.length > 64 ? c.title.slice(0, 63).replace(/\s+\S*$/, '') + '…' : c.title;
  const prizeSize = c.prize.length > 14 ? 96 : c.prize.length > 10 ? 120 : 148;
  return h('div', { width: 1200, height: 630, background: INK, flexDirection: 'column', padding: '56px 72px', justifyContent: 'space-between', fontFamily: 'Bricolage' },
    brand(h('div', { background: ORANGE, color: INK, fontSize: 30, fontWeight: 800, padding: '12px 26px', borderRadius: 16 }, c.badge)),
    h('div', { flexDirection: 'column', gap: 6 },
      h('div', { fontSize: prizeSize, fontWeight: 800, color: ORANGE, letterSpacing: -5, lineHeight: 1 }, c.prize),
      h('div', { fontSize: 46, fontWeight: 600, color: WHITE, letterSpacing: -1, lineHeight: 1.12, maxWidth: 1000 }, title)),
    h('div', { flexDirection: 'column', gap: 26 },
      strip(bits(c.seed)),
      h('div', { justifyContent: 'space-between', alignItems: 'center', fontSize: 32, color: DIM, fontWeight: 600 },
        h('div', { gap: 34, alignItems: 'center' },
          h('div', { color: WHITE }, c.entries),
          h('div', { width: 8, height: 8, borderRadius: 4, background: ORANGE }),
          h('div', { color: WHITE, fontFamily: c.status === 'done' && c.winners.length === 1 ? 'Martian' : 'Bricolage', fontSize: c.status === 'done' && c.winners.length === 1 ? 28 : 32 }, c.line)),
        h('div', {}, `luckwire.vercel.app/g/${c.id}`))));
}

function siteCard() {
  return h('div', { width: 1200, height: 630, background: INK, flexDirection: 'column', padding: '56px 72px', justifyContent: 'space-between', fontFamily: 'Bricolage' },
    brand(h('div', { fontSize: 30, color: DIM, fontWeight: 600 }, 'luckwire.vercel.app')),
    h('div', { flexDirection: 'column', gap: 4 },
      h('div', { fontSize: 118, fontWeight: 800, color: WHITE, letterSpacing: -5, lineHeight: 0.98 }, 'Luck you'),
      h('div', { fontSize: 118, fontWeight: 800, color: ORANGE, letterSpacing: -5, lineHeight: 0.98 }, 'can check.')),
    h('div', { flexDirection: 'column', gap: 26 },
      strip(bits('0x6c75636b776972652069732066616972')),
      h('div', { fontSize: 34, color: DIM, fontWeight: 600 }, 'Giveaways where a circuit picks the winner.')));
}

module.exports = async (req, res) => {
  const { ImageResponse } = await import('@vercel/og');
  fonts = fonts || [
    { name: 'Bricolage', data: font('brico-600.ttf'), weight: 600, style: 'normal' },
    { name: 'Bricolage', data: font('brico-800.ttf'), weight: 800, style: 'normal' },
    { name: 'Martian', data: font('martian-500.ttf'), weight: 500, style: 'normal' },
  ];
  const raw = req.query?.id;
  const card = /^\d+$/.test(String(raw ?? '')) ? await cardFor(Number(raw)) : null;
  const img = new ImageResponse(card ? giveawayCard(card) : siteCard(), { width: 1200, height: 630, fonts });
  const buf = Buffer.from(await img.arrayBuffer());
  res.statusCode = 200;
  res.setHeader('Content-Type', 'image/png');
  // open giveaways change (entries, countdown); finished ones don't
  res.setHeader('Cache-Control', card && card.status !== 'open' && card.status !== 'closing' ? 'public, max-age=3600, s-maxage=86400' : 'public, max-age=60, s-maxage=120, stale-while-revalidate=600');
  res.end(buf);
};
