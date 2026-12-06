// Builds the "share cards" film: index.html + compositions/*.html, timed to the music's bars.
// Facts (winner, amount, share text) come from ../footage/log.json, cards are the real /api/og output.
const fs = require('fs');
const path = require('path');
const log = JSON.parse(fs.readFileSync(path.join(__dirname, '../footage/log.json'), 'utf8'));
const M = log.markers;
const short = (a) => a.slice(0, 6) + '…' + a.slice(-4);
const WIN = short(log.facts.winner);
const shareResult = decodeURIComponent(new URL(log.facts.shares[1]).searchParams.get('text'));
const shareOpen = decodeURIComponent(new URL(log.facts.shares[0]).searchParams.get('text'));

const BAR = 60 / 124 * 4; // 124 bpm
const r = (x) => +x.toFixed(3);
const SCENES = [['hook', 3], ['reveal', 3], ['live', 4], ['drawing', 2], ['draw', 4], ['winner', 2], ['share', 5], ['outro', 3]];
let at = 0; const T = {};
for (const [id, bars] of SCENES) { T[id] = { start: r(at), dur: r(bars * BAR) }; at += bars * BAR; }
const TOTAL = r(at);
const F = 1 / 30;

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const chars = (s) => [...s].map((c) => (c === ' ' ? '<span class="ch"> </span>' : `<span class="ch">${esc(c)}</span>`)).join('');
const words = (s) => s.split(' ').map((w) => `<span class="w">${esc(w)}</span>`).join(' ');
const LOGO = '<svg viewBox="-130 -130 260 260"><g stroke="#1A1038" stroke-width="12" stroke-linejoin="round"><path transform="rotate(-45)" d="M-33-26V-48A33 33 0 0 1 33-48V-26Z" fill="#FFFFFF"/><path transform="rotate(45)" d="M-33-26V-48A33 33 0 0 1 33-48V-26Z" fill="#FF6A1F"/><path transform="rotate(135)" d="M-33-26V-48A33 33 0 0 1 33-48V-26Z" fill="#FFFFFF"/><path transform="rotate(225)" d="M-33-26V-48A33 33 0 0 1 33-48V-26Z" fill="#FFFFFF"/></g><circle r="16" fill="#fff" stroke="#1A1038" stroke-width="10"/></svg>';

const CSS = `
@font-face { font-family: 'Bricolage Grotesque'; src: url('assets/fonts/bricolage.woff2') format('woff2'); font-weight: 200 800; }
@font-face { font-family: 'Martian Mono'; src: url('assets/fonts/martian.woff2') format('woff2'); font-weight: 100 800; }
#root { position: absolute; inset: 0; background: #F5F3FA; color: #1A1038; font-family: 'Bricolage Grotesque', sans-serif; overflow: hidden; }
.head { position: absolute; left: 0; right: 0; top: 86px; text-align: center; font-size: 66px; font-weight: 760; letter-spacing: -.035em; line-height: 1.05; white-space: nowrap; }
.head .w { display: inline-block; }
.post { position: absolute; left: 410px; width: 1100px; background: #fff; border-radius: 30px; padding: 34px 32px 32px;
  box-shadow: 0 0 0 1.5px #DCD7EA, 0 2px 4px rgba(26,16,56,.05), 0 40px 80px -40px rgba(26,16,56,.35); }
.who { display: flex; align-items: center; gap: 18px; margin-bottom: 20px; }
.av { width: 68px; height: 68px; border-radius: 50%; background: #1A1038; display: grid; place-items: center; }
.av svg { width: 50px; height: 50px; }
.nm { font-size: 30px; font-weight: 750; letter-spacing: -.02em; line-height: 1.1; }
.hd { font-size: 28px; color: #5B5577; font-weight: 500; }
.txt { font-size: 34px; line-height: 1.38; font-weight: 500; letter-spacing: -.01em; }
.txt .ch { opacity: 0; }
.lnk { font-size: 34px; color: #1A1038; text-decoration: underline; text-decoration-color: #FF6A1F; text-decoration-thickness: 3px; text-underline-offset: 6px; font-weight: 600; margin-top: 4px; }
.cardw { position: relative; transform-origin: 50% 0; margin-top: 22px; width: 1036px; height: 544px; border-radius: 22px; overflow: hidden; box-shadow: 0 0 0 1.5px #DCD7EA; }
.cardi { position: absolute; inset: 0; }
.cardw img { position: absolute; left: 0; top: 0; width: 100%; height: 100%; }
.win { position: absolute; left: 256px; top: 228px; width: 1408px; height: 792px; border-radius: 22px; overflow: hidden; background: #fff;
  box-shadow: 0 0 0 1.5px #DCD7EA, 0 1px 2px rgba(26,16,56,.06), 0 30px 60px -30px rgba(26,16,56,.35); }
.cam { position: absolute; left: 0; top: 0; width: 1920px; height: 1080px; transform-origin: 0 0; transform: scale(0.733333); }
.zoom { position: absolute; left: 0; top: 0; width: 1920px; height: 1080px; }
.media { position: absolute; left: 0; top: 0; width: 1920px; height: 1080px; object-fit: cover; }
`;

