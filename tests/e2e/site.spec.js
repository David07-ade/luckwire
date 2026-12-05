// End-to-end: every route renders without console errors, the picker runs a
// full draw on mainnet and its proof link re-verifies, the live layer follows
// blocks, notifications, flags and the PWA manifest work.
const { test, expect } = require('@playwright/test');

const errorsOf = (page) => {
  const errs = [];
  page.on('pageerror', (e) => errs.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error' && !/favicon|fonts\.g|Failed to load resource/.test(m.text())) errs.push(m.text()); });
  return errs;
};

for (const [route, heading] of [['#/', /nobody can rig|Giveaways nobody/i], ['#/pick', /pick/i], ['#/giveaways', /Giveaways/], ['#/dashboard', /Dashboard/], ['#/how', /How the draw works/], ['#/admin', /Ops/], ['#/new', /Start a giveaway|paused/]]) {
  test(`route ${route} renders cleanly`, async ({ page }) => {
    const errs = errorsOf(page);
    await page.goto('/' + route);
    await expect(page.locator('main h1').first()).toContainText(heading);
    await page.waitForTimeout(1500);
    expect(errs).toEqual([]);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow, "no sideways scrolling").toBeLessThanOrEqual(1);
  });
}

test('live layer follows X Layer blocks', async ({ page }) => {
  await page.goto('/#/dashboard');
  const first = await page.waitForFunction(() => window.LWLive.head() > 0, null, { timeout: 20_000 }).then(() => page.evaluate(() => window.LWLive.head()));
  await page.waitForFunction((n) => window.LWLive.head() > n, first, { timeout: 20_000 });
  await expect(page.locator('#d-block')).not.toHaveText('…');
});

