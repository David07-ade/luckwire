// Builds the final Luckwire demo (submission, < 3:00): index.html + compositions/*.html.
// The voiceover is the clock: each scene lasts LEAD + its narration line + TAIL.
// Every number on screen comes from ../../footage/log.json (the recorded run on an X Layer mainnet fork).
const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');
const log = JSON.parse(fs.readFileSync(path.join(__dirname, '../../footage/log.json'), 'utf8'));
const F = log.facts, M = log.markers;
const NAR = Object.fromEntries(JSON.parse(fs.readFileSync(path.join(__dirname, 'narration.json'), 'utf8')));
const r = (x) => +(+x).toFixed(3);
const short = (a) => a.slice(0, 6) + '…' + a.slice(-4);
const dur = (f) => +execSync(`ffprobe -v error -show_entries format=duration -of csv=p=0 "${f}"`).toString().trim();

const ORDER = ['hook', 'trust', 'reveal', 'create', 'entries', 'close', 'circuit', 'draw', 'verify', 'rules', 'share', 'pitch', 'end'];
const LEAD = 0.4, TAIL = { default: 0.55, reveal: 0.8, circuit: 0.8, end: 2.9 };
const V = {}, T = {};
let at = 0;
for (const id of ORDER) {
  V[id] = dur(path.join(__dirname, 'assets/voice', id + '.wav'));
  const d = r(LEAD + V[id] + (TAIL[id] ?? TAIL.default));
  T[id] = { start: r(at), dur: d };
  at += d;
}
const TOTAL = r(at);
// when (scene seconds) a phrase of the line is spoken, by its character position (good to ~0.3 s for even speech)
const cue = (id, phrase) => {
  const t = NAR[id]; const i = t.indexOf(phrase);
  if (i < 0) throw new Error(`cue: "${phrase}" not in ${id}`);
  return r(LEAD + V[id] * (i / t.length));
};

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const words = (s) => s.split(' ').map((w) => `<span class="w">${esc(w)}</span>`).join(' ');
const chars = (s) => [...s].map((c) => `<span class="ch">${c === ' ' ? ' ' : esc(c)}</span>`).join('');
const LOGO = '<svg viewBox="-130 -130 260 260"><g stroke="#1A1038" stroke-width="12" stroke-linejoin="round"><path transform="rotate(-45)" d="M-33-26V-48A33 33 0 0 1 33-48V-26Z" fill="#FFFFFF"/><path transform="rotate(45)" d="M-33-26V-48A33 33 0 0 1 33-48V-26Z" fill="#FF6A1F"/><path transform="rotate(135)" d="M-33-26V-48A33 33 0 0 1 33-48V-26Z" fill="#FFFFFF"/><path transform="rotate(225)" d="M-33-26V-48A33 33 0 0 1 33-48V-26Z" fill="#FFFFFF"/></g><circle r="16" fill="#fff" stroke="#1A1038" stroke-width="10"/></svg>';

const CSS = `
@font-face { font-family: 'Bricolage Grotesque'; src: url('assets/fonts/bricolage.woff2') format('woff2'); font-weight: 200 800; }
@font-face { font-family: 'Martian Mono'; src: url('assets/fonts/martian.woff2') format('woff2'); font-weight: 100 800; }
#root { position: absolute; inset: 0; background: #F5F3FA; color: #1A1038; font-family: 'Bricolage Grotesque', sans-serif; overflow: hidden; }
.head { position: absolute; left: 0; right: 0; top: 80px; text-align: center; font-size: 64px; font-weight: 760; letter-spacing: -.035em; line-height: 1.05; white-space: nowrap; }
.w { display: inline-block; }
.mono { font-family: 'Martian Mono', monospace; }
.win { position: absolute; left: 256px; top: 228px; width: 1408px; height: 792px; border-radius: 22px; overflow: hidden; background: #fff;
  box-shadow: 0 0 0 1.5px #DCD7EA, 0 1px 2px rgba(26,16,56,.06), 0 30px 60px -30px rgba(26,16,56,.35); }
.cam { position: absolute; left: 0; top: 0; width: 1920px; height: 1080px; transform-origin: 0 0; transform: scale(0.733333); }
.zoom { position: absolute; left: 0; top: 0; width: 1920px; height: 1080px; }
.media { position: absolute; left: 0; top: 0; width: 1920px; height: 1080px; object-fit: cover; }
.post { position: absolute; background: #fff; border-radius: 30px; padding: 32px 32px 30px;
  box-shadow: 0 0 0 1.5px #DCD7EA, 0 2px 4px rgba(26,16,56,.05), 0 40px 80px -40px rgba(26,16,56,.35); }
.who { display: flex; align-items: center; gap: 18px; }
.av { width: 64px; height: 64px; border-radius: 50%; background: #1A1038; display: grid; place-items: center; flex: none; }
.av svg { width: 46px; height: 46px; }
.nm { font-size: 30px; font-weight: 750; letter-spacing: -.02em; line-height: 1.1; }
.hd { font-size: 26px; color: #5B5577; font-weight: 500; }
.txt { font-size: 34px; line-height: 1.38; font-weight: 500; letter-spacing: -.01em; margin-top: 18px; }
.box { position: absolute; border: 4px solid #FF6A1F; border-radius: 16px; }
.tag { position: absolute; background: #FF6A1F; color: #1A1038; font-weight: 760; font-size: 30px; padding: 8px 20px; border-radius: 12px; white-space: nowrap; letter-spacing: -.01em; }
.tag.ink { background: #1A1038; color: #fff; }
.term { position: absolute; background: #1A1038; color: #fff; border-radius: 22px; padding: 30px 36px; font-family: 'Martian Mono', monospace; font-size: 25px; line-height: 1.6;
  box-shadow: 0 30px 60px -30px rgba(26,16,56,.55); }
.term .dim { color: rgba(255,255,255,.55); }
.term .no { color: #FF6A1F; font-weight: 700; }
`;

