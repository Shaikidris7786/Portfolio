// Pure scroll → camera math. No DOM, no Three.js: unit-tested in Node.
//
// Each keyframe is a camera "stop" for one page section. Scroll progress t
// (0..1) places the camera between adjacent stops with smoothstep easing.

export const KEYFRAMES = [
  // Front view: the whole core, name behind it.
  { id: 'hero',    cam: [0, 0.3, 11],    target: [0, -0.05, 0],   spread: 0,   focus: -1, glow: 0 },
  // Top view: the core opens into a network.
  { id: 'what',    cam: [-2.4, 12, 0.01], target: [-2.4, 0, 0],   spread: 1,   focus: -1, glow: 0 },
  // Career: the points morph into a figure, one pose per role.
  { id: 'work',    cam: [2.6, 0.5, 9.5], target: [2.6, -0.1, 0], spread: 0, focus: -1, glow: 0 },
  // Close-up on a single node.
  { id: 'how',     cam: [3.6, 0.4, 1.4], target: [3.5, 0, 0], spread: 1,   focus: 0,  glow: 1 },
  // Proof: the brain whole again, on the right of the results card.
  { id: 'proof',   cam: [-5.3, 1.2, 13], target: [-4.9, 0.1, 0], spread: 0, focus: -1, glow: 0 },
  // Pull far back: small and calm.
  { id: 'contact', cam: [0, 2, 24],      target: [0, -6, 0],   spread: 0,   focus: -1, glow: 0 },
];

const LAST = KEYFRAMES.length - 1;

// Spread (how far the brain is split into clusters), by section position:
// open for the top view, closed while the career poses show, open again for
// the close-up, closed for the proof and contact.
const SPREAD = [[0, 0], [0.62, 0], [1, 1], [1.85, 0], [2.7, 0], [3, 1], [3.85, 0], [5, 0]];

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

function spreadAt(pos) {
  for (let i = 1; i < SPREAD.length; i++) {
    const [p0, s0] = SPREAD[i - 1], [p1, s1] = SPREAD[i];
    if (pos <= p1) return s0 + (s1 - s0) * smooth(clamp01((pos - p0) / (p1 - p0)));
  }
  return 0;
}

// Which shapes show: 0 brain, 1..3 the career poses (oldest role first),
// 4 the snow globe. Returns { a, b, k }: shape a blended toward shape b by k.
export const GLOBE = 4;
// The page opens on a snow globe; scrolling shakes it (SHAKE_*) and the brain
// bursts out (GLOBE_OPEN). On the contact screen the brain settles back into
// the globe (GLOBE_CLOSE).
const GLOBE_OPEN = [0.25, 0.43]; // after the shake peaks; the intro is pinned until about 0.55
const GLOBE_CLOSE = [4.4, 4.9];
const SHAKE_UP = [0.04, 0.12], SHAKE_DOWN = [0.27, 0.36];

function shakeAt(pos) {
  if (pos <= SHAKE_UP[0] || pos >= SHAKE_DOWN[1]) return 0;
  if (pos < SHAKE_UP[1]) return smooth((pos - SHAKE_UP[0]) / (SHAKE_UP[1] - SHAKE_UP[0]));
  if (pos <= SHAKE_DOWN[0]) return 1;
  return 1 - smooth((pos - SHAKE_DOWN[0]) / (SHAKE_DOWN[1] - SHAKE_DOWN[0]));
}

