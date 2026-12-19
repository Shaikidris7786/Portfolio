// Smoke tests in a real browser. Serves the repo on a free port, drives the
// page with Playwright (preinstalled), and saves a screenshot per section.
// Usage: node tests/e2e.mjs [screenshotDir]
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
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg' };
const SECTIONS = ['hero', 'what', 'work', 'results', 'how', 'toolkit', 'contact'];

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

async function open(opts = {}, init) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, ...opts });
  const page = await ctx.newPage();
  await page.route(/fonts\.(googleapis|gstatic)\.com/, (r) => r.abort());
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  if (init) await page.addInitScript(init);
  await page.goto(URL_);
  // Wait until the page has started (3D or fallback), however busy the machine is.
  await page.waitForFunction(() => window.__portfolio, null, { timeout: 20000 }).catch(() => {});
  await page.waitForTimeout(400);
  return { ctx, page, errors };
}

async function scrollTo(page, id) {
  await page.evaluate((id) => document.getElementById(id).scrollIntoView({ behavior: 'instant', block: 'start' }), id);
  await page.waitForTimeout(1500);
}

async function check(name, fn) {
  try { await fn(); console.log(`ok - ${name}`); }
  catch (e) { failures++; console.log(`not ok - ${name}\n  ${e.message.split('\n').join('\n  ')}`); }
}

await check('desktop: renders, tracks sections, reveals content', async () => {
  const { ctx, page, errors } = await open();
  const box = await page.locator('canvas').boundingBox();
  assert.ok(box && box.width === 1280 && box.height === 800, `canvas ${JSON.stringify(box)}`);
  assert.match(await page.locator('#hero').innerText(), /customer workflows/i);
  assert.doesNotMatch(await page.locator('body').innerText(), /forward[- ]deployed/i);
  assert.ok(!(await page.evaluate(() => document.documentElement.classList.contains('no-webgl'))), 'WebGL should work here');
  for (const id of SECTIONS) {
    await scrollTo(page, id);
    assert.equal(await page.evaluate(() => document.body.dataset.section), id, `section for ${id}`);
    const hidden = await page.locator(`#${id} .reveal:not(.is-visible)`).count();
    assert.equal(hidden, 0, `${id}: ${hidden} reveal blocks still hidden`);
    if (id === 'what') {
      const y = await page.evaluate(() => window.__portfolio.camera.position.y);
      assert.ok(y > 5, `camera y in "what" = ${y}`);
    }
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/desktop-${id}.png` });
  }
  assert.deepEqual(errors, []);
  await ctx.close();
});

await check('resize: canvas follows the viewport', async () => {
  const { ctx, page, errors } = await open();
  await page.setViewportSize({ width: 800, height: 600 });
  await page.waitForTimeout(300);
  const box = await page.locator('canvas').boundingBox();
  assert.equal(box.width, 800);
  assert.equal(box.height, 600);
  const aspect = await page.evaluate(() => window.__portfolio.camera.aspect);
  assert.ok(Math.abs(aspect - 800 / 600) < 0.01, `aspect ${aspect}`);
  assert.deepEqual(errors, []);
  await ctx.close();
});

await check('phone: no horizontal overflow, lighter scene', async () => {
  const { ctx, page, errors } = await open({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
  for (const id of SECTIONS) {
    await scrollTo(page, id);
    const sw = await page.evaluate(() => document.documentElement.scrollWidth);
    assert.ok(sw <= 390, `${id}: scrollWidth ${sw}`);
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/phone-${id}.png` });
  }
  const nodes = await page.evaluate(() => window.__portfolio.nodeCount);
  assert.ok(nodes <= 1500, `nodeCount ${nodes}`);
  assert.deepEqual(errors, []);
  await ctx.close();
});