const GS = `
const tl = gsap.timeline({ paused: true });
const words = (sel, at) => tl.fromTo(sel + ' .w', { opacity: 0, y: 26, filter: 'blur(8px)' }, { opacity: 1, y: 0, filter: 'blur(0px)', duration: 0.32, stagger: 0.06, ease: 'power3.out' }, at);
const out = (sel, at) => tl.to(sel, { opacity: 0, y: -18, filter: 'blur(8px)', duration: 0.22, ease: 'power2.in' }, at);
const type = (sel, at, per) => tl.fromTo(sel + ' .ch', { opacity: 0 }, { opacity: 1, duration: 0.001, stagger: per }, at);
const pop = (sel, at, d) => tl.fromTo(sel, { opacity: 0, scale: 0.9 }, { opacity: 1, scale: 1, duration: d || 0.42, ease: 'back.out(2)' }, at);
const rise = (sel, at) => tl.fromTo(sel, { opacity: 0, y: 40 }, { opacity: 1, y: 0, duration: 0.5, ease: 'expo.out' }, at);
const fade = (sel, at, d) => tl.fromTo(sel, { opacity: 0 }, { opacity: 1, duration: d || 0.25, ease: 'none' }, at);
const hide = (sel, at, d) => tl.to(sel, { opacity: 0, duration: d || 0.25, ease: 'power2.in' }, at);
const draw = (sel, at) => tl.fromTo(sel, { opacity: 0, scale: 1.12 }, { opacity: 1, scale: 1, duration: 0.3, ease: 'power3.out' }, at);
const win = (sel, at) => tl.fromTo(sel, { opacity: 0, y: 50, scale: 0.97 }, { opacity: 1, y: 0, scale: 1, duration: 0.55, ease: 'expo.out' }, at);
const punch = (sel, at, s, d) => tl.to(sel, { scale: s, duration: d || 0.8, ease: 'power2.inOut' }, at);
`;

