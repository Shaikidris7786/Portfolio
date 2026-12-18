// Wires scroll position to the 3D agent core and reveals the page's content.
import { KEYFRAMES, scrollProgress, frameAt, snapFrame, GLOBE, crossedStop } from './choreography.js';

const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
const sections = KEYFRAMES.map((k) => document.getElementById(k.id));
const LAST = sections.length - 1;
const roles = [...document.querySelectorAll('.role')];
const dots = [...document.querySelectorAll('.dots a')];

// Scroll progress 0..1, piecewise per section so taller sections (phones)
// still line up with their camera stop.
function progress() {
  const y = scrollY;
  const tops = sections.map((s) => s.offsetTop);
  const maxScroll = document.documentElement.scrollHeight - innerHeight;
  tops[LAST] = Math.min(tops[LAST], maxScroll);
  if (y >= tops[LAST]) return 1;
  for (let i = LAST - 1; i >= 0; i--) {
    if (y >= tops[i]) return (i + scrollProgress(y - tops[i], tops[i + 1] - tops[i])) / LAST;
  }
  return 0;
}

// Scroll position (px) for a section position: the inverse of progress().
function scrollYFor(pos) {
  const tops = sections.map((s) => s.offsetTop);
  tops[LAST] = Math.min(tops[LAST], document.documentElement.scrollHeight - innerHeight);
  const i = Math.min(LAST - 1, Math.max(0, Math.floor(pos)));
  return tops[i] + (tops[i + 1] - tops[i]) * (pos - i);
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
}

const io = new IntersectionObserver((entries) => {
  for (const e of entries) if (e.isIntersecting) { e.target.classList.add('is-visible'); io.unobserve(e.target); }
}, { threshold: 0.15 });
document.querySelectorAll('.reveal').forEach((el) => io.observe(el));

document.getElementById('year').textContent = new Date().getFullYear();