await check('reduced motion: camera snaps to section keyframe', async () => {
  const { ctx, page, errors } = await open({ reducedMotion: 'reduce' });
  await scrollTo(page, 'what');
  const [cam, want] = await page.evaluate(async () => {
    const { snapFrame } = await import('/src/choreography.js');
    const p = window.__portfolio;
    return [p.camera.position.toArray(), snapFrame(p.progress()).cam];
  });
  cam.forEach((v, i) => assert.ok(Math.abs(v - want[i]) < 0.01, `cam ${cam} vs ${want}`));
  assert.deepEqual(errors, []);
  await ctx.close();
});

await check('no WebGL: readable fallback, no errors', async () => {
  const { ctx, page, errors } = await open({}, () => {
    const orig = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (type, ...rest) {
      return /webgl/.test(type) ? null : orig.call(this, type, ...rest);
    };
  });
  assert.ok(await page.evaluate(() => document.documentElement.classList.contains('no-webgl')));
  await scrollTo(page, 'work');
  assert.equal(await page.evaluate(() => document.body.dataset.section), 'work');
  assert.ok(await page.locator('#work .reveal.is-visible').count() > 0);
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/nowebgl-work.png` });
  assert.deepEqual(errors, []);
  await ctx.close();
});

await check('no JavaScript: content still readable', async () => {
  const { ctx, page } = await open({ javaScriptEnabled: false });
  const op = await page.locator('#what .card').evaluate((el) => getComputedStyle(el).opacity);
  assert.equal(op, '1', `card opacity ${op}`);
  await ctx.close();
});

await check('no dead contact links are shown', async () => {
  const { ctx, page } = await open();
  const dead = await page.locator('#contact a[href="#"]:visible').count();
  assert.equal(dead, 0, `${dead} visible links go nowhere`);
  await ctx.close();
});

const { devices } = require('playwright');

await check('portrait phone: scene sits above compact cards, dots hidden', async () => {
  const { ctx, page, errors } = await open({ ...devices['iPhone 13'] });
  const vh = await page.evaluate(() => innerHeight);
  assert.ok(await page.evaluate(() => (window.__portfolio.camera.view?.offsetY ?? 0) > 0), 'scene not lifted above the cards');
  assert.equal(await page.locator('.dots').isVisible(), false, 'dots visible on phone');
  for (const [id, max] of [['what', 0.8], ['work', 0.9], ['how', 0.7]]) {
    await scrollTo(page, id);
    const h = await page.locator(`#${id} .card`).evaluate((el) => el.getBoundingClientRect().height);
    assert.ok(h <= vh * max, `${id} card ${Math.round(h)}px > ${max} of ${vh}px`);
  }
  await scrollTo(page, 'hero');
  const [tag, name] = await page.evaluate(() => [
    document.querySelector('.tagline').getBoundingClientRect().top,
    document.querySelector('.backdrop-name').getBoundingClientRect(),
  ]);
  assert.ok(tag > vh * 0.62, `tagline top ${tag} overlaps the sphere area`);
  assert.deepEqual(errors, []);
  await ctx.close();
});

await check('landscape phone: cards leave room for the scene', async () => {
  const { ctx, page, errors } = await open({ ...devices['iPhone 13 landscape'] });
  const vw = await page.evaluate(() => innerWidth);
  for (const id of ['what', 'work', 'how']) {
    await scrollTo(page, id);
    const w = await page.locator(`#${id} .card`).evaluate((el) => el.getBoundingClientRect().width);
    assert.ok(w <= vw * 0.62, `${id} card ${Math.round(w)}px of ${vw}px`);
    const sw = await page.evaluate(() => document.documentElement.scrollWidth);
    assert.ok(sw <= vw, `scrollWidth ${sw}`);
  }
  assert.deepEqual(errors, []);
  await ctx.close();
});

await check('contact: real email and LinkedIn, shake headline', async () => {
  const { ctx, page } = await open();
  await scrollTo(page, 'contact');
  const text = await page.locator('#contact').innerText();
  assert.match(text, /shake/i);
  assert.match(text, /skidris7786@gmail\.com/, 'email shown as text too');
  assert.equal(await page.locator('#contact a[href="mailto:skidris7786@gmail.com"]').count(), 1);
  assert.equal(await page.locator('#contact a[href="https://www.linkedin.com/in/shaikidris03"]').count(), 1);
  await ctx.close();
});

