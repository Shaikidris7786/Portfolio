// Wires scroll position to the 3D agent core and reveals the page's content.
import { KEYFRAMES, scrollProgress, frameAt, snapFrame, GLOBE, cameraWeightsAt, rolePos, WORK_BAND } from './choreography.js';

const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
const sections = KEYFRAMES.map((k) => document.getElementById(k.id));
const LAST = sections.length - 1;
const roles = [...document.querySelectorAll('.role')];
const dots = [...document.querySelectorAll('.dots a')];

// Pinned sections (.panel--pinned): the card holds still for a stretch of
// scrolling once it arrives. A card taller than the screen pins with its
// end on screen, so it scrolls until it is all read, then holds.
const pins = sections.map((s) => s.querySelector(':scope > .pin'));
function placePins() {
  for (const p of pins) if (p) p.style.setProperty('--pin-top', `${Math.min(0, innerHeight - p.offsetHeight)}px`);
}
placePins();
addEventListener('resize', placePins);
addEventListener('load', placePins);
document.fonts?.ready.then(placePins);

// Where each section starts and where its hold ends (px). While the page is
// in [top, held] the scene stays on that section's stop.
function geometry() {
  const maxScroll = document.documentElement.scrollHeight - innerHeight;
  const tops = sections.map((s) => s.offsetTop);
  tops[LAST] = Math.min(tops[LAST], maxScroll);
  const held = sections.map((s, i) => {
    const p = pins[i];
    if (!p || i === LAST) return tops[i];
    const pinTop = Math.min(0, innerHeight - p.offsetHeight);
    return Math.min(tops[i + 1], Math.max(tops[i], tops[i] + s.offsetHeight - p.offsetHeight - pinTop));
  });
  return { tops, held };
}

// How far through section i's hold the page is (0..1); -1 if it has none.
function holdProgress(i, g = geometry()) {
  if (g.held[i] <= g.tops[i]) return -1;
  return Math.min(1, Math.max(0, (scrollY - g.tops[i]) / (g.held[i] - g.tops[i])));
}

// Scroll progress 0..1, piecewise per section so taller sections (phones)
// still line up with their camera stop; held stretches count as the stop.
function progress() {
  const y = scrollY;
  const { tops, held } = geometry();
  if (y >= tops[LAST]) return 1;
  for (let i = LAST - 1; i >= 0; i--) {
    if (y >= tops[i]) return (i + scrollProgress(y - held[i], tops[i + 1] - held[i])) / LAST;
  }
  return 0;
}

// Scroll position (px) for a section position: the inverse of progress().
function scrollYForPos(pos) {
  const { tops, held } = geometry();
  if (!(pos > 0)) return 0;
  if (pos >= LAST) return tops[LAST];
  const i = Math.floor(pos);
  if (pos === i) return tops[i];
  return held[i] + (tops[i + 1] - held[i]) * (pos - i);
}

function currentFrame() {
  const t = progress();
  return reducedMotion ? snapFrame(t) : frameAt(t);
}

// ---------- Page state (works with or without WebGL) ----------
let lastSection = '';
function syncPage(f) {
  // The section under the middle of the screen (the work section is tall).
  const mid = scrollY + innerHeight / 2;
  const id = (sections.findLast((sec) => sec.offsetTop <= mid) ?? sections[0]).id;
  // Globe or brain: which hero line shows.
  const m = f.morph ?? { a: 0, b: 0, k: 0 };
  const globeW = (m.a === GLOBE ? 1 - m.k : 0) + (m.b === GLOBE ? m.k : 0);
  const stage = globeW > 0.5 ? 'globe' : 'brain';
  if (document.body.dataset.stage !== stage) document.body.dataset.stage = stage;
  if (id !== lastSection) {
    lastSection = id;
    document.body.dataset.section = id;
    dots.forEach((d) => d.classList.toggle('is-active', d.dataset.for === id));
  }
  roles.forEach((r, i) => r.classList.toggle('is-active', f.role === i));
  syncRoleNav(f);
  syncReading();
  fadeSections();
}

