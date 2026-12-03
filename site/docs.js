/* The API docs page: renders /openapi.json in Luckwire's own style, with a
   live "Try it" console, generated code samples and a live health hero.
   No dependencies. The spec stays the single source of truth. */
(() => {
  'use strict';
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const main = $('#main');
  const ORIGIN = location.origin.includes('localhost') ? location.origin : 'https://luckwire.vercel.app';
  let spec;

  // ---- theme (same switch as the app) ----
  const themeBtn = $('#theme');
  const syncTheme = () => { const d = document.documentElement.dataset.theme === 'dark'; themeBtn.setAttribute('aria-label', d ? 'Switch to light mode' : 'Switch to dark mode'); $('meta[name=theme-color]').content = d ? '#110D22' : '#F5F3FA'; };
  themeBtn.addEventListener('click', () => { const t = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark'; document.documentElement.dataset.theme = t; localStorage.setItem('lw-theme', t); syncTheme(); });
  syncTheme();
  addEventListener('scroll', () => $('#bar').classList.toggle('scrolled', scrollY > 8), { passive: true });
  const barH = () => document.documentElement.style.setProperty('--bar-h', $('#bar').offsetHeight + 'px');
  barH(); addEventListener('resize', barH);

  let toastT;
  const toast = (m) => { const t = $('#toast'); t.textContent = m; t.className = 'show'; clearTimeout(toastT); toastT = setTimeout(() => (t.className = ''), 2200); };
  const copy = (text, what = 'Copied') => navigator.clipboard.writeText(text).then(() => toast(`${what} to the clipboard.`));

  // ---- JSON with colour ----
  function highlight(obj) {
    const json = typeof obj === 'string' ? obj : JSON.stringify(obj, null, 2);
    return esc(json).replace(/(&quot;(?:\\.|[^&]|&(?!quot;))*?&quot;)(\s*:)?|\b(true|false|null)\b|(-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?)/g, (m, str, colon, lit, n) => {
      if (str) return colon ? `<span class="j-k">${str}</span>${colon}` : `<span class="j-s">${str}</span>`;
      if (lit) return `<span class="j-l">${lit}</span>`;
      return `<span class="j-n">${n}</span>`;
    });
  }

  // ---- schema helpers ----
  const deref = (s) => { let x = s; for (let i = 0; x && x.$ref && i < 5; i++) x = x.$ref.split('/').slice(1).reduce((o, k) => o[k], spec); return x || {}; };
  const typeOf = (s) => {
    s = deref(s);
    if (s.type === 'array') return `${typeOf(s.items)}[]`;
    if (Array.isArray(s.type)) return s.type.filter((t) => t !== 'null').join(' | ') + (s.type.includes('null') ? '?' : '');
    if (s.enum) return s.enum.map((e) => `"${e}"`).join(' | ');
    return s.type || 'object';
  };
  function fields(schema, depth = 0) {
    const s = deref(schema);
    const obj = s.type === 'array' ? deref(s.items) : s;
    if (!obj.properties) return '';
    return `<ul class="fields">${Object.entries(obj.properties).map(([k, v]) => {
      const d = deref(v), inner = d.type === 'array' ? deref(d.items) : d;
      const nested = depth < 2 && inner.properties ? fields(v, depth + 1) : '';
      return `<li><code>${esc(k)}</code><span class="ty">${esc(typeOf(v))}</span>${d.description || v.description ? `<span class="fd">${esc(d.description || v.description)}</span>` : ''}${nested ? `<details><summary>fields</summary>${nested}</details>` : ''}</li>`;
    }).join('')}</ul>`;
  }

  // ---- endpoints ----
  function endpoints() {
    const out = [];
    for (const [path, ops] of Object.entries(spec.paths)) for (const [method, op] of Object.entries(ops)) {
      const params = (op.parameters || []).map(deref);
      out.push({ path, method: method.toUpperCase(), op, params, id: op.operationId, tag: (op.tags || ['API'])[0] });
    }
    return out;
  }
  const pathHTML = (p) => esc(p).replace(/\{(\w+)\}/g, '<b>{$1}</b>');
  const statusClass = (c) => (String(c).startsWith('2') ? 'ok' : String(c).startsWith('4') ? 'warn' : 'bad');

  function buildUrl(ep, vals) {
    let p = ep.path.replace(/\{(\w+)\}/g, (_, k) => encodeURIComponent(vals[k] ?? ''));
    const q = ep.params.filter((x) => x.in === 'query' && vals[x.name] !== '' && vals[x.name] != null).map((x) => `${x.name}=${encodeURIComponent(vals[x.name])}`);
    return p + (q.length ? '?' + q.join('&') : '');
  }
  function samples(ep, url, body) {
    const full = ORIGIN + url;
    if (ep.method === 'GET') return {
      curl: `curl ${full.includes('&') ? `"${full}"` : full}`,
      js: `const res = await fetch("${full}");\nconst data = await res.json();\nconsole.log(data);`,
      python: `import requests\n\ndata = requests.get("${full}").json()\nprint(data)`,
    };
    return {
      curl: `curl -X ${ep.method} ${full} \\\n  -H "content-type: application/json" \\\n  -d '${body}'`,
      js: `await fetch("${full}", {\n  method: "${ep.method}",\n  headers: { "content-type": "application/json" },\n  body: JSON.stringify(${body}),\n});`,
      python: `import requests\n\nrequests.${ep.method.toLowerCase()}("${full}", json=${body.replace(/\btrue\b/g, 'True').replace(/\bfalse\b/g, 'False').replace(/\bnull\b/g, 'None')})`,
    };
  }

  function card(ep, i) {
    const op = ep.op;
    const reqEx = op.requestBody?.content?.['application/json']?.example;
    const inputs = ep.params.map((p) => `<label class="inp"><span><code>${esc(p.name)}</code><em>${p.in}${p.required ? ' · required' : ''}</em></span><input name="${esc(p.name)}" value="${esc(p.example ?? p.schema?.default ?? '')}" placeholder="${esc(typeOf(p.schema))}" spellcheck="false" autocomplete="off"></label>`).join('')
      + (op.requestBody ? `<label class="inp wide"><span><code>body</code><em>application/json</em></span><textarea name="__body" spellcheck="false">${esc(JSON.stringify(reqEx || {}, null, 2))}</textarea></label>` : '');
    const params = ep.params.length ? `<h4>Parameters</h4><ul class="fields">${ep.params.map((p) => `<li><code>${esc(p.name)}</code><span class="ty">${esc(typeOf(p.schema))}</span><span class="in-chip">${p.in}</span>${p.required ? '<span class="req">required</span>' : ''}${p.description ? `<span class="fd">${esc(p.description)}</span>` : ''}${p.schema?.minimum != null || p.schema?.maximum != null ? `<span class="fd">${p.schema.maximum != null ? `${p.schema.minimum ?? 0} to ${p.schema.maximum}` : `min ${p.schema.minimum}`}${p.schema.default != null ? `, default ${p.schema.default}` : ''}</span>` : ''}</li>`).join('')}</ul>` : '';
    const body = op.requestBody ? `<h4>Body</h4>${fields(op.requestBody.content['application/json'].schema)}` : '';
    const responses = Object.entries(op.responses).map(([code, r]) => {
      const rr = deref(r); const sch = rr.content?.['application/json']?.schema;
      return `<details class="resp"><summary><span class="code ${statusClass(code)}">${code}</span>${esc(rr.description || '')}</summary>${sch ? fields(sch) || `<p class="muted">${esc(typeOf(sch))}</p>` : '<p class="muted">No body.</p>'}</details>`;
    }).join('');
    return `<article class="ep reveal" id="${ep.id}" style="--d:${i * 40}ms">
      <header class="ep-head">
        <span class="verb ${ep.method.toLowerCase()}">${ep.method}</span>
        <h3 class="ep-path">${pathHTML(ep.path)}</h3>
        <button class="icon-btn" data-copy="${esc(ORIGIN + ep.path)}" title="Copy URL" aria-label="Copy URL">⧉</button>
      </header>
      <p class="ep-sum">${esc(op.summary || '')}</p>
      ${op.description ? `<p class="ep-desc">${md(op.description)}</p>` : ''}
      <div class="ep-grid">
        <div class="ep-doc">${params}${body}<h4>Responses</h4>${responses}</div>
        <div class="console" data-ep="${i}">
          <div class="console-top"><span class="dots"><i></i><i></i><i></i></span><span>Try it live</span></div>
          <form class="try">${inputs}<button class="btn small mint" type="submit">Send request ▸</button></form>
          <div class="tabs" role="tablist">${['curl', 'js', 'python'].map((t, k) => `<button type="button" role="tab" data-t="${t}" class="${k ? '' : 'on'}">${t === 'js' ? 'JavaScript' : t === 'python' ? 'Python' : 'cURL'}</button>`).join('')}<button type="button" class="tab-copy" title="Copy code">Copy</button></div>
          <pre class="code-sample"></pre>
          <div class="out" hidden><div class="out-meta"></div><pre class="out-json"></pre></div>
        </div>
      </div>
    </article>`;
  }
  const md = (s) => esc(s).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/`([^`]+)`/g, '<code>$1</code>').replace(/\n\n/g, '</p><p class="ep-desc">');

  function wireConsole(con, ep) {
    const form = $('form', con), sample = $('.code-sample', con), out = $('.out', con);
    let tab = 'curl';
    const vals = () => Object.fromEntries(new FormData(form));
    const refresh = () => {
      const v = vals(); let body = v.__body || '';
      try { body = JSON.stringify(JSON.parse(body)); } catch { /* keep raw */ }
      sample.textContent = samples(ep, buildUrl(ep, v), body)[tab];
    };
    form.addEventListener('input', refresh);
    $$('.tabs [data-t]', con).forEach((b) => b.addEventListener('click', () => { tab = b.dataset.t; $$('.tabs [data-t]', con).forEach((x) => x.classList.toggle('on', x === b)); refresh(); }));
    $('.tab-copy', con).addEventListener('click', () => copy(sample.textContent, 'Code copied'));
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const btn = $('button[type=submit]', form); btn.disabled = true; btn.textContent = 'Sending…';
      const v = vals(), url = buildUrl(ep, v), t0 = performance.now();
      out.hidden = false; $('.out-meta', out).innerHTML = `<span class="code">…</span><span class="mono">${esc(ep.method)} ${esc(url)}</span>`; $('.out-json', out).innerHTML = '<span class="pulse-dots"><i></i><i></i><i></i></span>';
      try {
        const res = await fetch(url, ep.method === 'GET' ? {} : { method: ep.method, headers: { 'content-type': 'application/json' }, body: v.__body });
        const text = await res.text(); const ms = Math.round(performance.now() - t0);
        let pretty; try { pretty = highlight(JSON.parse(text)); } catch { pretty = esc(text || '(empty)'); }
        $('.out-meta', out).innerHTML = `<span class="code ${statusClass(res.status)}">${res.status}</span><span>${ms} ms</span><span>${(text.length / 1024).toFixed(1)} KB</span><span class="mono">${esc(res.headers.get('cache-control') || '')}</span>`;
        $('.out-json', out).innerHTML = pretty;
      } catch (err) {
        $('.out-meta', out).innerHTML = `<span class="code bad">ERR</span><span>${esc(err.message)}</span>`; $('.out-json', out).textContent = '';
      }
      btn.disabled = false; btn.textContent = 'Send request ▸';
    });
    refresh();
  }

  // ---- hero: a live call to /api/health ----
  async function heroLive() {
    const term = $('#hero-term'); if (!term) return;
    const line = $('.t-cmd', term), body = $('.t-body', term);
    const cmd = `curl ${ORIGIN.replace(/^https?:\/\//, '')}/api/health`;
    const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
    for (let i = 0; i <= cmd.length; i += reduce ? cmd.length : 1) { line.textContent = cmd.slice(0, i); await new Promise((r) => setTimeout(r, 22)); }
    try {
      const t0 = performance.now();
      const j = await (await fetch('/api/health', { cache: 'no-store' })).json();
      const ms = Math.round(performance.now() - t0);
      const row = (k, c, extra) => `<li class="${c.ok ? 'up' : 'down'}"><i></i><b>${k}</b><span>${extra}</span><em>${c.ms} ms</em></li>`;
      body.innerHTML = `<div class="t-status ${j.status}"><span>${j.status === 'ok' ? 'All systems go' : j.status}</span><em>${ms} ms round trip</em></div><ul class="t-checks">
        ${row('X Layer RPC', j.checks.rpc, `block ${Number(j.checks.rpc.head || 0).toLocaleString('en')}`)}
        ${row('Luckwire contract', j.checks.contract, `${j.checks.contract.giveaways ?? '–'} giveaways`)}
        ${row('TapeOut circuit #2', j.checks.circuit, j.checks.circuit.ok ? '16,777,215 mod 65,535 = 255 ✓' : 'no answer')}</ul>`;
      $('#hero-block') && ($('#hero-block').textContent = Number(j.checks.rpc.head || 0).toLocaleString('en'));
    } catch { body.innerHTML = '<div class="t-status down"><span>Could not reach the API from here</span></div>'; }
  }

  // ---- /spec: a readable view of openapi.json (the raw file stays at /openapi.json for tools) ----
  async function renderSpec() {
    document.title = 'openapi.json · Luckwire API';
    const raw = await (await fetch('/openapi.json')).text();
    spec = JSON.parse(raw);
    const ops = Object.values(spec.paths).reduce((n, p) => n + Object.keys(p).length, 0);
    const kb = (new Blob([raw]).size / 1024).toFixed(1);
    const blocks = ['info', 'servers', 'tags', 'paths', 'components'].filter((k) => spec[k]);
    const count = (k) => (k === 'paths' ? ops + ' operations' : k === 'components' ? Object.keys(spec.components.schemas || {}).length + ' schemas' : Array.isArray(spec[k]) ? spec[k].length + ' items' : Object.keys(spec[k]).length + ' fields');
    main.innerHTML = `
      <section class="d-hero spec-hero">
        <div class="d-hero-text">
          <span class="eyebrow"><span class="pulse"></span>OpenAPI ${esc(spec.openapi)} · ${kb} KB</span>
          <h1>The spec,<br><span class="sticker">machine-ready.</span></h1>
          <p class="lede">This is the file tools read: Postman, Insomnia, code generators and AI agents. Import the URL below, or browse it here.</p>
          <div class="base"><span class="base-label">Spec URL</span><code>${esc(ORIGIN)}/openapi.json</code><button class="icon-btn" data-copy="${esc(ORIGIN)}/openapi.json" aria-label="Copy spec URL">⧉</button></div>
          <div class="spec-actions">
            <a class="btn small mint" href="/openapi.json" download="luckwire-openapi.json">Download</a>
            <button class="btn small sun" type="button" id="copy-spec">Copy JSON</button>
            <a class="btn small ghost" href="/docs">Back to the docs</a>
          </div>
        </div>
        <div class="spec-stats">
          <div class="tile"><div class="label">Endpoints</div><div class="big">${ops}</div></div>
          <div class="tile"><div class="label">Schemas</div><div class="big">${Object.keys(spec.components?.schemas || {}).length}</div></div>
          <div class="tile"><div class="label">Version</div><div class="big">${esc(spec.info.version)}</div></div>
          <div class="tile"><div class="label">Auth</div><div class="big">None</div></div>
        </div>
      </section>
      <section class="spec-body">
        ${blocks.map((k, i) => `<details class="spec-sec reveal" ${i < 2 ? 'open' : ''} style="--d:${i * 50}ms"><summary><code>"${k}"</code><span>${count(k)}</span></summary><pre class="code-sample">${highlight(spec[k])}</pre></details>`).join('')}
      </section>`;
    $('#copy-spec').addEventListener('click', () => copy(raw, 'Spec copied'));
    $$('[data-copy]').forEach((b) => b.addEventListener('click', () => copy(b.dataset.copy, 'URL copied')));
    const io = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } }));
    $$('.reveal').forEach((el) => io.observe(el));
  }

  async function start() {
    if (location.pathname.replace(/\/$/, '') === '/spec') return renderSpec();
    spec = await (await fetch('/openapi.json')).json();
    const eps = endpoints();
    const tags = spec.tags || [];
    const nav = tags.map((t) => `<div class="nav-group"><p>${esc(t.name)}</p>${eps.filter((e) => e.tag === t.name).map((e) => `<a href="#${e.id}" data-id="${e.id}"><span class="verb mini ${e.method.toLowerCase()}">${e.method}</span><span class="np">${pathHTML(e.path)}</span></a>`).join('')}</div>`).join('');
    const base = spec.servers[0].url;
    main.innerHTML = `
      <section class="d-hero">
        <div class="d-hero-text">
          <span class="eyebrow"><span class="pulse"></span>Live on X Layer · OpenAPI ${esc(spec.openapi)}</span>
          <h1>Check any draw.<br><span class="sticker">From anywhere.</span></h1>
          <p class="lede">A read-only API over the Luckwire contract. Pull giveaways into your bot or app, or re-run any draw against the rule, without trusting us.</p>
          <div class="base"><span class="base-label">Base URL</span><code>${esc(base)}</code><button class="icon-btn" data-copy="${esc(base)}" aria-label="Copy base URL">⧉</button></div>
          <ul class="perks"><li><b>🔑</b>No API key</li><li><b>🌐</b>CORS open</li><li><b>⚡</b>Edge cached</li><li><b>🔒</b>Read-only</li></ul>
        </div>
        <div class="term" id="hero-term" aria-live="polite">
          <div class="console-top"><span class="dots"><i></i><i></i><i></i></span><span>live · /api/health</span></div>
          <div class="t-line"><span class="t-prompt">$</span><span class="t-cmd"></span><span class="cursor">&nbsp;</span></div>
          <div class="t-body"><span class="pulse-dots"><i></i><i></i><i></i></span></div>
        </div>
      </section>

      <section class="rule">
        <h2>The rule every endpoint checks</h2>
        <ol class="rule-steps">
          <li class="reveal"><span class="n">1</span><h3>Seed</h3><code>uint24(keccak256(<br>&nbsp;blockhash(seedBlock),<br>&nbsp;id, k, entriesHash))</code><p>From a block that didn't exist when entries locked.</p></li>
          <li class="reveal" style="--d:80ms"><span class="n">2</span><h3>Circuit</h3><code>DRAW #2(seed, entries − k)<br>= seed mod (entries − k)</code><p>5,160 NAND gates on TapeOut answer, not a server.</p></li>
          <li class="reveal" style="--d:160ms"><span class="n">3</span><h3>Winner</h3><code>sparse Fisher–Yates<br>without replacement</code><p>Nobody can win twice. <a href="#verifyGiveaway">/api/verify</a> replays it all.</p></li>
        </ol>
      </section>

      <div class="d-layout">
        <aside class="d-nav" aria-label="Endpoints">${nav}
          <div class="nav-group"><p>Spec</p><a href="/spec">openapi.json</a><a href="/#/admin">Ops dashboard</a></div>
        </aside>
        <div class="d-eps">
          ${tags.map((t) => `<section class="tag-sec"><div class="tag-head"><h2>${esc(t.name)}</h2><p>${esc(t.description || '')}</p></div>${eps.filter((e) => e.tag === t.name).map((e) => card(e, eps.indexOf(e))).join('')}</section>`).join('')}
          <section class="tag-sec"><div class="tag-head"><h2>Errors</h2><p>Every error is JSON with the same shape.</p></div>
            <div class="errs">
              <div class="err-card reveal"><span class="code warn">400</span><b>Bad input</b><pre>${highlight({ error: 'id must be a whole number', status: 400 })}</pre></div>
              <div class="err-card reveal" style="--d:60ms"><span class="code warn">404</span><b>Not found</b><pre>${highlight({ error: 'Giveaway 9 does not exist (there are 3)', status: 404 })}</pre></div>
              <div class="err-card reveal" style="--d:120ms"><span class="code bad">502</span><b>Chain didn't answer</b><pre>${highlight({ error: 'Upstream chain error. Try again shortly.', status: 502 })}</pre></div>
            </div>
          </section>
        </div>
      </div>`;

    eps.forEach((ep, i) => wireConsole($(`.console[data-ep="${i}"]`), ep));
    $$('[data-copy]').forEach((b) => b.addEventListener('click', () => copy(b.dataset.copy, 'URL copied')));

    // reveal on scroll + nav scrollspy
    const io = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } }), { rootMargin: '0px 0px -8% 0px' });
    $$('.reveal').forEach((el) => io.observe(el));
    const navEl = $('.d-nav');
    const spy = new IntersectionObserver((es) => es.forEach((e) => {
      if (!e.isIntersecting) return;
      $$('.d-nav a[data-id]').forEach((a) => {
        const on = a.dataset.id === e.target.id; a.classList.toggle('on', on);
        if (on && navEl.scrollWidth > navEl.clientWidth) navEl.scrollTo({ left: a.offsetLeft - 16, behavior: 'smooth' });
      });
    }), { rootMargin: '-30% 0px -60% 0px' });
    $$('.ep').forEach((el) => spy.observe(el));
    if (location.hash) $(location.hash)?.scrollIntoView();
    heroLive();
  }
  start().catch((e) => { main.innerHTML = `<div class="page"><h1>Couldn't load the API spec</h1><p class="lede">${esc(e.message)}. The raw spec is at <a href="/openapi.json">/openapi.json</a>.</p></div>`; });
})();