await check('Gainsight results: numbers, projects and a resume that downloads', async () => {
  const { ctx, page, errors } = await open({ acceptDownloads: true });
  await scrollTo(page, 'results');
  const text = await page.locator('#results').innerText();
  assert.match(text, /At Gainsight/i);
  assert.doesNotMatch(await page.locator('body').innerText(), /résumé/i, 'plain "resume", no accents');
  for (const want of [/\$3\.5M/, /95%/, /AI daily briefing agent/, /200K/]) assert.match(text, want);
  const btn = page.locator('#results a.btn[download]');
  assert.equal(await btn.count(), 1);
  const [dl] = await Promise.all([page.waitForEvent('download'), btn.click()]);
  assert.equal(dl.suggestedFilename(), 'Shaik_Idris_Resume.pdf');
  const head = (await readFile(await dl.path())).subarray(0, 5).toString();
  assert.equal(head, '%PDF-', 'not a PDF');
  assert.equal(await page.locator('#contact a[href="assets/Shaik_Idris_Resume.pdf"]').count(), 1, 'resume link in contact');
  assert.deepEqual(errors, []);
  await ctx.close();
});

await check('scrolling back up does not shake the globe; scrolling down does', async () => {
  const { ctx, page, errors } = await open({ ...devices['iPhone 13'] });
  const heroTop = () => page.evaluate(() => document.getElementById('what').offsetTop);
  const wobble = async () => { // how far the whole scene rattles over a few frames
    let m = 0;
    for (let i = 0; i < 8; i++) { m = Math.max(m, await page.evaluate(() => Math.hypot(window.__portfolio.core.group.position.x, window.__portfolio.core.group.position.y))); await page.waitForTimeout(40); }
    return m;
  };
  const what = await heroTop();
  const y = (pos) => Math.round(what * pos);
  for (let p = 0; p <= 0.25; p += 0.025) { await page.evaluate((v) => scrollTo({ top: v, behavior: 'instant' }), y(p)); await page.waitForTimeout(40); }
  await page.waitForTimeout(300);
  assert.ok(await wobble() > 0.02, 'shakes on the way down');
  for (let p = 0.25; p <= 0.7; p += 0.05) { await page.evaluate((v) => scrollTo({ top: v, behavior: 'instant' }), y(p)); await page.waitForTimeout(40); }
  await page.waitForTimeout(800);
  for (let p = 0.7; p >= 0.25; p -= 0.025) { await page.evaluate((v) => scrollTo({ top: v, behavior: 'instant' }), y(p)); await page.waitForTimeout(40); }
  await page.waitForTimeout(400);
  assert.ok(await wobble() < 0.01, 'still on the way up');
  assert.deepEqual(errors, []);
  await ctx.close();
});

await check('portrait phone: two sections never sit on screen together', async () => {
  const { ctx, page, errors } = await open({ ...devices['iPhone 13'] });
  const H = await page.evaluate(() => document.documentElement.scrollHeight - innerHeight);
  for (let yy = 0; yy <= H; yy += 40) {
    await page.evaluate((v) => scrollTo({ top: v, behavior: 'instant' }), yy);
    const shown = await page.evaluate(() => [...document.querySelectorAll('main > section')].filter((s) => {
      const el = s.id === 'hero' ? s.querySelector('.hero-pin') : s;
      const r = (s.id === 'hero' ? el : s.querySelector('.card, .reveal')).getBoundingClientRect();
      return +getComputedStyle(el).opacity > 0.35 && r.bottom > 0 && r.top < innerHeight;
    }).map((s) => s.id));
    assert.ok(shown.length <= 1, `at ${yy}px: ${shown.join(' + ')} both showing`);
  }
  assert.deepEqual(errors, []);
  await ctx.close();
});

