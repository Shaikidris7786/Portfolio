import test from 'node:test';
import assert from 'node:assert/strict';
import { generateNodes, buildEdges, clusterCenters } from '../src/agentCore.js';

test('generateNodes is deterministic, finite, on a shell', () => {
  const a = generateNodes(500, 1);
  const b = generateNodes(500, 1);
  assert.equal(a.length, 1500);
  assert.deepEqual(a, b);
  for (let i = 0; i < 500; i++) {
    const r = Math.hypot(a[i * 3], a[i * 3 + 1], a[i * 3 + 2]);
    assert.ok(Number.isFinite(r) && r >= 1.8 && r <= 2.6, `r=${r}`);
  }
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
  const nodes = generateNodes(900, 7);
  const e = buildEdges(nodes, 0.55, 1400);
  let top = 0, bottom = 0;
  for (let i = 0; i < e.length; i += 2) (nodes[e[i] * 3 + 1] > 0 ? top++ : bottom++);
  assert.ok(bottom > top * 0.6, `top ${top} bottom ${bottom}`);
});
