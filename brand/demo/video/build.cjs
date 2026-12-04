// Generates index.html + compositions/*.html for the "we tried to rig it" film.
// Every hash, block and address comes from ../footage/log.json (the real recording), never typed by hand.
//   node build.js
const fs = require('fs');
const path = require('path');
const L = require('../footage/log.json');
const F = L.facts;
const C = Object.fromEntries(L.cheats.map((c) => [c.fn + (c.fn === 'draw' ? (c.error === 'TooEarly' ? '1' : '2') : ''), c]));
const n = (x) => Number(x).toLocaleString('en');
const { getAddress } = require('../../../node_modules/ethers');
const sh = (a) => { a = getAddress(a); return a.slice(0, 6) + '…' + a.slice(-4); };
const tx = (h) => h.slice(0, 10) + '…' + h.slice(-4);
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

const M = L.markers;
const { execFileSync } = require('child_process');
const FOOT = path.join(__dirname, '../footage'), A = path.join(__dirname, 'assets');
const dur = (f) => Number(execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', f]).toString());
for (const f of ['host.mp4', 'stranger.mp4']) fs.copyFileSync(path.join(FOOT, f), path.join(A, f));
fs.copyFileSync(path.join(__dirname, '../../launch/figures.png'), path.join(A, 'figures.png'));
const HOST_END = dur(path.join(A, 'host.mp4')), STR_END = dur(path.join(A, 'stranger.mp4'));
const still = (src, t, out) => execFileSync('ffmpeg', ['-v', 'error', '-y', '-ss', String(Math.max(0, Math.min(t, (src === 'host.mp4' ? HOST_END : STR_END) - 0.05))), '-i', path.join(A, src), '-frames:v', '1', '-update', '1', path.join(A, out)]);
still('host.mp4', M.cheat1 + 0.3, 't1-bg.png');
still('host.mp4', M.cheat2 + 0.2, 't2-bg.png');
still('stranger.mp4', M.s_landed + 2.6, 'landed-still.png'); // after the confetti
still('stranger.mp4', STR_END - 0.04, 'rerun-still.png');
const T = {
  setup: { from: 0.3, rate: +((M.created + 0.8 - 0.3) / 8).toFixed(3) },
  entries: { from: +(M.entries_start - 0.8).toFixed(2) },
  close: { from: +(M.close_click - 1.1).toFixed(2), b: +(M.closed + 1.6).toFixed(2) }, // cut past the in-place refresh + scroll back to top
  draw1: { from: +Math.max(0, M.s_draw_click - 0.6).toFixed(2) },
  draw2: { from: +(M.s_landed - 3.4).toFixed(2) },
  rerun: { from: +(M.s_proof_open - 0.5).toFixed(2) },
};
T.entries.rate = +((M.entries_done + 0.4 - T.entries.from) / 8).toFixed(3);
T.rerun.dur = +Math.min(5.3, STR_END - T.rerun.from - 0.05).toFixed(2);
console.log('timing', JSON.stringify(T));

const S = 1408 / 1920; // footage scale inside the window
const WIN = { x: 256, y: 228, w: 1408, h: 792 };

// ---------- shared pieces ----------
const FONTS = `@font-face { font-family: 'Bricolage Grotesque'; src: url('assets/fonts/bricolage.woff2') format('woff2'); font-weight: 200 800; }
    @font-face { font-family: 'Martian Mono'; src: url('assets/fonts/martian.woff2') format('woff2'); font-weight: 100 800; }`;
const BASE = `${FONTS}
    #root { position: absolute; inset: 0; background: #F5F3FA; color: #1A1038; font-family: 'Bricolage Grotesque', sans-serif; overflow: hidden; }
    .cap { position: absolute; left: ${WIN.x}px; top: 78px; width: ${WIN.w}px; height: 130px; }
    .kick { position: absolute; left: 0; top: 0; font-size: 30px; font-weight: 650; color: #5B5577; letter-spacing: -.01em; }
    .head { position: absolute; left: 0; top: 42px; font-size: 60px; font-weight: 750; letter-spacing: -.035em; line-height: 1.05; white-space: nowrap; }
    .head .w { display: inline-block; margin-right: .22em; }
    .win { position: absolute; left: ${WIN.x}px; top: ${WIN.y}px; width: ${WIN.w}px; height: ${WIN.h}px; border-radius: 22px; overflow: hidden; background: #fff;
      box-shadow: 0 0 0 1.5px #DCD7EA, 0 1px 2px rgba(26,16,56,.06), 0 30px 60px -30px rgba(26,16,56,.35); }
    .cam { position: absolute; left: 0; top: 0; width: 1920px; height: 1080px; transform-origin: 0 0; transform: scale(${S.toFixed(6)}); }
    .zoom { position: absolute; left: 0; top: 0; width: 1920px; height: 1080px; }
    .media { position: absolute; left: 0; top: 0; width: 1920px; height: 1080px; object-fit: cover; }
    .hl { position: absolute; border: 6px solid #FF6A1F; border-radius: 18px; opacity: 0; }
    .hl.ink { border-color: #1A1038; border-style: dashed; }
    .tag { position: absolute; left: 50%; bottom: calc(100% + 14px); transform: translateX(-50%); white-space: nowrap; background: #FF6A1F; color: #1A1038;
      font: 750 42px 'Bricolage Grotesque', sans-serif; padding: 10px 22px; border-radius: 14px; }
    .hl.ink .tag { background: #1A1038; color: #F5F3FA; }
    .hl.side .tag { left: auto; right: calc(100% + 16px); bottom: auto; top: 50%; transform: translateY(-50%); }
    .veil { position: absolute; inset: 0; background: rgba(245,243,250,.7); opacity: 0; }
    .term { position: absolute; left: 370px; top: 262px; width: 1180px; background: #1A1038; color: #F1EEFA; border-radius: 22px; padding: 34px 44px 38px;
      box-shadow: 0 1px 2px rgba(26,16,56,.2), 0 40px 80px -36px rgba(26,16,56,.6); opacity: 0; }
    .ttl { font: 600 28px 'Bricolage Grotesque', sans-serif; color: #A8A1C4; margin-bottom: 18px; }
    .tl { display: none; font: 400 28px/1.6 'Martian Mono', monospace; white-space: nowrap; letter-spacing: -.02em; }
    .tl .pr { color: #A8A1C4; margin-right: .6em; }
    .tl.bad { color: #FF6A1F; font-weight: 500; }
    .tl.why { font: 600 30px/1.4 'Bricolage Grotesque', sans-serif; color: #F1EEFA; margin: 6px 0 4px; white-space: normal; }
    .tl.meta { color: #A8A1C4; font-size: 28px; }
    .tl.gap { height: 14px; }
    .tl.ok { color: #F1EEFA; }`;

// GSAP helpers injected into every scene script
const HELPERS = `
    const words = (sel, at) => tl.fromTo(sel + ' .w', { opacity: 0, filter: 'blur(6px)' }, { opacity: 1, filter: 'blur(0px)', duration: 0.13, stagger: 0.067, ease: 'power2.out' }, at);
    const fadeIn = (sel, at, d = 0.2) => tl.fromTo(sel, { opacity: 0, filter: 'blur(6px)' }, { opacity: 1, filter: 'blur(0px)', duration: d, ease: 'power2.out' }, at);
    const out = (sel, at) => tl.to(sel, { opacity: 0, filter: 'blur(8px)', duration: 0.18, ease: 'power2.in' }, at);
    const type = (sel, at, len) => tl.fromTo(sel, { clipPath: 'inset(0 100% 0 0)' }, { clipPath: 'inset(0 0% 0 0)', duration: Math.max(0.25, len / 36), ease: 'steps(' + Math.max(1, len) + ')' }, at);
    const show = (sel, at) => tl.fromTo(sel, { opacity: 0 }, { opacity: 1, duration: 0.01 }, at);
    const box = (sel, at) => tl.fromTo(sel, { opacity: 0, scale: 1.08 }, { opacity: 1, scale: 1, duration: 0.25, ease: 'power3.out' }, at);
    const term = (sel, at) => tl.fromTo(sel, { opacity: 0, y: 30 }, { opacity: 1, y: 0, duration: 0.45, ease: 'expo.out' }, at);
    const veil = (sel, at) => tl.fromTo(sel, { opacity: 0 }, { opacity: 1, duration: 0.3, ease: 'power2.out' }, at);`;

const W = (text) => text.split(' ').map((w) => `<span class="w">${esc(w)}</span>`).join('');
const cap = (id, items) => `<div class="cap">${items.map((it, i) => `
      <div class="kick" id="${id}-k${i}">${esc(it.k)}</div>
      <h2 class="head" id="${id}-h${i}">${W(it.h)}</h2>`).join('')}
    </div>`;
// a caption track: [{k, h, at}] -> first appears at `at`, each later one swaps in
const capTL = (id, items) => items.map((it, i) => {
  let s = '';
  if (i > 0) s += `out('#${id}-h${i - 1}', ${it.at - 0.2}); ${items[i - 1].k !== it.k ? `out('#${id}-k${i - 1}', ${it.at - 0.2});` : `tl.set('#${id}-k${i - 1}', { opacity: 0 }, ${it.at});`}\n    `;
  s += `${i > 0 && items[i - 1].k === it.k ? `show('#${id}-k${i}', ${it.at});` : `fadeIn('#${id}-k${i}', ${it.at});`} words('#${id}-h${i}', ${it.at + 0.08});`;
  return s;
}).join('\n    ');
const hidden = (id, items) => items.map((_, i) => `#${id}-k${i}, #${id}-h${i}`).join(', ');
// a box over footage, in footage pixels (1920 space)
const hl = (id, r, label, ink = false, pad = 8, side = false) => `<div class="hl${ink ? ' ink' : ''}${side ? ' side' : ''}" id="${id}" style="left:${r.x - pad}px;top:${r.y - pad}px;width:${r.w + pad * 2}px;height:${r.h + pad * 2}px">${label ? `<span class="tag">${esc(label)}</span>` : ''}</div>`;
// terminal: lines [{cls, text, id}]
const termHTML = (id, title, lines) => `<div class="term" id="${id}"><div class="ttl">${esc(title)}</div>${lines.map((l) => `<div class="tl ${l.cls || ''}" id="${l.id}">${l.cls === 'cmd' ? '<span class="pr">$</span>' : ''}${esc(l.text)}</div>`).join('')}</div>`;

function scene(id, dur, { html, js, css = '' }) {
  return `<template>
  <style>
    ${BASE}
    ${css}
  </style>
  <div id="root" data-composition-id="${id}" data-width="1920" data-height="1080" data-start="0" data-duration="${dur}">
    ${html}
  </div>
  <script>
    const tl = gsap.timeline({ paused: true });${HELPERS}
    ${js}
    window.__timelines["${id}"] = tl;
  </script>
</template>
`;
}

// footage geometry (1920 space), measured on the recorded frames
const R = {
  friendChip: { x: 1146, y: 408, w: 204, h: 66 },
  winnerChip: { x: [1146, 1361, 1575][F.position % 3], y: 330 + 78 * Math.floor(F.position / 3), w: 205, h: 66 },
  seedPill: { x: 104, y: 144, w: 482, h: 56 },
  rerunLine: { x: 135, y: 580, w: 480, h: 38 },
  drawCard: { cx: 1463, cy: 440 },
};
{
  const col = R.winnerChip.x + 150;
  const raw = execFileSync('ffmpeg', ['-v', 'error', '-i', path.join(A, 'landed-still.png'), '-vf', `crop=1:1080:${col}:0,format=rgb24`, '-f', 'rawvideo', '-']);
  let top = -1;
  for (let y = 0; y < 1080 - 12 && top < 0; y++) {
    let ok = true; for (let k = 0; k < 12; k++) { const i = (y + k) * 3; if (!(raw[i] > 235 && raw[i + 1] > 85 && raw[i + 1] < 130 && raw[i + 2] < 70)) { ok = false; break; } }
    if (ok) top = y;
  }
  if (top < 0) throw new Error('winner chip not found on the landed still');
  const shift = top - R.winnerChip.y;
  console.log('landed still scroll shift', shift);
  R.landWinner = { ...R.winnerChip, y: R.winnerChip.y + shift };
  R.landFriend = { ...R.friendChip, y: R.friendChip.y + shift };
  R.landCard = { cx: R.drawCard.cx, cy: R.drawCard.cy + shift };
}
const friend = sh(F.friend), winner = sh(F.winner);
const scenes = [];

// 1. hook ------------------------------------------------------------------
scenes.push(['hook', 5.5, {
  css: `#hook-t { position: absolute; left: 192px; top: 300px; width: 900px; font-size: 104px; font-weight: 780; letter-spacing: -.05em; line-height: .98; }
    #hook-t .w { display: inline-block; margin-right: .2em; }
    #hook-s { position: absolute; left: 192px; top: 560px; width: 820px; font-size: 38px; font-weight: 600; line-height: 1.3; color: #1A1038; }
    #hook-s .w { display: inline-block; margin-right: .24em; }
    #hook-n { position: absolute; left: 192px; top: 700px; width: 820px; font-size: 30px; font-weight: 550; color: #5B5577; }
    #hook-art { position: absolute; right: -60px; top: 90px; width: 1000px; height: 818px; object-fit: contain; -webkit-mask-image: linear-gradient(90deg, transparent 0, #000 22%), linear-gradient(0deg, transparent 0, #000 14%), linear-gradient(180deg, transparent 0, #000 10%); -webkit-mask-composite: source-in; mask-image: linear-gradient(90deg, transparent 0, #000 22%), linear-gradient(0deg, transparent 0, #000 14%), linear-gradient(180deg, transparent 0, #000 10%); mask-composite: intersect; }`,
  html: `<img id="hook-art" src="assets/figures.png" alt="">
    <h1 id="hook-t">${W('We tried to rig our own giveaway.')}</h1>
    <p id="hook-s">${W('So my friend would win. Five tricks, all on camera.')}</p>
    <p id="hook-n">Real Luckwire contract, on a local fork of X Layer mainnet.</p>`,
  js: `words('#hook-s', 0.6);
    fadeIn('#hook-n', 1.9, 0.25);
    tl.to('#hook-t, #hook-s, #hook-n', { opacity: 0, filter: 'blur(8px)', duration: 0.2, ease: 'power2.in' }, 5.2);
    tl.to('#hook-art', { opacity: 0, x: -40, duration: 0.25, ease: 'power3.in' }, 5.15);`,
}]);

// footage scene builder
function footage(id, dur, { media, caps, boxes = [], zoomTo = null, extraHTML = '', extraJS = '', enter = false }) {
  const m = media.map((v, i) => v.img
    ? `<img id="${id}-m${i}" class="clip media" src="${v.img}" data-start="${v.start}" data-duration="${v.dur}" data-track-index="${i + 1}" alt="">`
    : `<video id="${id}-m${i}" class="clip media" src="${v.src}" data-start="${v.start}" data-duration="${v.dur}" data-media-start="${v.from}" data-playback-rate="${v.rate || 1}" data-track-index="${i + 1}" muted playsinline></video>`).join('\n          ');
  const bx = boxes.map((b) => hl(`${id}-${b.id}`, b.r, b.label, b.ink, 8, b.side)).join('\n          ');
  return scene(id, dur, {
    css: `#${id}-zoom { transform-origin: ${zoomTo ? `${zoomTo.cx}px ${zoomTo.cy}px` : '50% 50%'}; }` + (extraHTML.css || ''),
    html: `${cap(id, caps)}
    <div class="win" id="${id}-win">
      <div class="cam">
        <div class="zoom" id="${id}-zoom">
          ${m}
          ${bx}
        </div>
      </div>
      ${extraHTML.win || ''}
    </div>
    ${extraHTML.over || ''}`,
    js: `${enter ? `tl.fromTo('#${id}-win', { opacity: 0, scale: 0.97 }, { opacity: 1, scale: 1, duration: 0.6, ease: 'expo.out' }, 0);` : ''}
    ${capTL(id, caps)}
    ${boxes.map((b) => `box('#${id}-${b.id}', ${b.at});`).join('\n    ')}
    ${zoomTo ? `tl.fromTo('#${id}-zoom', { scale: 1 }, { scale: ${zoomTo.scale}, duration: 0.8, ease: 'power2.inOut' }, ${zoomTo.at});` : ''}
    ${extraJS}`,
  });
}

// 2. setup
scenes.push(['setup', 8, () => footage('setup', 8, {
  enter: true,
  media: [{ src: 'assets/host.mp4', start: 0, dur: 8, from: T.setup.from, rate: T.setup.rate }],
  caps: [{ k: 'The setup', h: 'The host locks a 5 OKB prize in the contract.', at: 0.15 }],
})]);

// 3. entries
scenes.push(['entries', 8, () => footage('entries', 8, {
  media: [{ src: 'assets/host.mp4', start: 0, dur: 8, from: T.entries.from, rate: T.entries.rate }],
  caps: [{ k: 'Ten wallets enter', h: `One of them is my friend, ${friend}.`, at: 0.1 }],
  boxes: [{ id: 'friend', r: R.friendChip, label: 'my friend', ink: true, side: true, at: 5.6 }],
})]);

// trick scene builder: a still behind a veil, the host's console on top
function trick(id, dur, { bg, caps, title, blocks }) {
  const lines = [], tjs = [];
  blocks.forEach((b, bi) => {
    b.lines.forEach((l, li) => {
      const lid = `${id}-b${bi}l${li}`; lines.push({ ...l, id: lid });
      const at = b.at + (l.dt || 0);
      tjs.push(`tl.set('#${lid}', { display: 'block' }, ${at});`);
      if (l.cls === 'cmd') tjs.push(`type('#${lid}', ${at}, ${l.text.length + 2});`);
      else tjs.push(`fadeIn('#${lid}', ${at}, 0.18);`);
    });
  });
  return scene(id, dur, {
    html: `${cap(id, caps)}
    <div class="win"><div class="cam"><div class="zoom"><img id="${id}-bg" class="clip media" src="${bg}" data-start="0" data-duration="${dur}" data-track-index="1" alt=""></div></div><div class="veil" id="${id}-veil"></div></div>
    ${termHTML(`${id}-term`, title, lines)}`,
    js: `veil('#${id}-veil', 0.05);
    term('#${id}-term', 0.15);
    ${capTL(id, caps)}
    ${tjs.join('\n    ')}`,
  });
}

// 4. trick 1: cancel and restart
scenes.push(['trick1', 6.4, () => trick('trick1', 6.4, {
  bg: 'assets/t1-bg.png',
  caps: [{ k: 'Trick 1 of 5', h: 'Cancel and restart until my friend wins.', at: 0.1 }],
  title: "Host's wallet, calling the Luckwire contract",
  blocks: [{ at: 0.9, lines: [
    { cls: 'cmd', text: 'host.cancel(giveaway 0)' },
    { cls: 'bad', text: `✕ Rejected: ${C.cancel.error}`, dt: 1.25 },
    { cls: 'why', text: 'People already entered, so the prize is locked in.', dt: 1.7 },
    { cls: 'meta', text: `mined in block ${n(C.cancel.block)}  ·  tx ${tx(C.cancel.hash)}`, dt: 2.3 },
  ] }],
})]);

// 5. close (allowed) and the seed block that doesn't exist yet
scenes.push(['close', 6, () => footage('close', 6, {
  media: [
    { src: 'assets/host.mp4', start: 0, dur: 1.6, from: T.close.from, rate: 1 },
    { src: 'assets/host.mp4', start: 1.6, dur: +Math.min(4.4, HOST_END - T.close.b - 0.05).toFixed(2), from: T.close.b, rate: 1 },
  ],
  caps: [
    { k: 'A fair move', h: 'The host locks the entries. That’s allowed.', at: 0.1 },
    { k: 'A fair move', h: `The seed is block ${n(F.seedBlock)}. It doesn’t exist yet.`, at: 3.1 },
  ],
  boxes: [{ id: 'seed', r: R.seedPill, label: '', at: 3.4 }],
})]);

// 6. tricks 2-4 with the seed block landing in between
scenes.push(['tricks', 15, () => trick('tricks', 15, {
  bg: 'assets/t2-bg.png',
  caps: [
    { k: 'Trick 2 of 5', h: 'Draw right now, before the seed block.', at: 0.1 },
    { k: 'Then', h: `Block ${n(F.seedBlock)} lands. Nobody knew its hash.`, at: 4.4 },
    { k: 'Trick 3 of 5', h: 'Sneak my friend back in after the close.', at: 7.4 },
    { k: 'Trick 4 of 5', h: 'My friend tries to enter late.', at: 11.2 },
  ],
  title: "Host's wallet, calling the Luckwire contract",
  blocks: [
    { at: 0.8, lines: [
      { cls: 'cmd', text: 'host.draw(giveaway 0)' },
      { cls: 'bad', text: `✕ Rejected: ${C.draw1.error}. The seed block isn’t mined yet.`, dt: 1.1 },
      { cls: 'meta', text: `mined in block ${n(C.draw1.block)}  ·  tx ${tx(C.draw1.hash)}`, dt: 1.6 },
    ] },
    { at: 4.6, lines: [
      { cls: 'gap', text: '' },
      { cls: 'ok', text: `▸ block ${n(F.seedBlock)} mined, 0 transactions in it` },
      { cls: 'meta', text: `  hash ${F.seedBlockHash.slice(0, 22)}…${F.seedBlockHash.slice(-6)}`, dt: 0.5 },
    ] },
    { at: 7.6, lines: [
      { cls: 'gap', text: '' },
      { cls: 'cmd', text: `host.addEntries(giveaway 0, [${friend}])` },
      { cls: 'bad', text: `✕ Rejected: ${C.addEntries.error}. The list is locked.`, dt: 1.5 },
      { cls: 'meta', text: `mined in block ${n(C.addEntries.block)}  ·  tx ${tx(C.addEntries.hash)}`, dt: 2.0 },
    ] },
    { at: 11.4, lines: [
      { cls: 'gap', text: '' },
      { cls: 'cmd', text: 'friend.enter(giveaway 0)' },
      { cls: 'bad', text: `✕ Rejected: ${C.enter.error}. Too late.`, dt: 1.1 },
      { cls: 'meta', text: `mined in block ${n(C.enter.block)}  ·  tx ${tx(C.enter.hash)}`, dt: 1.6 },
    ] },
  ],
})]);

// 7. the draw, by a stranger
scenes.push(['draw', 9, () => footage('draw', 9, {
  media: [
    { src: 'assets/stranger.mp4', start: 0, dur: 1.7, from: T.draw1.from, rate: 1 },
    { src: 'assets/stranger.mp4', start: 1.7, dur: 5.3, from: T.draw2.from, rate: 1 },
    { img: 'assets/landed-still.png', start: 7, dur: 2 },
  ],
  caps: [
    { k: 'The draw', h: 'A stranger presses Draw. The circuit picks.', at: 0.1 },
    { k: 'The result', h: `${winner} wins. Not my friend.`, at: 6.9 },
  ],
  zoomTo: { cx: R.landCard.cx, cy: Math.max(R.landCard.cy, 330), scale: 1.32, at: 7.0 },
  boxes: [
    { id: 'winner', r: R.landWinner, label: 'winner', side: F.position % 3 === 0, at: 7.6 },
    { id: 'friend', r: R.landFriend, label: 'my friend', ink: true, side: true, at: 7.9 },
  ],
})]);

// 8. trick 5: draw again
scenes.push(['trick5', 6, () => trick('trick5', 6, {
  bg: 'assets/landed-still.png',
  caps: [{ k: 'Trick 5 of 5', h: 'Fine. Draw again for a different winner.', at: 0.1 }],
  title: "Host's wallet, calling the Luckwire contract",
  blocks: [{ at: 0.8, lines: [
    { cls: 'cmd', text: 'host.draw(giveaway 0)' },
    { cls: 'bad', text: `✕ Rejected: ${C.draw2.error}`, dt: 1.0 },
    { cls: 'why', text: 'One draw per winner. They were paid in the same transaction.', dt: 1.4 },
    { cls: 'meta', text: `mined in block ${n(C.draw2.block)}  ·  tx ${tx(C.draw2.hash)}`, dt: 2.0 },
  ] }],
})]);

// 9. anyone can re-run it
scenes.push(['rerun', 6.5, () => footage('rerun', 6.5, {
  media: [
    { src: 'assets/stranger.mp4', start: 0, dur: T.rerun.dur, from: T.rerun.from, rate: 1 },
    { img: 'assets/rerun-still.png', start: T.rerun.dur, dur: +(6.5 - T.rerun.dur).toFixed(2) },
  ],
  caps: [{ k: 'Check it yourself', h: 'Anyone can re-run the circuit. Same winner.', at: 0.1 }],
  zoomTo: { cx: 380, cy: 600, scale: 1.25, at: T.rerun.dur - 0.4 },
  boxes: [{ id: 'same', r: R.rerunLine, label: '', at: T.rerun.dur }],
})]);

// 10. outro
scenes.push(['outro', 8, {
  css: `#outro-t { position: absolute; left: 192px; top: 300px; font-size: 128px; font-weight: 780; letter-spacing: -.05em; line-height: .96; }
    #outro-t .w { display: inline-block; margin-right: .18em; }
    #outro-u { position: absolute; left: 192px; top: 470px; background: #FF6A1F; color: #1A1038; font-size: 44px; font-weight: 750; padding: 20px 34px; border-radius: 18px; letter-spacing: -.01em; }
    #outro-n { position: absolute; left: 192px; top: 640px; width: 800px; font-size: 30px; line-height: 1.45; font-weight: 550; color: #5B5577; }
    #outro-art { position: absolute; right: -60px; top: 130px; width: 1000px; height: 818px; object-fit: contain; -webkit-mask-image: linear-gradient(90deg, transparent 0, #000 22%), linear-gradient(0deg, transparent 0, #000 14%), linear-gradient(180deg, transparent 0, #000 10%); -webkit-mask-composite: source-in; mask-image: linear-gradient(90deg, transparent 0, #000 22%), linear-gradient(0deg, transparent 0, #000 14%), linear-gradient(180deg, transparent 0, #000 10%); mask-composite: intersect; }`,
  html: `<img id="outro-art" src="assets/figures.png" alt="">
    <h1 id="outro-t">${W('Luck you can check.')}</h1>
    <div id="outro-u">luckwire.vercel.app</div>
    <p id="outro-n" data-hold="true">Recorded on a local fork of X Layer mainnet with the deployed Luckwire contract (${sh(L.contract)}) and test wallets. Every rejected trick was a real, mined transaction.</p>`,
  js: `tl.fromTo('#outro-art', { opacity: 0, x: 80 }, { opacity: 1, x: 0, duration: 0.9, ease: 'expo.out' }, 0.05);
    words('#outro-t', 0.15);
    tl.fromTo('#outro-u', { opacity: 0, filter: 'blur(6px)' }, { opacity: 1, filter: 'blur(0px)', duration: 0.2, ease: 'power2.out' }, 0.75);
    fadeIn('#outro-n', 1.1, 0.25);`,
}]);

// ---------- write ----------
fs.mkdirSync(path.join(__dirname, 'compositions'), { recursive: true });
let t = 0; const hosts = [];
for (const [id, dur, def] of scenes) {
  const file = typeof def === 'function' ? def() : scene(id, dur, def);
  fs.writeFileSync(path.join(__dirname, 'compositions', id + '.html'), file);
  hosts.push(`      <div id="${id}" data-composition-id="${id}" data-composition-src="compositions/${id}.html" data-start="${+t.toFixed(2)}" data-duration="${dur}" data-track-index="1" data-track-kind="graphics" data-width="1920" data-height="1080"></div>`);
  t += dur;
}
const total = +t.toFixed(2);
fs.writeFileSync(path.join(__dirname, 'index.html'), `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=1920, height=1080" />
    <script src="https://cdn.jsdelivr.net/npm/gsap@3.15.0/dist/gsap.min.js"></script>
    <style>
      * { margin: 0; padding: 0; box-sizing: border-box; }
      html, body { margin: 0; width: 1920px; height: 1080px; overflow: hidden; background: #F5F3FA; }
      #bg { position: absolute; inset: 0; background: #F5F3FA; }
    </style>
  </head>
  <body>
    <div id="root" data-composition-id="main" data-start="0" data-duration="${total}" data-width="1920" data-height="1080">
      <div id="bg"></div>
${hosts.join('\n')}
    </div>
    <script>
      const tl = gsap.timeline({ paused: true });
      window.__timelines["main"] = tl;
    </script>
  </body>
</html>
`);
console.log('scenes', scenes.length, 'total', total, 's');
