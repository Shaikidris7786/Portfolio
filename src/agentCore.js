// The "agent core": a glowing sphere of connected nodes — a brain made of
// agents. As the page scrolls, `frame.spread` opens the sphere into three
// clusters (the "other peaks"), `frame.focus` lights one cluster up and
// `frame.glow` wakes the single node the close-up camera looks at.
//
// generateNodes / buildEdges / clusterCenters are pure and unit-tested.

const RADIUS = 2.2;
const CLUSTER_RADIUS = 1.0;
const HUB_SHARE = 0.25; // fraction of nodes that stay in the centre as a hub
const CYAN = [0.30, 0.89, 1.0];
const VIOLET = [0.55, 0.36, 0.96];

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Brain-shaped point cloud. Axes: x front(+)/back(-), y up, z left/right.
// Cerebrum (two hemispheres with a gap between them, folds traced by
// concentrating points along curvy contour lines). Emoji-style: no
// cerebellum or stem hanging underneath.
const FOLD_DIRS = [[0.8, 0.5, 0.3], [-0.3, 0.9, 0.4], [0.2, -0.3, 0.95], [0.6, -0.7, 0.4], [-0.9, 0.1, 0.45]]
  .map((d) => { const l = Math.hypot(...d); return d.map((v) => v / l); });
const FOLD_K = [7.3, 8.9, 6.1, 10.4, 9.2];

function fold(u) {
  let n = 0;
  for (let i = 0; i < FOLD_DIRS.length; i++) {
    const d = FOLD_DIRS[i];
    n += Math.sin(FOLD_K[i] * (u[0] * d[0] + u[1] * d[1] + u[2] * d[2]) + i * 1.7);
  }
  return n / FOLD_DIRS.length; // roughly -1..1; its zero lines read as sulci
}

function randomDir(rand) {
  const z = rand() * 2 - 1, t = rand() * Math.PI * 2, r = Math.sqrt(1 - z * z);
  return [Math.cos(t) * r, z, Math.sin(t) * r];
}

function cerebrumPoint(rand) {
  for (;;) {
    const u = randomDir(rand);
    const f = fold(u);
    // Keep most points near the fold lines so the folds read as structure.
    const ridge = 1 - Math.min(1, Math.abs(f) * 6);
    if (rand() > 0.07 + 0.93 * ridge ** 3) continue;
    const side = u[2] < 0 ? -1 : 1;
    const r = 1 + 0.06 * Math.cos(f * Math.PI);
    let x = u[0] * 2.45 * r;
    let y = u[1] * 1.7 * r;
    let z = u[2] * 1.75 * r;
    if (y < 0) y *= 0.62; // flatter underside
    // Temporal lobes bulge down along the sides, toward the front.
    y -= 0.38 * Math.exp(-(((x - 0.6) / 0.9) ** 2)) * Math.abs(u[2]) * (u[1] < 0.2 ? 1 : 0);
    // Frontal lobe a little taller than the back.
    y += 0.12 * x / 2.45 * Math.max(0, u[1]);
    // Longitudinal fissure: separate the hemispheres.
    z = side * (0.14 + Math.abs(z) * 0.95);
    return [x, y + 0.25, z];
  }
}

export function generateNodes(count, seed) {
  const rand = mulberry32(seed);
  const out = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    const p = cerebrumPoint(rand);
    out[i * 3] = p[0];
    out[i * 3 + 1] = p[1];
    out[i * 3 + 2] = p[2];
  }
  return out;
}

// Points modelled in Blender (tools/brain.py): little-endian int16 triples
// scaled by 8000, shuffled so any prefix is an even sample of the surface.
export function decodePoints(buffer, count) {
  const raw = new DataView(buffer);
  const n = Math.min(count, Math.floor(buffer.byteLength / 6));
  const out = new Float32Array(n * 3);
  for (let i = 0; i < n * 3; i++) out[i] = raw.getInt16(i * 2, true) / 8000;
  return out;
}

// Decimated surface for the hologram (tools/brain.py writes it): uint32
// vertexCount, uint32 indexCount, int16 positions / 8000, int8 normals / 127
// (padded to an even length), uint16 indices.
export function decodeMesh(buffer) {
  const dv = new DataView(buffer);
  const vc = dv.getUint32(0, true), ic = dv.getUint32(4, true);
  const positions = new Float32Array(vc * 3), normals = new Float32Array(vc * 3), indices = new Uint16Array(ic);
  let o = 8;
  for (let i = 0; i < vc * 3; i++, o += 2) positions[i] = dv.getInt16(o, true) / 8000;
  for (let i = 0; i < vc * 3; i++, o++) normals[i] = dv.getInt8(o) / 127;
  o += o % 2;
  for (let i = 0; i < ic; i++, o += 2) indices[i] = dv.getUint16(o, true);
  return { positions, normals, indices };
}