await check('tap the brain to shake it', async () => {
  const { ctx, page, errors } = await open();
  assert.equal(await page.evaluate(() => window.__portfolio.core.shakeLevel()), 0);
  await page.mouse.click(640, 300);
  await page.waitForTimeout(100);
  const lvl = await page.evaluate(() => window.__portfolio.core.shakeLevel());
  assert.ok(lvl > 0, `shake level ${lvl}`);
  await page.waitForTimeout(1500);
  assert.equal(await page.evaluate(() => window.__portfolio.core.shakeLevel()), 0, 'shake settles');
  assert.deepEqual(errors, []);
  await ctx.close();
});

await check('uses the Blender brain; falls back to the generated one if it cannot load', async () => {
  const a = await open();
  assert.equal(await a.page.evaluate(() => window.__portfolio.brainSource), 'blender');
  assert.deepEqual(a.errors, []);
  await a.ctx.close();
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.route(/brain-points\.bin/, (r) => r.abort());
  await page.route(/fonts\./, (r) => r.abort());
  await page.goto(URL_);
  await page.waitForTimeout(600);
  assert.equal(await page.evaluate(() => window.__portfolio?.brainSource), 'generated');
  assert.deepEqual(errors, []);
  await ctx.close();
});

await check('work section: brain morphs into one career pose per role', async () => {
  const { ctx, page, errors } = await open();
  assert.equal(await page.evaluate(() => window.__portfolio.shapeCount), 8, 'brain + 3 poses + globe + agent + guide + tools');
  const goto = (pos) => page.evaluate(async (pos) => {
    const tops = ['hero', 'what', 'work', 'results', 'how', 'toolkit', 'contact'].map((id) => document.getElementById(id).offsetTop);
    const i = Math.floor(pos), f = pos - i;
    scrollTo(0, tops[i] + (tops[i + 1] - tops[i]) * f);
  }, pos);
  const [W0, W1] = await page.evaluate(async () => (await import('/src/choreography.js')).WORK_BAND);
  for (const role of [0, 1, 2]) {
    const pos = W0 + ((role + 0.5) * (W1 - W0)) / 3;
    await goto(pos);
    await page.waitForTimeout(900);
    const st = await page.evaluate(() => window.__portfolio.core.morphWeights());
    assert.ok(st[role + 1] > 0.99, `pos ${pos}: weights ${st}`);
    const active = await page.evaluate(() => [...document.querySelectorAll('.role')].findIndex((r) => r.classList.contains('is-active')));
    assert.equal(active, role, `pos ${pos}: active card ${active}`);
    const card = await page.locator('#work .card').boundingBox();
    assert.ok(card.y >= 0 && card.y + card.height <= 800, `pos ${pos}: work card off screen (${card.y}, ${card.height})`);
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/pose-${role + 1}.png` });
  }
  await goto(0);
  await page.waitForTimeout(900);
  assert.ok((await page.evaluate(() => window.__portfolio.core.morphWeights()))[4] > 0.99, 'snow globe again at the top');
  // How I work: the points become the agent at its laptop, whole.
  await page.evaluate(() => scrollTo({ top: window.__portfolio.scrollYForPos(4), behavior: 'instant' }));
  await page.waitForTimeout(900);
  const how = await page.evaluate(() => window.__portfolio.core.morphWeights());
  assert.ok(how[5] > 0.99, `how: weights ${how}`);
  assert.equal(await page.evaluate(() => window.__portfolio.frame().spread), 0, 'how: the agent is whole');
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/how-agent.png` });
  // Results: the consultant guiding customers; toolkit: the gears and tools. Whole at their stops.
  for (const [pos, slot, name] of [[3, 6, 'results-guide'], [5, 7, 'toolkit-tools']]) {
    await page.evaluate((p) => scrollTo({ top: window.__portfolio.scrollYForPos(p), behavior: 'instant' }), pos);
    await page.waitForTimeout(900);
    const w = await page.evaluate(() => window.__portfolio.core.morphWeights());
    assert.ok(w[slot] > 0.99, `${name}: weights ${w}`);
    assert.equal(await page.evaluate(() => window.__portfolio.frame().spread), 0, `${name}: whole`);
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/${name}.png` });
  }
  assert.deepEqual(errors, []);
  await ctx.close();
});

await check('opens on a snow globe; scrolling shakes it and the brain comes out', async () => {
  const { ctx, page, errors } = await open();
  const w = () => page.evaluate(() => window.__portfolio.core.morphWeights());
  const goto = (pos) => page.evaluate((pos) => {
    const tops = ['hero', 'what', 'work', 'results', 'how', 'toolkit', 'contact'].map((id) => document.getElementById(id).offsetTop);
    const i = Math.min(tops.length - 2, Math.floor(pos));
    scrollTo({ top: tops[i] + (tops[i + 1] - tops[i]) * (pos - i), behavior: 'instant' });
  }, pos);
  assert.ok((await w())[4] > 0.99, 'globe first');
  assert.equal(await page.evaluate(() => document.body.dataset.stage), 'globe');
  assert.ok(await page.locator('.tagline .t-globe').evaluate((e) => getComputedStyle(e).opacity === '1'), 'shake line shows');
  assert.ok(await page.locator('.backdrop-name').isVisible());
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/story-0-globe.png` });
  await goto(0.25);
  await page.waitForTimeout(300);
  assert.ok(await page.evaluate(() => window.__portfolio.frame().shake) > 0.8, 'shaking');
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/story-1-shake.png` });
  await goto(0.3);
  await page.waitForTimeout(250);
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/story-2-burst.png` });
  await goto(0.45);
  await page.waitForTimeout(1200);
  assert.ok((await w())[0] > 0.99, 'brain out');
  assert.equal(await page.evaluate(() => document.body.dataset.stage), 'brain');
  const tag = await page.locator('.tagline .t-brain').boundingBox();
  assert.ok(tag && tag.y > 0 && tag.y < 800, 'tagline still pinned on screen');
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/story-3-brain.png` });
  await goto(6);
  await page.waitForTimeout(1200);
  assert.ok((await w())[4] > 0.99, 'back into the globe at contact');
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/story-9-contact.png` });
  assert.deepEqual(errors, []);
  await ctx.close();
});

