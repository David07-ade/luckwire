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
  await page.locator('form button[type=submit], button:has-text("Pick")').first().click({ force: true });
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
