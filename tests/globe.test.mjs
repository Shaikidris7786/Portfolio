import test from 'node:test';
import assert from 'node:assert/strict';
import { makeGlobe, makeSphere, makeFrustum, keepSnowInside, GLOBE_SHAPE, generateNodes } from '../src/agentCore.js';

const brain = generateNodes(3000, 7);
const g = makeGlobe(brain);
const { center: C, radius: R, baseTop, baseBottom, miniScale, miniOffset } = GLOBE_SHAPE;
const dist = (i) => Math.hypot(g.positions[i * 3] - C[0], g.positions[i * 3 + 1] - C[1], g.positions[i * 3 + 2] - C[2]);

test('one globe point per brain point, deterministic', () => {
  assert.equal(g.positions.length, brain.length);
  assert.equal(g.kind.length, brain.length / 3);
  assert.deepEqual(makeGlobe(brain).positions, g.positions);
  assert.ok(g.positions.every(Number.isFinite));
});

test('kinds: mini brain, glass, base and snow in sensible shares', () => {
  const n = g.kind.length, count = [0, 0, 0, 0];
  for (const k of g.kind) count[k]++;
  assert.ok(count[0] / n > 0.35 && count[0] / n < 0.55, `mini brain ${count[0] / n}`);
  assert.ok(count[1] / n > 0.2 && count[1] / n < 0.4, `glass ${count[1] / n}`);
  assert.ok(count[2] / n > 0.05 && count[2] / n < 0.15, `base ${count[2] / n}`);
  assert.ok(count[3] / n > 0.08 && count[3] / n < 0.2, `snow ${count[3] / n}`);
});

test('glass points lie on the dome, everything else inside or in the base', () => {
  for (let i = 0; i < g.kind.length; i++) {
    const y = g.positions[i * 3 + 1];
    if (g.kind[i] === 1) assert.ok(Math.abs(dist(i) - R) < 0.05 && y > baseTop - 0.05, `glass ${i}`);
    if (g.kind[i] === 0 || g.kind[i] === 3) assert.ok(dist(i) < R - 0.1 && y > baseTop, `inside ${i}`);
    if (g.kind[i] === 2) assert.ok(y >= baseBottom - 1e-6 && y <= baseTop + 1e-6, `base ${i}`);
  }
});

test('the mini brain is the brain, scaled down inside the glass', () => {
  for (let i = 0; i < g.kind.length; i++) {
    if (g.kind[i] !== 0) continue;
    for (let a = 0; a < 3; a++) assert.ok(Math.abs(g.positions[i * 3 + a] - (brain[i * 3 + a] * miniScale + miniOffset[a])) < 1e-5);
  }
});

test('the globe fits the hero framing', () => {
  let lo = Infinity, hi = -Infinity;
  for (let i = 1; i < g.positions.length; i += 3) { lo = Math.min(lo, g.positions[i]); hi = Math.max(hi, g.positions[i]); }
  assert.ok(hi - lo < 5.2, `height ${hi - lo}`);
});

test('makeSphere: unit normals, valid indices', () => {
  const s = makeSphere(2, 24, 16);
  const vc = s.positions.length / 3;
  assert.ok(s.indices.every((i) => i < vc));
  for (let i = 0; i < vc; i++) {
    const l = Math.hypot(s.normals[i * 3], s.normals[i * 3 + 1], s.normals[i * 3 + 2]);
    assert.ok(Math.abs(l - 1) < 1e-5);
    const r = Math.hypot(s.positions[i * 3], s.positions[i * 3 + 1], s.positions[i * 3 + 2]);
    assert.ok(Math.abs(r - 2) < 1e-5);
  }
});

test('keepSnowInside: snow pushed through the glass or into the base comes back inside', () => {
  const { center: C, radius: R, baseTop } = GLOBE_SHAPE;
  const p = new Float32Array([5, C[1], 0, 0, C[1] + 9, 0, 0.2, baseTop - 1, 0.1, 0.3, C[1], 0.2]);
  for (let j = 0; j < p.length; j += 3) keepSnowInside(p, j);
  for (let j = 0; j < p.length; j += 3) {
    assert.ok(Math.hypot(p[j] - C[0], p[j + 1] - C[1], p[j + 2] - C[2]) <= R - 0.2 + 1e-6, `snow ${j / 3} outside the glass`);
    assert.ok(p[j + 1] >= baseTop + 0.15 - 1e-6, `snow ${j / 3} in the base`);
  }
  assert.deepEqual([...p.slice(9)].map((v) => +v.toFixed(5)), [0.3, C[1], 0.2], 'snow already inside is left alone');
});

test('the base points are one clean rim where the glass meets it, not a scatter', () => {
  const { baseTop, baseBottom } = GLOBE_SHAPE;
  const ys = new Set();
  for (let i = 0; i < g.kind.length; i++) if (g.kind[i] === 2) ys.add(g.positions[i * 3 + 1].toFixed(3));
  assert.equal(ys.size, 1, `${ys.size} distinct base heights`);
  assert.equal([...ys][0], baseTop.toFixed(3), 'on the top rim');
  for (const y of ys) assert.ok(+y >= baseBottom - 1e-3 && +y <= baseTop + 1e-3, `ring at ${y}`);
});

test('makeFrustum: unit outward normals, valid indices', () => {
  const f = makeFrustum(1.8, 2.0, -1.4, -2.1, 32);
  const n = f.positions.length / 3;
  assert.ok(f.indices.every((i) => i < n));
  for (let i = 0; i < n; i++) {
    const [x, , z] = f.positions.slice(i * 3, i * 3 + 3), [nx, ny, nz] = f.normals.slice(i * 3, i * 3 + 3);
    assert.ok(Math.abs(Math.hypot(nx, ny, nz) - 1) < 1e-5);
    assert.ok(nx * x + nz * z >= -1e-6 || ny > 0.5, 'side normals face outward');
  }
});