await check('desktop: click a role to jump to its pose', async () => {
  const { ctx, page, errors } = await open();
  await scrollTo(page, 'work');
  const role = page.locator('.role').nth(2);
  assert.equal(await role.getAttribute('tabindex'), '0', 'roles are focusable');
  await role.click();
  await page.waitForTimeout(2500); // smooth scroll, then the morph eases in
  const st = await page.evaluate(() => window.__portfolio.core.morphWeights());
  assert.ok(st[3] > 0.99, `weights ${st}`);
  assert.ok(await role.evaluate((el) => el.classList.contains('is-active')), 'third role active');
  // Keyboard: Enter on the first role goes back to its pose.
  await page.locator('.role').nth(0).focus();
  await page.keyboard.press('Enter');
  await page.waitForTimeout(2500);
  assert.ok((await page.evaluate(() => window.__portfolio.core.morphWeights()))[1] > 0.99, 'first pose after Enter');
  assert.deepEqual(errors, []);
  await ctx.close();
});

for (const [w, h] of [[1280, 800], [1440, 900]]) {
  await check(`desktop ${w}x${h}: the "what" network, the results guide and the toolkit sit whole in the right half`, async () => {
    const { ctx, page, errors } = await open({ viewport: { width: w, height: h } });
    await page.evaluate(() => scrollTo({ top: window.__portfolio.scrollYForPos(1), behavior: 'instant' }));
    await page.waitForTimeout(2500);
    const pts = await page.evaluate(async () => {
      const THREE = await import('/vendor/three.min.js');
      const { camera, core } = window.__portfolio;
      core.group.updateMatrixWorld();
      return core.centers().map((c) => {
        const v = new THREE.Vector3(...c).applyMatrix4(core.group.matrixWorld).project(camera);
        return [(v.x + 1) / 2, (1 - v.y) / 2];
      });
    });
    for (const [x, y] of pts) {
      assert.ok(x > 0.46 && x < 0.97, `cluster at x ${x.toFixed(2)} of the width`);
      assert.ok(y > 0.03 && y < 0.97, `cluster at y ${y.toFixed(2)} of the height`);
    }
    assert.ok(Math.abs(await page.evaluate(() => window.__portfolio.sceneShift()) - 0.22) < 1e-9, 'scene shifted right');
    // The results guide and the toolkit's tools sit whole right of their cards.
    for (const [id, pos] of [['results', 3], ['toolkit', 5]]) {
      await page.evaluate((p) => scrollTo({ top: window.__portfolio.scrollYForPos(p), behavior: 'instant' }), pos);
      await page.waitForTimeout(2500);
      const [box, cardRight] = await page.evaluate(async (id) => {
        const THREE = await import('/vendor/three.min.js');
        const { camera, core } = window.__portfolio;
        core.group.updateMatrixWorld();
        const pts = core.group.children.find((c) => c.isPoints).geometry.attributes.position;
        const v = new THREE.Vector3(), b = [1, 1, 0, 0];
        for (let i = 0; i < pts.count; i++) {
          v.fromBufferAttribute(pts, i).applyMatrix4(core.group.matrixWorld).project(camera);
          const x = (v.x + 1) / 2, y = (1 - v.y) / 2;
          b[0] = Math.min(b[0], x); b[1] = Math.min(b[1], y); b[2] = Math.max(b[2], x); b[3] = Math.max(b[3], y);
        }
        return [b, document.querySelector(`#${id} .card`).getBoundingClientRect().right / innerWidth];
      }, id);
      assert.ok(box[0] > cardRight && box[2] < 0.97, `${id}: figure x ${box[0].toFixed(2)}..${box[2].toFixed(2)}, card ends ${cardRight.toFixed(2)}`);
      assert.ok(box[1] > 0.03 && box[3] < 0.97, `${id}: figure y ${box[1].toFixed(2)}..${box[3].toFixed(2)}`);
    }
    assert.deepEqual(errors, []);
    await ctx.close();
  });
}

