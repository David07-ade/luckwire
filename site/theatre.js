/* The draw card: shows the real DRAW circuit at work.
   The circuit is 24 chained STEP circuits. Step i reads seed bit (23 - i) and
   computes rem = (2*rem + bit) mod pool. The card lights the 24 seed bits in
   order and moves a highlight to the running position after each step; where
   it stops is the winner's position, the same number the TapeOut circuit
   returns. Small pools show every entry; big pools show a 0..pool track.
   API (unchanged): mount(el, { seed, pool, caption, names? }) -> { final, play(), show() } */
(() => {
  'use strict';
  const STEPS = 24, MAX_CHIPS = 24;
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const n = (x) => Number(x).toLocaleString('en');

  function steps(seed, pool) {
    const out = []; let rem = 0;
    for (let i = STEPS - 1; i >= 0; i--) { const bit = (seed >> i) & 1; rem = (2 * rem + bit) % pool; out.push({ bit, rem }); }
    return out;
  }

  function mount(el, { seed, pool, caption = '', names = null }) {
    pool = Math.max(1, Number(pool) || 1); seed = Number(seed) || 0;
    const st = steps(seed, pool), final = st[STEPS - 1].rem;
    const chips = pool <= MAX_CHIPS;
    const label = (i) => (names && names[i] != null ? String(names[i]) : `Position ${i}`);
    const waiting = !seed;

    el.innerHTML = `
      <div class="draw" role="img" aria-label="${waiting ? `Waiting for the draw, ${pool} entries` : `Draw: seed ${n(seed)} mod ${n(pool)} = ${final}, ${esc(label(final))} wins`}">
        <div class="draw-row"><span>${waiting ? 'Seed arrives with a future block' : 'Seed, read one bit per step'}</span><span class="mono"><b>${waiting ? '–' : n(seed)}</b></span></div>
        <ol class="draw-bits">${st.map((s) => `<li class="${s.bit ? 'one' : ''}">${s.bit}</li>`).join('')}</ol>
        <div class="draw-row"><span>${n(pool)} ${pool === 1 ? 'entry' : 'entries'}${caption ? `, ${esc(caption)}` : ''}</span><span>position <b class="draw-rem">0</b></span></div>
        ${chips
          ? `<ol class="draw-pool${names && names.some((x) => String(x).length > 9) ? ' long' : ''}">${Array.from({ length: pool }, (_, i) => (names ? `<li><small>#${i}</small>${esc(label(i))}</li>` : `<li>#${i}</li>`)).join('')}</ol>`
          : `<div class="draw-track"><i class="draw-mark" data-n="0"></i></div><div class="draw-scale"><span>0</span><span>${n(pool - 1)}</span></div>`}
        <div class="draw-out"><span class="draw-sum">${waiting ? 'seed mod entries = winner' : `${n(seed)} mod ${n(pool)} = <b>${final}</b>`}</span><span class="draw-win">${waiting ? 'Not drawn yet' : `${esc(label(final))} wins`}</span></div>
      </div>`;

    const bits = [...el.querySelectorAll('.draw-bits li')];
    const pool$ = [...el.querySelectorAll('.draw-pool li')];
    const rem$ = el.querySelector('.draw-rem');
    const mark = el.querySelector('.draw-mark');
    let lastCur = -1;

    function at(k) { // show the state after k steps (0..24)
      k = Math.max(0, Math.min(STEPS, k | 0));
      bits.forEach((b, i) => { b.classList.toggle('on', i < k); b.classList.toggle('now', i === k - 1 && k < STEPS); });
      const rem = k ? st[k - 1].rem : 0;
      rem$.textContent = rem;
      if (chips) {
        if (lastCur >= 0 && pool$[lastCur]) pool$[lastCur].classList.remove('cur');
        if (k && pool$[rem]) { pool$[rem].classList.add('cur'); lastCur = rem; }
      } else if (mark) {
        mark.style.left = `${pool > 1 ? (rem / (pool - 1)) * 100 : 0}%`; mark.dataset.n = n(rem);
      }
    }
    function done() {
      at(STEPS);
      if (chips && pool$[final]) { pool$[final].classList.remove('cur'); pool$[final].classList.add('won'); }
      el.classList.remove('busy'); el.classList.add('landed');
    }
    at(0);

    return {
      final,
      play() {
        el.classList.remove('landed'); pool$.forEach((c) => c.classList.remove('won', 'cur')); lastCur = -1; at(0);
        if (matchMedia('(prefers-reduced-motion: reduce)').matches) { done(); return Promise.resolve(final); }
        const per = 105, t0 = performance.now();
        return new Promise((res) => {
          let k = -1;
          const tick = (t) => {
            if (!document.body.contains(el)) return res(final);
            const want = Math.max(0, Math.min(STEPS, Math.floor((t - t0) / per) + 1)); // rAF time can be a hair before t0
            if (want !== k) { k = want; at(k); }
            if (k >= STEPS) { setTimeout(() => { done(); res(final); }, 260); return; }
            requestAnimationFrame(tick);
          };
          requestAnimationFrame(tick);
        });
      },
      show() { done(); },
    };
  }
  window.Theatre = { mount, steps };
})();
