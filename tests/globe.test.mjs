import test from 'node:test';
import assert from 'node:assert/strict';
import { makeGlobe, makeSphere, GLOBE_SHAPE, generateNodes } from '../src/agentCore.js';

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