// ---------- Scroll stops ----------
// When your own scrolling (wheel, touch, keys) passes a key moment, the page
// settles on it and holds briefly, with a thin bar filling across the top,
// then lets you carry on. Jumps from the dots or the scrollbar are not held.
const HOLD_MS = 1600;
const holdBar = document.createElement('div');
holdBar.className = 'hold-bar';
holdBar.setAttribute('aria-hidden', 'true');
document.body.append(holdBar);
const stops = { enabled: true, holdingAt: null, holds: 0 };
let lastInput = -1e9, lastPos = progress() * LAST, holdY = 0, holdUntil = 0;
const SCROLL_KEYS = new Set(['ArrowDown', 'ArrowUp', 'PageDown', 'PageUp', ' ', 'Spacebar', 'Home', 'End']);
const userInput = (e) => {
  if (e.type === 'keydown' && (!SCROLL_KEYS.has(e.key) || e.target.closest?.('input, textarea, [contenteditable]'))) return;
  if (stops.holdingAt !== null && e.cancelable) { e.preventDefault(); return; } // swallow input while holding
  lastInput = performance.now();
};
addEventListener('wheel', userInput, { passive: false });
addEventListener('touchmove', userInput, { passive: false });
addEventListener('keydown', userInput);
function release() {
  stops.holdingAt = null;
  document.body.classList.remove('is-holding');
  lastPos = progress() * LAST;
}
addEventListener('scroll', () => {
  const now = performance.now();
  if (stops.holdingAt !== null) {
    if (now >= holdUntil) release();
    else if (Math.abs(scrollY - holdY) > 1) scrollTo({ top: holdY, behavior: 'instant' });
    return;
  }
  const pos = progress() * LAST;
  const byUser = now - lastInput < 400;
  const stop = stops.enabled && byUser ? crossedStop(lastPos, pos) : null;
  lastPos = pos;
  if (stop === null) return;
  stops.holdingAt = stop;
  stops.holds++;
  holdY = Math.round(scrollYFor(stop));
  holdUntil = now + HOLD_MS;
  lastPos = stop;
  scrollTo({ top: holdY, behavior: 'instant' });
  document.body.classList.remove('is-holding');
  void holdBar.offsetWidth; // restart the bar's fill
  document.body.classList.add('is-holding');
  setTimeout(() => { if (stops.holdingAt === stop) release(); }, HOLD_MS);
}, { passive: true });
window.__stops = stops;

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
  const core = createAgentCore(THREE, { nodeCount, maxEdges: small ? 2000 : 5000, reducedMotion, pixelRatio: pixelRatio(), nodes, mesh, shapes: nodes ? shapes : null });
  scene.add(core.group);

  const mouse = { x: 0, y: 0 };
  if (!reducedMotion) {
    addEventListener('pointermove', (e) => {
      mouse.x = (e.clientX / innerWidth) * 2 - 1;
      mouse.y = (e.clientY / innerHeight) * 2 - 1;
    }, { passive: true });
  }

  // Portrait phones stack the cards at the bottom, so render the scene
  // shifted up into the free space above them. The intro has no card (just
  // the name on top and a line at the bottom), so the lift eases in only
  // once the brain is out.
  const isPortraitPhone = () => innerWidth < 768 && innerHeight > innerWidth;
  let lift = -1;
  function layoutView() {
    if (!isPortraitPhone()) { lift = -1; camera.clearViewOffset(); return; }
    const t = Math.min(1, Math.max(0, (progress() * LAST - 0.5) / 0.4));
    const want = 0.04 + 0.16 * t * t * (3 - 2 * t);
    if (Math.abs(want - lift) < 1e-4) return;
    lift = want;
    camera.setViewOffset(innerWidth, innerHeight, 0, innerHeight * lift, innerWidth, innerHeight);
    camera.updateProjectionMatrix();
  }
  layoutView();

  function onResize() {
    camera.aspect = innerWidth / innerHeight;
    lift = -1; // the screen size changed: recompute the offset
    layoutView();
    camera.updateProjectionMatrix();
    renderer.setPixelRatio(pixelRatio());
    renderer.setSize(innerWidth, innerHeight, false);
    core.setPixelRatio(pixelRatio());
  }
  addEventListener('resize', onResize);

  // Where the camera wants to be for frame f.
  const wantCam = new THREE.Vector3();
  const wantTarget = new THREE.Vector3();
  const lookAt = new THREE.Vector3();
  function desired(f) {
    wantCam.fromArray(f.cam);
    wantTarget.fromArray(f.target);
    // The "what" stop is framed off-centre to clear a side card on wide
    // screens; on portrait phones the card is below, so re-centre it.
    if (isPortraitPhone()) {
      const pos = progress() * LAST;
      const w = Math.max(0, 1 - Math.abs(pos - 1));
      wantCam.x += 2.4 * w;
      wantTarget.x += 2.4 * w;
      // Same for the proof stop: the brain sits above the card, centred.
      const wp = Math.max(0, 1 - Math.abs(pos - 4));
      wantCam.x += 5.3 * wp;
      wantTarget.x += 4.9 * wp;
      // Career poses: centre the figure, raise it above the pinned card, pull back.
      const p = Math.min(1, Math.max(0, Math.min((pos - 1.5) / 0.4, (3 - pos) / 0.28)));
      wantCam.x -= 2.6 * p;
      wantTarget.x -= 2.6 * p;
      wantCam.y -= 2.4 * p;
      wantTarget.y -= 2.4 * p;
      wantCam.sub(wantTarget).multiplyScalar(1 + 0.55 * p).add(wantTarget);
    }
    // Narrow screens: back the camera off so the core still fits.
    // Short landscape phones: shrink the scene so text below it stays clear.
    const fit = Math.max(1, 0.95 / camera.aspect, innerHeight < 500 ? 1.45 : 1);
    if (fit > 1) wantCam.sub(wantTarget).multiplyScalar(fit).add(wantTarget);
  }

  let first = true;
  const clock = { start: performance.now() };
  function tick(now) {
    const f = currentFrame();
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

  window.__portfolio = { camera, renderer, core, nodeCount, brainSource, shapeCount: core.shapeCount, progress, frame: currentFrame };
}

function fallback(err) {
  document.documentElement.classList.add('no-webgl');
  if (err) console.warn('3D scene unavailable, showing static background.', err);
  const onScroll = () => syncPage(currentFrame());
  addEventListener('scroll', onScroll, { passive: true });
  onScroll();
  window.__portfolio = { progress, frame: currentFrame };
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
