// Pure scroll → camera math. No DOM, no Three.js: unit-tested in Node.
//
// Each keyframe is a camera "stop" for one page section. Scroll progress t
// (0..1) places the camera between adjacent stops with smoothstep easing.

// Keyframes are object-centred: the target is the thing on show. Where it
// lands on screen is the renderer's job (main.js shifts the whole image to
// the right of the text column on wide screens, and up above the cards on
// portrait phones), so a stop never has to aim beside its card.
export const KEYFRAMES = [
  // Front view: the snow globe, then the whole core.
  { id: 'hero',    cam: [0, 0.3, 11],      target: [0, -0.05, 0], spread: 0, focus: -1, glow: 0 },
  // Top view: the core opens into a network (aimed at the middle of the clusters).
  { id: 'what',    cam: [0.25, 16, 1.01],  target: [0.25, 0, 1],  spread: 1, focus: -1, glow: 0 },
  // Career: the points morph into a figure, one pose per role.
  { id: 'work',    cam: [0, 0.5, 8.6],     target: [0, -0.1, 0],  spread: 0, focus: -1, glow: 0 },
  // Results at Gainsight: the brain whole again.
  { id: 'results', cam: [-0.4, 1.2, 12],   target: [0, 0.1, 0],   spread: 0, focus: -1, glow: 0 },
  // Close-up on a single node: the glowing heart of cluster 0 (see clusterCenters in agentCore).
  // Seen from outside the network, so the rest of it trails off behind.
  { id: 'how',     cam: [6.6, 1.3, -0.8],  target: [3.5, 0, 0],   spread: 1, focus: 0,  glow: 1 },
  // Toolkit: the brain eased half open, every cluster a set of tools.
  { id: 'toolkit', cam: [0, 3, 14],        target: [0, 0.3, 0],     spread: 0.4, focus: -1, glow: 0 },
  // Contact: the brain back in its globe, big.
  { id: 'contact', cam: [0, 0.6, 13.5],      target: [0, 0.1, 0],   spread: 0, focus: -1, glow: 0 },
];

const LAST = KEYFRAMES.length - 1;

// Spread (how far the brain is split into clusters), by section position:
// open for the top view, closed while the career poses and the results show,
// open again for the close-up, half open for the toolkit, closed for contact.
const SPREAD = [[0, 0], [0.62, 0], [1, 1], [1.85, 0], [3.1, 0], [3.75, 1], [4.25, 1], [4.9, 0.4], [5.35, 0.4], [5.85, 0], [6, 0]];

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
const GLOBE_CLOSE = [5.4, 5.9];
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
  if (pos <= 1 || pos >= 3) return { a: 0, b: 0, k: 0 }; // results, close-up
  if (pos < WORK_START) return { a: 0, b: 1, k: smooth(clamp01((pos - MORPH_IN) / (WORK_START - 0.1 - MORPH_IN))) };
  if (pos > WORK_END) return { a: 3, b: 0, k: smooth((pos - WORK_END) / (3 - WORK_END)) };
  const u = ((pos - WORK_START) / (WORK_END - WORK_START)) * 3; // 0..3
  const i = Math.min(2, Math.floor(u));
  const f = u - i;
  if (i < 2 && f > 1 - MORPH) return { a: i + 1, b: i + 2, k: smooth((f - (1 - MORPH)) / MORPH) };
  return { a: i + 1, b: i + 1, k: 0 };
}

// A waypoint between the results and the close-up: far back, looking along
// the close-up's line of sight, so the network lines up behind the node
// before the camera moves in (and on the way back out). `like` is the
// keyframe it counts as in cameraWeightsAt.
const SIDE = { like: 4, cam: [13.6, 4.6, -2.6], target: [0.5, 0, 0] };

// Camera timeline: [section position, keyframe index or waypoint, pull-back].
// The camera reaches the work view before the first pose shows and holds it
// through all three. Rising from the front view to the top view, it also
// backs off in the middle of the move so the opening network never fills
// the screen.
const CAMERA = [[0, 0], [0.55, 0], [1, 1, 0.2], [1.9, 2, 0.1], [2.72, 2], [3, 3], [3.5, SIDE], [4, 4], [4.5, SIDE], [5, 5], [6, 6]];
const stopOf = (s) => (typeof s === 'number' ? KEYFRAMES[s] : s);
const indexOf = (s) => (typeof s === 'number' ? s : s.like);
// How much each keyframe's camera counts at section position pos.
export function cameraWeightsAt(pos) {
  const w = new Array(KEYFRAMES.length).fill(0);
  if (!Number.isFinite(pos) || pos <= 0) { w[0] = 1; return w; }
  for (let i = 1; i < CAMERA.length; i++) {
    const [p0, k0] = CAMERA[i - 1], [p1, k1] = CAMERA[i];
    if (pos <= p1) {
      const k = smooth(clamp01((pos - p0) / (p1 - p0)));
      w[indexOf(k0)] += 1 - k; w[indexOf(k1)] += k;
      return w;
    }
  }
  w[LAST] = 1;
  return w;
}

// Blend two camera stops. The target moves straight across, but the camera
// swings round it keeping its distance (blended between the two stops'
// distances) instead of cutting the corner, which would swoop in close and
// make the scene balloon mid-move. `back` pulls the camera further out in
// the middle of the move (0 = none, 0.2 = 20% further at the half-way point).
function blendStops(a, b, k, back = 0) {
  if (a === b || k <= 0) return { cam: [...a.cam], target: [...a.target] };
  if (k >= 1) return { cam: [...b.cam], target: [...b.target] };
  const oa = a.cam.map((v, i) => v - a.target[i]);
  const ob = b.cam.map((v, i) => v - b.target[i]);
  const len = (v) => Math.hypot(...v);
  const la = len(oa), lb = len(ob);
  // Moving in, the camera stays back (and keeps aiming near the old target)
  // until late; moving out, it backs off early. Either way the scene is
  // seen from far while it changes shape.
  const kd = lb < la ? k * k : 1 - (1 - k) * (1 - k);
  const target = mix(a.target, b.target, kd);
  const o = mix(oa, ob, k);
  const want = (la + (lb - la) * kd) * (1 + back * 4 * k * (1 - k));
  const l = len(o) || 1;
  return { cam: target.map((v, i) => v + (o[i] * want) / l), target };
}

function cameraAt(pos) {
  for (let i = 1; i < CAMERA.length; i++) {
    const [p0, k0] = CAMERA[i - 1], [p1, k1, back] = CAMERA[i];
    if (pos <= p1) return blendStops(stopOf(k0), stopOf(k1), smooth(clamp01((pos - p0) / (p1 - p0))), back);
  }
  return { cam: [...KEYFRAMES[LAST].cam], target: [...KEYFRAMES[LAST].target] };
}

// Section position where role i (0 = first .role in the work card) holds its
// pose: the middle of its third of the work band.
export function rolePos(i) {
  const r = Math.min(2, Math.max(0, Math.round(Number.isFinite(i) ? i : 0)));
  return WORK_START + ((r + 0.5) * (WORK_END - WORK_START)) / 3;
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
