// node shoot.js  -> luckwire-launch-v2.png (1600x900, 2x for crispness on X)
const { chromium } = require('C:/Users/D/luckwire/node_modules/playwright');
(async () => {
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 1600, height: 900 }, deviceScaleFactor: 2 });
  await p.goto('file:///C:/Users/D/luckwire/brand/launch/poster.html'); await p.waitForLoadState('networkidle'); await p.waitForTimeout(600);
  await p.screenshot({ path: 'C:/Users/D/luckwire/brand/launch/luckwire-launch-v2.png' });
  await b.close(); console.log('ok');
})();