test('free picker: entries → sealed → block → circuit pick → proof link re-verifies', async ({ page }) => {
  const errs = errorsOf(page);
  await page.goto('/#/pick');
  await page.locator('textarea').first().fill('ada\ngrace\nlinus\nmargaret\nken\nADA');
  const submit = page.locator('#pick button[type=submit]');
  await submit.evaluate((b) => b.scrollIntoView({ block: 'center' })); // clear of the phone tab bar
  await submit.click();
  await page.waitForURL(/#\/pick\/\d+\/[A-Za-z0-9_-]+$/, { timeout: 60_000 });
  await expect(page.locator('#r-h')).toHaveText(/winner/i, { timeout: 30_000 });
  await expect(page.locator('#r-proof')).toContainText('run live on X Layer');
  const [, block, data] = page.url().match(/#\/pick\/(\d+)\/([A-Za-z0-9_-]+)$/);
  const shown = (await page.locator('#reel-track > div').last().textContent()).trim();
  const api = await (await page.request.get(`/api/pick/verify?block=${block}&data=${data}`)).json();
  expect(api.entries).toBe(5); // ADA deduped
  expect(api.circuitRanOnchain).toBe(true);
  expect(api.winners[0].name).toBe(shown);
  expect(errs).toEqual([]);
});

test('notifications: bell, inbox and unread count', async ({ page }) => {
  await page.goto('/#/admin');
  await page.locator('#n-test').click();
  await expect(page.locator('#bell b')).toHaveText('1');
  await page.locator('#bell').click();
  await expect(page.locator('.inbox')).toContainText('Test notification');
  await page.locator('.inbox [data-a=read]').click();
  await expect(page.locator('#bell b')).toHaveCount(0);
});

test('ops page shows health, telemetry and the audit trail', async ({ page }) => {
  await page.goto('/#/admin');
  await expect(page.locator('#o-srv .st')).toBeVisible({ timeout: 20_000 });
  await expect(page.locator('#o-p50')).not.toHaveText('…', { timeout: 20_000 });
  await expect(page.locator('#a-cfg')).toContainText('Owner');
  await expect(page.locator('#f-tab')).toContainText('create');
  await expect(page.locator('#u-cache')).toContainText('Giveaways cached');
});

test('feature flag: ?flag.create=off pauses giveaway creation and hides the button', async ({ page }) => {
  await page.goto('/?flag.create=off#/new');
  await expect(page.locator('main h1')).toHaveText('New giveaways are paused');
  await expect(page.locator('.tools .start')).toBeHidden();
});

test('PWA: manifest, icons and service worker file are served', async ({ request }) => {
  const m = await (await request.get('/manifest.webmanifest')).json();
  expect(m.display).toBe('standalone');
  for (const i of m.icons) expect((await request.get('/' + i.src)).status()).toBe(200);
  const sw = await request.get('/sw.js');
  expect(sw.status()).toBe(200);
  expect(await sw.text()).toContain("pathname.startsWith('/api/')");
  expect(await sw.text()).toContain("/lw.min.js?v=");
});

test('API docs: OpenAPI spec lists every endpoint', async ({ request }) => {
  const spec = await (await request.get('/openapi.json')).json();
  expect(Object.keys(spec.paths).sort()).toEqual(['/api/flags', '/api/giveaways', '/api/giveaways/{id}', '/api/health', '/api/log', '/api/pick/verify', '/api/verify/{id}']);
});

test('docs page: every endpoint card renders and "Try it" calls the live API', async ({ page }) => {
  const errs = errorsOf(page);
  await page.goto('/docs');
  await expect(page.locator('article.ep')).toHaveCount(7);
  await expect(page.locator('#hero-term .t-status')).toBeVisible({ timeout: 20_000 });
  await page.locator('#getGiveaway input[name=id]').fill('abc');
  await page.locator('#getGiveaway button[type=submit]').click();
  await expect(page.locator('#getGiveaway .out-meta .code')).toHaveText('400');
  await expect(page.locator('#getGiveaway .code-sample')).toContainText('/api/giveaways/abc');
  await page.locator('#health button[type=submit]').click();
  await expect(page.locator('#health .out-json')).toContainText('"chainId"', { timeout: 20_000 });
  expect(errs).toEqual([]);
});

// ---- regressions from phone testing (2026-12-02) ----
test('notification panel stays fully on screen', async ({ page }) => {
  await page.goto('/#/');
  await page.locator('#bell').click();
  const box = await page.locator('.inbox').boundingBox();
  const vw = page.viewportSize().width, vh = page.viewportSize().height;
  expect(box.x).toBeGreaterThanOrEqual(0);
  expect(box.x + box.width).toBeLessThanOrEqual(vw);
  expect(box.y + box.height).toBeLessThanOrEqual(vh);
});

test('docs page has no sideways overflow and every card is reachable', async ({ page }) => {
  await page.goto('/docs');
  await expect(page.locator('article.ep')).toHaveCount(7);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(1);
  // cards must not overlap each other
  const boxes = await page.locator('article.ep').evaluateAll((els) => els.map((e) => { const r = e.getBoundingClientRect(); return [r.top + scrollY, r.bottom + scrollY]; }));
  for (let i = 1; i < boxes.length; i++) expect(boxes[i][0]).toBeGreaterThanOrEqual(boxes[i - 1][1]);
  // nav links jump to their card
  await page.locator('.d-nav a[data-id=health]').click();
  await expect(page.locator('#health')).toBeInViewport();
});

test('/spec is a readable page, and the raw /openapi.json still serves JSON', async ({ page, request }) => {
  await page.goto('/spec');
  await expect(page.locator('main h1')).toContainText('The spec');
  await expect(page.locator('.spec-sec')).toHaveCount(5);
  await expect(page.locator('.spec-sec').first()).toContainText('Luckwire read-only API');
  const raw = await request.get('/openapi.json');
  expect(raw.headers()['content-type']).toContain('application/json');
});

test('buttons respond on the first tap: theme switch works before the app scripts load', async ({ page }) => {
  await page.route(/lw\.min\.js/, async (route) => { await new Promise((r) => setTimeout(r, 4000)); route.continue(); });
  await page.goto('/#/', { waitUntil: 'commit' });
  await page.locator('#theme').waitFor();
  const before = await page.evaluate(() => document.documentElement.dataset.theme);
  await page.locator('#theme').click();
  expect(await page.evaluate(() => document.documentElement.dataset.theme)).not.toBe(before);
});

test('home carousel: tabs and arrows switch slides, the draw card lands on the winner', async ({ page }) => {
  const errs = errorsOf(page);
  await page.goto('/#/');
  // the demo draw: 11,295,915 mod 14 = 1, so @bayo wins
  await expect(page.locator('#s1-art .draw-pool li.won')).toContainText('@bayo', { timeout: 8000 });
  await expect(page.locator('#s1-art .draw-bits li.on')).toHaveCount(24);
  await expect(page.locator('#s1-art .draw-win')).toContainText('@bayo wins');
  const active = () => page.evaluate(() => [...document.querySelectorAll('.slide')].findIndex((s) => s.classList.contains('on')));
  await page.locator('#next').click(); expect(await active()).toBe(1);
  await expect(page.locator('.car-tab').nth(1)).toHaveAttribute('aria-selected', 'true');
  await page.locator('.car-tab').nth(2).click(); expect(await active()).toBe(2);
  await page.locator('#prev').click(); await page.locator('#prev').click(); expect(await active()).toBe(0);
  await page.locator('#prev').click(); expect(await active()).toBe(2); // wraps around
  // arrows are proper tap targets
  const box = await page.locator('#next').boundingBox();
  expect(box.width).toBeGreaterThanOrEqual(40); expect(box.height).toBeGreaterThanOrEqual(40);
  expect(errs).toEqual([]);
});

test('palette: home uses only ink, orange and white (plus tints of them)', async ({ page }) => {
  await page.goto('/#/');
  await page.waitForTimeout(1500);
  const hues = await page.evaluate(() => {
    const out = new Set();
    const hueOf = (c) => {
      const m = c.match(/rgba?\(([\d.]+), ([\d.]+), ([\d.]+)(?:, ([\d.]+))?\)/); if (!m) return null;
      if (m[4] !== undefined && Number(m[4]) < 0.15) return null;
      const [r, g, b] = [m[1], m[2], m[3]].map((x) => x / 255), mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn;
      if (d < 0.12) return 'neutral'; // white, near-white, near-greys
      let h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; h = (h * 60 + 360) % 360;
      return h;
    };
    for (const el of document.querySelectorAll('body *')) {
      const cs = getComputedStyle(el); if (cs.visibility === 'hidden' || cs.display === 'none') continue;
      for (const c of [cs.backgroundColor, cs.color]) { const h = hueOf(c); if (h === null || h === 'neutral') continue; out.add(Math.round(h)); }
    }
    return [...out];
  });
  // ink/violet family ~245-260, orange ~20-25
  const bad = hues.filter((h) => !((h >= 235 && h <= 275) || (h >= 10 && h <= 30)));
  expect(bad, `unexpected hues: ${bad.join(', ')}`).toEqual([]);
});

test('picker: quick add keeps the keyboard up, splits lists, and -/+ sets winners', async ({ page }) => {
  await page.goto('/#/pick');
  const add = page.locator('#pk-add');
  await add.click(); await add.fill('@ada'); await add.press('Enter');
  await add.fill('@ben, @cleo'); await page.locator('#pk-addbtn').click();
  await add.fill('@dami @eli'); await add.press('Enter');
  await expect(page.locator('textarea[name=list]')).toHaveValue('@ada\n@ben\n@cleo\n@dami\n@eli');
  await expect(page.locator('#pk-count')).toHaveText('5 entries');
  expect(await page.evaluate(() => document.activeElement.id)).toBe('pk-add');
  await page.locator('.pk-win [data-d="1"]').click(); await page.locator('.pk-win [data-d="1"]').click(); await page.locator('.pk-win [data-d="-1"]').click();
  await expect(page.locator('input[name=winners]')).toHaveValue('2');
  // text fields are 16px on phones so iOS never zooms the page
  const fs = await add.evaluate((el) => parseFloat(getComputedStyle(el).fontSize));
  expect(fs).toBeGreaterThanOrEqual(16);
});

test('carousel never changes the page height, and an idle page stays put', async ({ page }) => {
  await page.goto('/#/');
  await page.waitForTimeout(1500);
  const hs = await page.evaluate(() => [...document.querySelectorAll('.slide')].map((s) => Math.round(s.getBoundingClientRect().height)));
  expect(new Set(hs).size).toBe(1);
  const h0 = await page.evaluate(() => document.body.scrollHeight);
  for (let i = 0; i < 3; i++) { await page.locator('#next').click(); await page.waitForTimeout(250); expect(await page.evaluate(() => document.body.scrollHeight)).toBe(h0); }
  // off screen: autoplay holds, so nothing moves while you read further down
  await page.evaluate(() => scrollTo(0, document.body.scrollHeight)); await page.waitForTimeout(400);
  expect(await page.evaluate(() => document.querySelector('.carousel').classList.contains('paused'))).toBe(true);
});

test('share links: /g/{id} gives X a card and sends people to the giveaway', async ({ page, request }) => {
  const r = await request.get('/g/0', { maxRedirects: 0 });
  const html = await r.text();
  expect(html).toContain('name="twitter:card" content="summary_large_image"');
  expect(html).toMatch(/property="og:image" content="https:\/\/luckwire\.vercel\.app\/api\/og[^"]*"/);
  const bad = await (await request.get('/g/%3Cscript%3E')).text();
  expect(bad).not.toContain('<script>alert');
  expect(bad).toContain('location.replace("/")');
  const img = await request.get('/api/og');
  expect(img.headers()['content-type']).toBe('image/png');
  const buf = await img.body();
  expect(buf.subarray(1, 4).toString()).toBe('PNG');
  expect(buf.readUInt32BE(16)).toBe(1200); expect(buf.readUInt32BE(20)).toBe(630);
  await page.goto('/g/0');
  await expect(page).toHaveURL(/\/#\/g\/0$/);
});
