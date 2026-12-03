/* The gate grid: all 5,160 NAND gates of the DRAW circuit as cells.
   24 bands of 215 cells, one band per chained STEP circuit, in the order the
   circuit evaluates them. run() lights the bands in sequence, colouring each
   band by the seed bit that step consumed. Drawn on a canvas for speed.

   Performance: the idle shimmer redraws only the cells that changed, and all
   drawing pauses while the grid is off screen, in a hidden carousel slide or
   in a background tab. Theme colours are cached, not read every frame. */
(() => {
  'use strict';
  const BANDS = 24, PER = 215, TOTAL = BANDS * PER; // 5,160
  const PAL = ['#FF6A1F', '#1A1038']; // seed bit 1 = orange, bit 0 = ink (follows the theme)
  const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

  // one shared idle colour, refreshed when the theme changes
  let IDLE = '#E4E0F0';
  const readIdle = () => { const cs = getComputedStyle(document.documentElement); IDLE = cs.getPropertyValue('--gate-idle').trim() || '#E4E0F0'; PAL[1] = cs.getPropertyValue('--ink').trim() || '#1A1038'; };
  readIdle();
  const grids = new Set();
  new MutationObserver(() => { readIdle(); grids.forEach((g) => g.redraw()); }).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });

  function mount(el, { cols = 86 } = {}) {
    const rows = Math.ceil(TOTAL / cols);
    el.innerHTML = '<div class="gwrap"><canvas class="gates" aria-label="The 5,160 NAND gates of the DRAW circuit"></canvas></div>';
    const wrap = el.querySelector('.gwrap');
    const cv = el.querySelector('canvas');
    const ctx = cv.getContext('2d', { alpha: true });
    const lit = new Float64Array(TOTAL); // 0 = idle, else time it lit (ms)
    const col = new Uint8Array(TOTAL);
    let raf = 0, size = 0, gap = 0, lastW = 0, inView = true;

    const visible = () => !document.hidden && inView && document.body.contains(cv)
      && (typeof cv.checkVisibility !== 'function' || cv.checkVisibility({ visibilityProperty: true, opacityProperty: false }));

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
    function cell(i, now) {
      const x = (i % cols) * size, y = Math.floor(i / cols) * size, s = size - gap;
      ctx.clearRect(x, y, size, size);
      const t = lit[i];
      if (!t || now < t) { ctx.globalAlpha = 1; ctx.fillStyle = IDLE; }
      else { ctx.fillStyle = PAL[col[i]]; ctx.globalAlpha = Math.min(1, 0.35 + (now - t) / 260); }
      ctx.fillRect(x + gap / 2, y + gap / 2, s, s);
    }
    function draw(now) {
      ctx.clearRect(0, 0, cv.width, cv.height);
      // idle cells in one pass with a single fillStyle, then the lit ones
      ctx.globalAlpha = 1; ctx.fillStyle = IDLE;
      const s = size - gap, h = gap / 2;
      for (let i = 0; i < TOTAL; i++) if (!lit[i] || now < lit[i]) ctx.fillRect((i % cols) * size + h, Math.floor(i / cols) * size + h, s, s);
      for (let i = 0; i < TOTAL; i++) if (lit[i] && now >= lit[i]) { ctx.fillStyle = PAL[col[i]]; ctx.globalAlpha = Math.min(1, 0.35 + (now - lit[i]) / 260); ctx.fillRect((i % cols) * size + h, Math.floor(i / cols) * size + h, s, s); }
      ctx.globalAlpha = 1;
    }
    function loop(until) {
      cancelAnimationFrame(raf);
      const tick = (now) => { if (visible()) draw(now); if (now < until) raf = requestAnimationFrame(tick); else draw(now); };
      raf = requestAnimationFrame(tick);
    }
    function reset() { lit.fill(0); draw(performance.now()); }

    // Light the circuit band by band. bits: 24 seed bits, MSB first (step order).
    function run(bits = [], ms = 2400) {
      const wasShimmer = shimmering; clearTimeout(shimmerT); shimmering = false; clearTimeout(resumeT);
      lit.fill(0);
      if (wasShimmer) resumeT = setTimeout(() => shimmer(shimmerSeed), ms + 6000);
      const reduce = reduced();
      const t0 = performance.now(), per = reduce ? 0 : ms / BANDS;
      for (let b = 0; b < BANDS; b++) {
        const c = bits.length ? (bits[b] ? 0 : 1) : b % 2;
        for (let k = 0; k < PER; k++) {
          const i = b * PER + k;
          const jitter = reduce ? 0 : ((k * 97) % PER) / PER * per * 0.9; // a fixed shuffle inside each band
          lit[i] = t0 + b * per + jitter; col[i] = c;
        }
      }
      loop(t0 + ms + 400);
      return new Promise((r) => setTimeout(r, reduce ? 0 : ms + 300));
    }

    // Idle shimmer: a few cells light and fade. Only changed cells are redrawn.
    let shimmerT = 0, resumeT = 0, shimmering = false, shimmerSeed = 1, s = 1;
    const active = new Set();
    function shimmer(seed = 1) {
      if (reduced()) return;
      shimmering = true; shimmerSeed = seed; s = seed;
      const step = () => {
        if (!shimmering || !document.body.contains(cv)) return;
        if (!visible()) { shimmerT = setTimeout(step, 600); return; } // asleep while hidden
        const now = performance.now();
        for (let n = 0; n < 14; n++) { s = (s * 1103515245 + 12345) & 0x7fffffff; const i = s % TOTAL; lit[i] = now; col[i] = s % 3 ? 1 : 0; active.add(i); }
        for (const i of active) { if (now - lit[i] > 1400) { lit[i] = 0; active.delete(i); } cell(i, now); }
        ctx.globalAlpha = 1;
        shimmerT = setTimeout(step, 140);
      };
      clearTimeout(shimmerT); step();
    }
    const stopShimmer = () => { shimmering = false; clearTimeout(shimmerT); clearTimeout(resumeT); };

    new ResizeObserver(() => resize()).observe(wrap);
    new IntersectionObserver((es) => { inView = es[0].isIntersecting; }).observe(cv);
    resize();
    const api = { run, reset, shimmer, stopShimmer, redraw: () => { if (document.body.contains(cv)) draw(performance.now()); else grids.delete(api); } };
    grids.add(api);
    return api;
  }
  window.GateGrid = { mount, TOTAL, BANDS };
})();