const SHELL_VERT = /* glsl */ `
  varying float vRim;
  varying float vSide;
  void main() {
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    vec3 n = normalize(normalMatrix * normal);
    // Bright where the surface turns away from the eye: fold walls glow.
    vRim = 1.0 - abs(dot(n, normalize(-mv.xyz)));
    vSide = position.z;
    gl_Position = projectionMatrix * mv;
  }
`;
const SHELL_FRAG = /* glsl */ `
  uniform float uOpacity;
  varying float vRim;
  varying float vSide;
  void main() {
    vec3 cyan = vec3(0.30, 0.89, 1.0), violet = vec3(0.55, 0.36, 0.96);
    vec3 c = mix(cyan, violet, smoothstep(-1.6, 1.6, vSide));
    float a = pow(vRim, 2.2) * uOpacity;
    if (a < 0.004) discard;
    gl_FragColor = vec4(c, a);
  }
`;

export function clusterCenters() {
  return [[3.5, 0, 0], [-3, 1.5, -1], [0, -2.5, 3]];
}

export function buildEdges(nodes, maxDist, maxEdges) {
  const n = nodes.length / 3;
  const max2 = maxDist * maxDist;
  const all = [];
  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      const dx = nodes[i * 3] - nodes[j * 3];
      const dy = nodes[i * 3 + 1] - nodes[j * 3 + 1];
      const dz = nodes[i * 3 + 2] - nodes[j * 3 + 2];
      if (dx * dx + dy * dy + dz * dz < max2) all.push(i, j);
    }
  }
  const total = all.length / 2;
  if (total <= maxEdges) return Uint16Array.from(all);
  // Take an even stride through all candidates so the cap thins the whole
  // sphere instead of keeping only the first (top) nodes.
  const out = new Uint16Array(maxEdges * 2);
  for (let k = 0; k < maxEdges; k++) {
    const e = Math.floor((k * total) / maxEdges);
    out[k * 2] = all[e * 2];
    out[k * 2 + 1] = all[e * 2 + 1];
  }
  return out;
}

// Which group a node joins when the core opens: -1 hub, else cluster index
// (the cluster whose direction the node already faces).
function assignGroups(nodes, rand) {
  const centers = clusterCenters().map((c) => {
    const l = Math.hypot(...c);
    return c.map((v) => v / l);
  });
  const n = nodes.length / 3;
  const groups = new Int8Array(n);
  for (let i = 0; i < n; i++) {
    if (rand() < HUB_SHARE) { groups[i] = -1; continue; }
    let best = 0, bestDot = -Infinity;
    centers.forEach((c, k) => {
      const d = nodes[i * 3] * c[0] + nodes[i * 3 + 1] * c[1] + nodes[i * 3 + 2] * c[2];
      if (d > bestDot) { bestDot = d; best = k; }
    });
    groups[i] = best;
  }
  return groups;
}

const VERT = /* glsl */ `
  attribute float aSize;
  attribute vec3 aColor;
  varying vec3 vColor;
  uniform float uPixelRatio;
  uniform float uMaxSize;
  uniform float uDepthFade;
  void main() {
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    // Dim the far side of the brain so the near surface (and its folds) reads.
    float behind = mv.z - (modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0)).z;
    vColor = aColor * mix(1.0, mix(0.16, 1.0, smoothstep(-1.4, 0.9, behind)), uDepthFade);
    // Clamp so nodes near the close-up camera don't turn into giant blobs.
    gl_PointSize = min(aSize * (60.0 / -mv.z), uMaxSize) * uPixelRatio;
    gl_Position = projectionMatrix * mv;
  }
`;
const FRAG = /* glsl */ `
  varying vec3 vColor;
  void main() {
    float d = length(gl_PointCoord - 0.5);
    float a = smoothstep(0.5, 0.0, d);
    a = a * a + smoothstep(0.12, 0.0, d);
    if (a < 0.01) discard;
    // Colour in rgb, coverage in alpha: the canvas is transparent, so an
    // opaque alpha here would paint black squares over the page behind it.
    gl_FragColor = vec4(vColor, min(a, 1.0));
  }
`;