const GS = `
const tl = gsap.timeline({ paused: true });
const words = (sel, at) => tl.fromTo(sel + ' .w', { opacity: 0, y: 26, filter: 'blur(8px)' }, { opacity: 1, y: 0, filter: 'blur(0px)', duration: 0.32, stagger: 0.07, ease: 'power3.out' }, at);
const out = (sel, at) => tl.to(sel, { opacity: 0, y: -18, filter: 'blur(8px)', duration: 0.22, ease: 'power2.in' }, at);
const type = (sel, at, per) => tl.fromTo(sel + ' .ch', { opacity: 0 }, { opacity: 1, duration: 0.001, stagger: per }, at);
const focus = (id, at, d) => {
  tl.to(id + ' .who, ' + id + ' .txt, ' + id + ' .lnk', { opacity: 0, duration: d * 0.6, ease: 'power2.out' }, at);
  tl.to(id, { backgroundColor: 'rgba(255,255,255,0)', boxShadow: '0 0 0 0px rgba(220,215,234,0), 0 0px 0px rgba(26,16,56,0), 0 0px 0px 0px rgba(26,16,56,0)', duration: d * 0.6 }, at);
  tl.to(id + ' .cardw', { scale: 1.2, y: -232, boxShadow: '0 0 0 1.5px #DCD7EA, 0 40px 80px -40px rgba(26,16,56,.45)', duration: d, ease: 'power3.inOut' }, at);
};
const focused = (id) => { tl.set(id + ' .who, ' + id + ' .txt, ' + id + ' .lnk', { opacity: 0 }, 0); tl.set(id, { backgroundColor: 'rgba(255,255,255,0)', boxShadow: 'none' }, 0); tl.set(id + ' .cardw', { scale: 1.2, y: -232, boxShadow: '0 0 0 1.5px #DCD7EA, 0 40px 80px -40px rgba(26,16,56,.45)' }, 0); };
const pop = (sel, at) => tl.fromTo(sel, { opacity: 0, scale: 0.94 }, { opacity: 1, scale: 1, duration: 0.42, ease: 'back.out(2.2)' }, at);
const swap = (sel, at) => { tl.fromTo(sel, { opacity: 0 }, { opacity: 1, duration: 0.12, ease: 'none' }, at); };
const bump = (sel, at) => tl.fromTo(sel, { scale: 1 }, { scale: 1.035, duration: 0.11, ease: 'power2.out', yoyo: true, repeat: 1 }, at);
`;

function scene(id, body, script) {
  return `<template>
  <style>${CSS}</style>
  <div id="root" data-composition-id="${id}" data-width="1920" data-height="1080" data-start="0" data-duration="${T[id].dur}">
${body}
  </div>
  <script>${GS}
${script}
    window.__timelines["${id}"] = tl;
  </script>
</template>
`;
}
const post = (id, top, inner) => `    <div class="post" id="${id}" style="top:${top}px"${id === 'sh-post' ? ' data-hold' : ''}>
      <div class="who"><div class="av">${LOGO}</div><div><div class="nm">luckwire</div><div class="hd">@luck_wire</div></div></div>
${inner}
    </div>`;
const cards = (pfx, list, first) => `      <div class="cardw" id="${pfx}-cw"><div class="cardi" id="${pfx}-ci">${list.map((c, i) => `<img id="${pfx}-c${i}" src="assets/card-${c}.png" alt=""${i === first ? '' : ' style="opacity:0"'}>`).join('')}</div></div>`;
const OPEN_TXT = 'Giving away 5 OKB to one follower. Enter here:';