for (const [label, opts] of [['desktop', {}], ['portrait phone', { ...devices['iPhone 13'] }]]) {
  await check(`${label}: each card holds on screen for a stretch of scrolling, and the scene with it`, async () => {
    const { ctx, page, errors } = await open(opts);
    for (const id of ['what', 'results', 'how']) {
      // A card taller than the screen scrolls until its end shows, then holds.
      const top = await page.evaluate((id) => { const s = document.getElementById(id); return s.offsetTop + Math.max(0, s.querySelector('.pin').offsetHeight - innerHeight); }, id);
      await page.evaluate((y) => scrollTo({ top: y, behavior: 'instant' }), top);
      await page.waitForTimeout(1500); // let the card's reveal finish
      const seen = [];
      for (const dy of [0, 0.25, 0.5]) {
        await page.evaluate((y) => scrollTo({ top: y, behavior: 'instant' }), top + Math.round(dy * (await page.evaluate(() => innerHeight))));
        await page.waitForTimeout(150);
        seen.push(await page.evaluate((id) => [document.querySelector(`#${id} .card`).getBoundingClientRect().top, window.__portfolio.progress()], id));
      }
      const [first] = seen;
      for (const [y, p] of seen) {
        assert.ok(Math.abs(y - first[0]) < 2, `${id}: card moved ${first[0]} -> ${y}`);
        assert.ok(Math.abs(p - first[1]) < 1e-6, `${id}: scene moved ${first[1]} -> ${p}`);
      }
    }
    assert.deepEqual(errors, []);
    await ctx.close();
  });
}