const LINE_VERT = /* glsl */ `
  attribute vec3 aColor;
  varying vec3 vColor;
  uniform float uDepthFade;
  void main() {
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    float behind = mv.z - (modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0)).z;
    vColor = aColor * mix(1.0, mix(0.1, 1.0, smoothstep(-1.4, 0.9, behind)), uDepthFade);
    gl_Position = projectionMatrix * mv;
  }
`;
const LINE_FRAG = /* glsl */ `
  varying vec3 vColor;
  void main() {
    float a = max(vColor.r, max(vColor.g, vColor.b));
    if (a < 0.005) discard;
    gl_FragColor = vec4(vColor / a, a);
  }
`;

function glowMaterial(THREE, pixelRatio, maxSize = 22) {
  return new THREE.ShaderMaterial({
    vertexShader: VERT,
    fragmentShader: FRAG,
    uniforms: { uPixelRatio: { value: pixelRatio }, uMaxSize: { value: maxSize }, uDepthFade: { value: 1 } },
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    transparent: true,
  });
}

// Career poses (tools/shapes.py): uint32 shapeCount, uint32 pointCount, then
// per shape pointCount int16 triples / 8000. Returns each shape's first
// `count` points; point i matches point i of brain-points.bin.
export function decodeShapes(buffer, count) {
  const dv = new DataView(buffer);
  const sc = dv.getUint32(0, true), pc = dv.getUint32(4, true);
  const n = Math.min(count, pc);
  return Array.from({ length: sc }, (_, k) => {
    const out = new Float32Array(n * 3);
    const o = 8 + k * pc * 6;
    for (let i = 0; i < n * 3; i++) out[i] = dv.getInt16(o + i * 2, true) / 8000;
    return out;
  });
}

const ORIGIN = [0, 0, 0];

// The snow globe the page opens on. Built from the brain's own points so that
// point i of the globe turns into point i of the brain when it opens:
// kind 0 a small brain floating inside, 1 the glass dome, 2 the base, 3 snow.
export const GLOBE_SHAPE = {
  center: [0, 0.35, 0], radius: 2.15,
  baseTop: -1.37, baseBottom: -2.15, baseRadius: [1.78, 2.0],
  miniScale: 0.4, miniOffset: [0, 0.3, 0],
};

export function makeGlobe(brain) {
  const { center: C, radius: R, baseTop, baseBottom, baseRadius, miniScale, miniOffset } = GLOBE_SHAPE;
  const n = brain.length / 3;
  const positions = new Float32Array(n * 3);
  const kind = new Uint8Array(n);
  for (let i = 0; i < n; i++) {
    const r = mulberry32(Math.imul(i + 1, 2654435761));
    const pick = r() * 100;
    const j = i * 3;
    let p;
    if (pick < 45) {
      kind[i] = 0;
      p = [0, 1, 2].map((a) => brain[j + a] * miniScale + miniOffset[a]);
    } else if (pick < 75) {
      kind[i] = 1;
      // Glass: in the direction the brain point already faces, upper dome only.
      const d = [brain[j] + (r() - 0.5) * 0.6, brain[j + 1] + (r() - 0.5) * 0.6, brain[j + 2] + (r() - 0.5) * 0.6];
      const l = Math.hypot(...d) || 1;
      p = [C[0] + (d[0] / l) * R, C[1] + Math.abs(d[1] / l) * R, C[2] + (d[2] / l) * R];
    } else if (pick < 86) {
      kind[i] = 2;
      // The base's points all sit on its top rim, where the glass meets it: a
      // bright seam. The stand itself is a solid mesh, so no loose points are
      // left on its sides or bottom to read as spilled snow.
      const h = 1;
      const a = r() * Math.PI * 2;
      const y = baseBottom + h * (baseTop - baseBottom);
      const rad = baseRadius[1] + (baseRadius[0] - baseRadius[1]) * h;
      p = [Math.cos(a) * rad, y, Math.sin(a) * rad];
    } else {
      kind[i] = 3;
      for (;;) { // snow: anywhere inside the glass, above the base
        const q = [(r() * 2 - 1) * (R - 0.3), C[1] + (r() * 2 - 1) * (R - 0.3), (r() * 2 - 1) * (R - 0.3)];
        if (Math.hypot(q[0], q[1] - C[1], q[2]) < R - 0.3 && q[1] > baseTop + 0.1) { p = q; break; }
      }
    }
    positions[j] = p[0]; positions[j + 1] = p[1]; positions[j + 2] = p[2];
  }
  return { positions, kind };
}