const S = {};
// 1. the old way: a bare link
S.hook = scene('hook', `    <h2 class="head" id="hook-h">${words('Giveaway links used to look like this.')}</h2>
${post('hook-post', 330, `      <div class="txt" id="hook-t">${chars(OPEN_TXT)}</div>
      <div class="lnk" id="hook-l">luckwire.vercel.app/#/g/0</div>`)}`, `
tl.set('#hook-h .w', { opacity: 1 }, 0);
tl.fromTo('#hook-post', { opacity: 0, y: 60 }, { opacity: 1, y: 0, duration: 0.55, ease: 'expo.out' }, 0.1);
type('#hook-t', 0.75, 0.026);
tl.fromTo('#hook-l', { opacity: 0 }, { opacity: 1, duration: 0.05 }, 2.05);
tl.fromTo('#hook-l', { x: 0 }, { keyframes: [{ x: -10 }, { x: 9 }, { x: -6 }, { x: 4 }, { x: 0 }], duration: 0.5, ease: 'none' }, 4.2);
out('#hook-h', ${r(T.hook.dur - 0.3)});`);

// 2. the link becomes a card
S.reveal = scene('reveal', `    <h2 class="head" id="rev-h">${words('Now every giveaway link gets a live card.')}</h2>
${post('rev-post', 196, `      <div class="txt">${OPEN_TXT}</div>
      <div class="lnk" id="rev-l">luckwire.vercel.app/g/0</div>
${cards('rev', ['open-0'], 0)}`)}`, `
words('#rev-h', 0.12);
tl.fromTo('#rev-post', { y: 134 }, { y: 0, duration: 0.6, ease: 'power3.inOut' }, 0.35);
tl.fromTo('#rev-l', { opacity: 1 }, { opacity: 0.35, duration: 0.3 }, 1.6);
tl.fromTo('#rev-cw', { opacity: 0, y: 40, scale: 0.96, clipPath: 'inset(0 0 100% 0 round 22px)' }, { opacity: 1, y: 0, scale: 1, clipPath: 'inset(0 0 0% 0 round 22px)', duration: 0.75, ease: 'expo.out' }, 0);
tl.fromTo('#rev-cw', { scale: 1 }, { scale: 1.025, duration: ${r(T.reveal.dur - 1.4)}, ease: 'none', immediateRender: false }, 1.3);
out('#rev-h', ${r(T.reveal.dur - 0.3)});`);

// 3. it updates as people enter (real cards at 0, 4, 9 and 13 entries)
const LIVE = ['open-0', 'open-4', 'open-9', 'open-13'];
const liveSwaps = [r(BAR * 0.75), r(BAR * 1.75), r(BAR * 2.75)];
S.live = scene('live', `    <h2 class="head" id="live-h">${words('It updates as people enter.')}</h2>
${post('live-post', 196, `      <div class="txt">${OPEN_TXT}</div>
      <div class="lnk" style="opacity:.35">luckwire.vercel.app/g/0</div>
${cards('live', LIVE, 0)}`)}`, `
words('#live-h', 0.12);
focus('#live-post', 0.2, 0.8);
${liveSwaps.map((t, i) => `swap('#live-c${i + 1}', ${t}); bump('#live-ci', ${t});`).join('\n')}
out('#live-h', ${r(T.live.dur - 0.3)});`);

// 4. entries close
S.drawing = scene('drawing', `    <h2 class="head" id="dr-h">${words('Entries close. Anyone can press draw.')}</h2>
${post('dr-post', 196, `      <div class="txt">${OPEN_TXT}</div>
      <div class="lnk" style="opacity:.35">luckwire.vercel.app/g/0</div>
${cards('dr', ['open-13', 'drawing'], 0)}`)}`, `
focused('#dr-post');
words('#dr-h', 0.12);
swap('#dr-c1', ${r(BAR * 0.5)}); bump('#dr-ci', ${r(BAR * 0.5)});
out('#dr-h', ${r(T.drawing.dur - 0.3)});`);

// 5. a stranger draws (real footage, sped up through the circuit run)
const D0 = 64.9, DR = 1.6;
const dClick = r((M.draw_click - D0) / DR), dLand = r((M.landed - D0) / DR);
S.draw = scene('draw', `    <h2 class="head" id="dw-h">${words('A stranger presses draw. The circuit picks.')}</h2>
    <div class="win" id="dw-win"><div class="cam"><div class="zoom" id="dw-zoom">
      <video id="dw-m" class="clip media" src="assets/page.mp4" data-start="0" data-duration="${T.draw.dur}" data-media-start="${D0}" data-playback-rate="${DR}" data-track-index="1" muted playsinline></video>
    </div></div></div>`, `
words('#dw-h', 0.12);
tl.fromTo('#dw-win', { opacity: 0, y: 50 }, { opacity: 1, y: 0, duration: 0.5, ease: 'expo.out' }, 0);
tl.fromTo('#dw-zoom', { scale: 1 }, { scale: 1.6, duration: 0.9, ease: 'power3.inOut' }, ${r(dClick + 0.5)});
out('#dw-h', ${r(T.draw.dur - 0.3)});`);
const dz = '#dw-zoom { transform-origin: 1920px 0px; }';
S.draw = S.draw.replace('</style>', dz + '</style>');

// 6. the card shows who won
S.winner = scene('winner', `    <h2 class="head" id="wn-h">${words(`The card now shows who won.`)}</h2>
${post('wn-post', 196, `      <div class="txt">${OPEN_TXT}</div>
      <div class="lnk" style="opacity:.35">luckwire.vercel.app/g/0</div>
${cards('wn', ['drawing', 'winner'], 0)}`)}`, `
focused('#wn-post');
tl.fromTo('#wn-post', { opacity: 0 }, { opacity: 1, duration: 0.2 }, 0);
words('#wn-h', 0.12);
swap('#wn-c1', ${r(BAR * 0.25)}); bump('#wn-ci', ${r(BAR * 0.25)});
out('#wn-h', ${r(T.winner.dur - 0.3)});`);

// 7. share the result: real click, then the post it writes
const SH0 = M.share_result_click - 1.9;
const shCut = 2.6;
S.share = scene('share', `    <h2 class="head" id="sh-h">${words('Share the result in one tap.')}</h2>
    <div class="win" id="sh-win"><div class="cam"><div class="zoom" id="sh-zoom">
      <video id="sh-m" class="clip media" src="assets/page.mp4" data-start="0" data-duration="${shCut + 0.4}" data-media-start="${r(SH0)}" data-playback-rate="1" data-track-index="1" muted playsinline></video>
    </div></div></div>
${post('sh-post', 214, `      <div class="txt" id="sh-t">${chars(shareResult)}</div>
      <div class="lnk" id="sh-l">luckwire.vercel.app/g/0</div>
      <div class="cardw" id="sh-cw" style="width:820px;height:430px"><img src="assets/card-winner.png" alt=""></div>`)}`, `
words('#sh-h', 0.12);
tl.fromTo('#sh-win', { opacity: 0 }, { opacity: 1, duration: 0.25 }, 0);
tl.fromTo('#sh-zoom', { scale: 1 }, { scale: 1.3, duration: 1.2, ease: 'power2.inOut' }, 0.2);
tl.to('#sh-win', { opacity: 0, scale: 0.92, duration: 0.3, ease: 'power2.in' }, ${shCut});
tl.fromTo('#sh-post', { opacity: 0, y: 60, scale: 0.96 }, { opacity: 1, y: 0, scale: 1, duration: 0.5, ease: 'expo.out' }, ${shCut + 0.05});
type('#sh-t', ${shCut + 0.6}, ${r(1.9 / shareResult.length)});
tl.fromTo('#sh-l', { opacity: 0 }, { opacity: 1, duration: 0.05 }, ${r(shCut + 2.55)});
pop('#sh-cw', ${r(shCut + 0.2)});
out('#sh-h', ${r(T.share.dur - 0.3)});`).replace('</style>', '#sh-zoom { transform-origin: 300px 560px; }</style>');

// 8. end card
S.outro = scene('outro', `    <div id="o-mark" style="position:absolute;left:50%;top:260px;width:220px;height:220px;margin-left:-110px;border-radius:50%;background:#1A1038;display:grid;place-items:center">${LOGO.replace('<svg', '<svg style="width:165px;height:165px"')}</div>
    <h1 id="o-h" style="position:absolute;left:0;right:0;top:520px;text-align:center;font-size:120px;font-weight:800;letter-spacing:-.045em;line-height:1">${words('Luck you can check.')}</h1>
    <div id="o-url" style="position:absolute;left:50%;top:700px;transform:translateX(-50%);background:#FF6A1F;color:#1A1038;font-size:44px;font-weight:750;padding:18px 40px;border-radius:18px;letter-spacing:-.02em;white-space:nowrap">luckwire.vercel.app</div>`, `
tl.fromTo('#o-mark', { scale: 0, rotation: -90 }, { scale: 1, rotation: 0, duration: 0.7, ease: 'back.out(1.8)' }, 0.1);
words('#o-h', 0.55);
tl.fromTo('#o-url', { opacity: 0, y: 30 }, { opacity: 1, y: 0, duration: 0.45, ease: 'expo.out' }, 1.3);`);

fs.mkdirSync(path.join(__dirname, 'compositions'), { recursive: true });
for (const [id, html] of Object.entries(S)) fs.writeFileSync(path.join(__dirname, 'compositions', id + '.html'), html);

// ---- sound: music bed + effects, each placed so its peak lands one frame after its picture ----
const PEAK = { pop: 0.12, click: 0.073, whoosh: 0.162, 'whoosh-short': 0.162, impact: 0.073, riser: 3.472, typing: 0.454, key: 0.076, sparkle: 0.027 };
const FILE = { pop: 'pop', click: 'click', whoosh: 'whoosh', 'whoosh-short': 'whoosh-short', impact: 'impact-bass-1', riser: 'riser', typing: 'typing', key: 'key-press', sparkle: 'sparkle' };
const LEN = { pop: 0.72, click: 0.366, whoosh: 0.575, 'whoosh-short': 0.575, impact: 2.116, riser: 10.032, typing: 1.5, key: 0.4, sparkle: 1.802 };
const sfx = []; let n = 0;
const hit = (kind, t, vol, dur) => { const s = r(t + F - PEAK[kind]); sfx.push({ id: `s${++n}-${kind}`, src: `assets/sfx/${FILE[kind]}.mp3`, start: Math.max(0, s), mediaStart: s < 0 ? r(-s) : 0, dur: r(Math.min(dur || LEN[kind], LEN[kind] - (s < 0 ? -s : 0))), vol }); };
// hook: typing, then the bare link
hit('typing', T.hook.start + 0.75, 0.5, 1.2); hit('key', T.hook.start + 2.05, 0.7);
// cuts get a whoosh (alternating takes/levels)
['reveal', 'draw', 'share'].forEach((k, i) => hit(i % 2 ? 'whoosh-short' : 'whoosh', T[k].start, i % 2 ? 0.45 : 0.6));
hit('pop', T.reveal.start + 0.12, 0.8);
liveSwaps.forEach((t, i) => hit('pop', T.live.start + t, 0.6 + 0.08 * i));
hit('pop', T.drawing.start + BAR * 0.5, 0.75);
hit('click', T.draw.start + dClick, 0.9);
hit('riser', T.draw.start + dLand, 0.55, 3.6); hit('impact', T.draw.start + dLand, 0.8);
hit('pop', T.winner.start + BAR * 0.25, 0.85); hit('sparkle', T.winner.start + BAR * 0.25 + 0.05, 0.4);
hit('click', T.share.start + 1.9, 0.9);
hit('typing', T.share.start + shCut + 0.6, 0.45, 1.5); hit('typing', T.share.start + shCut + 1.45, 0.4, 1.2);
hit('pop', T.share.start + shCut + 0.2, 0.75);
hit('whoosh-short', T.outro.start, 0.5); hit('pop', T.outro.start + 0.45, 0.7);

const hosts = SCENES.map(([id]) => `      <div id="${id}" data-composition-id="${id}" data-composition-src="compositions/${id}.html" data-start="${T[id].start}" data-duration="${T[id].dur}" data-track-index="1" data-track-kind="graphics" data-width="1920" data-height="1080"></div>`).join('\n');
const audio = [`      <audio id="bed" class="clip" src="assets/bgm/bed.mp3" data-start="0" data-duration="${TOTAL}" data-track-index="10" data-volume="0.55"></audio>`,
  ...sfx.map((s, i) => `      <audio id="${s.id}" class="clip" src="${s.src}" data-start="${s.start}"${s.mediaStart ? ` data-media-start="${s.mediaStart}"` : ''} data-duration="${s.dur || ''}" data-track-index="${11 + i}" data-volume="${s.vol}"></audio>`.replace(' data-duration=""', ''))].join('\n');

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
    <div id="root" data-composition-id="main" data-start="0" data-duration="${TOTAL}" data-width="1920" data-height="1080">
      <div id="bg"></div>
${hosts}
${audio}
    </div>
    <script>
      window.__timelines = window.__timelines || {};
      const tl = gsap.timeline({ paused: true });
      window.__timelines["main"] = tl;
    </script>
  </body>
</html>
`);
console.log('total', TOTAL, 's;', Object.entries(T).map(([k, v]) => `${k}@${v.start}`).join(' '), '; sfx', sfx.length, '; draw click', dClick, 'land', dLand);
