import test from 'node:test';
import assert from 'node:assert/strict';
import { generateNodes, buildEdges, clusterCenters } from '../src/agentCore.js';

const extent = (n, axis) => {
  let lo = Infinity, hi = -Infinity;
  for (let i = axis; i < n.length; i += 3) { lo = Math.min(lo, n[i]); hi = Math.max(hi, n[i]); }
  return hi - lo;
};

test('generateNodes is deterministic and finite', () => {
  const a = generateNodes(1500, 1);
  assert.equal(a.length, 4500);
  assert.deepEqual(a, generateNodes(1500, 1));
  assert.ok(a.every(Number.isFinite));
});

test('nodes form a brain: longer front-to-back than tall, sized like the old core', () => {
  const n = generateNodes(2000, 7);
  const len = extent(n, 0), h = extent(n, 1), w = extent(n, 2);
  assert.ok(len > h * 1.25, `length ${len} height ${h}`);
  assert.ok(len > 4 && len < 6, `length ${len}`);
  assert.ok(w > 3 && w < 4.6, `width ${w}`);
});

test('two hemispheres split by a gap along the top', () => {
  const n = generateNodes(2000, 7);
  let top = 0, inGap = 0, left = 0, right = 0;
  for (let i = 0; i < n.length; i += 3) {
    if (n[i + 1] < 0.6) continue;
    top++;
    if (Math.abs(n[i + 2]) < 0.08) inGap++;
    n[i + 2] < 0 ? left++ : right++;
  }
  assert.ok(inGap / top < 0.02, `${inGap}/${top} top nodes in the gap`);
  assert.ok(Math.min(left, right) / Math.max(left, right) > 0.8, `left ${left} right ${right}`);
});

test('emoji-style: nothing hangs below the back (no cerebellum or stem)', () => {
  const n = generateNodes(2000, 7);
  let back = Infinity, mid = Infinity;
  for (let i = 0; i < n.length; i += 3) {
    if (n[i] < -0.8) back = Math.min(back, n[i + 1]);
    else if (n[i] < 0.8) mid = Math.min(mid, n[i + 1]);
  }
  assert.ok(back > mid - 0.05, `lowest at the back ${back}, in the middle ${mid}`);
});

test('buildEdges connects only near nodes and respects the cap', () => {
  const nodes = generateNodes(300, 7);
  const maxDist = 0.6, maxEdges = 200;
  const e = buildEdges(nodes, maxDist, maxEdges);
  assert.equal(e.length % 2, 0);
  assert.ok(e.length > 0 && e.length <= maxEdges * 2);
  for (let i = 0; i < e.length; i += 2) {
    assert.ok(e[i] < 300 && e[i + 1] < 300);
    const [a, b] = [e[i] * 3, e[i + 1] * 3];
    const d = Math.hypot(nodes[a] - nodes[b], nodes[a + 1] - nodes[b + 1], nodes[a + 2] - nodes[b + 2]);
    assert.ok(d < maxDist);
  }
});

test('three cluster centres, first matches the work/how camera target', () => {
  const c = clusterCenters();
  assert.equal(c.length, 3);
  assert.deepEqual(c[0], [3.5, 0, 0]);
});

test('capped edges are spread over the whole sphere, not just the top', () => {
  const nodes = generateNodes(2000, 7);
  const e = buildEdges(nodes, 0.34, 2600);
  let top = 0, bottom = 0;
  for (let i = 0; i < e.length; i += 2) (nodes[e[i] * 3 + 1] > 0 ? top++ : bottom++);
  assert.ok(bottom > top * 0.6, `top ${top} bottom ${bottom}`);
});