await check('portrait phone: all three roles show, only the one on screen is open', async () => {
  const { ctx, page, errors } = await open({ ...devices['iPhone 13'] });
  for (const role of [0, 1, 2]) {
    await page.evaluate(async (i) => {
      const { rolePos } = await import('/src/choreography.js');
      scrollTo({ top: window.__portfolio.scrollYForPos(rolePos(i)), behavior: 'instant' });
    }, role);
    await page.waitForTimeout(900);
    const st = await page.evaluate(() => [...document.querySelectorAll('.role')].map((r) => [r.getBoundingClientRect().height > 0, r.querySelector('.role-more').getBoundingClientRect().height]));
    st.forEach(([shown, more], i) => {
      assert.ok(shown, `role ${i} hidden`);
      assert.ok(i === role ? more > 10 : more < 1, `role ${role} on screen: role ${i} detail height ${more}`);
    });
    assert.equal(await page.locator('.role-count b').innerText(), String(role + 1));
    assert.match(await page.locator('.role-next').innerText(), role < 2 ? /Scroll for the 20\d\d role/ : /what I delivered/);
    const card = await page.locator('#work .card').boundingBox();
    assert.ok(card.y >= 0 && card.y + card.height <= 844, `card off screen (${card.y}, ${card.height})`);
  }
  assert.deepEqual(errors, []);
  await ctx.close();
});

