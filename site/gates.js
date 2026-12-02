/* The gate grid: all 5,160 NAND gates of the DRAW circuit as cells.
   24 bands of 215 cells, one band per chained STEP circuit, in the order the
   circuit evaluates them. run() lights the bands in sequence, colouring each
   band by the seed bit that step consumed. Drawn on a canvas for speed. */
(() => {
  'use strict';
  const BANDS = 24, PER = 215, TOTAL = BANDS * PER; // 5,160
  const PAL = ['#2F5BFF', '#FF7A1A', '#22D3A0', '#FFD23F', '#FF4F9A'];

  function mount(el, { cols = 86 } = {}) {
    const rows = Math.ceil(TOTAL / cols);
    el.innerHTML = '<div class="gwrap"><canvas class="gates" aria-label="The 5,160 NAND gates of the DRAW circuit"></canvas></div>';
    const wrap = el.querySelector('.gwrap');
    const cv = el.querySelector('canvas');
    const ctx = cv.getContext('2d');
    // lit[i]: 0 = idle, else time it lit (ms); colour index per cell
    const lit = new Float64Array(TOTAL);
    const col = new Uint8Array(TOTAL);
    let raf = 0, size = 0, gap = 0, lastW = 0;

    const css = (v) => getComputedStyle(document.documentElement).getPropertyValue(v).trim();
    function resize() {
      const w = Math.floor(wrap.clientWidth) || 600;
      if (Math.abs(w - lastW) < 1 && cv.width) return; lastW = w;
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      size = w / cols; gap = Math.max(0.6, size * 0.18);
      cv.width = Math.round(w * dpr); cv.height = Math.round(rows * size * dpr);
      cv.style.width = '100%'; cv.style.height = rows * size + 'px';
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      draw(performance.now());
    }
    function draw(now) {
      const idle = css('--gate-idle') || '#DCD3FA';
      ctx.clearRect(0, 0, cv.width, cv.height);
      for (let i = 0; i < TOTAL; i++) {
        const x = (i % cols) * size, y = Math.floor(i / cols) * size;
        const t = lit[i];
        if (!t) { ctx.fillStyle = idle; ctx.globalAlpha = 1; }
        else { const age = now - t; ctx.fillStyle = PAL[col[i]]; ctx.globalAlpha = age < 0 ? 0 : Math.min(1, 0.35 + age / 260); }
        if (!t || now >= t) ctx.fillRect(x + gap / 2, y + gap / 2, size - gap, size - gap);
        else { ctx.globalAlpha = 1; ctx.fillStyle = idle; ctx.fillRect(x + gap / 2, y + gap / 2, size - gap, size - gap); }
      }
      ctx.globalAlpha = 1;
    }
    function loop(until) {
      cancelAnimationFrame(raf);
      const tick = (now) => { draw(now); if (now < until) raf = requestAnimationFrame(tick); };
      raf = requestAnimationFrame(tick);
    }
    function reset() { lit.fill(0); draw(performance.now()); }
    // Light the circuit band by band. bits: 24 seed bits, MSB first (step order).
    function run(bits = [], ms = 2400) {
      const wasShimmer = shimmering; clearTimeout(shimmerT); shimmering = false; clearTimeout(resumeT);
      lit.fill(0);
      if (wasShimmer) resumeT = setTimeout(() => shimmer(shimmerSeed), ms + 6000);
      const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
      const t0 = performance.now(), per = reduce ? 0 : ms / BANDS;
      for (let b = 0; b < BANDS; b++) {
        const c = bits.length ? (bits[b] ? 0 : 1) : b % PAL.length;
        for (let k = 0; k < PER; k++) {
          const i = b * PER + k;
          // inside a band, gates fire in a shuffled but fixed order
          const jitter = reduce ? 0 : ((k * 97) % PER) / PER * per * 0.9;
          lit[i] = t0 + b * per + jitter; col[i] = (c + ((k * 7) % 11 === 0 ? 2 : 0)) % PAL.length;
        }
      }
      loop(t0 + ms + 400);
      return new Promise((r) => setTimeout(r, reduce ? 0 : ms + 300));
    }
    // A gentle idle shimmer: a few random-looking cells light and fade
    function shimmer(seed = 1) {
      if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
      shimmering = true; shimmerSeed = seed;
      let s = seed;
      const step = () => {
        if (!document.body.contains(cv) || !shimmering) return;
        const now = performance.now();
        for (let n = 0; n < 18; n++) { s = (s * 1103515245 + 12345) & 0x7fffffff; const i = s % TOTAL; lit[i] = now; col[i] = s % PAL.length; }
        for (let i = 0; i < TOTAL; i++) if (lit[i] && now - lit[i] > 1400) lit[i] = 0;
        draw(now);
        shimmerT = setTimeout(step, 120);
      };
      clearTimeout(shimmerT); step();
    }
    let shimmerT = 0, resumeT = 0, shimmering = false, shimmerSeed = 1;
    const stopShimmer = () => { shimmering = false; clearTimeout(shimmerT); clearTimeout(resumeT); };
    new ResizeObserver(() => resize()).observe(wrap);
    resize();
    return { run, reset, shimmer, stopShimmer, redraw: () => draw(performance.now()) };
  }
  window.GateGrid = { mount, TOTAL, BANDS };
})();
