import test from 'node:test';
import assert from 'node:assert/strict';
import { KEYFRAMES, scrollProgress, frameAt, snapFrame } from '../src/choreography.js';

const finite = (f) => [...f.cam, ...f.target, f.spread].every(Number.isFinite);

test('keyframes follow section order', () => {
  assert.deepEqual(KEYFRAMES.map(k => k.id), ['hero', 'what', 'work', 'how', 'contact']);
});

test('scrollProgress clamps and guards zero range', () => {
  assert.equal(scrollProgress(-50, 1000), 0);
  assert.equal(scrollProgress(2000, 1000), 1);
  assert.equal(scrollProgress(500, 0), 0);
  assert.equal(scrollProgress(250, 1000), 0.25);
});

test('frameAt hits keyframes exactly at section stops', () => {
  assert.deepEqual(frameAt(0).cam, KEYFRAMES[0].cam);
  assert.deepEqual(frameAt(1).cam, KEYFRAMES[4].cam);
  assert.deepEqual(frameAt(0.25).cam, KEYFRAMES[1].cam);
  assert.equal(frameAt(0.25).section, 1);
});

test('frameAt interpolates between stops', () => {
  const y = frameAt(0.125).cam[1];
  assert.ok(y > 0 && y < 11, `y=${y}`);
});

test('frameAt survives bad input', () => {
  assert.ok(finite(frameAt(NaN)));
  assert.ok(finite(frameAt(-3)));
  assert.ok(finite(frameAt(Infinity)));
});

test('snapFrame returns nearest keyframe', () => {
  const f = snapFrame(0.3);
  assert.equal(f.section, 1);
  assert.deepEqual(f.cam, KEYFRAMES[1].cam);
});

test('local progress runs 0..1 inside a section', () => {
  assert.ok(frameAt(0.5).local >= 0 && frameAt(0.5).local <= 1);
});

test('glow wakes only for the close-up section', () => {
  assert.equal(frameAt(0.75).glow, 1);
  assert.equal(frameAt(0).glow, 0);
  assert.ok(frameAt(0.7).glow > 0 && frameAt(0.7).glow < 1);
  assert.equal(snapFrame(0.8).glow, 1);
});
