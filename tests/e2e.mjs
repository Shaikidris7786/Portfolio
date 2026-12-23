// Smoke tests in a real browser. Serves the repo on a free port, drives the
// page with Playwright (preinstalled).
// Usage: node tests/e2e.mjs [screenshotDir]
// ONLY=words runs just the checks whose name matches.
// SHARD=1/3 runs every third check, so parts can run side by side.
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { join, extname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const ROOT = resolve(fileURLToPath(import.meta.url), '../..');
const SHOTS = process.argv[2] || null;
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.mp3': 'audio/mpeg', '.jpg': 'image/jpeg' };
const SECTIONS = ['top', 'now', 'work', 'numbers', 'toolkit', 'built', 'play', 'how', 'contact'];
const { devices } = require('playwright');

const server = http.createServer(async (req, res) => {
  const path = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  const file = join(ROOT, path === '/' ? 'index.html' : path);
  if (!file.startsWith(ROOT)) { res.writeHead(403).end(); return; }
  try {
    const body = await readFile(file);
    res.writeHead(200, { 'content-type': TYPES[extname(file)] || 'application/octet-stream' }).end(body);
  } catch { res.writeHead(404).end(); }
});
await new Promise((r) => server.listen(0, r));
const URL_ = `http://127.0.0.1:${server.address().port}/`;

const browser = await chromium.launch();
let failures = 0;

// The milkshake follows the time in India, so tests pick theirs: 3:30 pm
// there unless a check sets `now`. The clock keeps running from that moment.
const AFTERNOON = '2026-12-22T10:00:00Z', MORNING = '2026-12-22T03:00:00Z', MIDNIGHT = '2026-12-22T19:00:00Z';
const setClock = (iso) => {
  const Real = Date, off = Real.parse(iso) - Real.now();
  globalThis.Date = class extends Real { constructor(...a) { if (a.length) super(...a); else super(Real.now() + off); } static now() { return Real.now() + off; } };
};
async function open({ now = AFTERNOON, ...opts } = {}, init) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, ...opts });
  ctx.setDefaultTimeout(8000);
  const page = await ctx.newPage();
  await page.route(/fonts\.(googleapis|gstatic)\.com/, (r) => r.abort());
  // Never touch the real site from a test: a check that needs an answer gives one.
  await page.route('https://shaik-idris.netlify.app/**', (r) => r.abort());
  await page.addInitScript(setClock, now);
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  if (init) await page.addInitScript(init);
  await page.goto(URL_);
  // Wait until the page script has started, however busy the machine is.
  await page.waitForFunction(() => window.__portfolio, null, { timeout: 20000 }).catch(() => {});
  await page.waitForTimeout(400);
  return { ctx, page, errors };
}

async function scrollTo(page, id) {
  await page.evaluate((id) => document.getElementById(id).scrollIntoView({ behavior: 'instant', block: 'start' }), id);
  await page.waitForTimeout(400);
}

const [SHARD, SHARDS] = (process.env.SHARD || '1/1').split('/').map(Number);
let seen = 0, ran = 0;

async function check(name, fn) {
  if (process.env.ONLY && !new RegExp(process.env.ONLY).test(name)) return;
  if (seen++ % SHARDS !== SHARD - 1) return;
  ran++;
  try { await fn(); console.log(`ok - ${name}`); }
  catch (e) { failures++; console.log(`not ok - ${name}\n  ${e.message.split('\n').join('\n  ')}`); }
}

