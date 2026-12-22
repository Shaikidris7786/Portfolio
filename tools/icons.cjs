// Renders the favicon PNGs from assets/icons/favicon.svg with Chromium.
// Usage: node tools/icons.cjs
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');

const DIR = path.join(__dirname, '..', 'assets', 'icons');
const svg = fs.readFileSync(path.join(DIR, 'favicon.svg'), 'utf8');
const OUT = [
  ['favicon-32.png', 32, false],
  ['apple-touch-icon.png', 180, true], // opaque: iOS shows transparency as black anyway
  ['icon-512.png', 512, false],
];

(async () => {
  const browser = await chromium.launch();
  for (const [name, size, opaque] of OUT) {
    const page = await browser.newPage({ viewport: { width: size, height: size } });
    // apple-touch-icon: full-bleed paper square (iOS rounds the corners itself).
    const bg = opaque ? '#fdfbf7' : 'transparent';
    await page.setContent(`<html><body style="margin:0;background:${bg}">
      <img src="data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}" width="${size}" height="${size}" style="display:block">
      </body></html>`);
    await page.waitForFunction(() => document.querySelector('img').complete);
    await page.screenshot({ path: path.join(DIR, name), omitBackground: !opaque });
    await page.close();
    console.log('wrote', name);
  }
  await browser.close();
})();