// A UV sphere for the glass hologram.
// Snow moved by the shake stays inside the glass and above the base.
export function keepSnowInside(p, j) {
  const { center: C, radius: R, baseTop } = GLOBE_SHAPE;
  const floor = baseTop + 0.15, rMax = R - 0.2;
  if (p[j + 1] < floor) p[j + 1] = floor;
  const dx = p[j] - C[0], dy = p[j + 1] - C[1], dz = p[j + 2] - C[2];
  const d = Math.sqrt(dx * dx + dy * dy + dz * dz);
  if (d > rMax) {
    const k = rMax / d;
    p[j] = C[0] + dx * k; p[j + 1] = C[1] + dy * k; p[j + 2] = C[2] + dz * k;
  }
}

// A cone frustum (the globe's base): side wall plus a top cap.
export function makeFrustum(rTop, rBottom, yTop, yBottom, seg) {
  const positions = [], normals = [], indices = [];
  const slope = (rBottom - rTop) / (yTop - yBottom);
  const nl = Math.hypot(1, slope);
  for (const [y, r] of [[yTop, rTop], [yBottom, rBottom]]) {
    for (let s = 0; s <= seg; s++) {
      const a = (s / seg) * Math.PI * 2, c = Math.cos(a), sn = Math.sin(a);
      positions.push(c * r, y, sn * r);
      normals.push(c / nl, slope / nl, sn / nl);
    }
  }
  for (let s = 0; s < seg; s++) {
    const a = s, b = s + seg + 1;
    indices.push(a, b, a + 1, b, b + 1, a + 1);
  }
  const centre = positions.length / 3;
  positions.push(0, yTop, 0); normals.push(0, 1, 0);
  for (let s = 0; s <= seg; s++) {
    const a = (s / seg) * Math.PI * 2;
    positions.push(Math.cos(a) * rTop, yTop, Math.sin(a) * rTop); normals.push(0, 1, 0);
  }
  for (let s = 0; s < seg; s++) indices.push(centre, centre + 2 + s, centre + 1 + s);
  return { positions: new Float32Array(positions), normals: new Float32Array(normals), indices: new Uint16Array(indices) };
}

export function makeSphere(radius, wSeg, hSeg) {
  const positions = [], normals = [], indices = [];
  for (let y = 0; y <= hSeg; y++) {
    const v = y / hSeg, th = v * Math.PI;
    for (let x = 0; x <= wSeg; x++) {
      const ph = (x / wSeg) * Math.PI * 2;
      const nx = -Math.cos(ph) * Math.sin(th), ny = Math.cos(th), nz = Math.sin(ph) * Math.sin(th);
      normals.push(nx, ny, nz);
      positions.push(nx * radius, ny * radius, nz * radius);
    }
  }
  for (let y = 0; y < hSeg; y++) {
    for (let x = 0; x < wSeg; x++) {
      const a = y * (wSeg + 1) + x, b = a + wSeg + 1;
      indices.push(a, b, a + 1, b, b + 1, a + 1);
    }
  }
  return { positions: new Float32Array(positions), normals: new Float32Array(normals), indices: new Uint16Array(indices) };
}