// The work section is tall and its card stays pinned while the roles scroll
// past: WORK_BAND is that pinned stretch, in section positions.
export const WORK_BAND = [2.0, 2.65];
const [WORK_START, WORK_END] = WORK_BAND;
const MORPH = 0.3; // each pose morphs into the next over the last 30% of its third
const MORPH_IN = 1.35; // the brain starts turning into the first pose here
function morphAt(pos) {
  if (pos < GLOBE_OPEN[0]) return { a: GLOBE, b: GLOBE, k: 0 };
  if (pos < GLOBE_OPEN[1]) return { a: GLOBE, b: 0, k: smooth((pos - GLOBE_OPEN[0]) / (GLOBE_OPEN[1] - GLOBE_OPEN[0])) };
  if (pos >= GLOBE_CLOSE[1]) return { a: GLOBE, b: GLOBE, k: 0 };
  if (pos > GLOBE_CLOSE[0]) return { a: 0, b: GLOBE, k: smooth((pos - GLOBE_CLOSE[0]) / (GLOBE_CLOSE[1] - GLOBE_CLOSE[0])) };
  if (pos <= 1 || pos >= 3) return { a: 0, b: 0, k: 0 };
  if (pos < WORK_START) return { a: 0, b: 1, k: smooth(clamp01((pos - MORPH_IN) / (WORK_START - 0.1 - MORPH_IN))) };
  if (pos > WORK_END) return { a: 3, b: 0, k: smooth((pos - WORK_END) / (3 - WORK_END)) };
  const u = ((pos - WORK_START) / (WORK_END - WORK_START)) * 3; // 0..3
  const i = Math.min(2, Math.floor(u));
  const f = u - i;
  if (i < 2 && f > 1 - MORPH) return { a: i + 1, b: i + 2, k: smooth((f - (1 - MORPH)) / MORPH) };
  return { a: i + 1, b: i + 1, k: 0 };
}

// Camera timeline: [section position, keyframe index]. The camera reaches the
// work view before the first pose shows and holds it through all three.
const CAMERA = [[0, 0], [0.6, 0], [1, 1], [1.9, 2], [2.72, 2], [3, 3], [4, 4], [5, 5]];
function cameraAt(pos) {
  for (let i = 1; i < CAMERA.length; i++) {
    const [p0, k0] = CAMERA[i - 1], [p1, k1] = CAMERA[i];
    if (pos <= p1) {
      const k = smooth(clamp01((pos - p0) / (p1 - p0)));
      return { cam: mix(KEYFRAMES[k0].cam, KEYFRAMES[k1].cam, k), target: mix(KEYFRAMES[k0].target, KEYFRAMES[k1].target, k) };
    }
  }
  return { cam: [...KEYFRAMES[LAST].cam], target: [...KEYFRAMES[LAST].target] };
}

function roleAt(pos) {
  if (pos < WORK_START || pos > WORK_END) return -1;
  return Math.min(2, Math.floor(((pos - WORK_START) / (WORK_END - WORK_START)) * 3));
}

function keyframeFrame(i, t) {
  const k = KEYFRAMES[i];
  const pos = t * LAST;
  return { cam: [...k.cam], target: [...k.target], spread: spreadAt(pos), glow: k.glow, focus: k.focus, section: i, local: localProgress(t, i), morph: morphAt(pos), role: roleAt(pos), shake: shakeAt(pos) };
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
    ...cameraAt(pos),
    spread: spreadAt(pos),
    glow: a.glow + (b.glow - a.glow) * k,
    focus: KEYFRAMES[section].focus,
    section,
    local: localProgress(t, section),
    morph: morphAt(pos),
    role: roleAt(pos),
    shake: shakeAt(pos),
  };
}

export function snapFrame(t) {
  t = clamp01(t);
  const i = Math.round(t * LAST);
  const f = keyframeFrame(i, t);
  // Hold the stop's own values; in the work section, hold the current role's pose.
  f.spread = spreadAt(i);
  f.role = roleAt(t * LAST);
  f.morph = f.role >= 0 ? { a: f.role + 1, b: f.role + 1, k: 0 } : morphAt(i);
  f.shake = 0;
  return f;
}

// Scroll stops: where the page pauses briefly so each moment lands. In
// section positions: the brain out of the globe, the top view, each career
// pose, the close-up and the proof.
const [WS, WE] = WORK_BAND;
export const STOPS = [0.5, 1, WS + (WE - WS) / 6, WS + (WE - WS) / 2, WS + (WE - WS) * 5 / 6, 3, 4];

// The first stop passed when scrolling from section position `from` to `to`
// (either direction), or null. A stop you are sitting on is not passed again.
export function crossedStop(from, to, stops = STOPS) {
  if (!Number.isFinite(from) || !Number.isFinite(to) || from === to) return null;
  const down = to > from;
  const passed = stops.filter((s) => (down ? s > from && s <= to : s < from && s >= to));
  if (!passed.length) return null;
  return down ? Math.min(...passed) : Math.max(...passed);
}