function scene(id, body, script, extraCss = '') {
  return `<template>
  <style>${CSS}${extraCss}</style>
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
// a footage window: video timed to the scene
const footage = (pfx, src, d, mediaStart, rate, origin) => `    <div class="win" id="${pfx}-win"><div class="cam"><div class="zoom" id="${pfx}-zoom" style="transform-origin:${origin || '50% 50%'}">
      <video id="${pfx}-m" class="clip media" src="assets/footage/${src}" data-start="0" data-duration="${r(d)}" data-media-start="${r(mediaStart)}" data-playback-rate="${rate}" data-track-index="1" muted playsinline></video>
    </div></div></div>`;
// footage second -> scene second, for a window that starts at mediaStart and plays at rate
const fs2s = (t, mediaStart, rate, offset = 0) => r(offset + (t - mediaStart) / rate);

const S = {}; const SFX = [];
const sfx = (scene, kind, t, vol, len) => SFX.push({ scene, kind, t, vol, len });

// ---------- 1. hook: a giveaway post on X, replies pile up ----------
const REPLIES = F.entrants.slice(0, 8);
const replyRow = (a, i) => `<div class="rp" id="hk-r${i}"><div class="rav" style="background:${['#1A1038', '#FF6A1F', '#DCD7EA', '#5B5577'][i % 4]}"></div><div><div class="rnm">reply ${i + 1}</div><div class="mono raddr">${a}</div></div></div>`;
const REPLY_CSS = `.rp { display: flex; gap: 18px; align-items: center; padding: 14px 0; border-top: 1.5px solid #ECE8F4; }
.rav { width: 48px; height: 48px; border-radius: 50%; flex: none; }
.rnm { font-size: 26px; color: #5B5577; font-weight: 600; }
.raddr { font-size: 26px; letter-spacing: -.01em; }
#hk-post { left: 170px; top: 60px; width: 960px; }
#hk-list { margin-top: 18px; }`;
const hostPost = `    <div class="post" id="hk-post">
      <div class="who"><div class="av" style="background:#DCD7EA"></div><div><div class="nm">a giveaway host</div><div class="hd">@host</div></div></div>
      <div class="txt" id="hk-t">giving away 5 OKB to one follower. reply with your wallet and I’ll pick a winner</div>
      <div id="hk-list">${REPLIES.map(replyRow).join('')}</div>
    </div>`;
S.hook = scene('hook', `${hostPost}
    <h2 id="hk-h" style="position:absolute;left:1230px;width:600px;top:400px;font-size:104px;font-weight:800;letter-spacing:-.045em;line-height:1">${words('Who picks the winner?')}</h2>`, `
tl.set('#hk-post', { clipPath: 'inset(0px 0px 544px 0px round 30px)' }, 0);
${REPLIES.map((_, i) => (i < 2 ? '' : `rise('#hk-r${i}', ${r(cue('hook', 'Hundreds') - 0.6 + (i - 2) * 0.28)}); tl.to('#hk-post', { clipPath: 'inset(0px 0px ${r((7 - i) * 90.6)}px 0px round 30px)', duration: 0.3, ease: 'power3.out' }, ${r(cue('hook', 'Hundreds') - 0.6 + (i - 2) * 0.28)});`)).join('\n')}
words('#hk-h', ${cue('hook', 'But who')});
tl.set('#hk-r6', { backgroundColor: 'rgba(255,106,31,0)' }, 0);
tl.to('#hk-r6', { backgroundColor: 'rgba(255,106,31,.16)', duration: 0.25 }, ${cue('hook', 'then one wallet')});
`, REPLY_CSS + `#hk-r6 { border-radius: 12px; }`);
REPLIES.forEach((_, i) => i >= 2 && i % 2 === 0 && sfx('hook', 'pop', cue('hook', 'Hundreds') - 0.6 + (i - 2) * 0.28, 0.25));
sfx('hook', 'pop', cue('hook', 'then one wallet'), 0.45);

// ---------- 2. trust: what a host could do ----------
S.trust = scene('trust', `    <div class="post" id="tr-post" style="left:170px;top:30px;width:960px">
      <div class="who"><div class="av" style="background:#DCD7EA"></div><div><div class="nm">a giveaway host</div><div class="hd">@host</div></div></div>
      <div class="txt">giving away 5 OKB to one follower. reply with your wallet and I’ll pick a winner</div>
      <div id="hk-list">${REPLIES.map(replyRow).join('')}</div>
      <div class="rp" id="tr-late" style="opacity:0"><div class="rav" style="background:#FF6A1F"></div><div><div class="rnm">added at the last minute</div><div class="mono raddr">0x0000…late</div></div></div>
    </div>
    <div class="tag" id="tr-t1" style="left:1170px;top:520px">their friend</div>
    <div class="tag" id="tr-t2" style="left:1170px;top:280px">re-roll</div>
    <div class="tag" id="tr-t3" style="left:1170px;top:930px">one more wallet</div>
    <h2 id="tr-h" style="position:absolute;left:1230px;width:600px;top:620px;opacity:0;font-size:64px;font-weight:800;letter-spacing:-.04em;line-height:1.05">${words('The replies can’t check any of it.')}</h2>`, `
tl.set('#hk-r3', { backgroundColor: 'rgba(255,106,31,0)' }, 0);
tl.to('#hk-r3', { backgroundColor: 'rgba(255,106,31,.16)', duration: 0.25 }, ${cue('trust', 'pick a friend')});
pop('#tr-t1', ${cue('trust', 'pick a friend')});
pop('#tr-t2', ${cue('trust', 're-roll')});
tl.fromTo('#hk-list', { y: 0 }, { keyframes: [{ y: -8 }, { y: 6 }, { y: -4 }, { y: 0 }], duration: 0.5, ease: 'none' }, ${cue('trust', 're-roll')});
tl.fromTo('#tr-late', { opacity: 0, x: 60 }, { opacity: 1, x: 0, duration: 0.45, ease: 'expo.out' }, ${cue('trust', 'slip in')});
pop('#tr-t3', ${cue('trust', 'slip in') + 0.15});
tl.fromTo('#tr-h', { opacity: 0, y: 30 }, { opacity: 1, y: 0, duration: 0.45, ease: 'expo.out' }, ${cue('trust', 'Nobody')});
`, REPLY_CSS + '#hk-r3 { border-radius: 12px; }');
sfx('trust', 'pop', cue('trust', 'pick a friend'), 0.4);
sfx('trust', 'pop', cue('trust', 're-roll'), 0.4);
sfx('trust', 'whoosh-short', cue('trust', 'slip in'), 0.3);
sfx('trust', 'impact', cue('trust', 'Nobody'), 0.35, 1.2);

// ---------- 3. reveal ----------
S.reveal = scene('reveal', `    <div id="rv-mark" style="position:absolute;left:50%;top:250px;width:200px;height:200px;margin-left:-100px;border-radius:50%;background:#1A1038;display:grid;place-items:center">${LOGO.replace('<svg', '<svg style="width:150px;height:150px"')}</div>
    <h1 id="rv-h" style="position:absolute;left:0;right:0;top:490px;text-align:center;font-size:150px;font-weight:800;letter-spacing:-.05em;line-height:1">${words('Luckwire')}</h1>
    <div id="rv-s" style="position:absolute;left:0;right:0;top:690px;text-align:center;font-size:52px;font-weight:650;letter-spacing:-.025em;color:#5B5577">${words('The host can’t pick the winner.')}</div>
    <div id="rv-s2" style="position:absolute;left:0;right:0;top:770px;text-align:center;font-size:52px;font-weight:650;letter-spacing:-.025em;color:#FF6A1F">${words('Anyone can check it.')}</div>
    <div id="rv-note" style="position:absolute;left:0;right:0;top:885px;text-align:center;font-size:30px;font-weight:600;color:#5B5577">Filmed on a local copy of X Layer mainnet: the real Luckwire contract and TapeOut circuits, with test wallets.</div>`, `
tl.fromTo('#rv-mark', { scale: 0, rotation: -90 }, { scale: 1, rotation: 0, duration: 0.7, ease: 'back.out(1.8)' }, 0.15);
words('#rv-h', 0.45);
words('#rv-s', ${cue('reveal', 'It runs')});
words('#rv-s2', ${cue('reveal', 'and anyone')});
fade('#rv-note', ${cue('reveal', "Let's follow")}, 0.4);
tl.to('#rv-mark, #rv-h, #rv-s, #rv-s2, #rv-note', { opacity: 0, y: -30, duration: 0.3, ease: 'power2.in' }, ${r(T.reveal.dur - 0.35)});
`);
sfx('reveal', 'whoosh', 0.15, 0.4);
sfx('reveal', 'pop', 0.55, 0.5);

// a step label (top-left) + headline used by the walkthrough scenes
const step = (n, label) => `    <div id="st-${n}" style="position:absolute;left:256px;top:92px;display:flex;align-items:center;gap:22px">
      <div style="width:76px;height:76px;border-radius:50%;background:#1A1038;color:#fff;display:grid;place-items:center;font-size:40px;font-weight:800">${n}</div>
      <div style="font-size:60px;font-weight:770;letter-spacing:-.035em">${words(label)}</div></div>`;
const stepIn = (n) => `tl.fromTo('#st-${n}', { opacity: 0, x: -30 }, { opacity: 1, x: 0, duration: 0.45, ease: 'expo.out' }, 0.05);`;

// ---------- 4. create (host.mp4 0 -> 21) ----------
const cr = { ms: 0.2, rate: r((M.created + 0.6) / (T.create.dur - 0.6)) };
const crClick = fs2s(M.create_submit, cr.ms, cr.rate, 0.3);
S.create = scene('create', `${step(1, 'Lock the prize')}
${footage('cr', 'host.mp4', T.create.dur - 0.3, cr.ms, cr.rate, '50% 40%')}
    <div class="tag ink" id="cr-tag" style="left:1290px;top:110px">5 OKB held by the contract</div>`, `
${stepIn(1)}
win('#cr-win', 0.3);
pop('#cr-tag', ${cue('create', 'the prize moves')});
`);
sfx('create', 'whoosh', 0.3, 0.35);
sfx('create', 'click', crClick, 0.6);
sfx('create', 'pop', cue('create', 'the prize moves'), 0.4);

// ---------- 5. entries (host.mp4 entries_start -> entries_done) ----------
const en = { ms: M.entries_start - 2, rate: r((M.entries_done - M.entries_start + 3) / (T.entries.dur - 1)) };
S.entries = scene('entries', `${step(2, 'People enter')}
${footage('en', 'host.mp4', T.entries.dur - 0.3, en.ms, en.rate, '100% 30%')}
    <div class="tag ink" id="en-tag" style="left:1290px;top:110px">${F.entrants.length} wallets, one entry each</div>`, `
${stepIn(2)}
win('#en-win', 0.25);
pop('#en-tag', ${cue('entries', 'Here, ten')});
`);
sfx('entries', 'whoosh-short', 0.25, 0.3);
for (let i = 0; i < 6; i++) sfx('entries', 'pop', 1.6 + i * ((T.entries.dur - 2.6) / 6), 0.18);
sfx('entries', 'pop', cue('entries', 'Here, ten'), 0.4);

// ---------- 6. close: footage, then the block line ----------
const cl = { ms: M.close_click - 3.4, rate: 1.6 };
const clCut = cue('close', 'and picks a block') + 0.2;
const B0 = F.closeBlock - 1;
const blocks = [0, 1, 2, 3].map((k) => B0 + k);
const blk = (b, k) => `<div class="blk" id="cl-b${k}"><div class="bn mono">#${b.toLocaleString('en-US')}</div><div class="bl">${b === F.closeBlock ? 'entries sealed' : b === F.seedBlock ? 'seed block' : '&nbsp;'}</div><div class="bh mono" id="cl-h${k}">${b === F.seedBlock ? '<span id="cl-q">not mined yet</span><span id="cl-hash" style="opacity:0;position:absolute;left:28px">' + F.seedBlockHash.slice(0, 10) + '…' + F.seedBlockHash.slice(-4) + '</span>' : b === F.closeBlock ? 'list ' + F.entriesHash.slice(0, 8) + '…' : ''}</div></div>`;
S.close = scene('close', `${step(3, 'Entries close')}
${footage('cl', 'host.mp4', clCut + 0.6, cl.ms, cl.rate, '30% 80%')}
    <div id="cl-line" style="position:absolute;left:150px;right:150px;top:400px;display:flex;gap:36px;justify-content:center">${blocks.map(blk).join('')}</div>
    <div id="cl-arrow" style="position:absolute;left:0;right:0;top:720px;text-align:center;font-size:44px;font-weight:700;letter-spacing:-.02em">${words('Its hash didn’t exist when entries closed.')}</div>`, `
${stepIn(3)}
win('#cl-win', 0.25);
punch('#cl-zoom', ${fs2s(M.close_click, cl.ms, cl.rate) - 0.6}, 1.3, 0.8);
tl.to('#cl-win', { opacity: 0, scale: 0.94, duration: 0.35, ease: 'power2.in' }, ${clCut});
${blocks.map((_, k) => `pop('#cl-b${k}', ${r(clCut + 0.3 + k * 0.35)});`).join('\n')}
tl.fromTo('#cl-b1', { boxShadow: '0 0 0 0px #1A1038' }, { boxShadow: '0 0 0 5px #1A1038', duration: 0.3 }, ${r(clCut + 1.0)});
tl.fromTo('#cl-b${blocks.indexOf(F.seedBlock)}', { boxShadow: '0 0 0 0px #FF6A1F' }, { boxShadow: '0 0 0 5px #FF6A1F', duration: 0.3 }, ${cue('close', 'The randomness')});
words('#cl-arrow', ${cue('close', 'At close')});
hide('#cl-q', ${cue('close', 'Not the host')}, 0.15);
fade('#cl-hash', ${r(cue('close', 'Not the host') + 0.15)}, 0.2);
`, `.blk { position: relative; width: 360px; height: 230px; background: #fff; border-radius: 22px; padding: 26px 28px; box-shadow: 0 0 0 1.5px #DCD7EA, 0 30px 60px -34px rgba(26,16,56,.35); }
.bn { font-size: 26px; color: #5B5577; }
.bl { font-size: 40px; font-weight: 770; letter-spacing: -.03em; margin-top: 18px; }
.bh { font-size: 27px; margin-top: 22px; color: #1A1038; }
#cl-b2 .bl { color: #FF6A1F; }`.replace('#cl-b2', `#cl-b${blocks.indexOf(F.seedBlock)}`));
sfx('close', 'whoosh-short', 0.25, 0.3);
sfx('close', 'click', fs2s(M.close_click, cl.ms, cl.rate), 0.6);
blocks.forEach((_, k) => sfx('close', 'key', clCut + 0.3 + k * 0.35, 0.35));
sfx('close', 'pop', cue('close', 'Not the host') + 0.15, 0.45);

// ---------- 7. the circuit ----------
const SEED = F.seed, N = F.pool;
const BITS = SEED.toString(2).padStart(24, '0');
const REMS = []; { let q = 0; for (const c of BITS) { q = (2 * q + +c) % N; REMS.push(q); } }
if (REMS[23] !== F.output) throw new Error('remainder chain disagrees with the log');
const gates = Array.from({ length: 215 }, (_, i) => `<i id="cg${i}"></i>`).join('');
const chainCell = (b, k) => `<div class="cc" id="cc${k}"><div class="cb mono" id="cbit${k}">${b}</div><div class="cr mono" id="crem${k}">${REMS[k]}</div></div>`;
const cTitle = cue('circuit', 'This is the part');
const cStep = cue('circuit', 'The step circuit');
const cDraw = cue('circuit', 'The draw circuit');
const cSeed = cue('circuit', 'It takes');
const cRem = cue('circuit', 'and returns');
const cOut = cue('circuit', 'That remainder');
const runStart = r(cSeed + 1.2), runEnd = r(cOut - 0.3), per = r((runEnd - runStart) / 24);
S.circuit = scene('circuit', `    <h2 class="head" id="ci-h" style="top:70px">${words('Inside the TapeOut circuit')}</h2>
    <div id="ci-step">
      <div class="lab">STEP circuit <span class="dimx">215 NAND gates</span></div>
      <div id="ci-gates">${gates}</div>
      <div class="mono rule">rem = (2 × rem + bit) mod n</div>
    </div>
    <div id="ci-chain">
      <div class="lab" id="ci-dl">DRAW circuit <span class="dimx">24 steps, 5,160 gates</span></div>
      <div id="ci-in" class="mono"><span id="ci-seed">seed ${SEED.toLocaleString('en-US')}</span><span id="ci-n">n = ${N} entries</span></div>
      <div id="ci-cells">${[...BITS].map(chainCell).join('')}</div>
    </div>
    <div id="ci-out"><div class="mono" style="font-size:30px;color:#5B5577">remainder</div><div id="ci-6">${F.output}</div><div style="font-size:34px;font-weight:700" id="ci-pos">= entry #${F.position + 1} in the list</div></div>`, `
words('#ci-h', ${r(cTitle + 0.1)});
tl.fromTo('#ci-step', { opacity: 0, y: 40 }, { opacity: 1, y: 0, duration: 0.5, ease: 'expo.out' }, ${r(cStep - 0.2)});
tl.fromTo('#ci-gates i', { opacity: 0, scale: 0.4 }, { opacity: 1, scale: 1, duration: 0.12, stagger: { each: 0.008, from: 'start' }, ease: 'power2.out' }, ${r(cStep)});
tl.to('#ci-step', { scale: 0.3, x: -560, y: 170, opacity: 0, duration: 0.7, ease: 'power3.inOut' }, ${r(cDraw - 0.2)});
out('#ci-h', ${r(cDraw - 0.3)});
tl.fromTo('#ci-chain', { opacity: 0 }, { opacity: 1, duration: 0.3 }, ${r(cDraw)});
tl.fromTo('#ci-cells .cc', { opacity: 0, scale: 0.5 }, { opacity: 1, scale: 1, duration: 0.3, stagger: 0.05, ease: 'back.out(2)' }, ${r(cDraw + 0.1)});
tl.fromTo('#ci-in', { opacity: 0, y: 20 }, { opacity: 1, y: 0, duration: 0.4, ease: 'expo.out' }, ${r(cSeed)});
tl.fromTo('#ci-cells .cb', { opacity: 0, y: -40 }, { opacity: 1, y: 0, duration: 0.25, stagger: 0.03, ease: 'power3.out' }, ${r(cSeed + 0.4)});
${REMS.map((_, k) => `tl.fromTo('#crem${k}', { opacity: 0, y: -10 }, { opacity: 1, y: 0, duration: 0.12 }, ${r(runStart + k * per)}); tl.fromTo('#cc${k}', { backgroundColor: '#FFFFFF', color: '#1A1038' }, { backgroundColor: '#1A1038', color: '#FFFFFF', duration: 0.1 }, ${r(runStart + k * per)});`).join('\n')}
tl.to('#cc23', { backgroundColor: '#FF6A1F', color: '#1A1038', duration: 0.15 }, ${r(runEnd)});
tl.to('#ci-chain', { y: -120, duration: 0.6, ease: 'power3.inOut' }, ${r(cOut - 0.2)});
tl.fromTo('#ci-out', { opacity: 0, y: 40 }, { opacity: 1, y: 0, duration: 0.5, ease: 'expo.out' }, ${r(cOut)});
`, `#ci-step { position: absolute; left: 460px; top: 230px; width: 1000px; text-align: center; }
.lab { font-size: 44px; font-weight: 770; letter-spacing: -.03em; }
.dimx { color: #5B5577; font-weight: 600; margin-left: 14px; }
#ci-gates { margin: 34px auto 26px; width: 900px; display: grid; grid-template-columns: repeat(27, 1fr); gap: 7px; }
#ci-gates i { display: block; height: 26px; border-radius: 6px; background: #1A1038; }
#ci-gates i:nth-child(7n+3) { background: #FF6A1F; }
.rule { font-size: 34px; background: #fff; display: inline-block; padding: 16px 30px; border-radius: 16px; box-shadow: 0 0 0 1.5px #DCD7EA; }
#ci-chain { position: absolute; left: 70px; right: 70px; top: 260px; text-align: center; }
#ci-in { margin: 26px 0 26px; font-size: 32px; display: flex; gap: 60px; justify-content: center; }
#ci-cells { display: flex; gap: 8px; justify-content: center; }
.cc { width: 66px; border-radius: 14px; background: #fff; box-shadow: 0 0 0 1.5px #DCD7EA; padding: 10px 0 12px; }
.cb { font-size: 30px; font-weight: 700; color: #FF6A1F; }
.cs { font-size: 13px; font-weight: 700; letter-spacing: .02em; margin: 6px 0; opacity: .6; }
.cr { font-size: 32px; font-weight: 700; }
#ci-out { position: absolute; left: 0; right: 0; top: 640px; text-align: center; }
#ci-6 { font-size: 200px; font-weight: 800; line-height: 1; color: #FF6A1F; letter-spacing: -.05em; }`);
sfx('circuit', 'whoosh', cStep - 0.2, 0.35);
sfx('circuit', 'typing', cStep, 0.25, 1.8);
sfx('circuit', 'whoosh-short', cDraw - 0.2, 0.3);
for (let k = 0; k < 24; k += 2) sfx('circuit', 'key', runStart + k * per, 0.22);
sfx('circuit', 'impact', cOut, 0.5, 1.6);

// ---------- 8. draw (stranger.mp4) ----------
const dr = { ms: 0, rate: r(M.s_landed / (cue('draw', 'and the remainder') - 0.3)) };
const drLand = fs2s(M.s_landed, dr.ms, dr.rate, 0.3);
S.draw = scene('draw', `${step(4, 'Anyone presses draw')}
${footage('dr', 'stranger.mp4', T.draw.dur - 0.3, dr.ms, dr.rate, '0% 0%')}
    <div class="tag" id="dr-tag" style="left:1180px;top:110px">${short(F.winner)} wins ${F.amount} OKB</div>`, `
${stepIn(4)}
win('#dr-win', 0.3);
punch('#dr-zoom', ${r(drLand + 0.6)}, 1.45, 0.9);
pop('#dr-tag', ${r(drLand + 0.4)});
`);
sfx('draw', 'whoosh', 0.3, 0.35);
sfx('draw', 'click', fs2s(M.s_draw_click, dr.ms, dr.rate, 0.3), 0.7);
sfx('draw', 'riser', drLand, 0.4, 3.4);
sfx('draw', 'impact', drLand, 0.6);
sfx('draw', 'sparkle', drLand + 0.4, 0.35);

// ---------- 9. verify (stranger.mp4 proof + rerun) ----------
const vf = { ms: M.s_proof_open - 1.0, rate: r((M.s_rerun_done - (M.s_proof_open - 1.0)) / (T.verify.dur - 3.3)) };
S.verify = scene('verify', `${step(5, 'Anyone checks it')}
${footage('vf', 'stranger.mp4', Math.min(T.verify.dur - 0.3, (22.9 - vf.ms) / vf.rate), vf.ms, vf.rate, '0% 30%').replace('<video', '<img class="media" src="assets/footage/stranger-last.png" alt=""><video')}
    <div class="tag" id="vf-tag" style="left:1240px;top:110px">${esc(F.rerunText.replace('The circuit returned', 'returned').replace('. Same winner.', ''))}, same winner</div>`, `
${stepIn(5)}
win('#vf-win', 0.25);
punch('#vf-zoom', 1.0, 1.35, 1.0);
pop('#vf-tag', ${fs2s(M.s_rerun_done, vf.ms, vf.rate, 0.3)});
`);
sfx('verify', 'whoosh-short', 0.25, 0.3);
sfx('verify', 'click', fs2s(M.s_rerun_click, vf.ms, vf.rate, 0.3), 0.7);
sfx('verify', 'pop', fs2s(M.s_rerun_done, vf.ms, vf.rate, 0.3), 0.45);

// ---------- 10. rules: the real rejected transactions ----------
const C = log.cheats;
const pickC = (fn, err) => C.find((c) => c.fn === fn && c.error === err);
const RULES = [
  ['Nobody can enter after close', pickC('enter', 'EntriesClosed'), 'Nobody can enter'],
  ['Drawing early fails', pickC('draw', 'TooEarly'), 'Drawing early'],
  ['No second draw', pickC('draw', 'WrongStatus'), 'A finished giveaway'],
];
const rline = ([label, c], i) => `<div class="rl" id="ru-l${i}"><div class="rlab">${esc(label)}</div><div class="term"><span class="dim">${c.fn}(0) from ${short(c.from)}</span><br><span class="no">✕ reverted: ${c.error}</span>  <span class="dim">block ${c.block.toLocaleString('en-US')}</span></div></div>`;
S.rules = scene('rules', `    <h2 class="head" id="ru-h">${words('Real transactions, rejected by the contract')}</h2>
    <div id="ru-list">${RULES.map(rline).join('')}
      <div class="rl" id="ru-l3"><div class="rlab">Circuit fails? Solidity backup</div><div class="term"><span class="dim">result checked against Solidity</span><br><span>prize is paid either way</span></div></div>
    </div>`, `
words('#ru-h', 0.15);
${RULES.map((r_, i) => `rise('#ru-l${i}', ${cue('rules', r_[2])});`).join('\n')}
rise('#ru-l3', ${cue('rules', 'And if the circuit')});
`, `#ru-list { position: absolute; left: 260px; right: 260px; top: 220px; display: grid; gap: 26px; }
.rl { display: grid; grid-template-columns: 520px 1fr; align-items: center; gap: 30px; }
.rlab { font-size: 40px; font-weight: 750; letter-spacing: -.03em; line-height: 1.1; }
.rl .term { position: relative; padding: 22px 30px; font-size: 26px; }`);
RULES.forEach((r_) => sfx('rules', 'key', cue('rules', r_[2]), 0.4));
sfx('rules', 'pop', cue('rules', 'And if the circuit'), 0.4);

// ---------- 11. share: the card on X updates ----------
const CARDS = ['open-0', 'open-4', 'open-10', 'drawing', 'winner'];
const shSw = [cue('share', 'with the prize'), cue('share', 'and the entries'), cue('share', 'and the entries') + 0.7, cue('share', 'after the draw'), cue('share', 'the winner')];
S.share = scene('share', `    <div class="post" id="sh-post" style="left:480px;top:110px;width:960px">
      <div class="who"><div class="av">${LOGO}</div><div><div class="nm">luckwire</div><div class="hd">@luck_wire</div></div></div>
      <div class="txt">I’m giving away 5 OKB. The prize is locked onchain and a TapeOut circuit picks the winner. Enter here:</div>
      <div id="sh-cw" style="position:relative;margin-top:20px;width:896px;height:470px;border-radius:22px;overflow:hidden;box-shadow:0 0 0 1.5px #DCD7EA">${CARDS.map((c, i) => `<img id="sh-c${i}" src="assets/cards/card-${c}.png" alt="" style="position:absolute;inset:0;width:100%;height:100%${i ? ';opacity:0' : ''}">`).join('')}</div>
    </div>`, `
rise('#sh-post', 0.1);
${shSw.slice(1).map((t, i) => `fade('#sh-c${i + 1}', ${r(t)}, 0.12);`).join('\n')}
`);
sfx('share', 'whoosh', 0.1, 0.35);
shSw.slice(1).forEach((t) => sfx('share', 'pop', t, 0.4));
sfx('share', 'sparkle', shSw[4] + 0.05, 0.3);

// ---------- 12. pitch: one frame that rebuilds ----------
const P = [
  ['Who it’s for', 'Anyone who runs giveaways on X', 'Luckwire is for'],
  ['How it grows', 'Every card brings in the next host', 'Every card'],
  ['How it earns', '1% of each prize, taken in the draw', 'It earns'],
  ['Where', 'Live on X Layer mainnet today', "And it's live"],
];
S.pitch = scene('pitch', `${P.map(([k, v], i) => `    <div class="pp" id="pp${i}"><div class="pk">${esc(k)}</div><div class="pv">${words(v)}</div></div>`).join('\n')}
    <div id="pp-foot" class="mono">Luckwire ${short(log.contract)}   TapeOut circuits ${short(log.circuits)}   DRAW circuit #${log.drawCircuitId}   chain 196</div>`, `
${P.map((p, i) => {
  const t = cue('pitch', p[2]);
  const nx = i < P.length - 1 ? cue('pitch', P[i + 1][2]) : null;
  return `tl.fromTo('#pp${i} .pk', { opacity: 0, y: 20 }, { opacity: 1, y: 0, duration: 0.35, ease: 'expo.out' }, ${r(t - 0.15)}); words('#pp${i} .pv', ${r(t)});${nx ? ` tl.to('#pp${i}', { opacity: 0, y: -40, duration: 0.25, ease: 'power2.in' }, ${r(nx - 0.4)});` : ''}`;
}).join('\n')}
fade('#pp-foot', ${cue('pitch', 'It earns')}, 0.4);
`, `.pp { position: absolute; left: 0; right: 0; top: 330px; text-align: center; }
.pk { display: inline-block; font-size: 40px; font-weight: 700; color: #1A1038; border-bottom: 6px solid #FF6A1F; padding-bottom: 6px; letter-spacing: -.02em; }
.pv { font-size: 96px; font-weight: 800; letter-spacing: -.045em; line-height: 1.05; margin-top: 20px; padding: 0 120px; }
#pp-foot { position: absolute; left: 0; right: 0; top: 830px; text-align: center; font-size: 30px; color: #5B5577; white-space: pre; }`);
P.forEach((p) => sfx('pitch', 'whoosh-short', cue('pitch', p[2]) - 0.15, 0.25));

// ---------- 13. end card ----------
S.end = scene('end', `    <div id="o-mark" style="position:absolute;left:50%;top:250px;width:220px;height:220px;margin-left:-110px;border-radius:50%;background:#1A1038;display:grid;place-items:center">${LOGO.replace('<svg', '<svg style="width:165px;height:165px"')}</div>
    <h1 id="o-h" style="position:absolute;left:0;right:0;top:510px;text-align:center;font-size:120px;font-weight:800;letter-spacing:-.045em;line-height:1">${words('Luck you can check.')}</h1>
    <div id="o-url" style="position:absolute;left:50%;top:690px;margin-left:-245px;width:490px;text-align:center;background:#FF6A1F;color:#1A1038;font-size:44px;font-weight:750;padding:18px 0;border-radius:18px;letter-spacing:-.02em;white-space:nowrap">luckwire.vercel.app</div>
    <div id="o-x" style="position:absolute;left:0;right:0;top:830px;text-align:center;font-size:34px;font-weight:650;color:#5B5577">@luck_wire on X</div>`, `
tl.fromTo('#o-mark', { scale: 0, rotation: -90 }, { scale: 1, rotation: 0, duration: 0.7, ease: 'back.out(1.8)' }, 0.1);
words('#o-h', ${cue('end', 'Luck you')});
tl.fromTo('#o-url', { opacity: 0, y: 30 }, { opacity: 1, y: 0, duration: 0.45, ease: 'expo.out' }, ${r(cue('end', 'Luck you') + 0.9)});
fade('#o-x', ${r(cue('end', 'Luck you') + 1.3)}, 0.4);
`);
sfx('end', 'whoosh', 0.1, 0.35);
sfx('end', 'pop', 0.55, 0.45);

fs.mkdirSync(path.join(__dirname, 'compositions'), { recursive: true });
for (const f of fs.readdirSync(path.join(__dirname, 'compositions'))) fs.unlinkSync(path.join(__dirname, 'compositions', f));
for (const [id, html] of Object.entries(S)) fs.writeFileSync(path.join(__dirname, 'compositions', id + '.html'), html);

// ---- sound: voice, music bed (ducked), effects placed so their peak lands one frame after the picture ----
const FR = 1 / 30;
const PEAK = { pop: 0.12, click: 0.073, whoosh: 0.162, 'whoosh-short': 0.162, impact: 0.073, riser: 3.472, typing: 0.454, key: 0.076, sparkle: 0.027 };
const FILE = { pop: 'pop', click: 'click', whoosh: 'whoosh', 'whoosh-short': 'whoosh-short', impact: 'impact-bass-1', riser: 'riser', typing: 'typing', key: 'key-press', sparkle: 'sparkle' };
const LEN = { pop: 0.72, click: 0.366, whoosh: 0.575, 'whoosh-short': 0.575, impact: 2.116, riser: 10.032, typing: 1.5, key: 0.4, sparkle: 1.802 };
const audio = [];
let ai = 0;
audio.push(`      <audio id="bed" class="clip" src="assets/bgm/bed.mp3" data-start="0" data-duration="${TOTAL}" data-track-index="2" data-volume="0.16"></audio>`);
for (const id of ORDER) audio.push(`      <audio id="vo-${id}" class="clip" src="assets/voice/${id}.wav" data-start="${r(T[id].start + LEAD)}" data-duration="${r(V[id])}" data-track-index="3" data-volume="1"></audio>`);
for (const s of SFX) {
  const len = Math.min(s.len || LEN[s.kind], LEN[s.kind]);
  let st = r(T[s.scene].start + s.t + FR - PEAK[s.kind]); let ms = 0;
  if (st < 0) { ms = r(-st); st = 0; }
  audio.push(`      <audio id="fx${++ai}-${s.kind}" class="clip" src="assets/sfx/${FILE[s.kind]}.mp3" data-start="${st}"${ms ? ` data-media-start="${ms}"` : ''} data-duration="${r(len - ms)}" data-track-index="${10 + ai}" data-volume="${s.vol}"></audio>`);
}
const hosts = ORDER.map((id) => `      <div id="${id}" data-composition-id="${id}" data-composition-src="compositions/${id}.html" data-start="${T[id].start}" data-duration="${T[id].dur}" data-track-index="1" data-track-kind="graphics" data-width="1920" data-height="1080"></div>`).join('\n');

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
${audio.join('\n')}
    </div>
    <script>
      window.__timelines = window.__timelines || {};
      const tl = gsap.timeline({ paused: true });
      window.__timelines["main"] = tl;
    </script>
  </body>
</html>
`);
console.log('total', TOTAL, 's');
for (const id of ORDER) console.log(id.padEnd(8), 'start', String(T[id].start).padStart(7), 'dur', T[id].dur);
console.log('sfx', SFX.length);
