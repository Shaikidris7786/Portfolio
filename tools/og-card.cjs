// Renders the link-preview card: assets/og-card.png (1200x630).
// 1. Serves the repo, loads the site and screenshots the 3D milkshake alone.
// 2. Loads tools/og-card.html, drops the milkshake in, screenshots the card.
// Usage: node tools/og-card.cjs   (needs Playwright + Chromium; Python PIL optional for optimising)
const http = require('http');
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const { chromium } = require('playwright');

const ROOT = path.join(__dirname, '..');
const OUT = path.join(ROOT, 'assets', 'og-card.png');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png' };

const server = http.createServer((req, res) => {
  const p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  const file = path.join(ROOT, p === '/' ? 'index.html' : p);
  if (!file.startsWith(ROOT)) return res.writeHead(403).end();
  fs.readFile(file, (err, body) => {
    if (err) return res.writeHead(404).end();
    res.writeHead(200, { 'content-type': TYPES[path.extname(file)] || 'application/octet-stream' }).end(body);
  });
});

(async () => {
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${server.address().port}/`;
  // Fonts come from Google Fonts: go through the proxy when there is one.
  const proxy = process.env.HTTPS_PROXY || process.env.https_proxy;
  const browser = await chromium.launch(proxy ? { proxy: { server: proxy, bypass: '127.0.0.1' } } : {});

  // 1. The milkshake, alone: hide everything around it, transparent background.
  const site = await browser.newPage({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 2 });
  await site.goto(base);
  await site.waitForFunction(() => window.__portfolio?.shake, null, { timeout: 30000 });
  await site.addStyleTag({ content: 'body { background: transparent !important; } body * { visibility: hidden !important; } #shake-slot, #shake-slot * { visibility: visible !important; }' });
  await site.waitForTimeout(600);
  const shake = await site.locator('#shake-slot').screenshot({ omitBackground: true });
  await site.close();

  // 2. The card.
  const card = await browser.newPage({ viewport: { width: 1200, height: 630 } });
  await card.goto(base + 'tools/og-card.html');
  await card.evaluate(async (src) => {
    document.getElementById('shake').style.backgroundImage = `url(${src})`;
    await document.fonts.ready;
  }, `data:image/png;base64,${shake.toString('base64')}`);
  await card.waitForTimeout(300);
  await card.screenshot({ path: OUT });
  await browser.close();
  server.close();

  // Shrink it: palette PNG if PIL is around (falls back to the raw screenshot).
  try {
    execFileSync('python3', ['-c', [
      'import sys; from PIL import Image',
      'im = Image.open(sys.argv[1]).convert("RGB")',
      'im.quantize(colors=256, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.FLOYDSTEINBERG).save(sys.argv[1], optimize=True)',
    ].join('\n'), OUT]);
  } catch (e) { console.warn('PIL optimise skipped:', e.message.split('\n')[0]); }
  console.log('wrote', path.relative(ROOT, OUT), fs.statSync(OUT).size, 'bytes');
})();