const PHONE = devices['iPhone 13'];
const NARROW = { viewport: { width: 360, height: 740 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true };

for (const [label, opts] of [['desktop', {}], ['iPhone 13', PHONE], ['360px phone', NARROW], ['iPhone SE (320×568)', devices['iPhone SE']]]) {
  await check(`${label}: first screen has name, pronunciation, current role and buttons`, async () => {
    const { ctx, page, errors } = await open(opts);
    const text = await page.locator('#top').innerText();
    for (const want of [/Shaik/, /as in milk\s*shake/i, /Forward Deployed Engineer/, /Whatfix/, /Bring me your messiest customer problem\./]) assert.match(text, want);
    const vh = await page.evaluate(() => innerHeight);
    for (const sel of ['#top a[download="Shaik_Idris_Resume.pdf"]', '#top a[href="https://www.linkedin.com/in/shaikidris03"]', '#top a[href="mailto:skidris7786@gmail.com"]']) {
      const b = await page.locator(sel).boundingBox();
      assert.ok(b && b.y >= 0 && b.y + b.height <= vh, `${sel} not on the first screen: ${JSON.stringify(b)} of ${vh}`);
    }
    assert.deepEqual(errors, []);
    await ctx.close();
  });
}

await check('sections in order', async () => {
  const { ctx, page } = await open();
  assert.deepEqual(await page.evaluate(() => [...document.querySelectorAll('main > section')].map((s) => s.id)), SECTIONS);
  await ctx.close();
});

await check('work: two companies; opening Gainsight shows how the role grew', async () => {
  for (const opts of [{}, PHONE]) {
    const { ctx, page } = await open(opts);
    const jobs = page.locator('details.job');
    assert.equal(await jobs.count(), 2);
    assert.ok(await jobs.nth(0).evaluate((d) => d.open), 'the current role is open');
    assert.match(await jobs.nth(0).innerText(), /Whatfix/);
    const g = jobs.nth(1), row = g.locator('summary');
    assert.equal(await g.evaluate((d) => d.open), false);
    assert.match(await row.innerText(), /Aug 2022[\s\S]*Sep 2026[\s\S]*Gainsight[\s\S]*4 years/);
    assert.match(await row.innerText(), /see how/i); // says there is more inside
    assert.equal(await g.locator('.grew > li').first().isVisible(), false);
    await row.click();
    const steps = await g.locator('.grew > li').allInnerTexts();
    assert.equal(steps.length, 3);
    assert.match(steps[0], /Senior/); assert.match(steps[1], /2024[\s\S]*2025/); assert.match(steps[2], /Associate[\s\S]*intern/i);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await ctx.close();
  }
});
await check('work: what he solved for customers, in view without opening anything', async () => {
  for (const opts of [{}, PHONE, devices['iPhone SE']]) {
    const { ctx, page } = await open(opts);
    const items = page.locator('#work .solved li');
    const text = (await items.allInnerTexts()).join(' ');
    assert.equal(await items.count(), 4);
    for (const want of [/use case/i, /using it|daily work/i, /data/i, /renew/i]) assert.match(text, want);
    assert.ok(await items.first().isVisible());
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await page.locator('details.job').nth(1).locator('summary').click();
    assert.match(await page.locator('.grew > li').first().innerText(), /set up for success[\s\S]*use cases/i);
    await ctx.close();
  }
});
await check('at a glance: the facts a recruiter looks for, straight after the hero', async () => {
  for (const opts of [{}, PHONE, devices['iPhone SE']]) {
    const { ctx, page } = await open(opts);
    const g = page.locator('#now .glance');
    const text = (await g.innerText()).replace(/\s+/g, ' ');
    for (const want of [/4 years/, /Raised in Saudi Arabia for 14 years/, /\bUS\b/, /\bUK\b/, /English \(IELTS band 8\), Hindi, Urdu, Telugu/, /Arabic script/, /MBA/, /Bangalore \/ Hyderabad/]) assert.match(text, want);
    const r = await g.boundingBox();
    assert.ok(r.x >= 0 && r.x + r.width <= page.viewportSize().width, 'fits the screen');
    // Small enough to take in without scrolling.
    assert.ok(r.height <= page.viewportSize().height * 0.75, `glance is ${r.height}px`);
    await ctx.close();
  }
});

await check('content from the resume is present', async () => {
  const { ctx, page } = await open();
  const text = await page.evaluate(() => document.body.textContent);
  for (const want of [/15\+/, /\$3\.5M/, /95%/, /6 of 8/, /200K/, /1\.42M/, /20M\+/, /336K/, /1\.8M/, /100\+/, /Administrator.*Level 3/, /Customer Success Leader Certified Professional/, /MBA/, /B\.Tech/, /CSSC Star/, /mentor/i]) {
    assert.match(text, want);
  }
  await ctx.close();
});

for (const w of [360, 390, 768, 1280]) {
  await check(`no horizontal overflow at ${w}px`, async () => {
    const { ctx, page, errors } = await open({ viewport: { width: w, height: 800 } });
    const sw = await page.evaluate(() => document.documentElement.scrollWidth);
    assert.ok(sw <= w, `scrollWidth ${sw} > ${w}`);
    assert.deepEqual(errors, []);
    await ctx.close();
  });
}

await check('fonts blocked: text still visible', async () => {
  const { ctx, page } = await open(); // the harness blocks Google Fonts
  const st = await page.locator('#top h1').evaluate((el) => [el.getBoundingClientRect().width, getComputedStyle(el).visibility]);
  assert.ok(st[0] > 0, 'h1 has no width');
  assert.equal(st[1], 'visible');
  await ctx.close();
});

await check('light theme with no blue cast', async () => {
  const { ctx, page } = await open();
  const [r, g, b] = (await page.evaluate(() => getComputedStyle(document.body).backgroundColor)).match(/\d+/g).map(Number);
  assert.ok(r >= 245, `background red ${r}`);
  assert.ok(b <= r && b <= g + 4, `bluish background rgb(${r},${g},${b})`);
  await ctx.close();
});

await check('resume downloads from the first screen', async () => {
  const { ctx, page, errors } = await open({ acceptDownloads: true });
  const [dl] = await Promise.all([page.waitForEvent('download'), page.locator('#top a[download]').click()]);
  assert.equal(dl.suggestedFilename(), 'Shaik_Idris_Resume.pdf');
  assert.equal((await readFile(await dl.path())).subarray(0, 5).toString(), '%PDF-');
  assert.deepEqual(errors, []);
  await ctx.close();
});

await check('contact form: opens a Netlify form in a dialog and sends it', async () => {
  const { ctx, page, errors } = await open();
  const posts = [];
  await page.route('**/*', (r) => {
    const req = r.request();
    if (req.method() === 'POST') { posts.push({ url: req.url(), body: req.postData() || '' }); return r.fulfill({ status: 200, body: 'ok' }); }
    return r.fallback();
  });
  await scrollTo(page, 'contact');
  const dialog = page.locator('#contact dialog');
  assert.equal(await dialog.isVisible(), false, 'dialog starts closed');
  await page.locator('#contact button', { hasText: 'Send me a message' }).click();
  assert.ok(await dialog.isVisible(), 'dialog opens');
  const form = dialog.locator('form');
  assert.equal(await form.getAttribute('data-netlify'), 'true');
  assert.equal(await form.getAttribute('name'), 'contact');
  assert.equal(await form.getAttribute('netlify-honeypot'), 'bot-field');
  assert.equal(await form.locator('input[type="hidden"][name="form-name"]').getAttribute('value'), 'contact');
  assert.equal(await form.locator('[name="bot-field"]').count(), 1, 'honeypot');
  for (const n of ['name', 'email', 'message']) assert.ok(await form.locator(`[name="${n}"]`).evaluate((el) => el.required), `${n} required`);
  // Empty submit is blocked by native validation.
  await form.locator('button[type="submit"]').click();
  assert.equal(posts.length, 0, 'empty form must not post');
  await form.locator('[name="name"]').fill('Test Person');
  await form.locator('[name="email"]').fill('test@example.com');
  await form.locator('[name="message"]').fill('Hello there, shall we shake things up?');
  await form.locator('button[type="submit"]').click();
  await page.waitForFunction(() => /on its way/.test(document.querySelector('#contact-dialog .contact-status')?.textContent || ''), null, { timeout: 3000 });
  assert.equal(posts.length, 1, `posts: ${posts.length}`);
  assert.match(posts[0].body, /(^|&)form-name=contact(&|$)/);
  assert.match(posts[0].body, /email=test%40example\.com/);
  // Escape closes it and focus returns to the button.
  await page.keyboard.press('Escape');
  assert.equal(await dialog.isVisible(), false, 'Escape closes the dialog');
  assert.ok(await page.evaluate(() => document.activeElement?.classList.contains('contact-open')), 'focus back on the button');
  assert.deepEqual(errors, []);
  await ctx.close();
});

await check('head: link preview card, favicons and manifest', async () => {
  const { ctx, page, errors } = await open();
  const { existsSync } = await import('node:fs');
  const local = (u) => join(ROOT, decodeURIComponent(new URL(u, 'https://shaik-idris.netlify.app/').pathname.replace(/^\//, '')));
  const head = await page.evaluate(() => {
    const m = (sel) => document.head.querySelector(sel)?.getAttribute('content') ?? null;
    return {
      ogImage: m('meta[property="og:image"]'),
      ogUrl: m('meta[property="og:url"]'),
      ogTitle: m('meta[property="og:title"]'),
      twTitle: m('meta[name="twitter:title"]'),
      theme: m('meta[name="theme-color"]'),
      twCard: m('meta[name="twitter:card"]'),
      twImage: m('meta[name="twitter:image"]'),
      canonical: document.head.querySelector('link[rel="canonical"]')?.href,
      icons: [...document.head.querySelectorAll('link[rel~="icon"], link[rel="apple-touch-icon"]')].map((l) => l.getAttribute('href')),
      manifest: document.head.querySelector('link[rel="manifest"]')?.getAttribute('href'),
      ld: JSON.parse(document.head.querySelector('script[type="application/ld+json"]').textContent),
    };
  });
  assert.match(head.ogImage, /^https:\/\/shaik-idris\.netlify\.app\/assets\//, `og:image ${head.ogImage}`);
  assert.ok(existsSync(local(head.ogImage)), `og:image file missing: ${head.ogImage}`);
  assert.equal(head.twImage, head.ogImage);
  assert.equal(head.twCard, 'summary_large_image');
  assert.equal(head.ogUrl, 'https://shaik-idris.netlify.app/');
  assert.equal(head.canonical, 'https://shaik-idris.netlify.app/');
  assert.match(head.ogTitle, /Shaik Idris/);
  assert.match(head.ogTitle, /Forward Deployed Engineer/);
  assert.match(head.twTitle, /Forward Deployed Engineer/);
  assert.equal(head.theme, '#fdfbf7');
  assert.equal(head.ld.jobTitle, 'Forward Deployed Engineer');
  assert.equal(head.ld.worksFor?.name, 'Whatfix');
  const png = await readFile(local(head.ogImage));
  assert.deepEqual([png.readUInt32BE(16), png.readUInt32BE(20)], [1200, 630], 'og card size');
  assert.ok(head.icons.length >= 3, `icons ${head.icons}`);
  for (const href of [...head.icons, head.manifest]) {
    assert.ok(!href.startsWith('/') && !/^[a-z]+:/i.test(href), `icon/manifest path must be relative: ${href}`);
    assert.ok(existsSync(join(ROOT, href)), `missing ${href}`);
  }
  const manifest = JSON.parse(await readFile(join(ROOT, head.manifest), 'utf8'));
  assert.equal(manifest.short_name, 'Shaik Idris');
  assert.equal(manifest.theme_color, '#fdfbf7');
  assert.equal(manifest.background_color, '#fdfbf7');
  for (const icon of manifest.icons) assert.ok(existsSync(join(ROOT, icon.src)), `manifest icon missing: ${icon.src}`);
  assert.equal(head.ld['@type'], 'Person');
  assert.ok(!/"(email|telephone)"|gmail|mailto|\+91/i.test(JSON.stringify(head.ld)), 'no email or phone in structured data');
  assert.deepEqual(errors, []);
  await ctx.close();
});

await check('analytics: off by default, no requests to GoatCounter', async () => {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const page = await ctx.newPage();
  await page.route(/fonts\.(googleapis|gstatic)\.com/, (r) => r.abort());
  const hits = [];
  await page.route(/gc\.zgo\.at|goatcounter\.com/, (r) => { hits.push(r.request().url()); return r.abort(); });
  // Even with the test override on, an empty meta must do nothing.
  await page.goto(URL_ + '?analytics-test');
  await page.waitForFunction(() => window.__portfolio, null, { timeout: 20000 }).catch(() => {});
  assert.equal(await page.locator('meta[name="goatcounter"]').getAttribute('content'), '');
  await page.locator('#top a[href*="linkedin"]').evaluate((a) => a.addEventListener('click', (e) => e.preventDefault()));
  await page.locator('#top a[href*="linkedin"]').click();
  await scrollTo(page, 'work');
  assert.deepEqual(hits, []);
  assert.equal(await page.evaluate(() => document.querySelectorAll('script[src*="goatcounter"], script[src*="zgo.at"]').length), 0);
  await ctx.close();
});

await check('analytics: on with a site code, counts downloads, clicks, sections and the contact form', async () => {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const page = await ctx.newPage();
  await page.route(/fonts\.(googleapis|gstatic)\.com/, (r) => r.abort());
  await page.route(/shaik-idris\.netlify\.app/, (r) => r.fulfill({ status: 200, body: 'ok' }));
  let countJs = null;
  await page.route('https://gc.zgo.at/count.js', (r) => {
    countJs = r.request();
    return r.fulfill({ contentType: 'text/javascript', body: 'window.goatcounter = { count: (o) => (window.__gc = window.__gc || []).push(o) };' });
  });
  await page.route(/\/$|\/\?/, async (r) => {
    if (r.request().resourceType() !== 'document') return r.fallback();
    const html = (await readFile(join(ROOT, 'index.html'), 'utf8')).replace('<meta name="goatcounter" content="">', '<meta name="goatcounter" content="test">');
    return r.fulfill({ contentType: 'text/html', body: html });
  });
  await page.addInitScript(() => { window.__analyticsTest = true; });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(URL_);
  await page.waitForFunction(() => window.__portfolio, null, { timeout: 20000 }).catch(() => {});
  await page.waitForFunction(() => window.goatcounter, null, { timeout: 5000 });
  assert.ok(countJs, 'count.js requested');
  assert.equal(await page.locator('script[src="https://gc.zgo.at/count.js"]').getAttribute('data-goatcounter'), 'https://test.goatcounter.com/count');
  // Click the top-bar Resume without actually downloading.
  await page.evaluate(() => document.addEventListener('click', (e) => { if (e.target.closest('a')) e.preventDefault(); }));
  await page.locator('.topbar a[download]').click();
  await page.locator('#top a[href*="linkedin"]').click();
  await scrollTo(page, 'work');
  await scrollTo(page, 'contact');
  await page.locator('#contact .links a[href^="mailto:"]').click();
  await page.locator('#contact button', { hasText: 'Send me a message' }).click();
  const form = page.locator('#contact-dialog form');
  await form.locator('[name="name"]').fill('Test Person');
  await form.locator('[name="email"]').fill('test@example.com');
  await form.locator('[name="message"]').fill('Counting this one.');
  await form.locator('button[type="submit"]').click();
  await page.waitForFunction(() => (window.__gc || []).some((e) => e.path === 'contact-form/sent'), null, { timeout: 3000 });
  const events = await page.evaluate(() => window.__gc);
  const paths = events.map((e) => e.path);
  assert.ok(events.every((e) => e.event === true && e.title), 'every count is an event with a title');
  for (const p of ['resume-download/top-bar', 'linkedin/top', 'email/contact', 'section/top', 'section/work', 'section/contact', 'contact-form/open', 'contact-form/sent']) {
    assert.ok(paths.includes(p), `missing ${p} in ${paths.join(', ')}`);
  }
  assert.equal(paths.filter((p) => p === 'section/work').length, 1, 'each section counted once');
  assert.deepEqual(errors, []);
  await ctx.close();
});

await check('contact: "shake" is solid ink-on-paper, so it stays visible while it wiggles', async () => {
  const { ctx, page, errors } = await open();
  await scrollTo(page, 'contact');
  const st = await page.locator('#contact .shake').evaluate((el) => {
    const c = getComputedStyle(el);
    return [c.webkitBackgroundClip || c.backgroundClip, c.color];
  });
  assert.notEqual(st[0], 'text', 'no text-clipped fill (it vanished in Chrome while animating)');
  assert.ok(!/rgba\(\d+, \d+, \d+, 0\)/.test(st[1]) && st[1] !== 'transparent', `colour ${st[1]}`);
  assert.deepEqual(errors, []);
  await ctx.close();
});

await check('no JavaScript: every section readable, roles still open', async () => {
  const { ctx, page } = await open({ javaScriptEnabled: false });
  const st = await page.evaluate(() => [...document.querySelectorAll('main > section')].map((s) => [s.id, s.textContent.trim().length, getComputedStyle(s).opacity]));
  for (const [id, len, op] of st) { assert.ok(len > 0, `${id} empty`); assert.equal(op, '1', `${id} opacity ${op}`); }
  const job = page.locator('details.job').nth(1);
  await job.locator('summary').click();
  assert.ok(await job.evaluate((d) => d.open), 'details toggles without JS');
  await ctx.close();
});

await check('reduced motion: doodles drawn, cards do not tilt', async () => {
  const { ctx, page, errors } = await open({ reducedMotion: 'reduce' });
  await scrollTo(page, 'built');
  await page.waitForTimeout(300);
  const offs = await page.evaluate(() => [...document.querySelectorAll('.doodle path')].map((p) => getComputedStyle(p).strokeDashoffset));
  assert.ok(offs.length > 0, 'no doodles found');
  for (const o of offs) assert.ok(o === '0' || o === '0px' || o === 'none', `stroke-dashoffset ${o}`);
  const card = page.locator('.card-built').first();
  const b = await card.boundingBox();
  await page.mouse.move(b.x + b.width - 4, b.y + 10);
  await page.waitForTimeout(200);
  assert.equal(await card.evaluate((el) => getComputedStyle(el).transform), 'none');
  assert.deepEqual(errors, []);
  await ctx.close();
});

await check('cards tilt toward the cursor, and settle back', async () => {
  const { ctx, page, errors } = await open();
  await scrollTo(page, 'built');
  const card = page.locator('.card-built').first();
  const b = await card.boundingBox();
  await page.mouse.move(b.x + b.width - 4, b.y + b.height / 2);
  await page.waitForTimeout(250);
  assert.notEqual(await card.evaluate((el) => getComputedStyle(el).transform), 'none', 'no tilt');
  await page.mouse.move(5, 5);
  await page.waitForTimeout(600);
  assert.equal(await card.evaluate((el) => getComputedStyle(el).transform), 'none', 'did not settle');
  assert.deepEqual(errors, []);
  await ctx.close();
});

await check('hero note points at the milkshake', async () => {
  const { ctx, page } = await open();
  const note = page.locator('#top .note');
  assert.match(await note.innerText(), /as in milkshake/);
  assert.ok(await note.isVisible());
  await ctx.close();
});

await check('chapter index follows the reader', async () => {
  const { ctx, page, errors } = await open();
  await scrollTo(page, 'built');
  assert.equal(await page.locator('.chapters a[aria-current="true"]').getAttribute('href'), '#built');
  const p = await page.locator('.progress').evaluate((el) => parseFloat(getComputedStyle(el).getPropertyValue('--p')));
  assert.ok(p > 0.3, `progress ${p}`);
  assert.deepEqual(errors, []);
  await ctx.close();
});

await check('phone header names the chapter', async () => {
  const { ctx, page } = await open(PHONE);
  await scrollTo(page, 'work');
  assert.equal((await page.locator('.now-chapter').innerText()).trim(), 'Work');
  await ctx.close();
});

await check('click a chapter to jump', async () => {
  const { ctx, page } = await open();
  await page.locator('.chapters a[href="#toolkit"]').click();
  await page.waitForTimeout(1500);
  const top = await page.locator('#toolkit').evaluate((el) => el.getBoundingClientRect().top);
  assert.ok(top >= 0 && top <= 120, `toolkit top ${top}`);
  await ctx.close();
});

await check('back to top: appears after the first screen, works by click and keyboard', async () => {
  const { ctx, page, errors } = await open();
  const btn = page.locator('#back-to-top');
  assert.equal(await btn.isVisible(), false, 'visible at the top');
  await scrollTo(page, 'how');
  await page.waitForTimeout(300);
  assert.ok(await btn.isVisible(), 'hidden after scrolling');
  await btn.click();
  await page.waitForFunction(() => scrollY === 0, null, { timeout: 1500 });
  await scrollTo(page, 'how');
  await page.waitForTimeout(300);
  await btn.focus();
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => scrollY === 0, null, { timeout: 1500 });
  assert.deepEqual(errors, []);
  await ctx.close();
});

await check('phones: projects scroll sideways, page does not', async () => {
  const { ctx, page } = await open(PHONE);
  const st = await page.locator('.built-row').evaluate((el) => [el.scrollWidth, el.clientWidth, getComputedStyle(el).scrollSnapType]);
  assert.ok(st[0] > st[1], `row does not scroll: ${st}`);
  assert.match(st[2], /x/);
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await ctx.close();
});

await check('page stays short with details closed', async () => {
  const { ctx, page } = await open();
  const [h, vh] = await page.evaluate(() => [document.documentElement.scrollHeight, innerHeight]);
  assert.ok(h <= 5.5 * vh, `page is ${(h / vh).toFixed(2)} screens`);
  await ctx.close();
});

async function waitShake(page) {
  await page.waitForFunction(() => window.__portfolio?.shake || window.__portfolio?.shakeFallback, null, { timeout: 20000 });
}

for (const [label, opts] of [['desktop', {}], ['iPhone 13', PHONE]]) {
  await check(`${label}: the 3D milkshake renders in the hero`, async () => {
    const { ctx, page, errors } = await open(opts);
    await waitShake(page);
    const c = await page.locator('#shake-slot canvas').boundingBox();
    const hero = await page.locator('#top').boundingBox();
    assert.ok(c && c.width > 50 && c.height > 50, `canvas ${JSON.stringify(c)}`);
    assert.ok(c.y >= hero.y - 1 && c.y + c.height <= hero.y + hero.height + 1, 'canvas outside the hero');
    assert.equal(await page.locator('svg.shake-doodle').isVisible(), false, 'doodle still showing');
    const vh = await page.evaluate(() => innerHeight);
    const btn = await page.locator('#top a[download]').boundingBox();
    assert.ok(btn.y + btn.height <= vh, 'resume button pushed off the first screen');
    assert.deepEqual(errors, []);
    await ctx.close();
  });
}

await check('tap the milkshake to shake it', async () => {
  const { ctx, page, errors } = await open();
  await waitShake(page);
  await page.locator('#shake-slot canvas').click();
  await page.waitForTimeout(80);
  assert.ok(await page.evaluate(() => window.__portfolio.shake.level()) > 0, 'not shaking');
  await page.waitForFunction(() => window.__portfolio.shake.level() === 0, null, { timeout: 1500 });
  assert.deepEqual(errors, []);
  await ctx.close();
});

await check('keyboard: Enter on the milkshake shakes it', async () => {
  const { ctx, page, errors } = await open();
  await waitShake(page);
  const slot = page.locator('#shake-slot');
  assert.equal(await slot.getAttribute('role'), 'button');
  assert.equal(await slot.getAttribute('tabindex'), '0');
  assert.match(await slot.getAttribute('aria-label'), /shake/i);
  await slot.focus();
  await page.keyboard.press('Enter');
  await page.waitForTimeout(80);
  assert.ok(await page.evaluate(() => window.__portfolio.shake.level()) > 0, 'Enter did not shake');
  assert.deepEqual(errors, []);
  await ctx.close();
});

for (const [label, setup] of [
  ['no WebGL', (page) => page.addInitScript(() => {
    const orig = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (type, ...rest) { return /webgl/.test(type) ? null : orig.call(this, type, ...rest); };
  })],
  ['three.js blocked', (page) => page.route('**/vendor/three.min.js', (r) => r.abort())],
]) {
  await check(`${label}: the drawn milkshake stands in`, async () => {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const page = await ctx.newPage();
    await page.route(/fonts\.(googleapis|gstatic)\.com/, (r) => r.abort());
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await setup(page);
    await page.goto(URL_);
    await waitShake(page);
    assert.equal(await page.locator('#shake-slot canvas').count(), 0, 'canvas present');
    assert.ok(await page.locator('svg.shake-doodle').isVisible(), 'doodle hidden');
    assert.equal(await page.evaluate(() => window.__portfolio.shakeFallback), true);
    assert.deepEqual(errors, []);
    await ctx.close();
  });
}

await check('reduced motion: the milkshake holds still', async () => {
  const { ctx, page, errors } = await open({ reducedMotion: 'reduce' });
  await waitShake(page);
  await page.mouse.move(5, 790);
  await page.waitForTimeout(500);
  const a = await page.locator('#shake-slot').screenshot();
  await page.waitForTimeout(800);
  const b = await page.locator('#shake-slot').screenshot();
  assert.ok(a.equals(b), 'milkshake moved on its own');
  assert.deepEqual(errors, []);
  await ctx.close();
});

await check('no JavaScript on a phone: chapter links still reachable', async () => {
  const { ctx, page } = await open({ ...NARROW, javaScriptEnabled: false });
  assert.ok(await page.locator('#chapters a[href="#work"]').isVisible(), 'chapter links hidden');
  assert.equal(await page.locator('.now-chapter').isVisible(), false, 'dead menu button showing');
  assert.equal(await page.locator('.theme-btn').isVisible(), false, 'dead theme button showing');
  await ctx.close();
});

await check('reduced motion: a shake is one small wobble, no sprinkles', async () => {
  const { ctx, page, errors } = await open({ reducedMotion: 'reduce' });
  await waitShake(page);
  await page.evaluate(() => window.__portfolio.shake.shake());
  await page.waitForTimeout(50);
  assert.ok(await page.evaluate(() => window.__portfolio.shake.level()) > 0, 'no wobble at all');
  assert.equal(await page.evaluate(() => window.__portfolio.shake.sprinkles()), 0, 'sprinkles flew');
  await page.waitForFunction(() => window.__portfolio.shake.level() === 0, null, { timeout: 600 });
  assert.deepEqual(errors, []);
  await ctx.close();
});

await check('graphics context lost: the drawn milkshake comes back', async () => {
  const { ctx, page, errors } = await open();
  await waitShake(page);
  await page.evaluate(() => {
    const c = document.querySelector('#shake-slot canvas');
    (c.getContext('webgl2') || c.getContext('webgl')).getExtension('WEBGL_lose_context').loseContext();
  });
  await page.waitForTimeout(300);
  assert.equal(await page.locator('#shake-slot canvas').count(), 0, 'blank canvas left behind');
  assert.ok(await page.locator('svg.shake-doodle').isVisible(), 'doodle not back');
  await page.locator('#shake-slot').focus();
  await page.keyboard.press('Enter');
  assert.deepEqual(errors, []);
  await ctx.close();
});

await check('Whatfix: role and workflow automation only, nothing about the product', async () => {
  const { ctx, page } = await open();
  assert.match(await page.locator('#now').innerText(), /Forward Deployed Engineer[\s\S]*upcoming product[\s\S]*repeat every day[\s\S]*automate/);
  const job = page.locator('.job').first();
  assert.match(await job.innerText(), /Whatfix[\s\S]*upcoming product[\s\S]*repeat every day[\s\S]*automate/i);
  // On Whatfix lines, "agent" would hint at what the product is.
  for (const sel of ['#top', '#now', '#work .lede', '.job >> nth=0']) assert.doesNotMatch(await page.locator(sel).innerText(), /\bagent/i, sel);
  for (const sel of ['meta[name="description"]', 'meta[property="og:description"]', 'meta[name="twitter:description"]']) assert.doesNotMatch(await page.locator(sel).getAttribute('content'), /\bagent/i, sel);
  await ctx.close();
});

await check('projects: led by People Unification, framed as work inside the $3.5M book', async () => {
  const { ctx, page } = await open();
  const text = (await page.locator('#built').innerText()).replace(/\s+/g, ' ');
  assert.match(text, /\$3\.5M/);
  assert.doesNotMatch(text, /by hand|small tools/i);
  const titles = await page.locator('.card-built h3').allInnerTexts();
  assert.match(titles[0], /People Unification/);
  assert.match(await page.locator('.card-built').first().innerText(), /336,000 duplicates[\s\S]*1\.8 million contacts/);
  for (const want of [/Red account/i, /orchestration/i, /use cases/i, /Bulk API/, /Contact data/, /training data/, /briefing/]) {
    assert.ok(titles.some((t) => want.test(t)), `no project card for ${want}`);
  }
  const orch = await page.locator('.card-built', { hasText: 'orchestration' }).innerText();
  assert.match(orch, /Salesforce[\s\S]*rule[\s\S]*CTA[\s\S]*timeline[\s\S]*back to Salesforce/i);
  assert.doesNotMatch(await page.content(), /I turn customer workflows into AI agents/);
  await ctx.close();
});

const bgOf = (page) => page.evaluate(() => getComputedStyle(document.body).backgroundColor.match(/\d+/g).map(Number));
const modeOf = (page) => page.evaluate(() => document.documentElement.dataset.mode);

await check('theme: starts on auto and follows the device, live', async () => {
  const { ctx, page, errors } = await open({ colorScheme: 'dark' });
  await waitShake(page);
  assert.equal(await modeOf(page), 'auto');
  const [r, g, b] = await bgOf(page);
  assert.ok(r < 50 && r >= b, `dark background ${[r, g, b]}`);
  assert.equal(await page.evaluate(() => window.__portfolio.shake.flavour()), 'chocolate');
  assert.notEqual(await page.locator('meta[name="theme-color"]').getAttribute('content'), '#fdfbf7');
  await page.emulateMedia({ colorScheme: 'light' });
  await page.waitForFunction(() => !document.documentElement.dataset.theme);
  assert.ok((await bgOf(page))[0] > 240, 'did not follow the device to light');
  assert.equal(await page.evaluate(() => window.__portfolio.shake.flavour()), 'strawberry');
  assert.equal(await page.locator('meta[name="theme-color"]').getAttribute('content'), '#fdfbf7');
  assert.deepEqual(errors, []);
  await ctx.close();
});

for (const [device, order] of [['light', ['dark', 'light', 'auto']], ['dark', ['light', 'dark', 'auto']]]) {
  await check(`theme: on a ${device} device the button goes ${order.join(' → ')}, and is remembered`, async () => {
    const { ctx, page, errors } = await open({ colorScheme: device });
    const btn = page.locator('.theme-btn');
    await btn.focus();
    for (const mode of order) {
      await page.keyboard.press('Enter');
      const dark = (mode === 'auto' ? device : mode) === 'dark';
      const look = async (when) => {
        assert.equal(await modeOf(page), mode, `${mode} ${when}`);
        assert.equal((await bgOf(page))[0] < 50, dark, `${mode} ${when}: wrong colours`);
        assert.match(await btn.getAttribute('aria-label'), new RegExp(mode, 'i'));
      };
      await look('after click');
      assert.match(await page.locator('.theme-tip').innerText(), new RegExp(mode, 'i'));
      await page.reload();
      await page.waitForFunction(() => window.__portfolio?.ready);
      await look('after reload');
      await btn.focus();
    }
    assert.deepEqual(errors, []);
    await ctx.close();
  });
}

await check('theme: a chosen mode ignores the device', async () => {
  const { ctx, page } = await open({ colorScheme: 'light' });
  await page.locator('.theme-btn').click(); // dark
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.emulateMedia({ colorScheme: 'light' });
  await page.waitForTimeout(100);
  assert.ok((await bgOf(page))[0] < 50, 'device overrode the choice');
  await ctx.close();
});

await check('dark mode: text is readable everywhere', async () => {
  const { ctx, page } = await open({ reducedMotion: 'reduce' });
  await page.locator('.theme-btn').click();
  await page.evaluate(() => document.querySelectorAll('details.job').forEach((d) => { d.open = true; }));
  await page.locator('.contact-open').click();
  await page.waitForTimeout(400);
  const bad = await page.evaluate(() => {
    const cv = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
    const rgba = (c) => { cv.clearRect(0, 0, 1, 1); cv.fillStyle = c; cv.fillRect(0, 0, 1, 1); return [...cv.getImageData(0, 0, 1, 1).data]; };
    const lum = (c) => { const [r, g, b] = c.slice(0, 3).map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
    const out = [];
    for (const el of document.querySelectorAll('body *')) {
      if (el.closest('svg, script, .skip, .visually-hidden')) continue;
      if (![...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim())) continue;
      if (!el.getClientRects().length) continue;
      let bg = null;
      for (let e = el; e && !bg; e = e.parentElement) { const c = rgba(getComputedStyle(e).backgroundColor); if (c[3] > 200) bg = c; }
      const a = lum(rgba(getComputedStyle(el).color)), b = lum(bg || [255, 255, 255, 255]);
      const ratio = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
      if (ratio < 4.5) out.push(`${el.tagName}.${el.className} "${el.textContent.trim().slice(0, 24)}" ${ratio.toFixed(2)}`);
    }
    return out;
  });
  assert.deepEqual(bad, []);
  await ctx.close();
});

await check('dark mode: still works when storage is blocked', async () => {
  const { ctx, page, errors } = await open();
  await page.addInitScript(() => Object.defineProperty(window, 'localStorage', { get() { throw new Error('blocked'); } }));
  await page.reload();
  await page.waitForFunction(() => window.__portfolio?.ready);
  await page.locator('.theme-btn').click();
  assert.equal(await page.evaluate(() => document.documentElement.dataset.theme), 'dark');
  assert.deepEqual(errors, []);
  await ctx.close();
});

for (const [label, opts] of [['320px', devices['iPhone SE']], ['360px', NARROW]]) {
  await check(`${label}: header fits on one line in every section`, async () => {
    const { ctx, page } = await open(opts);
    for (const id of ['top', 'built', 'how', 'contact']) {
      await scrollTo(page, id);
      const m = await page.evaluate(() => {
        const vis = [...document.querySelectorAll('.wordmark, .now-chapter, .theme-btn, .site-header .btn')].map((e) => e.getBoundingClientRect());
        return { n: vis.length, right: Math.max(...vis.map((r) => r.right)), w: innerWidth, h: document.querySelector('.now-chapter').offsetHeight,
          overlap: vis.some((a, i) => vis.some((b, j) => i < j && a.left < b.right - 0.5 && b.left < a.right - 0.5)) };
      });
      assert.equal(m.n, 4);
      assert.ok(m.right <= m.w && !m.overlap && m.h < 40, `${id}: ${JSON.stringify(m)}`);
    }
    await ctx.close();
  });
}

await check('lazy: the 3D code only downloads once the milkshake is on screen', async () => {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const page = await ctx.newPage();
  await page.route(/fonts\.(googleapis|gstatic)\.com/, (r) => r.abort());
  const got = [];
  page.on('request', (r) => { if (/three\.min|milkshake\.js/.test(r.url())) got.push(r.url()); });
  await page.goto(`${URL_}#contact`);
  await page.waitForFunction(() => window.__portfolio?.ready);
  await page.waitForTimeout(2500);
  assert.deepEqual(got, [], 'downloaded while off screen');
  await scrollTo(page, 'top');
  await waitShake(page);
  assert.equal(got.length, 2);
  assert.equal(await page.locator('#shake-slot canvas').count(), 1);
  await ctx.close();
});

// ---------- The milkshake games ----------
const openGames = async (page) => {
  await page.locator('#shake-slot').focus();
  await page.keyboard.press('Enter');
  await page.locator('dialog.games[open] .game-pick').first().waitFor({ timeout: 5000 });
};
const lose = (page) => page.evaluate(() => { const g = window.__portfolio.game.state; g.reason = 'Test over.'; g.over = true; });
const go = (page) => page.getByRole('button', { name: 'Start game' }).click();
const gameId = (page) => page.evaluate(() => window.__portfolio.game.id);

for (const [label, opts] of [['desktop', {}], ['iPhone 13', PHONE]]) {
  await check(`games, ${label}: clicking the milkshake opens the picker, downloaded only then`, async () => {
    const { ctx, page, errors } = await open(opts);
    const got = [];
    page.on('request', (r) => { if (/\/games\//.test(r.url())) got.push(r.url()); });
    await waitShake(page);
    assert.equal(got.length, 0);
    const slot = page.locator('#shake-slot canvas');
    if (opts.hasTouch) await slot.tap(); else await slot.click();
    await page.locator('dialog.games[open]').waitFor({ timeout: 5000 });
    assert.ok(got.length > 0);
    const names = await page.locator('.game-pick').allInnerTexts();
    assert.equal(names.length, 5);
    for (const want of [/Secret Recipe/, /Perfect Pour/, /Cherry Run/, /Odd One Out/, /Surprise me/]) assert.ok(names.some((n) => want.test(n)), `${want}`);
    assert.deepEqual(errors, []);
    await ctx.close();
  });
}

await check('games: dragging or right-clicking the milkshake does not open them', async () => {
  const { ctx, page } = await open();
  await waitShake(page);
  const b = await page.locator('#shake-slot canvas').boundingBox();
  const x = b.x + b.width / 2, y = b.y + b.height / 2;
  await page.mouse.click(x, y, { button: 'right' });
  for (const [dx, dy] of [[90, 0], [0, 90]]) { await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.move(x + dx, y + dy, { steps: 5 }); await page.mouse.up(); }
  await page.waitForTimeout(900);
  assert.equal(await page.locator('dialog.games[open]').count(), 0);
  await ctx.close();
});

await check('games: lose one, see the score, and the next is always a different one', async () => {
  const { ctx, page, errors } = await open();
  await openGames(page);
  await page.getByRole('button', { name: /Perfect Pour/ }).click(); await go(page);
  const seen = [await gameId(page)];
  assert.equal(seen[0], 'pour');
  for (let i = 0; i < 3; i++) {
    await lose(page);
    const next = page.getByRole('button', { name: /^Next game/ });
    await next.waitFor({ timeout: 4000 });
    assert.match(await page.locator('.game-over').innerText(), /Test over\.[\s\S]*Score/i);
    await page.waitForTimeout(500);
    await next.click();
    await go(page);
    seen.push(await gameId(page));
  }
  assert.deepEqual([...seen].sort(), ['odd', 'pour', 'recipe', 'run']);
  await lose(page);
  await page.getByRole('button', { name: /Play again/ }).waitFor();
  await page.waitForTimeout(500);
  await page.getByRole('button', { name: /Play again/ }).click();
  assert.equal(await gameId(page), seen[3]);
  assert.deepEqual(errors, []);
  await ctx.close();
});

await check('games: every game explains itself and waits for Start', async () => {
  const { ctx, page, errors } = await open(PHONE);
  for (const name of [/Secret Recipe/, /Perfect Pour/, /Cherry Run/, /Odd One Out/]) {
    await openGames(page);
    await page.getByRole('button', { name }).tap();
    const box = page.locator('.game-intro');
    await box.waitFor();
    assert.ok((await box.innerText()).length > 40, 'says how to play');
    const look = () => page.locator('.game-stage canvas').evaluate((c) => c.toDataURL());
    const before = await look(); await page.waitForTimeout(400);
    assert.equal(await look(), before, `${name} started by itself`);
    await box.getByRole('button', { name: 'Start game' }).tap();
    assert.equal(await box.isVisible(), false);
    if (!/Pour/.test(name)) { let moved = false; for (let i = 0; i < 20 && !moved; i++) { await page.waitForTimeout(100); moved = await look() !== before; } assert.ok(moved, `${name} runs`); }
    await page.locator('.game-close').tap();
  }
  assert.deepEqual(errors, []);
  await ctx.close();
});
await check('odd one out: a tap, a click or the keyboard finds it', async () => {
  for (const [opts, act] of [[{}, 'click'], [{}, 'keys'], [PHONE, 'tap']]) {
    const { ctx, page, errors } = await open(opts);
    await openGames(page);
    await page.getByRole('button', { name: /Odd One Out/ }).click(); await go(page);
    for (let k = 1; k <= 6; k++) {
      await page.waitForFunction(() => window.__portfolio.game.state.phase === 'look');
      const spot = await page.evaluate(() => { const s = window.__portfolio.game.state, c = s.cell(s.odd), side = Math.sqrt(s.n); return { x: (c.x + c.size / 2) / 360, y: (c.y + c.size / 2) / 480, side, col: s.odd % side, row: Math.floor(s.odd / side) }; });
      const b = await page.locator('.game-stage canvas').boundingBox(), px = b.x + b.width * spot.x, py = b.y + b.height * spot.y;
      if (act === 'click') await page.mouse.click(px, py);
      if (act === 'tap') await page.touchscreen.tap(px, py);
      if (act === 'keys') {
        for (let i = 0; i < spot.side; i++) { await page.keyboard.press('ArrowLeft'); await page.keyboard.press('ArrowUp'); }
        for (let i = 0; i < spot.col; i++) await page.keyboard.press('ArrowRight');
        for (let i = 0; i < spot.row; i++) await page.keyboard.press('ArrowDown');
        await page.keyboard.press('Enter');
      }
      assert.equal(await page.evaluate(() => window.__portfolio.game.state.score), k, `${act} ${k}`);
    }
    // The close button still answers to Enter while a game is on.
    await page.locator('.game-close').focus(); await page.keyboard.press('Enter');
    assert.equal(await page.locator('dialog.games[open]').count(), 0);
    assert.deepEqual(errors, []);
    await ctx.close();
  }
});
await check('cherry run: tap, click and space all jump', async () => {
  for (const [opts, act] of [[{}, 'mouse'], [{}, 'space'], [PHONE, 'tap']]) {
    const { ctx, page } = await open(opts);
    await openGames(page);
    await page.getByRole('button', { name: /Cherry Run/ }).click(); await go(page);
    if (act === 'mouse') await page.locator('.game-stage canvas').click();
    if (act === 'space') await page.keyboard.press('Space');
    if (act === 'tap') await page.locator('.game-stage canvas').tap();
    await page.waitForFunction(() => window.__portfolio.game.state.height > 5, null, { timeout: 700 });
    await ctx.close();
  }
});
await check('play a game: a clear button beside the milkshake opens the games', async () => {
  for (const opts of [{}, PHONE, NARROW, devices['iPhone SE'], { colorScheme: 'dark' }]) {
    const { ctx, page } = await open(opts);
    const b = page.locator('#top').getByRole('button', { name: 'Play a game', exact: true });
    const r = await b.boundingBox(), vp = await page.evaluate(() => [innerWidth, innerHeight]);
    assert.ok(r.x >= 0 && r.x + r.width <= vp[0] && r.y + r.height <= vp[1] && r.height >= 28, JSON.stringify([r, vp]));
    await b.click();
    await page.locator('dialog.games[open]').waitFor();
    await page.keyboard.press('Escape');
    assert.ok(await b.evaluate((el) => el === document.activeElement), 'focus back');
    await ctx.close();
  }
});
await check('speaker: the milkshake and the word shake along', async () => {
  const { ctx, page, errors } = await open();
  await waitShake(page);
  await page.waitForFunction(() => window.__portfolio.shake.level() < 0.01);
  await page.locator('.say-btn').click();
  await page.waitForFunction(() => window.__portfolio.shake.level() > 0.05, null, { timeout: 2000 });
  assert.ok(await page.locator('.say-btn.is-on').count(), 'word is marked as shaking');
  assert.equal(await page.locator('dialog.games[open]').count(), 0, 'no game opens');
  assert.deepEqual(errors, []);
  await ctx.close();
});
await check('speaker: plays a real recording, ready before anything else loads', async () => {
  for (const opts of [{}, PHONE]) {
    // Even with the page's scripts blocked and no built-in voice, it speaks.
    const ctx = await browser.newContext(opts), page = await ctx.newPage();
    await page.route(/\.js$|fonts\./, (r) => r.abort());
    await page.addInitScript(() => { delete window.speechSynthesis; Object.defineProperty(window, 'speechSynthesis', { value: undefined }); });
    await page.goto(URL_);
    await page.locator('.say-btn').click();
    await page.waitForFunction(() => { const a = document.getElementById('say-audio'); return a.currentTime > 0.1 && !a.error; }, null, { timeout: 4000 });
    await ctx.close();
  }
});
await check('perfect pour: the juice is never hidden, not even inside the target', async () => {
  for (const opts of [{}, { colorScheme: 'dark' }]) {
    const { ctx, page, errors } = await open(opts);
    await openGames(page);
    await page.getByRole('button', { name: /Perfect Pour/ }).click(); await go(page);
    for (const at of [-0.6, 0.5]) { // juice up to just below, then just above, the middle of the target
      await page.evaluate((k) => { const s = window.__portfolio.game.state; s.level = s.target + s.band * k; }, at);
      await page.waitForTimeout(120);
      const [under, over] = await page.evaluate(() => {
        const s = window.__portfolio.game.state, c = document.querySelector('.game-stage canvas'), g = c.getContext('2d'), k = c.width / 360;
        const px = (y) => [...g.getImageData(Math.round(205 * k), Math.round(y * k), 1, 1).data].slice(0, 3);
        return [px(424 - s.level + 6), px(424 - s.level - 6)];
      });
      assert.deepEqual(under, [244, 163, 186], `juice at ${at}: ${under}`);
      assert.notDeepEqual(over, under, 'the surface shows');
    }
    assert.deepEqual(errors, []);
    await ctx.close();
  }
});
await check('games: holding space pours, letting go stops', async () => {
  const { ctx, page, errors } = await open();
  await openGames(page);
  await page.getByRole('button', { name: /Perfect Pour/ }).click(); await go(page);
  await page.keyboard.down('Space');
  await page.waitForTimeout(350);
  await page.keyboard.down('Space'); // key repeat
  assert.equal(await page.evaluate(() => window.__portfolio.game.state.phase), 'pour');
  await page.keyboard.up('Space');
  await page.waitForTimeout(250);
  assert.notEqual(await page.evaluate(() => window.__portfolio.game.state.phase), 'pour');
  assert.deepEqual(errors, []);
  await ctx.close();
});

await check('games: frantic tapping when you lose does not skip your score', async () => {
  const { ctx, page } = await open();
  await openGames(page);
  await page.getByRole('button', { name: /Secret Recipe/ }).click();
  await page.keyboard.press('Space');
  await lose(page);
  const until = Date.now() + 2500;
  while (Date.now() < until) { await page.keyboard.press('Space'); await page.waitForTimeout(70); }
  assert.equal(await gameId(page), 'recipe');
  assert.ok(await page.locator('.game-over').isVisible());
  await ctx.close();
});

await check('games: Escape closes, stops the game and returns to the milkshake; best score is kept', async () => {
  const { ctx, page, errors } = await open();
  await openGames(page);
  await page.getByRole('button', { name: /Secret Recipe/ }).click();
  await page.evaluate(() => { window.__portfolio.game.state.score = 7; });
  await lose(page);
  await page.locator('.game-over').waitFor();
  assert.match(await page.locator('.game-over').innerText(), /new best/i);
  await page.keyboard.press('Escape');
  assert.equal(await page.locator('dialog.games[open]').count(), 0);
  assert.equal(await page.evaluate(() => document.activeElement.id), 'shake-slot');
  assert.equal(await page.evaluate(() => window.__portfolio.game), null);
  await page.reload();
  await page.waitForFunction(() => window.__portfolio?.ready);
  await openGames(page);
  assert.match(await page.getByRole('button', { name: /Secret Recipe/ }).innerText(), /Best 7/);
  assert.deepEqual(errors, []);
  await ctx.close();
});

for (const [label, opts] of [['320×568', devices['iPhone SE']], ['360×740', NARROW], ['landscape phone', { viewport: { width: 740, height: 360 }, isMobile: true, hasTouch: true }], ['desktop', {}]]) {
  await check(`games, ${label}: picker, game and score all fit the screen`, async () => {
    const { ctx, page } = await open(opts);
    await openGames(page);
    const fits = async (sel) => {
      for (const r of await page.locator(sel).evaluateAll((els) => els.map((e) => { const b = e.getBoundingClientRect(); return [b.left, b.top, innerWidth - b.right, innerHeight - b.bottom, b.height]; }))) {
        assert.ok(r.slice(0, 4).every((v) => v >= -0.5) && r[4] > 10, `${sel} ${r.map(Math.round)}`);
      }
    };
    await fits('.game-pick, .game-close');
    await page.getByRole('button', { name: /Cherry Run/ }).click(); await go(page);
    await fits('.game-stage canvas, .game-hint, .game-close');
    await lose(page);
    await page.locator('.game-over').waitFor();
    await fits('.game-over button:not([hidden]), .game-stage canvas');
    await ctx.close();
  });
}

await check('games: work without WebGL too, and a failed download is harmless', async () => {
  const a = await open({}, () => { HTMLCanvasElement.prototype.getContext = new Proxy(HTMLCanvasElement.prototype.getContext, { apply: (f, t, args) => (/webgl/.test(args[0]) ? null : Reflect.apply(f, t, args)) }); });
  await a.page.waitForFunction(() => window.__portfolio?.shakeFallback);
  await a.page.locator('#shake-slot').click();
  await a.page.locator('dialog.games[open]').waitFor({ timeout: 5000 });
  assert.deepEqual(a.errors, []);
  await a.ctx.close();
  const b = await open();
  await waitShake(b.page);
  await b.page.route('**/games/**', (r) => r.abort());
  await b.page.locator('#shake-slot canvas').click();
  await b.page.waitForTimeout(900);
  assert.equal(await b.page.locator('dialog.games[open]').count(), 0);
  assert.deepEqual(b.errors, []);
  await b.ctx.close();
});

// ---------- Try my job, the wall, the receipt, the losers' board ----------
const forms = async (page, status = 200) => {
  const posts = [];
  await page.route('https://shaik-idris.netlify.app/', (r) => { posts.push(new URLSearchParams(r.request().postData() || '')); return r.fulfill({ status, body: 'ok' }); });
  return posts;
};
const toy = async (page, name) => { await scrollTo(page, 'play'); await page.getByRole('button', { name }).click(); };

await check('mess machine: a mess goes in, a plan comes out, and it reaches the contact form', async () => {
  const { ctx, page, errors } = await open();
  const posts = await forms(page);
  await toy(page, 'Blend my mess');
  const d = page.locator('dialog.mess[open]');
  await d.waitFor();
  await d.getByRole('button', { name: 'Blend it' }).click();
  assert.equal(await d.locator('.plan').isVisible(), false, 'an empty mess is not blended');
  const mess = 'Half our contacts are duplicates <b>& nobody</b> knows why';
  await d.locator('textarea').fill(mess);
  await d.getByRole('button', { name: 'Blend it' }).click();
  await d.locator('.plan').waitFor({ timeout: 5000 });
  const plan = await d.locator('.plan').innerText();
  for (const want of [/dirty data mess/i, /Who I'd sit with/i, /What I'd look for/i, /What I'd fix first/i]) assert.match(plan, want);
  assert.equal(posts.length, 0, 'nothing sent before they choose to');
  await d.getByRole('button', { name: /Send it to Shaik/ }).click();
  const c = page.locator('#contact-dialog');
  await c.waitFor();
  assert.ok((await c.locator('[name="message"]').inputValue()).includes(mess));
  await c.locator('[name="name"]').fill('A'); await c.locator('[name="email"]').fill('a@example.com');
  await c.locator('button[type="submit"]').click();
  await page.waitForFunction(() => /on its way/.test(document.querySelector('#contact-dialog .contact-status').textContent));
  assert.equal(posts[0].get('form-name'), 'contact');
  assert.deepEqual(errors, []);
  await ctx.close();
});
await check('mess machine: the hero line opens it too, and the examples work', async () => {
  const { ctx, page, errors } = await open(PHONE);
  await page.locator('#top .try-mess').tap();
  const d = page.locator('dialog.mess[open]');
  await d.waitFor();
  await d.locator('.mess-eg button').first().tap();
  assert.ok((await d.locator('textarea').inputValue()).length > 10);
  await d.getByRole('button', { name: 'Blend it' }).tap();
  await d.locator('.plan').waitFor({ timeout: 5000 });
  await d.getByRole('button', { name: /Another mess/ }).tap();
  assert.equal(await d.locator('textarea').inputValue(), '');
  assert.deepEqual(errors, []);
  await ctx.close();
});
await check('red account: four replies decide it, and it shows what Shaik would say', async () => {
  for (const [opts, pick, want] of [[{}, 'best', /renewed/i], [PHONE, 'worst', /left/i]]) {
    const { ctx, page, errors } = await open(opts);
    const { ROUNDS } = await import('../src/play/call.js');
    await toy(page, 'Open her texts');
    const d = page.locator('dialog.vp[open]');
    await d.waitFor();
    assert.match(await d.innerText(), /made[- ]up/i);
    for (const round of ROUNDS) {
      const sorted = [...round.replies].sort((a, b) => b.move - a.move);
      await d.getByRole('button', { name: (pick === 'best' ? sorted[0] : sorted[2]).text, exact: true }).click({ timeout: 6000 });
    }
    await d.locator('.vp-end').waitFor({ timeout: 6000 });
    assert.match(await d.locator('.vp-end').innerText(), want);
    for (const round of ROUNDS) assert.ok((await d.locator('.vp-end').innerText()).includes(round.replies.find((x) => x.move > 0).text));
    assert.deepEqual(errors, []);
    await ctx.close();
  }
});
await check('broken page: duplicates come back until the source is fixed, then it is clean', async () => {
  for (const opts of [{}, PHONE]) {
    const { ctx, page, errors } = await open(opts);
    await toy(page, 'Break this page');
    const bar = page.locator('.mend');
    await bar.waitFor();
    const dupes = page.locator('.dupe');
    await dupes.first().waitFor();
    const start = await dupes.count();
    assert.ok(start >= 6, `${start} duplicates`);
    const width = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    assert.ok(width <= 0, `sideways scroll ${width}`);
    // Top one first: a real person can only press what is not covered.
    const mergeOne = () => page.evaluate(() => { const all = [...document.querySelectorAll('.dupe:not(.is-gone)')]; all.at(-1).click(); });
    for (let i = 0; i < start; i++) await mergeOne();
    assert.ok(await page.locator('.dupe:not(.is-gone)').count() > 0, 'they come back');
    const card = page.locator('.leak'), fix = card.getByRole('button', { name: 'Fix the source' });
    await fix.waitFor();
    // In the middle of the screen, on top of everything, and big enough to tap.
    await page.waitForTimeout(500);
    const [near, top, tall] = await fix.evaluate((el) => { const r = el.getBoundingClientRect(); return [Math.abs(r.top + r.height / 2 - innerHeight / 2) / innerHeight, document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2) === el, r.height]; });
    assert.ok(near < 0.25 && top && tall >= 44, `${near} ${top} ${tall}`);
    await fix.click();
    assert.equal(await fix.isVisible(), false);
    // The three usual causes are checked, one is found, and you see it fixed.
    assert.equal(await card.locator('.causes li').count(), 3);
    await card.locator('.causes li.is-found').waitFor();
    assert.equal(await card.locator('.causes li.is-found').count(), 1);
    await card.locator('svg.source').waitFor();
    await card.locator('svg.source.is-cut').waitFor();
    await card.locator('h3', { hasText: 'Source fixed' }).waitFor();
    assert.match(await card.innerText(), /any of the three/);
    const fits = await card.evaluate((el) => { const r = el.getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight; });
    assert.ok(fits, 'the whole card is on the screen');
    await card.getByRole('button', { name: /Merge the last 6/ }).click();
    assert.equal(await card.isVisible(), false);
    for (let i = 0; i < 30 && await page.locator('.dupe:not(.is-gone)').count(); i++) await mergeOne();
    assert.match(await card.innerText(), /336,000[\s\S]*1\.8 million/);
    await card.getByRole('button', { name: 'Close' }).click();
    assert.equal(await page.locator('.dupe, .mend').count(), 0);
    assert.equal(await page.locator('.leak').count(), 0);
    assert.deepEqual(errors, []);
    await ctx.close();
  }
});
await check('broken page: new copies are seen before anything is said about them', async () => {
  for (const opts of [{}, PHONE, { reducedMotion: 'reduce' }]) {
    const { ctx, page } = await open(opts);
    await toy(page, 'Break this page');
    await page.locator('.dupe').first().waitFor();
    const texts = () => page.locator('.dupe:not(.is-gone)').allInnerTexts();
    const before = await texts();
    for (let i = 0; i < 5; i++) await page.evaluate(() => [...document.querySelectorAll('.dupe:not(.is-gone)')].at(-1).click());
    assert.equal((await texts()).length, 3, 'nearly there');
    const counts = new Set(); let full = 0, told = 0;
    const t0 = Date.now();
    while (!told && Date.now() - t0 < 9000) {
      const r = await page.evaluate(() => ({ n: document.querySelectorAll('.dupe:not(.is-gone)').length, card: !document.querySelector('.leak').hidden }));
      counts.add(r.n); if (r.n === 6 && !full) full = Date.now(); if (r.card) told = Date.now();
      await page.waitForTimeout(40);
    }
    assert.deepEqual([...counts], [3, 4, 5, 6], 'they turn up one by one');
    assert.ok(told - full >= 1500 && told - full < 4000, `seen for ${told - full} ms before the card`);
    const now = await texts();
    assert.equal(now.filter((t) => !before.includes(t)).length, 3, 'different ones, not the same again');
    assert.match(await page.locator('.leak').innerText(), /different/i);
    // Leaving in the middle of it all leaves nothing behind.
    await page.keyboard.press('Escape'); await page.waitForTimeout(100);
    assert.equal(await page.locator('.dupe, .mend, .leak').count(), 0);
    await ctx.close();
  }
});
await check('broken page: three goes find three different causes, each with its own picture', async () => {
  const { ctx, page, errors } = await open(devices['iPhone SE']);
  const seen = new Set(), pictures = new Set();
  for (let n = 0; n < 3; n++) {
    await page.evaluate(() => document.querySelector('[data-toy=break]').click());
    await page.locator('.dupe').first().waitFor();
    for (let i = 0; i < 5; i++) await page.evaluate(() => [...document.querySelectorAll('.dupe:not(.is-gone)')].at(-1).click());
    const card = page.locator('.leak');
    await card.getByRole('button', { name: 'Fix the source' }).click();
    const list = await card.locator('.causes').innerText();
    for (const want of [/set up wrong/, /Two jobs/, /already duplicated/]) assert.match(list, want);
    await card.locator('.is-found').waitFor(); seen.add(await card.locator('.is-found').innerText());
    await card.locator('svg.source.is-done').waitFor(); pictures.add(await card.locator('svg.source').getAttribute('aria-label'));
    const fits = await card.evaluate((el) => { const r = el.getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight; });
    assert.ok(fits, 'fits a small phone');
    await page.keyboard.press('Escape');
  }
  assert.equal(seen.size, 3); assert.equal(pictures.size, 3);
  assert.deepEqual(errors, []);
  await ctx.close();
});
await check('broken page: leaving while new copies are arriving leaves nothing behind', async () => {
  const { ctx, page, errors } = await open();
  await toy(page, 'Break this page');
  await page.locator('.dupe').first().waitFor();
  for (let i = 0; i < 5; i++) await page.evaluate(() => [...document.querySelectorAll('.dupe:not(.is-gone)')].at(-1).click());
  await page.waitForTimeout(700); await page.keyboard.press('Escape'); await page.waitForTimeout(4500);
  assert.equal(await page.locator('.dupe, .mend, .leak').count(), 0); assert.deepEqual(errors, []);
  await ctx.close();
});
await check('broken page: every copy can be pressed all the way to the last one, whatever you do to the page', async () => {
  const cases = [[{}], [{ viewport: { width: 1366, height: 600 } }], [PHONE], [devices['iPhone SE']], [devices['iPhone 13 landscape']], [{}, 'scroll'], [PHONE, 'scroll'], [PHONE, 'turn']];
  await Promise.all(cases.map(async ([opts, act]) => {
    const { ctx, page } = await open(opts);
    await toy(page, 'Break this page');
    await page.locator('.dupe').first().waitFor();
    if (act === 'scroll') { await page.waitForTimeout(700); await page.mouse.wheel(0, 500).catch(() => {}); await page.evaluate(() => scrollTo({ top: 500, behavior: 'instant' })); }
    if (act === 'turn') await page.setViewportSize({ width: 740, height: 340 });
    let done = false;
    for (let k = 0; k < 110 && !done; k++) {
      await page.waitForTimeout(320);
      const r = await page.evaluate(() => {
        const big = document.querySelector('.leak:not([hidden]) button');
        if (big) { if (big.textContent === 'Close') return 'done'; big.click(); return 'fixed'; }
        if (document.querySelector('.leak:not([hidden])')) return 'ok'; // the fix is playing
        if ([...document.querySelectorAll('.dupe.is-back')].some((d) => d.getAnimations().length)) return 'ok'; // still arriving
        const all = [...document.querySelectorAll('.dupe:not(.is-gone)')], said = Number(document.querySelector('.mend p').textContent.match(/\d+/)[0]);
        const free = all.filter((d) => { const q = d.getBoundingClientRect(); let seen = 0; for (const fx of [0.1, 0.3, 0.5, 0.7, 0.9]) for (const fy of [0.25, 0.5, 0.75]) if (document.elementFromPoint(q.left + q.width * fx, q.top + q.height * fy) === d) seen++; return seen >= 4; });
        if (free.length !== all.length || said !== all.length) return `says ${said}, on the page ${all.length}, can be pressed ${free.length}`;
        free[0].click(); return 'ok';
      });
      assert.ok(['ok', 'fixed', 'done'].includes(r), `${JSON.stringify(opts.viewport ?? 'laptop')} ${act ?? ''} step ${k}: ${r}`);
      done = r === 'done';
    }
    assert.ok(done, 'never finished');
    assert.equal(await page.locator('.dupe:not(.is-gone)').count(), 0);
    await ctx.close();
  }));
});
await check('receipt: the site and LinkedIn are on it, and can be clicked', async () => {
  for (const opts of [{}, PHONE, devices['iPhone 13 landscape']]) {
    const { ctx, page } = await open(opts);
    await scrollTo(page, 'contact');
    await page.getByRole('button', { name: 'Get my receipt' }).click();
    const bill = page.locator('dialog.receipt .bill');
    await bill.waitFor();
    const paper = await bill.locator('canvas').boundingBox();
    for (const [name, href] of [[/shaik-idris\.netlify\.app/, 'https://shaik-idris.netlify.app/'], [/linkedin\.com\/in\/shaikidris03/, 'https://www.linkedin.com/in/shaikidris03']]) {
      const a = bill.getByRole('link', { name });
      assert.equal(await a.getAttribute('href'), href);
      const r = await a.boundingBox();
      assert.ok(r.x >= paper.x && r.y >= paper.y && r.x + r.width <= paper.x + paper.width && r.y + r.height <= paper.y + paper.height, 'on the paper');
    }
    assert.doesNotMatch(await bill.locator('canvas').getAttribute('aria-label'), /github/i);
    await ctx.close();
  }
});
await check('broken page: every duplicate can be reached, and one press gives up', async () => {
  for (const opts of [{}, PHONE, devices['iPhone SE']]) {
    const { ctx, page } = await open(opts);
    await toy(page, 'Break this page');
    await page.locator('.dupe').first().waitFor();
    await page.waitForFunction(() => scrollY < 5);
    const hidden = await page.evaluate(() => [...document.querySelectorAll('.dupe')].filter((d) => {
      const r = d.getBoundingClientRect();
      for (const fx of [0.1, 0.3, 0.5, 0.7, 0.9]) for (const fy of [0.25, 0.5, 0.75]) if (document.elementFromPoint(r.left + r.width * fx, r.top + r.height * fy)?.closest('.dupe') === d) return false;
      return true;
    }).map((d) => d.textContent));
    assert.deepEqual(hidden, []);
    await page.keyboard.press('Escape');
    assert.equal(await page.locator('.dupe, .mend').count(), 0);
    await ctx.close();
  }
});
await check('kindness wall: a note goes to Shaik to approve, never straight onto the page', async () => {
  const { ctx, page, errors } = await open();
  const posts = await forms(page);
  await scrollTo(page, 'how');
  await page.getByRole('button', { name: 'Leave a kind note' }).click();
  const d = page.locator('#kind-dialog');
  assert.ok(await d.isVisible());
  const form = d.locator('form');
  assert.equal(await form.getAttribute('data-netlify'), 'true');
  assert.equal(await form.getAttribute('name'), 'kindness');
  await form.locator('[name="note"]').fill('You are doing better than you think.');
  await form.locator('button[type="submit"]').click();
  await page.waitForFunction(() => /thank/i.test(document.querySelector('#kind-dialog [role="status"]').textContent));
  assert.equal(posts[0].get('form-name'), 'kindness');
  assert.match(posts[0].get('note'), /better than you think/);
  assert.equal(await page.locator('.wall').getByText('better than you think').count(), 0);
  assert.deepEqual(errors, []);
  await ctx.close();
});
await check('kindness wall: approved notes show as plain text', async () => {
  const { ctx, page, errors } = await open({}, () => {});
  await page.route('**/src/play/kind-notes.json', (r) => r.fulfill({ json: [{ note: 'Drink some water <img src=x onerror=boom()>', from: 'Asha' }] }));
  await page.reload();
  await scrollTo(page, 'how');
  await page.locator('.wall .kind').nth(1).waitFor();
  assert.match(await page.locator('.wall').innerText(), /Drink some water <img[\s\S]*Asha/);
  assert.equal(await page.locator('.wall img').count(), 0);
  assert.deepEqual(errors, []);
  await ctx.close();
});
await check('receipt: lists what they did, saves as a picture, and can be paid with a hello', async () => {
  const { ctx, page, errors } = await open({ acceptDownloads: true });
  await scrollTo(page, 'work');
  await page.locator('details.job').nth(1).locator('summary').click();
  await scrollTo(page, 'contact');
  await page.getByRole('button', { name: 'Get my receipt' }).click();
  const d = page.locator('dialog.receipt[open]');
  await d.waitFor();
  const said = await d.locator('canvas').getAttribute('aria-label');
  assert.match(said, /career history/); assert.match(said, /1 role, opened/); assert.match(said, /one hello/i);
  assert.doesNotMatch(said, /game/);
  const [file] = await Promise.all([page.waitForEvent('download'), d.getByRole('button', { name: 'Save picture' }).click()]);
  assert.match(file.suggestedFilename(), /receipt\.png$/);
  await d.getByRole('button', { name: 'Pay with a hello' }).click();
  await page.locator('#contact-dialog').waitFor();
  assert.deepEqual(errors, []);
  await ctx.close();
});
await check('time of day: coffee in the morning, a shake by day, chocolate at midnight', async () => {
  for (const [now, drink, line] of [[MORNING, 'coffee', /8:30 am in Bangalore/], [AFTERNOON, 'strawberry', /3:30 pm in Bangalore/], [MIDNIGHT, 'chocolate', /12:30 am in Bangalore.*breakfast/]]) {
    const { ctx, page, errors } = await open({ now });
    await waitShake(page);
    assert.equal(await page.evaluate(() => window.__portfolio.shake.flavour()), drink);
    assert.match(await page.locator('#contact .clock').innerText(), line);
    assert.deepEqual(errors, []);
    await ctx.close();
  }
});
await check('losers board: shows the week, offers a place only to the truly bad, and asks first', async () => {
  const { ctx, page, errors } = await open();
  const sent = [];
  const worst = [{ name: 'Soggy Waffle', game: 'pour', score: 0, ms: 1200 }, { name: 'Wobbly Straw', game: 'recipe', score: 1, ms: 2000 }, { name: 'Sleepy Mango', game: 'odd', score: 2, ms: 3000 }];
  await page.route('https://shaik-idris.netlify.app/api/losers', (r) => {
    if (r.request().method() === 'POST') { sent.push(JSON.parse(r.request().postData())); return r.fulfill({ json: { you: 'Dizzy Crumb', worst }, headers: { 'access-control-allow-origin': '*' } }); }
    return r.fulfill({ json: { worst }, headers: { 'access-control-allow-origin': '*' } });
  });
  await openGames(page);
  await page.locator('.losers').getByText('Soggy Waffle').waitFor();
  const end = async (score) => {
    await page.evaluate((n) => { const g = window.__portfolio.game.state; g.score = n; g.reason = 'Test over.'; g.over = true; }, score);
    await page.locator('.game-over').waitFor(); await page.waitForTimeout(500);
  };
  await page.getByRole('button', { name: /Perfect Pour/ }).click(); await go(page);
  await end(9);
  assert.equal(await page.locator('.game-shame').isVisible(), false, '9 is not bad enough');
  await page.getByRole('button', { name: 'Play again' }).click();
  await page.waitForTimeout(400);
  await end(0);
  assert.equal(sent.length, 0, 'nothing sent without asking');
  await page.locator('.game-shame').click();
  await page.locator('.game-over').getByText('Dizzy Crumb').waitFor();
  assert.deepEqual(Object.keys(sent[0]).sort(), ['game', 'ms', 'score']);
  assert.deepEqual(errors, []);
  await ctx.close();
});
await check('losers board: when it cannot be reached, the games carry on without it', async () => {
  const { ctx, page, errors } = await open();
  await openGames(page);
  await page.waitForTimeout(300);
  assert.equal(await page.locator('.losers').isVisible(), false);
  await page.getByRole('button', { name: /Perfect Pour/ }).click(); await go(page);
  await lose(page);
  await page.locator('.game-over').waitFor();
  assert.equal(await page.locator('.game-shame').isVisible(), false);
  assert.deepEqual(errors, []);
  await ctx.close();
});
await check('pop-ups: fit every screen in light and dark, and close back to their button', async () => {
  for (const opts of [{}, PHONE, devices['iPhone SE'], devices['iPhone 13 landscape'], { colorScheme: 'dark' }]) {
    const { ctx, page } = await open(opts);
    for (const [at, name, sel] of [['play', 'Blend my mess', '.mess'], ['play', 'Open her texts', '.vp'], ['contact', 'Get my receipt', '.receipt'], ['how', 'Leave a kind note', '#kind-dialog']]) {
      await scrollTo(page, at);
      const b = page.getByRole('button', { name });
      await b.click();
      const d = page.locator(`dialog${sel}[open]`);
      await d.waitFor(); await page.waitForTimeout(150);
      const m = await d.evaluate((el) => { const r = el.getBoundingClientRect(); return { l: r.left, r: innerWidth - r.right, t: r.top, b: innerHeight - r.bottom, over: el.scrollWidth - el.clientWidth }; });
      assert.ok(m.l >= 0 && m.r >= 0 && m.t >= 0 && m.b >= 0 && m.over <= 0, `${name} ${JSON.stringify(m)}`);
      await page.keyboard.press('Escape');
      assert.ok(await b.evaluate((el) => el === document.activeElement), `${name}: focus back`);
    }
    await ctx.close();
  }
});
await check('new things download only when someone wants them', async () => {
  const { ctx, page } = await open();
  const got = await page.evaluate(() => performance.getEntriesByType('resource').map((e) => e.name));
  for (const f of ['mess.js', 'vp.js', 'breaker.js', 'receipt.js', 'tour.js', 'play.css']) assert.ok(!got.some((n) => n.endsWith(f)), f);
  await ctx.close();
});

await check('before and after: drag, tap, touch or arrow keys wipe the mess clean', async () => {
  for (const opts of [{}, PHONE]) {
    const { ctx, page, errors } = await open(opts);
    const w = page.locator('.wipe');
    await w.scrollIntoViewIfNeeded(); await page.waitForTimeout(1500);
    const at = () => w.evaluate((el) => Number(el.querySelector('input').value));
    // What is on top at a spot: the messy side or the clean one.
    const side = (f) => w.evaluate((el, f) => { const r = el.getBoundingClientRect(); return document.elementsFromPoint(r.left + r.width * f, r.top + r.height / 2).some((n) => n.closest('.wipe-before')) ? 'before' : 'after'; }, f);
    assert.equal(await side(0.1), 'before'); assert.equal(await side(0.9), 'after');
    const r = await w.boundingBox(), y = r.y + r.height / 2;
    await page.mouse.move(r.x + r.width * 0.5, y); await page.mouse.down(); await page.mouse.move(r.x + r.width * 0.2, y, { steps: 4 }); await page.mouse.up();
    assert.ok(Math.abs(await at() - 20) <= 2, `dragged to ${await at()}`);
    assert.equal(await side(0.4), 'after');
    await page.mouse.click(r.x + r.width * 0.8, y);
    assert.ok(Math.abs(await at() - 80) <= 2, 'a tap moves it');
    await w.locator('input').focus(); const was = await at(); await page.keyboard.press('ArrowLeft');
    assert.ok(await at() < was, 'arrow keys');
    await page.keyboard.press('Home'); assert.equal(await at(), 0); assert.equal(await side(0.05), 'after');
    // Up and down still scrolls the page on a phone.
    assert.match(await w.evaluate((el) => getComputedStyle(el).touchAction), /pan-y/);
    // Nothing is cut off on either side.
    const cut = await w.evaluate((el) => [...el.querySelectorAll('.wipe-side *')].filter((n) => n.scrollWidth > n.clientWidth + 1 && getComputedStyle(n).display !== 'inline').map((n) => n.textContent.slice(0, 30)));
    assert.deepEqual(cut, []);
    assert.deepEqual(errors, []);
    await ctx.close();
  }
});
await check('before and after: the handle is whole at both ends', async () => {
  for (const opts of [{}, { viewport: { width: 900, height: 700 } }, PHONE, devices['iPhone SE']]) {
    const { ctx, page } = await open(opts);
    await page.locator('.wipe').scrollIntoViewIfNeeded(); await page.waitForTimeout(1600);
    await page.locator('.wipe input').focus();
    for (const key of ['Home', 'End']) {
      await page.keyboard.press(key);
      const r = await page.evaluate(() => {
        const h = document.querySelector('.wipe-handle svg'), b = h.getBoundingClientRect(); let cut = '';
        for (let n = h.parentElement; n && n !== document.body; n = n.parentElement) { const o = getComputedStyle(n), c = n.getBoundingClientRect(); if ((o.overflowX !== 'visible' || o.clipPath !== 'none') && (b.left < c.left || b.right > c.right)) cut = n.className || n.id; }
        return { cut, l: b.left, r: innerWidth - b.right, over: document.documentElement.scrollWidth - innerWidth };
      });
      assert.ok(!r.cut && r.l >= 0 && r.r >= 0 && r.over <= 0, `${opts.viewport?.width ?? 1280} ${key}: ${JSON.stringify(r)}`);
    }
    await ctx.close();
  }
});
await check('tour: only the part being talked about is clear, the rest is dimmed and blurred', async () => {
  for (const opts of [{}, PHONE, { colorScheme: 'dark' }]) {
    const { ctx, page } = await open(opts);
    await page.getByRole('button', { name: /60-second tour/ }).click();
    await page.locator('.tour').waitFor();
    for (let i = 0; i < 8; i++) {
      await page.waitForTimeout(1000);
      const r = await page.evaluate(() => {
        const v = document.querySelector('.tour-veil'), c = getComputedStyle(v), t = document.querySelector('.is-toured').getBoundingClientRect(), h = v.dataset.hole.split(' ').map(Number);
        return { blur: c.backdropFilter, shown: c.opacity, holds: h[0] <= t.left && h[1] <= t.top && h[2] >= t.right && h[3] >= t.bottom, snug: t.left - h[0] < 40 && h[3] - t.bottom < 40, under: Number(c.zIndex) < Number(getComputedStyle(document.querySelector('.tour')).zIndex), clip: c.clipPath.slice(0, 5) };
      });
      assert.match(r.blur, /blur/); assert.ok(r.holds && r.snug && r.under && r.shown === '1' && r.clip === 'path(', `step ${i}: ${JSON.stringify(r)}`);
      if (i < 7) await page.getByRole('button', { name: 'Next' }).click();
    }
    // Looking around for yourself clears it; so does ending the tour.
    await page.getByRole('button', { name: 'Back', exact: true }).click();
    await page.evaluate(() => document.body.dispatchEvent(new WheelEvent('wheel', { deltaY: 50, bubbles: true })));
    await page.waitForFunction(() => getComputedStyle(document.querySelector('.tour-veil')).opacity === '0');
    await page.locator('.tour .hold').click();
    await page.waitForFunction(() => getComputedStyle(document.querySelector('.tour-veil')).opacity === '1');
    await page.getByRole('button', { name: 'End tour' }).click();
    assert.equal(await page.locator('.tour-veil').count(), 0);
    await ctx.close();
  }
});
await check('tour: the bar announces itself with a wave, unless motion is reduced', async () => {
  for (const [opts, waves] of [[{}, true], [{ reducedMotion: 'reduce' }, false]]) {
    const { ctx, page } = await open(opts);
    await page.getByRole('button', { name: /60-second tour/ }).click();
    await page.locator('.tour').waitFor();
    const n = await page.evaluate(() => document.querySelector('.tour').getAnimations({ subtree: true }).filter((a) => /wave|arrive/.test(a.animationName)).length);
    assert.equal(n > 0, waves);
    await ctx.close();
  }
});
await check('tour: goes through the story by itself and ends on a way to reach Shaik', async () => {
  for (const opts of [{}, PHONE, devices['iPhone SE'], devices['iPhone 13 landscape'], { reducedMotion: 'reduce' }]) {
    const { ctx, page, errors } = await open(opts);
    await page.getByRole('button', { name: /60-second tour/ }).click();
    const bar = page.locator('.tour'); await bar.waitFor();
    const said = new Set();
    for (let i = 0; i < 8; i++) {
      await page.waitForTimeout(opts.reducedMotion ? 150 : 1000);
      const s = await page.evaluate(() => { const t = document.querySelector('.is-toured').getBoundingClientRect(), b = document.querySelector('.tour').getBoundingClientRect(), top = document.querySelector('.site-header').getBoundingClientRect().bottom; const seen = Math.min(t.bottom, b.top) - Math.max(t.top, top); return { say: document.querySelector('.tour p').textContent, seen: Math.round(seen), need: Math.round(Math.min(t.height, b.top - top) * 0.6), side: t.right > 20 && t.left < innerWidth - 20, bar: b.top >= 0 && b.bottom <= innerHeight && b.left >= 0 && b.right <= innerWidth }; });
      assert.ok(s.seen >= s.need && s.side && s.bar, `${JSON.stringify(opts.viewport ?? 'laptop')} step ${i}: ${JSON.stringify(s)}`);
      said.add(s.say);
      if (i < 7) await page.evaluate(() => { const t = window.__portfolio.tour; const n = t.step; while (t.step === n) t.tick(0.5); });
    }
    assert.equal(said.size, 8);
    assert.ok(await bar.getByRole('link', { name: /resume/i }).isVisible());
    await bar.getByRole('button', { name: /message/i }).click();
    await page.locator('#contact-dialog[open]').waitFor();
    assert.equal(await bar.count(), 0); assert.equal(await page.locator('.is-toured').count(), 0);
    assert.deepEqual(errors, []);
    await ctx.close();
  }
});
await check('tour: runs on its own, pauses when the reader takes over, and can be stopped', async () => {
  const { ctx, page } = await open();
  await page.getByRole('button', { name: /60-second tour/ }).click();
  const t = () => page.evaluate(() => window.__portfolio.tour.time);
  await page.waitForFunction(() => window.__portfolio.tour?.time > 0.5);
  await page.mouse.move(600, 300); await page.mouse.wheel(0, 200); await page.waitForTimeout(150);
  const held = await t(); await page.waitForTimeout(500);
  assert.equal(await t(), held, 'waits while they look around');
  await page.locator('.tour').getByRole('button', { name: 'Play' }).click();
  await page.waitForFunction((h) => window.__portfolio.tour.time > h, held);
  await page.getByRole('button', { name: 'Next' }).click(); assert.equal(await page.evaluate(() => window.__portfolio.tour.step), 1);
  await page.getByRole('button', { name: 'Back', exact: true }).click(); assert.equal(await page.evaluate(() => window.__portfolio.tour.step), 0);
  await page.keyboard.press('Escape');
  assert.equal(await page.locator('.tour').count(), 0);
  // Starting something else ends the tour, so two bars never share the screen.
  await page.evaluate(() => scrollTo(0, 0));
  await page.getByRole('button', { name: /60-second tour/ }).click(); await page.locator('.tour').waitFor();
  await page.evaluate(() => document.querySelector('[data-toy=break]').click()); await page.locator('.mend').waitFor();
  assert.equal(await page.locator('.tour').count(), 0);
  await page.evaluate(() => document.querySelector('[data-toy=tour]').click()); await page.locator('.tour').waitFor();
  assert.equal(await page.locator('.mend').count(), 0);
  await ctx.close();
});

await browser.close();
server.close();
console.log(`# ran ${ran} of ${seen}`);
console.log(failures ? `# fail ${failures}` : '# pass all');
process.exit(failures ? 1 : 0);