// The work card's footer: which role of three, how far along, what's next.
const roleNav = document.querySelector('.role-nav');
const roleCount = roleNav?.querySelector('.role-count b');
const roleNext = roleNav?.querySelector('.role-next');
const roleRail = roleNav?.querySelector('.role-rail');
const whens = roles.map((r) => r.querySelector('.when')?.textContent.trim().split(/\s/)[0]);
let lastRole = null;
function syncRoleNav(f) {
  if (!roleNav) return;
  const pos = progress() * LAST;
  const r = f.role >= 0 ? f.role : pos > WORK_BAND[1] ? roles.length - 1 : 0;
  roleRail.style.setProperty('--roles', Math.min(1, Math.max(0, (pos - WORK_BAND[0]) / (WORK_BAND[1] - WORK_BAND[0]))).toFixed(3));
  if (r === lastRole) return;
  lastRole = r;
  roleCount.textContent = r + 1;
  roleNext.textContent = r < roles.length - 1 ? `Scroll for the ${whens[r + 1]} role` : 'Scroll on: what I delivered';
}

// Pinned cards: a thin line fills while the card holds.
function syncReading() {
  const g = geometry();
  sections.forEach((s, i) => {
    if (!pins[i]) return;
    const card = pins[i].querySelector('.card');
    const h = holdProgress(i, g);
    if (card) card.style.setProperty('--read', (h < 0 ? 0 : h).toFixed(3));
    // A step-by-step card (How I work) lights one step per third of the hold.
    const steps = card?.querySelectorAll('.flow > li');
    if (steps?.length) {
      const u = Math.max(0, h) * steps.length; // 0..n
      steps.forEach((li, k) => {
        li.classList.toggle('is-on', k === 0 || u >= k);
        li.style.setProperty('--fill', `${(Math.min(1, Math.max(0, u - k)) * 100).toFixed(1)}%`);
      });
    }
  });
}

// Each section fades out as its content leaves the top of the screen and in
// as it arrives from the bottom, so two sections never sit stacked together.
const fadeTargets = sections.map((sec) => {
  // The intro's text sits at the bottom of its pinned screen: fade it as soon
  // as the pin lets go.
  if (sec.id === 'hero') return { el: sec.querySelector('.hero-pin'), outAt: [0.95, 0.35], apply: [sec.querySelector('.hero-pin'), document.querySelector('.backdrop-name')] };
  // Portrait phones: the scene changes right above the card, so clear it sooner.
  const phone = innerWidth < 768 && innerHeight > innerWidth;
  return { el: sec.querySelector('.card, .reveal'), outAt: phone ? [0.85, 0.5] : [0.62, 0.25], apply: [sec] };
});
const clamp01 = (v) => Math.min(1, Math.max(0, v));
function fadeSections() {
  const vh = innerHeight;
  for (const { el, outAt, apply } of fadeTargets) {
    if (!el) continue;
    const r = el.getBoundingClientRect();
    // Fully shown while its bottom is below outAt[0] of the screen, gone by outAt[1].
    const out = clamp01((r.bottom - vh * outAt[1]) / (vh * (outAt[0] - outAt[1])));
    const inn = clamp01((vh * 0.95 - r.top) / (vh * 0.25));
    const o = Math.min(out, inn).toFixed(3);
    for (const a of apply) if (a && a.style.opacity !== o) a.style.opacity = o;
  }
}

const io = new IntersectionObserver((entries) => {
  for (const e of entries) if (e.isIntersecting) { e.target.classList.add('is-visible'); io.unobserve(e.target); }
}, { threshold: 0.15 });
document.querySelectorAll('.reveal').forEach((el) => io.observe(el));

document.getElementById('year').textContent = new Date().getFullYear();

// ---------- Roles: click (or Enter / Space) to jump to that role's pose ----------
roles.forEach((r, i) => {
  if (!r.hasAttribute('tabindex')) r.tabIndex = 0;
  if (!r.hasAttribute('role')) r.setAttribute('role', 'button');
  const go = () => scrollTo({ top: Math.round(scrollYForPos(rolePos(i))), behavior: reducedMotion ? 'instant' : 'smooth' });
  r.addEventListener('click', (e) => { if (!e.target.closest('a')) go(); });
  r.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' && e.key !== ' ' && e.key !== 'Spacebar') return;
    e.preventDefault();
    go();
  });
});

// ---------- Scroll direction ----------
// The globe only shakes and bursts on the way down; scrolling back up, the
// brain simply settles back into the globe.
let lastY = scrollY, downTarget = 1, down = 1;
addEventListener('scroll', () => {
  const d = scrollY - lastY;
  if (Math.abs(d) > 0.5) downTarget = d > 0 ? 1 : 0;
  lastY = scrollY;
}, { passive: true });