// poseGlow: brightness of the career figures relative to the brain (1.4 =
// a little brighter; below 1 = softer, for dense desktop figures).
// focusGlow: how much the close-up's cluster lights up.
export function createAgentCore(THREE, { nodeCount = 3200, maxEdges = 5000, reducedMotion = false, pixelRatio = 1, nodes = null, mesh = null, shapes = null, poseGlow = 1.4, focusGlow = 0.6 } = {}) {
  const rand = mulberry32(42);
  // The Blender-modelled brain when it loaded; the generated one otherwise.
  const base = nodes && nodes.length >= 9 ? nodes : generateNodes(nodeCount, 7);
  nodeCount = base.length / 3;
  const groups = assignGroups(base, rand);
  const centers = clusterCenters();
  const edges = buildEdges(base, 0.21, maxEdges);

  // Shape slots: 0 the brain, 1..3 the career poses, 4 the snow globe.
  const poses = (shapes || []).filter((sh) => sh.length === base.length);
  const globe = makeGlobe(base);
  const GLOBE = 4;
  const globeLive = new Float32Array(nodeCount * 3); // the globe with its snow moving
  const shapeList = [base, poses[0] ?? null, poses[1] ?? null, poses[2] ?? null, globeLive];
  const cur = new Float32Array(nodeCount * 3); // the blended shape this frame
  const weights = [1, 0, 0, 0, 0];
  const snowPhase = new Float32Array(nodeCount);
  for (let i = 0; i < nodeCount; i++) snowPhase[i] = rand() * Math.PI * 2;
  let snowSpin = 0;
  // How much each node shrinks inside its cluster (or hub) once the core opens.
  const localScale = new Float32Array(nodeCount);
  for (let i = 0; i < nodeCount; i++) localScale[i] = groups[i] === -1 ? 0.45 : CLUSTER_RADIUS / RADIUS;

  const baseColor = new Float32Array(nodeCount * 3);
  const sizes = new Float32Array(nodeCount);
  for (let i = 0; i < nodeCount; i++) {
    // Left hemisphere leans cyan, right leans violet; lower parts darker.
    const k = Math.min(1, Math.max(0, 0.5 + base[i * 3 + 2] / 3.2 + base[i * 3 + 1] / 8));
    const dim = 0.75 + 0.25 * Math.min(1, Math.max(0, (base[i * 3 + 1] + 1.5) / 3));
    for (let a = 0; a < 3; a++) baseColor[i * 3 + a] = (CYAN[a] * (1 - k) + VIOLET[a] * k) * dim;
    sizes[i] = 0.9 + rand() * 1.3;
  }

  const group = new THREE.Group();

  // Nodes
  const pos = new Float32Array(nodeCount * 3);
  const col = new Float32Array(nodeCount * 3);
  const nodeGeo = new THREE.BufferGeometry();
  nodeGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  nodeGeo.setAttribute('aColor', new THREE.BufferAttribute(col, 3));
  nodeGeo.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
  const points = new THREE.Points(nodeGeo, glowMaterial(THREE, pixelRatio));
  points.frustumCulled = false;
  group.add(points);

  // Edges: positions follow the nodes; cross-group links dim as the core opens.
  const edgeCount = edges.length / 2;
  const edgePos = new Float32Array(edgeCount * 6);
  const edgeCol = new Float32Array(edgeCount * 6);
  const edgeGeo = new THREE.BufferGeometry();
  edgeGeo.setAttribute('position', new THREE.BufferAttribute(edgePos, 3));
  edgeGeo.setAttribute('aColor', new THREE.BufferAttribute(edgeCol, 3));
  const lines = new THREE.LineSegments(edgeGeo, new THREE.ShaderMaterial({
    vertexShader: LINE_VERT, fragmentShader: LINE_FRAG,
    uniforms: { uDepthFade: { value: 1 } },
    blending: THREE.AdditiveBlending, transparent: true, depthWrite: false,
  }));
  lines.frustumCulled = false;
  group.add(lines);

  // Pulses: messages travelling along edges (agents talking).
  const pulseCount = reducedMotion ? 0 : 48;
  const pulses = Array.from({ length: pulseCount }, () => ({ e: Math.floor(rand() * edgeCount), t: rand(), v: 0.4 + rand() * 0.8 }));
  const pulsePos = new Float32Array(Math.max(1, pulseCount) * 3);
  const pulseCol = new Float32Array(Math.max(1, pulseCount) * 3).fill(1);
  const pulseSize = new Float32Array(Math.max(1, pulseCount)).fill(4);
  const pulseGeo = new THREE.BufferGeometry();
  pulseGeo.setAttribute('position', new THREE.BufferAttribute(pulsePos, 3));
  pulseGeo.setAttribute('aColor', new THREE.BufferAttribute(pulseCol, 3));
  pulseGeo.setAttribute('aSize', new THREE.BufferAttribute(pulseSize, 1));
  const pulsePoints = new THREE.Points(pulseGeo, glowMaterial(THREE, pixelRatio));
  pulsePoints.frustumCulled = false;
  pulsePoints.visible = pulseCount > 0;
  group.add(pulsePoints);

  // Hologram of the Blender surface: shows the folds the points can't.
  let shell = null;
  if (mesh) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(mesh.positions, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(mesh.normals, 3));
    g.setIndex(new THREE.BufferAttribute(mesh.indices, 1));
    shell = new THREE.Mesh(g, new THREE.ShaderMaterial({
      vertexShader: SHELL_VERT, fragmentShader: SHELL_FRAG,
      uniforms: { uOpacity: { value: 0.55 } },
      blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, side: THREE.DoubleSide,
    }));
    group.add(shell);
  }

  // The globe's glass: a rim-lit sphere, like the brain's hologram.
  const sphere = makeSphere(GLOBE_SHAPE.radius, 48, 32);
  const glassGeo = new THREE.BufferGeometry();
  glassGeo.setAttribute('position', new THREE.BufferAttribute(sphere.positions, 3));
  glassGeo.setAttribute('normal', new THREE.BufferAttribute(sphere.normals, 3));
  glassGeo.setIndex(new THREE.BufferAttribute(sphere.indices, 1));
  const glass = new THREE.Mesh(glassGeo, new THREE.ShaderMaterial({
    vertexShader: SHELL_VERT, fragmentShader: SHELL_FRAG,
    uniforms: { uOpacity: { value: 0 } },
    blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, side: THREE.DoubleSide,
  }));
  glass.position.fromArray(GLOBE_SHAPE.center);
  group.add(glass);
  // ...standing on a solid, rim-lit base.
  const { baseTop: bt, baseBottom: bb, baseRadius: br } = GLOBE_SHAPE;
  const stand = makeFrustum(br[0], br[1], bt, bb, 48);
  const standGeo = new THREE.BufferGeometry();
  standGeo.setAttribute('position', new THREE.BufferAttribute(stand.positions, 3));
  standGeo.setAttribute('normal', new THREE.BufferAttribute(stand.normals, 3));
  standGeo.setIndex(new THREE.BufferAttribute(stand.indices, 1));
  const base3d = new THREE.Mesh(standGeo, new THREE.ShaderMaterial({
    vertexShader: SHELL_VERT, fragmentShader: SHELL_FRAG,
    uniforms: { uOpacity: { value: 0 } },
    blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, side: THREE.DoubleSide,
  }));
  group.add(base3d);

  // The single node the close-up camera looks at.
  const heartGeo = new THREE.BufferGeometry();
  heartGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(centers[0]), 3));
  heartGeo.setAttribute('aColor', new THREE.BufferAttribute(new Float32Array([0.6, 0.95, 1]), 3));
  heartGeo.setAttribute('aSize', new THREE.BufferAttribute(new Float32Array([0]), 1));
  const heart = new THREE.Points(heartGeo, glowMaterial(THREE, pixelRatio, 220));
  heart.frustumCulled = false;
  group.add(heart);

  const focusLevel = [0, 0, 0];
  let lastTime = 0;

  // Shake: a tap scatters every node along its own random direction, then
  // it settles back. Off under reduced motion.
  const SHAKE_SECONDS = 1.1;
  let shakeAt = -1;
  const jitter = new Float32Array(nodeCount * 4);
  for (let i = 0; i < nodeCount; i++) {
    const d = randomDir(rand);
    jitter[i * 4] = d[0]; jitter[i * 4 + 1] = d[1]; jitter[i * 4 + 2] = d[2]; jitter[i * 4 + 3] = rand() * Math.PI * 2;
  }
  function shake() { if (!reducedMotion) shakeAt = lastTime; }
  function shakeLevel() {
    if (shakeAt < 0) return 0;
    const e = lastTime - shakeAt;
    return e < SHAKE_SECONDS ? 1 - e / SHAKE_SECONDS : 0;
  }

  function update(time, frame) {
    const dt = Math.min(0.1, Math.max(0, time - lastTime));
    lastTime = time;
    const m = frame.morph ?? { a: 0, b: 0, k: 0 };
    const rattle = reducedMotion ? 0 : frame.shake ?? 0; // scroll-driven shake of the globe
    // The globe's snow drifts round, and whips up while the globe is shaken.
    if (m.a === GLOBE || m.b === GLOBE) {
      const { center: C } = GLOBE_SHAPE;
      if (!reducedMotion) snowSpin += dt * (0.25 + 2.2 * Math.max(rattle, shakeLevel()));
      globeLive.set(globe.positions);
      for (let i = 0; i < nodeCount; i++) {
        if (globe.kind[i] !== 3) continue;
        const j = i * 3, x = globeLive[j], z = globeLive[j + 2];
        const a = snowSpin * (0.6 + (snowPhase[i] % 1)), c = Math.cos(a), sn = Math.sin(a);
        globeLive[j] = x * c - z * sn;
        globeLive[j + 2] = x * sn + z * c;
        globeLive[j + 1] += Math.sin(snowSpin * 1.7 + snowPhase[i]) * (0.12 + 0.35 * rattle);
        keepSnowInside(globeLive, j);
      }
    }
    // Blend the shapes for this frame.
    const A = shapeList[m.a] ?? base, B = shapeList[m.b] ?? base;
    for (let i = 0; i < nodeCount * 3; i++) cur[i] = A[i] + (B[i] - A[i]) * m.k;
    // Opening (or closing) the globe: glass, base and snow burst outward and
    // fly back in to become the brain.
    const opening = (m.a === GLOBE && m.b === 0) || (m.a === 0 && m.b === GLOBE);
    if (opening && !reducedMotion) {
      // Only on the way down: scrolling back up, the points flow straight home.
      const burst = Math.sin(Math.PI * m.k) * 1.3 * (frame.dir ?? 1);
      const { center: C } = GLOBE_SHAPE;
      for (let i = 0; i < nodeCount; i++) {
        if (globe.kind[i] === 0) continue;
        const j = i * 3;
        const dx = globe.positions[j] - C[0], dy = globe.positions[j + 1] - C[1], dz = globe.positions[j + 2] - C[2];
        const l = Math.hypot(dx, dy, dz) || 1;
        cur[j] += (dx / l) * burst; cur[j + 1] += (dy / l) * burst; cur[j + 2] += (dz / l) * burst;
      }
    }
    weights.fill(0);
    weights[m.a] += 1 - m.k;
    weights[m.b] += m.k;
    for (let k = 1; k <= 3; k++) if (!shapeList[k] && weights[k]) { weights[0] += weights[k]; weights[k] = 0; }
    const brainW = weights[0], globeW = weights[GLOBE], solidW = brainW + globeW;
    const figureGlow = 1 + 0.4 * globeW + (poseGlow - 1) * (1 - solidW);
    // The brain swings around a three-quarter view; the poses mostly face you.
    const swing = Math.sin(time * 0.16);
    const angle = reducedMotion ? 0.45 * solidW : solidW * (0.45 + swing * 0.75) + (1 - solidW) * swing * 0.18;
    const ca = Math.cos(angle), sa = Math.sin(angle);
    const s = frame.spread;

    for (let k = 0; k < 3; k++) {
      const want = frame.focus === k ? 1 : 0;
      focusLevel[k] += (want - focusLevel[k]) * Math.min(1, dt * 4);
    }

    for (let i = 0; i < nodeCount; i++) {
      const j = i * 3;
      const g = groups[i];
      // Closed: the rotating shape. Open: a rotating mini-copy around its cluster centre.
      const bx = cur[j] * ca - cur[j + 2] * sa, bz = cur[j] * sa + cur[j + 2] * ca;
      const ls = localScale[i];
      const c = g === -1 ? ORIGIN : centers[g];
      pos[j] = bx + (c[0] + bx * ls - bx) * s;
      pos[j + 1] = cur[j + 1] + (c[1] + cur[j + 1] * ls - cur[j + 1]) * s;
      pos[j + 2] = bz + (c[2] + bz * ls - bz) * s;
      // The globe shines a little brighter than the brain; the career figures by poseGlow.
      let boost = (g === -1 ? 0.75 : 0.7 + focusLevel[g] * focusGlow - (frame.focus >= 0 && frame.focus !== g ? 0.3 : 0)) * (1 - (frame.glow ?? 0) * 0.45) * figureGlow;
      col[j] = baseColor[j] * boost;
      col[j + 1] = baseColor[j + 1] * boost;
      col[j + 2] = baseColor[j + 2] * boost;
      if (globeW > 0 && globe.kind[i] === 3) { // snow is white
        const w = globeW;
        col[j] += (0.95 - col[j]) * w; col[j + 1] += (0.97 - col[j + 1]) * w; col[j + 2] += (1 - col[j + 2]) * w;
      }
    }
    const lvl = shakeLevel();
    if (lvl > 0 && globeW < 1) {
      // Points jitter on their own only out of the globe: inside it the whole
      // globe rattles (below) and the snow whirls, but nothing leaves the glass.
      const amp = 0.45 * lvl * lvl * (1 - globeW);
      for (let i = 0; i < nodeCount; i++) {
        const w = amp * Math.sin(time * 34 + jitter[i * 4 + 3]);
        pos[i * 3] += jitter[i * 4] * w;
        pos[i * 3 + 1] += jitter[i * 4 + 1] * w;
        pos[i * 3 + 2] += jitter[i * 4 + 2] * w;
      }
    }
    group.position.set(Math.sin(time * 47) * (0.12 * lvl + 0.14 * rattle), Math.sin(time * 39 + 1) * (0.08 * lvl + 0.1 * rattle), 0);
    group.rotation.z = Math.sin(time * 31) * 0.07 * rattle;
    nodeGeo.attributes.position.needsUpdate = true;
    nodeGeo.attributes.aColor.needsUpdate = true;
    // The hologram turns with the closed brain and fades as it opens.
    if (shell) {
      shell.rotation.y = -angle; // the points turn the other way round the y axis
      // Inside the globe it is a small brain; it grows to full size as the globe opens.
      const inGlobe = brainW + globeW > 0 ? globeW / (brainW + globeW) : 0;
      const o = 0.55 * Math.max(0, 1 - s * 1.6) * (brainW + globeW * 0.8) ** 2;
      shell.scale.setScalar(1 + (GLOBE_SHAPE.miniScale - 1) * inGlobe);
      shell.position.y = GLOBE_SHAPE.miniOffset[1] * inGlobe;
      shell.material.uniforms.uOpacity.value = o;
      shell.visible = o > 0.005;
    }
    // The glass shows only while it is a globe.
    glass.material.uniforms.uOpacity.value = 0.7 * globeW ** 2;
    glass.visible = globeW > 0.01;
    base3d.material.uniforms.uOpacity.value = 0.55 * globeW ** 2;
    base3d.visible = glass.visible;
    // Depth dimming only makes sense while it is one closed brain.
    points.material.uniforms.uDepthFade.value = lines.material.uniforms.uDepthFade.value = (1 - s) * (0.4 + 0.6 * solidW);

    for (let e = 0; e < edgeCount; e++) {
      const a = edges[e * 2], b = edges[e * 2 + 1];
      const same = groups[a] === groups[b];
      // Links stretched by a morph fade out instead of streaking across.
      const dx = pos[a * 3] - pos[b * 3], dy = pos[a * 3 + 1] - pos[b * 3 + 1], dz = pos[a * 3 + 2] - pos[b * 3 + 2];
      const len = Math.sqrt(dx * dx + dy * dy + dz * dz);
      const stretch = len < 0.3 ? 1 : len > 0.55 ? 0 : (0.55 - len) / 0.25;
      const bright = stretch * (same ? 0.24 : 0.24 * (1 - s)) * (same && groups[a] >= 0 ? 1 + focusLevel[groups[a]] * focusGlow * 2.5 : 1);
      for (let q = 0; q < 3; q++) {
        edgePos[e * 6 + q] = pos[a * 3 + q];
        edgePos[e * 6 + 3 + q] = pos[b * 3 + q];
        edgeCol[e * 6 + q] = col[a * 3 + q] * bright;
        edgeCol[e * 6 + 3 + q] = col[b * 3 + q] * bright;
      }
    }
    edgeGeo.attributes.position.needsUpdate = true;
    edgeGeo.attributes.aColor.needsUpdate = true;

    for (let p = 0; p < pulseCount; p++) {
      const P = pulses[p];
      P.t += dt * P.v;
      if (P.t >= 1) {
        P.t = 0;
        // Hop to an edge that starts where this one ended, if there is one.
        const end = edges[P.e * 2 + 1];
        let next = -1;
        for (let tries = 0; tries < 12 && next < 0; tries++) {
          const cand = Math.floor(rand() * edgeCount);
          if (edges[cand * 2] === end) next = cand;
        }
        P.e = next >= 0 ? next : Math.floor(rand() * edgeCount);
      }
      const a = edges[P.e * 2], b = edges[P.e * 2 + 1];
      for (let q = 0; q < 3; q++) pulsePos[p * 3 + q] = pos[a * 3 + q] + (pos[b * 3 + q] - pos[a * 3 + q]) * P.t;
    }
    if (pulseCount) pulseGeo.attributes.position.needsUpdate = true;

    const glow = frame.glow ?? 0;
    const beat = reducedMotion ? 1 : 1 + Math.sin(time * 2.4) * 0.15;
    heartGeo.attributes.aSize.array[0] = glow * 9 * beat;
    heartGeo.attributes.aSize.needsUpdate = true;
  }

  function setPixelRatio(pr) {
    for (const m of [points.material, pulsePoints.material, heart.material]) m.uniforms.uPixelRatio.value = pr;
  }

  return { group, update, setPixelRatio, shake, shakeLevel, shapeCount: shapeList.filter(Boolean).length, morphWeights: () => [...weights], centers: () => centers.map((c) => [...c]) };
}
