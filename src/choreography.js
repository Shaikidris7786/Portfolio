// Pure scroll → camera math. No DOM, no Three.js: unit-tested in Node.
//
// Each keyframe is a camera "stop" for one page section. Scroll progress t
// (0..1) places the camera between adjacent stops with smoothstep easing.

export const KEYFRAMES = [
  // Front view: the whole core, name behind it.
  { id: 'hero',    cam: [0, 0.3, 8],     target: [0, -0.55, 0],   spread: 0,   focus: -1, glow: 0 },
  // Top view: the core opens into a network.
  { id: 'what',    cam: [-2.4, 12, 0.01], target: [-2.4, 0, 0],   spread: 1,   focus: -1, glow: 0 },
  // Travel to the clusters — the "other peaks".
  { id: 'work',    cam: [6, 1.5, 5],     target: [3.5, 0, 0], spread: 1,   focus: 0,  glow: 0 },
  // Close-up on a single node.
  { id: 'how',     cam: [3.6, 0.4, 1.4], target: [3.5, 0, 0], spread: 1,   focus: 0,  glow: 1 },
  // Pull far back: small and calm.
  { id: 'contact', cam: [0, 2, 24],      target: [0, -6, 0],   spread: 0,   focus: -1, glow: 0 },
];

const LAST = KEYFRAMES.length - 1;

const clamp01 = (v) => (Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : v === Infinity ? 1 : 0);
const smooth = (x) => x * x * (3 - 2 * x);
const mix = (a, b, k) => a.map((v, i) => v + (b[i] - v) * k);

export function scrollProgress(scrollY, maxScroll) {
  if (!(maxScroll > 0)) return 0;
  return clamp01(scrollY / maxScroll);
}

// Progress (0..1) through the band of scroll that belongs to section i.
function localProgress(t, i) {
  const half = 0.5 / LAST;
  const start = Math.max(0, i / LAST - half);
  const end = Math.min(1, i / LAST + half);
  return clamp01((t - start) / (end - start));
}

function keyframeFrame(i, t) {
  const k = KEYFRAMES[i];
  return { cam: [...k.cam], target: [...k.target], spread: k.spread, glow: k.glow, focus: k.focus, section: i, local: localProgress(t, i) };
}

export function frameAt(t) {
  t = clamp01(t);
  const pos = t * LAST;
  const i = Math.min(Math.floor(pos), LAST - 1);
  const k = smooth(pos - i);
  if (k === 0) return keyframeFrame(i, t);
  if (k === 1) return keyframeFrame(i + 1, t);
  const a = KEYFRAMES[i];
  const b = KEYFRAMES[i + 1];
  const section = Math.round(pos);
  return {
    cam: mix(a.cam, b.cam, k),
    target: mix(a.target, b.target, k),
    spread: a.spread + (b.spread - a.spread) * k,
    glow: a.glow + (b.glow - a.glow) * k,
    focus: KEYFRAMES[section].focus,
    section,
    local: localProgress(t, section),
  };
}

export function snapFrame(t) {
  t = clamp01(t);
  return keyframeFrame(Math.round(t * LAST), t);
}