// ---------- Say "Shaik" ----------
const sayBtn = document.querySelector('.say-btn');
if (sayBtn && 'speechSynthesis' in window) {
  sayBtn.addEventListener('click', () => {
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance('Shake'); // Shaik is said like "shake"
    u.lang = 'en-US'; u.rate = 0.85;
    speechSynthesis.speak(u);
  });
} else if (sayBtn) sayBtn.hidden = true;

// ---------- 3D ----------
async function start3D() {
  const canvas = document.getElementById('scene');
  const THREE = await import('../vendor/three.min.js');
  const { createAgentCore, decodePoints, decodeMesh, decodeShapes } = await import('./agentCore.js');

  const renderer = new THREE.WebGLRenderer({ canvas, antialias: innerWidth >= 768, alpha: true, powerPreference: 'high-performance' });
  const pixelRatio = () => Math.min(devicePixelRatio || 1, 2);
  renderer.setPixelRatio(pixelRatio());
  renderer.setSize(innerWidth, innerHeight, false);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(45, innerWidth / innerHeight, 0.05, 100);

  const small = innerWidth < 768;
  const nodeCount = small ? 1400 : 3200;
  // The brain modelled in Blender (tools/brain.py); the generated one if it can't load.
  const load = async (name, decode) => {
    try {
      const res = await fetch(new URL(`../assets/${name}`, import.meta.url));
      return res.ok ? decode(await res.arrayBuffer()) : null;
    } catch { return null; }
  };
  const [nodes, mesh, shapes] = await Promise.all([
    load('brain-points.bin', (b) => decodePoints(b, nodeCount)),
    load('brain-mesh.bin', decodeMesh),
    load('shapes.bin', (b) => decodeShapes(b, nodeCount)), // career poses, see tools/shapes.py
  ]);
  const brainSource = nodes ? 'blender' : 'generated';
  // Desktop figures have over twice the points of a phone's, packed into the
  // same outline: keep them soft so they glow beside the text, not glare.
  const core = createAgentCore(THREE, {
    nodeCount, maxEdges: small ? 2000 : 5000, reducedMotion, pixelRatio: pixelRatio(), nodes, mesh, shapes: nodes ? shapes : null,
    poseGlow: small ? 1.4 : 0.8,
  });
  scene.add(core.group);

  const mouse = { x: 0, y: 0 };
  if (!reducedMotion) {
    addEventListener('pointermove', (e) => {
      mouse.x = (e.clientX / innerWidth) * 2 - 1;
      mouse.y = (e.clientY / innerHeight) * 2 - 1;
    }, { passive: true });
  }

  // Portrait phones: how close the camera comes (smaller = bigger scene), and
  // how the career figures are framed above their card.
  const PHONE_FIT = 0.78;
  // (back 0.1: the desktop work view moved in from 9.5 to 8.6; phones keep the old framing.)
  const PHONE_WHAT = { back: 0.45, down: -1.2 };
  const PHONE_POSE = { lower: 0, back: 0.1 };
  // Portrait phones stack the cards at the bottom, so render the scene
  // shifted up into the free space above them. The intro has no card (just
  // the name on top and a line at the bottom), so the lift eases in only
  // once the brain is out.
  // Everywhere else the text sits in a left column, so the whole image is
  // shifted right: the scene's centre lands at (0.5 + SCENE_SHIFT) of the
  // width in every section. Keyframes stay centred on what they show.
  const SCENE_SHIFT = 0.22;
  const isPortraitPhone = () => innerWidth < 768 && innerHeight > innerWidth;
  let lift = -1, shift = -1;
  function layoutView() {
    let wantLift = 0, wantShift = 0;
    if (isPortraitPhone()) {
      const t = Math.min(1, Math.max(0, (progress() * LAST - 0.5) / 0.4));
      wantLift = 0.04 + 0.16 * t * t * (3 - 2 * t);
    } else wantShift = SCENE_SHIFT;
    if (Math.abs(wantLift - lift) < 1e-4 && wantShift === shift) return;
    lift = wantLift; shift = wantShift;
    camera.setViewOffset(innerWidth, innerHeight, -innerWidth * shift, innerHeight * lift, innerWidth, innerHeight);
    camera.updateProjectionMatrix();
  }
  layoutView();

  function onResize() {
    camera.aspect = innerWidth / innerHeight;
    lift = shift = -1; // the screen size changed: recompute the offset
    layoutView();
    camera.updateProjectionMatrix();
    renderer.setPixelRatio(pixelRatio());
    renderer.setSize(innerWidth, innerHeight, false);
    core.setPixelRatio(pixelRatio());
  }
  addEventListener('resize', onResize);

  // The contact globe's size (world units): glass top to base bottom, and width.
  const GLOBE_H = 4.65, GLOBE_MID = 0.175, GLOBE_W = 4.3;
  const sayLine = document.querySelector('#contact .say');
  // Figures that stand whole above their pinned card on a portrait phone
  // (tools/shapes.py fits each into 4.6 x 4.4, centred): the results guide
  // (wide and short), the How I work agent, the toolkit's gears and tools.
  // `top`/`floor` bound the band they get (fractions of the screen height).
  // `strip`: the card covers most of the screen once pinned, so the figure
  // follows the card's top as it rises and ends small in the strip above it
  // (if that strip is at least this tall; else it ends behind the card).
  const PHONE_FIGURES = [
    { id: 'results', h: 3.35, w: 4.4, top: 0.075, floor: 0.34 },
    { id: 'how', h: 4.6, w: 4.4, top: 0.075, floor: 0.3 },
    { id: 'toolkit', h: 4.6, w: 4.3, top: 0.075, floor: 0.42, strip: 0.15 },
  ].map((f) => ({ ...f, i: KEYFRAMES.findIndex((k) => k.id === f.id), card: document.querySelector(`#${f.id} .card`) }));
  const figCam = new THREE.Vector3(), figTarget = new THREE.Vector3();
  const phoneCam = new THREE.Vector3(), phoneTarget = new THREE.Vector3();
  const { MathUtils } = THREE;
  // Where the camera wants to be for frame f.
  const wantCam = new THREE.Vector3();
  const wantTarget = new THREE.Vector3();
  const lookAt = new THREE.Vector3();
  let behind = 0; // 0..1: how far a card covers the figure on show (phones)
  function desired(f) {
    wantCam.fromArray(f.cam);
    wantTarget.fromArray(f.target);
    if (isPortraitPhone()) {
      // Career poses: raise the figure above the pinned card and frame it large.
      const w = cameraWeightsAt(progress() * LAST);
      const p = w[KEYFRAMES.findIndex((k) => k.id === 'work')];
      wantCam.y -= PHONE_POSE.lower * p;
      wantTarget.y -= PHONE_POSE.lower * p;
      wantCam.sub(wantTarget).multiplyScalar(1 + PHONE_POSE.back * p).add(wantTarget);
      // Top view: pull back and move the network down so every cluster sits
      // between the top edge and the card. (Overhead, screen-up is world -z.)
      const wv = w[KEYFRAMES.findIndex((k) => k.id === 'what')];
      wantCam.sub(wantTarget).multiplyScalar(1 + PHONE_WHAT.back * wv).add(wantTarget);
      wantCam.z -= PHONE_WHAT.down * wv;
      wantTarget.z -= PHONE_WHAT.down * wv;
    }
    // Narrow screens: back the camera off so the core still fits.
    // Short landscape phones: shrink the scene so text below it stays clear.
    const fit = Math.max(1, (isPortraitPhone() ? PHONE_FIT : 0.95) / camera.aspect, innerHeight < 500 ? 1.45 : 1);
    if (fit > 1) wantCam.sub(wantTarget).multiplyScalar(fit).add(wantTarget);
    // Results, How I work and the toolkit on a phone: the figure stands whole
    // between the top bar and the card, as big as fits.
    if (isPortraitPhone()) {
      const w = cameraWeightsAt(progress() * LAST);
      // Neighbouring figures blend by their camera weights.
      let sum = 0, cover = 0;
      figTarget.set(0, 0, 0); figCam.set(0, 0, 0);
      for (const fig of PHONE_FIGURES) {
        const h = w[fig.i];
        if (!(h > 0) || !fig.card) continue;
        // Where the card's top sits once it is pinned (not where it is now, as
        // it scrolls in), so the framing holds still through the move. A card
        // taller than the screen covers it all once pinned: the figure gets
        // the top band (fig.floor) for the moment before the card arrives.
        const pin = fig.card.closest('.pin');
        const cardTop = pin ? Math.min(0, innerHeight - pin.offsetHeight) + fig.card.getBoundingClientRect().top - pin.getBoundingClientRect().top : innerHeight / 2;
        let bottom = Math.max(fig.floor, cardTop / innerHeight);
        if (fig.strip) {
          const pinned = cardTop / innerHeight, live = fig.card.getBoundingClientRect().top / innerHeight;
          bottom = Math.max(pinned >= fig.strip ? pinned : fig.floor, live);
        }
        bottom = Math.min(0.75, bottom);
        const top = fig.top, margin = bottom - top < 0.25 ? 0.008 : 0.025, L = Math.max(0, lift);
        const tan = Math.tan(MathUtils.degToRad(camera.fov / 2));
        const H = Math.max(fig.h / (bottom - top - 2 * margin), (fig.w * 1.1) / camera.aspect); // visible height, world units
        const ty = -(0.5 - L - (top + bottom) / 2) * H;
        // How much of the figure's band the card covers right now (the tall
        // results card passes right over it): the scene dims behind the text.
        const live = fig.card.getBoundingClientRect();
        const over = Math.min(bottom, live.bottom / innerHeight) - Math.max(top, live.top / innerHeight);
        cover = Math.max(cover, h * Math.min(1, Math.max(0, over / (bottom - top))));
        figTarget.y += ty * h;
        figCam.y += ty * h; figCam.z += (H / (2 * tan)) * h;
        sum += h;
      }
      if (sum > 0) {
        wantTarget.lerp(figTarget.divideScalar(sum), sum);
        wantCam.lerp(figCam.divideScalar(sum), sum);
      }
      behind = cover;
    } else behind = 0;
    // Contact on a phone: fill the space above the text with the globe, as
    // big as fits, whatever the screen's shape.
    const c = isPortraitPhone() ? cameraWeightsAt(progress() * LAST)[LAST] : 0;
    if (c > 0 && sayLine) {
      const band = Math.min(0.62, Math.max(0.3, sayLine.getBoundingClientRect().top / innerHeight));
      const margin = 0.03, L = Math.max(0, lift);
      const tan = Math.tan(MathUtils.degToRad(camera.fov / 2));
      const H = Math.max(GLOBE_H / (band - 2 * margin), (GLOBE_W * 1.08) / camera.aspect); // visible height, world units
      const ty = GLOBE_MID - (0.5 - L - band / 2) * H;
      wantTarget.lerp(phoneTarget.set(0, ty, 0), c);
      wantCam.lerp(phoneCam.set(0, ty, H / (2 * tan)), c);
    }
  }

  let first = true;
  const clock = { start: performance.now() };
  function tick(now) {
    const f = currentFrame();
    down += (downTarget - down) * 0.12;
    f.shake *= down;
    f.dir = down;
    syncPage(f);
    layoutView();
    desired(f);
    if (reducedMotion || first) {
      camera.position.copy(wantCam);
      lookAt.copy(wantTarget);
      first = false;
    } else {
      wantCam.x += mouse.x * 0.3;
      wantCam.y -= mouse.y * 0.3;
      camera.position.lerp(wantCam, 0.08);
      lookAt.lerp(wantTarget, 0.08);
    }
    camera.lookAt(lookAt);
    const op = (1 - 0.75 * behind).toFixed(2);
    if (canvas.style.opacity !== op) canvas.style.opacity = op;
    core.update((now - clock.start) / 1000, f);
    renderer.render(scene, camera);
    requestAnimationFrame(tick);
  }
  requestAnimationFrame(tick);

  // Tap or click the intro or contact screen (not a link or card) to shake it.
  addEventListener('click', (e) => {
    if (e.target.closest('a, .card, button')) return;
    if (['hero', 'contact'].includes(document.body.dataset.section)) core.shake();
  });
  addEventListener('keydown', (e) => { if (e.key === 's' && !e.metaKey && !e.ctrlKey) core.shake(); });

  window.__portfolio = { camera, renderer, core, nodeCount, brainSource, shapeCount: core.shapeCount, progress, frame: currentFrame, scrollYForPos, sceneShift: () => shift };
}

function fallback(err) {
  document.documentElement.classList.add('no-webgl');
  if (err) console.warn('3D scene unavailable, showing static background.', err);
  const onScroll = () => syncPage(currentFrame());
  addEventListener('scroll', onScroll, { passive: true });
  onScroll();
  window.__portfolio = { progress, frame: currentFrame, scrollYForPos };
}

function webglAvailable() {
  try {
    const c = document.createElement('canvas');
    return !!(c.getContext('webgl2') || c.getContext('webgl'));
  } catch { return false; }
}

syncPage(currentFrame());
if (webglAvailable()) start3D().catch(fallback);
else fallback();