await check('top bar: LinkedIn and Resume pills, clear of the name on phones', async () => {
  for (const [label, opts] of [['desktop', {}], ['iPhone 13', devices['iPhone 13']], ['iPhone SE', devices['iPhone SE']]]) {
    const { ctx, page, errors } = await open(opts);
    const bar = page.locator('header.topbar');
    assert.ok(await bar.isVisible(), `${label}: top bar hidden`);
    const li = bar.locator('a', { hasText: 'LinkedIn' });
    assert.equal(await li.getAttribute('href'), 'https://www.linkedin.com/in/shaikidris03');
    assert.equal(await li.getAttribute('target'), '_blank');
    const cv = bar.locator('a', { hasText: 'Resume' });
    assert.equal(await cv.getAttribute('href'), 'assets/Shaik_Idris_Resume.pdf');
    assert.equal(await cv.getAttribute('download'), 'Shaik_Idris_Resume.pdf');
    if (label !== 'desktop') {
      await page.evaluate(() => scrollTo({ top: 0, behavior: 'instant' }));
      await page.waitForTimeout(200);
      const [b, rects] = await page.evaluate(() => {
        const r = document.createRange();
        r.selectNodeContents(document.querySelector('.backdrop-name > span'));
        const t = document.querySelector('.topbar').getBoundingClientRect();
        return [{ l: t.left, t: t.top, r: t.right, b: t.bottom }, [...r.getClientRects()].map((x) => ({ l: x.left, t: x.top, r: x.right, b: x.bottom }))];
      });
      assert.ok(rects.length > 0, 'name has text boxes');
      for (const n of rects) {
        const hit = n.l < b.r && n.r > b.l && n.t < b.b && n.b > b.t;
        assert.ok(!hit, `${label}: top bar ${JSON.stringify(b)} overlaps the name ${JSON.stringify(n)}`);
      }
    }
    assert.deepEqual(errors, []);
    await ctx.close();
  }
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
  // Clicking inside the dialog must not shake the scene.
  await dialog.locator('h3').click();
  assert.equal(await page.evaluate(() => window.__portfolio.core.shakeLevel()), 0, 'click in dialog shook the scene');
  await form.locator('[name="name"]').fill('Test Person');
  await form.locator('[name="email"]').fill('test@example.com');
  await form.locator('[name="message"]').fill('Hello there, shall we shake things up?');
  await form.locator('button[type="submit"]').click();
  await page.waitForFunction(() => /on its way/.test(document.querySelector('.contact-status')?.textContent || ''), null, { timeout: 3000 });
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
  const local = (u) => join(ROOT, decodeURIComponent(new URL(u, 'https://shaikidris7786.github.io/Portfolio/').pathname.replace(/^\/Portfolio\//, '')));
  const head = await page.evaluate(() => {
    const m = (sel) => document.head.querySelector(sel)?.getAttribute('content') ?? null;
    return {
      ogImage: m('meta[property="og:image"]'),
      ogUrl: m('meta[property="og:url"]'),
      ogTitle: m('meta[property="og:title"]'),
      twCard: m('meta[name="twitter:card"]'),
      twImage: m('meta[name="twitter:image"]'),
      canonical: document.head.querySelector('link[rel="canonical"]')?.href,
      icons: [...document.head.querySelectorAll('link[rel~="icon"], link[rel="apple-touch-icon"]')].map((l) => l.getAttribute('href')),
      manifest: document.head.querySelector('link[rel="manifest"]')?.getAttribute('href'),
      ld: JSON.parse(document.head.querySelector('script[type="application/ld+json"]').textContent),
    };
  });
  assert.match(head.ogImage, /^https:\/\/shaikidris7786\.github\.io\/Portfolio\/assets\//, `og:image ${head.ogImage}`);
  assert.ok(existsSync(local(head.ogImage)), `og:image file missing: ${head.ogImage}`);
  assert.equal(head.twImage, head.ogImage);
  assert.equal(head.twCard, 'summary_large_image');
  assert.equal(head.ogUrl, 'https://shaikidris7786.github.io/Portfolio/');
  assert.equal(head.canonical, 'https://shaikidris7786.github.io/Portfolio/');
  assert.match(head.ogTitle, /Shaik Idris/);
  assert.ok(head.icons.length >= 3, `icons ${head.icons}`);
  for (const href of [...head.icons, head.manifest]) {
    assert.ok(!href.startsWith('/') && !/^[a-z]+:/i.test(href), `icon/manifest path must be relative: ${href}`);
    assert.ok(existsSync(join(ROOT, href)), `missing ${href}`);
  }
  const manifest = JSON.parse(await readFile(join(ROOT, head.manifest), 'utf8'));
  assert.equal(manifest.short_name, 'Shaik Idris');
  assert.equal(manifest.theme_color, '#05060a');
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
  await page.locator('.topbar a[href*="linkedin"]').evaluate((a) => a.addEventListener('click', (e) => e.preventDefault()));
  await page.locator('.topbar a[href*="linkedin"]').click();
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
  await page.locator('.topbar a[href*="linkedin"]').click();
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
  for (const p of ['resume-download/top-bar', 'linkedin/top-bar', 'email/contact', 'section/hero', 'section/work', 'section/contact', 'contact-form/open', 'contact-form/sent']) {
    assert.ok(paths.includes(p), `missing ${p} in ${paths.join(', ')}`);
  }
  assert.equal(paths.filter((p) => p === 'section/work').length, 1, 'each section counted once');
  assert.deepEqual(errors, []);
  await ctx.close();
});

await check('contact: "shake" keeps its own fill, so it stays visible while it wiggles', async () => {
  const { ctx, page, errors } = await open();
  await scrollTo(page, 'contact');
  const st = await page.locator('#contact .shake').evaluate((el) => {
    const c = getComputedStyle(el);
    return [c.webkitBackgroundClip || c.backgroundClip, c.backgroundImage];
  });
  assert.equal(st[0], 'text');
  assert.match(st[1], /gradient/);
  assert.deepEqual(errors, []);
  await ctx.close();
});

await check('How I work: steps light up one by one while the card holds', async () => {
  const { ctx, page, errors } = await open();
  const lit = async (f) => {
    await page.evaluate((f) => {
      const s = document.getElementById('how'), pin = s.querySelector('.pin');
      const top = s.offsetTop + Math.max(0, pin.offsetHeight - innerHeight);
      const hold = s.offsetHeight - pin.offsetHeight;
      scrollTo({ top: top + hold * f, behavior: 'instant' });
    }, f);
    await page.waitForTimeout(200);
    return page.evaluate(() => [...document.querySelectorAll('#how .flow > li')].map((li) => li.classList.contains('is-on')));
  };
  assert.deepEqual(await lit(0.05), [true, false, false]);
  assert.deepEqual(await lit(0.5), [true, true, false]);
  assert.deepEqual(await lit(0.98), [true, true, true]);
  assert.deepEqual(errors, []);
  await ctx.close();
});

await browser.close();
server.close();
console.log(failures ? `# fail ${failures}` : '# pass all');
process.exit(failures ? 1 : 0);
