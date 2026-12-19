import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { decodePoints } from '../src/agentCore.js';

const file = await readFile(new URL('../assets/brain-points.bin', import.meta.url));
const buf = file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength);

const extent = (n, axis) => {
  let lo = Infinity, hi = -Infinity;
  for (let i = axis; i < n.length; i += 3) { lo = Math.min(lo, n[i]); hi = Math.max(hi, n[i]); }
  return hi - lo;
};

test('decodePoints reads int16 triples scaled by 1/8000', () => {
  const raw = new Int16Array([8000, -4000, 0, 16000, 0, -8000]);
  assert.deepEqual([...decodePoints(raw.buffer, 2)], [1, -0.5, 0, 2, 0, -1]);
});

test('decodePoints returns the requested prefix, capped at what the file holds', () => {
  assert.equal(decodePoints(buf, 100).length, 300);
  assert.equal(decodePoints(buf, 1e9).length, buf.byteLength / 2);
});

test('Blender brain: enough points, all finite', () => {
  const n = decodePoints(buf, 1e9);
  assert.ok(n.length / 3 >= 3200, `${n.length / 3} points`);
  assert.ok(n.every(Number.isFinite));
});

test('Blender brain: proportions of a real brain', () => {
  const n = decodePoints(buf, 3200);
  const len = extent(n, 0), h = extent(n, 1), w = extent(n, 2);
  assert.ok(len > h * 1.25, `length ${len} height ${h}`);
  assert.ok(len > 4 && len < 6, `length ${len}`);
  assert.ok(w > 3 && w < 4.6, `width ${w}`);
});

test('Blender brain: two hemispheres split along the top', () => {
  const n = decodePoints(buf, 3200);
  let top = 0, inGap = 0, left = 0, right = 0;
  for (let i = 0; i < n.length; i += 3) {
    if (n[i + 1] < 0.6) continue;
    top++;
    if (Math.abs(n[i + 2]) < 0.02) inGap++;
    n[i + 2] < 0 ? left++ : right++;
  }
  assert.ok(inGap / top < 0.02, `${inGap}/${top} top points in the gap`);
  assert.ok(Math.min(left, right) / Math.max(left, right) > 0.8, `left ${left} right ${right}`);
});

test('Blender brain: emoji-style, nothing hangs below the back (no cerebellum or stem)', () => {
  const n = decodePoints(buf, 3200);
  let back = Infinity, mid = Infinity;
  for (let i = 0; i < n.length; i += 3) {
    if (n[i] < -0.8) back = Math.min(back, n[i + 1]);
    else if (n[i] < 0.8) mid = Math.min(mid, n[i + 1]);
  }
  assert.ok(back > mid - 0.05, `lowest at the back ${back}, in the middle ${mid}`);
});

import { decodeMesh } from '../src/agentCore.js';

const meshFile = await readFile(new URL('../assets/brain-mesh.bin', import.meta.url));
const meshBuf = meshFile.buffer.slice(meshFile.byteOffset, meshFile.byteOffset + meshFile.byteLength);

test('decodeMesh: header, then int16 positions, int8 normals, uint16 indices', () => {
  // 3 vertices, 3 indices
  const b = new ArrayBuffer(8 + 18 + 10 + 6);
  const dv = new DataView(b);
  dv.setUint32(0, 3, true); dv.setUint32(4, 3, true);
  [8000, 0, 0, 0, 8000, 0, 0, 0, -8000].forEach((v, i) => dv.setInt16(8 + i * 2, v, true));
  [127, 0, 0, 0, 127, 0, 0, 0, -127].forEach((v, i) => dv.setInt8(26 + i, v));
  [0, 1, 2].forEach((v, i) => dv.setUint16(36 + i * 2, v, true));
  const m = decodeMesh(b);
  assert.deepEqual([...m.positions], [1, 0, 0, 0, 1, 0, 0, 0, -1]);
  assert.deepEqual([...m.normals], [1, 0, 0, 0, 1, 0, 0, 0, -1]);
  assert.deepEqual([...m.indices], [0, 1, 2]);
});

test('Blender brain mesh: small enough for the web, indices valid, unit normals', () => {
  assert.ok(meshBuf.byteLength < 600_000, `${meshBuf.byteLength} bytes`);
  const m = decodeMesh(meshBuf);
  const vc = m.positions.length / 3;
  assert.ok(vc > 5000 && vc < 65536, `${vc} vertices`);
  assert.equal(m.indices.length % 3, 0);
  assert.ok(m.indices.every((i) => i < vc));
  for (let i = 0; i < m.normals.length; i += 3) {
    const l = Math.hypot(m.normals[i], m.normals[i + 1], m.normals[i + 2]);
    assert.ok(l > 0.9 && l < 1.1, `normal length ${l}`);
  }
});

import { decodeShapes } from '../src/agentCore.js';

const shapesFile = await readFile(new URL('../assets/shapes.bin', import.meta.url));
const shapesBuf = shapesFile.buffer.slice(shapesFile.byteOffset, shapesFile.byteOffset + shapesFile.byteLength);

test('decodeShapes: header then int16 triples per shape, prefix of each', () => {
  const b = new ArrayBuffer(8 + 2 * 2 * 6);
  const dv = new DataView(b);
  dv.setUint32(0, 2, true); dv.setUint32(4, 2, true);
  [8000, 0, 0, 0, 8000, 0, -8000, 0, 0, 0, 0, 8000].forEach((v, i) => dv.setInt16(8 + i * 2, v, true));
  const s = decodeShapes(b, 1);
  assert.equal(s.length, 2);
  assert.deepEqual([...s[0]], [1, 0, 0]);
  assert.deepEqual([...s[1]], [-1, 0, 0]);
});

test('shapes: three career poses, the agent, the guide and the tools, one point per brain point, framed alike', () => {
  const dv = new DataView(shapesBuf);
  assert.equal(dv.getUint32(0, true), 6);
  assert.equal(dv.getUint32(4, true), buf.byteLength / 6);
  for (const s of decodeShapes(shapesBuf, 3200)) {
    assert.equal(s.length, 3200 * 3);
    assert.ok(s.every(Number.isFinite));
    // Fitted to the same 4.6 x 4.4 box: as tall as it goes, unless it is
    // wide (the results guide), then as wide.
    const h = extent(s, 1), w = Math.max(extent(s, 0), extent(s, 2));
    assert.ok(h < 4.75 && w < 4.5, `height ${h} width ${w}`);
    assert.ok(h > 4 || w > 4.2, `height ${h} width ${w}: fills the box one way`);
  }
});
