/* The Draw Theatre: animates the real DRAW circuit.
   The circuit is 24 chained STEP circuits. Step i reads seed bit (23 - i) and
   computes rem = (2*rem + bit) mod pool. Each row of pegs is one step; the
   marble's position across the board is rem / pool. Where it lands is the
   winner's position, the same number the TapeOut circuit returns. */
(() => {
  'use strict';
  const INK = '#1A1038';
  const W = 640, H = 600, L = 46, R = 594, TOP = 56, DY = 19.5, STEPS = 24;

  function steps(seed, pool) {
    const out = []; let rem = 0;
    for (let i = STEPS - 1; i >= 0; i--) { const bit = (seed >> i) & 1; rem = (2 * rem + bit) % pool; out.push({ bit, rem }); }
    return out;
  }
  const xOf = (rem, pool) => L + (R - L) * ((rem + 0.5) / pool);

  function mount(el, { seed, pool, caption = '' }) {
    const st = steps(seed, pool);
    const pts = [[W / 2, 22], ...st.map((s, i) => [xOf(s.rem, pool), TOP + i * DY])];
    const land = TOP + STEPS * DY + 14;
    pts.push([pts[pts.length - 1][0], land]);
    let pegs = '';
    for (let r = 0; r < STEPS; r++) {
      const off = r % 2 ? 20 : 0;
      for (let x = L + off; x <= R; x += 40) pegs += `<circle class="peg" cx="${x}" cy="${TOP + r * DY}" r="2.6" fill="${INK}" opacity=".28"/>`;
      pegs += `<text x="18" y="${TOP + r * DY + 4}" class="th-bit" data-r="${r}">${st[r].bit}</text>`;
    }
    const final = st[STEPS - 1].rem;
    let cups = '';
    if (pool <= 30) {
      const cw = Math.min(46, (R - L) / pool - 4);
      for (let i = 0; i < pool; i++) cups += `<rect class="cup${i === final ? ' th-slot' : ''}" x="${xOf(i, pool) - cw / 2}" y="${land - 6}" width="${cw}" height="44" rx="${Math.min(10, cw / 3)}" fill="#fff" stroke="${INK}" stroke-width="${cw > 14 ? 4 : 2}"/>`;
    } else cups = `<rect class="cup th-slot" x="${xOf(final, pool) - 30}" y="${land - 6}" width="60" height="44" rx="10" fill="#fff" stroke="${INK}" stroke-width="4"/>`;
    el.innerHTML = `
      <svg class="theatre" viewBox="0 0 ${W} ${H}" role="img" aria-label="Draw animation: seed ${seed} mod ${pool} = ${final}">
        <rect class="th-board" x="6" y="6" width="${W - 12}" height="${H - 12}" rx="26" fill="#fff" stroke="${INK}" stroke-width="5"/>
        ${pegs}
        <polyline class="th-trail" points="${pts.map((p) => p.join(',')).join(' ')}" fill="none" stroke="#2F5BFF" stroke-width="4" stroke-linejoin="round" stroke-linecap="round" opacity=".55"/>
        ${cups}
        <g class="th-marble" transform="translate(${pts[0][0]},${pts[0][1]})"><circle class="marble-body" r="15" fill="#FF4F9A" stroke="${INK}" stroke-width="4"/><circle cx="-5" cy="-5" r="4.5" fill="#fff" opacity=".8"/></g>
      </svg>
      <div class="th-read"><span>seed <b>${seed.toLocaleString('en')}</b> mod <b>${pool.toLocaleString('en')}</b></span><span>position <b>${final}</b>${caption ? ` · ${caption}` : ''}</span></div>`;
    const svg = el.querySelector('svg');
    const trail = svg.querySelector('.th-trail');
    const marble = svg.querySelector('.th-marble');
    const slot = svg.querySelector('.th-slot');
    const bits = svg.querySelectorAll('.th-bit');
    const len = trail.getTotalLength();

    function setAt(progress) {
      // progress in [0, pts.length - 1]
      progress = Math.max(0, progress); const i = Math.min(Math.floor(progress), pts.length - 2), f = Math.min(1, progress - i);
      const [x0, y0] = pts[i], [x1, y1] = pts[i + 1];
      const e = f < .5 ? 2 * f * f : 1 - Math.pow(-2 * f + 2, 2) / 2;
      marble.setAttribute('transform', `translate(${x0 + (x1 - x0) * e},${y0 + (y1 - y0) * f})`);
      trail.style.strokeDasharray = len;
      trail.style.strokeDashoffset = len * (1 - progress / (pts.length - 1));
      bits.forEach((b, r) => b.classList.toggle('on', r < progress - 0.5));
    }
    function done() {
      setAt(pts.length - 1);
      slot.classList.add('won');
      el.classList.add('landed');
    }
    setAt(0);
    return {
      final,
      play() {
        el.classList.remove('landed'); slot.classList.remove('won');
        if (matchMedia('(prefers-reduced-motion: reduce)').matches) { done(); return Promise.resolve(final); }
        const total = 2600, t0 = performance.now(), n = pts.length - 1;
        return new Promise((res) => {
          const tick = (t) => {
            const p = Math.max(0, Math.min(1, (t - t0) / total));
            if (p >= 1) { done(); return res(final); }
            setAt(p * n); requestAnimationFrame(tick);
          };
          requestAnimationFrame(tick);
        });
      },
      show() { done(); },
    };
  }
  window.Theatre = { mount, steps };
})();
