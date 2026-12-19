import test from 'node:test';
import assert from 'node:assert/strict';
import { KEYFRAMES, scrollProgress, frameAt, snapFrame, WORK_BAND, cameraWeightsAt, rolePos, GLOBE, AGENT } from '../src/choreography.js';

const L = KEYFRAMES.length - 1;
const T = (pos) => pos / L; // section position → scroll progress
const finite = (f) => [...f.cam, ...f.target, f.spread].every(Number.isFinite);

test('keyframes follow section order', () => {
  assert.deepEqual(KEYFRAMES.map(k => k.id), ['hero', 'what', 'work', 'results', 'how', 'toolkit', 'contact']);
});

test('scrollProgress clamps and guards zero range', () => {
  assert.equal(scrollProgress(-50, 1000), 0);
  assert.equal(scrollProgress(2000, 1000), 1);
  assert.equal(scrollProgress(500, 0), 0);
  assert.equal(scrollProgress(250, 1000), 0.25);
});

test('frameAt hits keyframes exactly at section stops', () => {
  assert.deepEqual(frameAt(0).cam, KEYFRAMES[0].cam);
  assert.deepEqual(frameAt(1).cam, KEYFRAMES[L].cam);
  assert.deepEqual(frameAt(T(1)).cam, KEYFRAMES[1].cam);
  assert.equal(frameAt(T(1)).section, 1);
  assert.deepEqual(frameAt(T(4)).cam, KEYFRAMES[4].cam);
  assert.equal(frameAt(T(4)).section, 4);
});

test('frameAt interpolates between stops', () => {
  const y = frameAt(T(0.5)).cam[1];
  assert.ok(y > 0 && y < 11, `y=${y}`);
});

test('frameAt survives bad input', () => {
  assert.ok(finite(frameAt(NaN)));
  assert.ok(finite(frameAt(-3)));
  assert.ok(finite(frameAt(Infinity)));
});

test('snapFrame returns nearest keyframe', () => {
  const f = snapFrame(T(1.2));
  assert.equal(f.section, 1);
  assert.deepEqual(f.cam, KEYFRAMES[1].cam);
});

test('local progress runs 0..1 inside a section', () => {
  assert.ok(frameAt(T(2)).local >= 0 && frameAt(T(2)).local <= 1);
});

// ---- Morph: brain (0) → career poses 1, 2, 3 in the work section → brain
// → the agent (5) for How I work → brain; the snow globe (4) at both ends.
const at = (pos) => frameAt(pos / (KEYFRAMES.length - 1));
const weights = (m) => { const w = [0, 0, 0, 0, 0, 0]; w[m.a] += 1 - m.k; w[m.b] += m.k; return w; };
const BRAIN = [1, 0, 0, 0, 0, 0], AGENT_ONLY = [0, 0, 0, 0, 0, 1];

test('shape slots: the globe is 4, the agent appended as 5', () => {
  assert.equal(GLOBE, 4);
  assert.equal(AGENT, 5);
});

test('brain between the globe opening and the career poses, for the results and the toolkit', () => {
  for (const pos of [0.65, 1, 3, 3.2, 4.65, 5, 5.3]) assert.deepEqual(weights(at(pos).morph), BRAIN, `pos ${pos}`);
});

test('How I work: the brain turns into the agent and back', () => {
  for (const pos of [3.9, 4, 4.1]) assert.deepEqual(weights(at(pos).morph), AGENT_ONLY, `pos ${pos}`);
  const inn = at(3.5).morph, out = at(4.4).morph;
  assert.ok(inn.a === 0 && inn.b === AGENT && inn.k > 0 && inn.k < 1, 'morphing in on the way to the stop');
  assert.ok(out.a === AGENT && out.b === 0 && out.k > 0 && out.k < 1, 'morphing out toward the toolkit');
});

test('How I work: the agent is whole and seen from the front', () => {
  for (const pos of [3.5, 3.9, 4, 4.1, 4.4]) assert.equal(at(pos).spread, 0, `pos ${pos}`);
  const how = KEYFRAMES.find((k) => k.id === 'how');
  assert.deepEqual(at(4).cam, how.cam);
  assert.ok(how.cam[2] - how.target[2] > 6, 'looks at it from the front');
  for (const k of KEYFRAMES) assert.ok(!('glow' in k) && !('focus' in k), `${k.id}: no node close-up any more`);
});

test('starts and ends as a snow globe', () => {
  assert.deepEqual(weights(at(0).morph), [0, 0, 0, 0, 1, 0]);
  assert.deepEqual(weights(at(0.1).morph), [0, 0, 0, 0, 1, 0]);
  assert.deepEqual(weights(at(L).morph), [0, 0, 0, 0, 1, 0]);
});

test('scrolling shakes the globe, then the brain comes out', () => {
  assert.equal(at(0).shake, 0);
  assert.ok(at(0.25).shake > 0.8, `shake ${at(0.25).shake}`);
  assert.deepEqual(weights(at(0.22).morph), [0, 0, 0, 0, 1, 0], 'the glass holds until the shake peaks');
  assert.ok(at(0.14).shake > 0.95, 'full shake while the globe is still closed');
  assert.ok(at(0.3).morph.b === 0 && at(0.3).morph.k > 0 && at(0.3).morph.k < 1, 'globe opening into the brain');
  assert.deepEqual(weights(at(0.45).morph), BRAIN, 'brain out while the intro is still pinned');
  assert.equal(at(0.65).shake, 0);
  assert.equal(at(1).shake, 0);
});

// Mid-point of each role's third of the work band (where the work card is pinned).
const [W0, W1] = WORK_BAND;
const mid = (r) => W0 + ((r + 0.5) * (W1 - W0)) / 3;

test('work band sits where the work card is pinned', () => {
  assert.ok(W0 >= 1.9 && W0 <= 2.05 && W1 > 2.5 && W1 < 2.8, `band ${WORK_BAND}`);
});

test('each role holds its own pose mid-third', () => {
  for (const r of [0, 1, 2]) {
    const w = [0, 0, 0, 0, 0, 0]; w[r + 1] = 1;
    assert.deepEqual(weights(at(mid(r)).morph), w, `role ${r}`);
    assert.equal(at(mid(r)).role, r);
  }
  assert.equal(at(0.5).role, -1);
  assert.equal(at(3.2).role, -1);
});

test('morph and spread never jump as you scroll', () => {
  let prev = weights(frameAt(0).morph), prevS = frameAt(0).spread;
  const N = 800 * L; // samples: the same per section, however many sections
  for (let i = 1; i <= N; i++) {
    const f = frameAt(i / N), w = weights(f.morph);
    const d = w.reduce((s, v, j) => s + Math.abs(v - prev[j]), 0);
    assert.ok(d < 0.06, `morph jump ${d} at t=${i / N}`);
    assert.ok(Math.abs(f.spread - prevS) < 0.03, `spread jump at t=${i / N}`);
    prev = w; prevS = f.spread;
  }
});

test('poses are whole (not split into clusters) while they show', () => {
  for (const r of [0, 1, 2]) assert.equal(at(mid(r)).spread, 0, `role ${r}`);
  assert.equal(at(1).spread, 1);
  assert.equal(at(3).spread, 0, 'results: the whole brain');
  assert.equal(at(4).spread, 0, 'How I work: the whole agent');
  assert.equal(at(5).spread, 0.4, 'toolkit: half open');
});

test('reduced motion snaps to the pose for the role', () => {
  const f = snapFrame(T(mid(1)));
  assert.deepEqual(weights(f.morph), [0, 0, 1, 0, 0, 0]);
  assert.equal(f.spread, 0);
});

test('reduced motion: snapped frames hold keyframe spread, and the role pose in work', () => {
  assert.equal(snapFrame(T(1.2)).spread, 1);       // top view, fully open
  for (const pos of [3.6, 4, 4.4]) {             // How I work: the agent, whole
    assert.equal(snapFrame(T(pos)).spread, 0);
    assert.deepEqual(weights(snapFrame(T(pos)).morph), AGENT_ONLY, `pos ${pos}`);
  }
  assert.equal(snapFrame(T(3)).spread, 0);         // results: the whole brain
  assert.deepEqual(weights(snapFrame(T(3)).morph), BRAIN);
  assert.equal(snapFrame(T(5)).spread, 0.4);       // toolkit: half open
  assert.deepEqual(weights(snapFrame(T(5)).morph), BRAIN);
  assert.deepEqual(weights(snapFrame(T(mid(0))).morph), [0, 1, 0, 0, 0, 0]); // first role
  assert.deepEqual(weights(snapFrame(0).morph), [0, 0, 0, 0, 1, 0]); // globe at the top
  assert.deepEqual(weights(snapFrame(1).morph), [0, 0, 0, 0, 1, 0]); // and at contact
  assert.equal(snapFrame(T(mid(0))).role, 0);
});

test('camera holds the work view for all three poses', () => {
  const work = KEYFRAMES.find((k) => k.id === 'work');
  for (const pos of [W0, mid(0), mid(1), mid(2), W1]) {
    assert.deepEqual(at(pos).cam, work.cam, `cam at pos ${pos}`);
    assert.deepEqual(at(pos).target, work.target, `target at pos ${pos}`);
  }
});

test('camera never jumps', () => {
  let prev = frameAt(0).cam;
  const N = 800 * L;
  for (let i = 1; i <= N; i++) {
    const c = frameAt(i / N).cam;
    const d = Math.hypot(c[0] - prev[0], c[1] - prev[1], c[2] - prev[2]);
    assert.ok(d < 0.15, `camera jump ${d} at t=${i / N}`);
    prev = c;
  }
});

test('cameraWeightsAt: weights sum to 1 and follow the camera timeline', () => {
  for (let i = 0; i <= 500; i++) {
    const w = cameraWeightsAt((i / 500) * L);
    assert.ok(Math.abs(w.reduce((a, b) => a + b, 0) - 1) < 1e-9);
  }
  assert.equal(cameraWeightsAt(0)[0], 1);
  assert.equal(cameraWeightsAt(0.5)[1], 0, 'the camera has not left the intro yet');
  assert.equal(cameraWeightsAt(1)[1], 1);
  assert.equal(cameraWeightsAt(3)[3], 1);
  assert.equal(cameraWeightsAt(L)[L], 1);
});

test('keyframes are object-centred: each stop looks at what it shows', () => {
  for (const k of KEYFRAMES) {
    assert.ok(Math.abs(k.target[0]) <= 0.3, `${k.id} target x ${k.target[0]}`);
    assert.ok(Math.abs(k.cam[0] - k.target[0]) <= 0.5, `${k.id} looks sideways`);
  }
});

test('rolePos: each role lands mid-third of the work band, showing its pose', () => {
  for (const r of [0, 1, 2]) {
    assert.equal(rolePos(r), mid(r));
    assert.equal(at(rolePos(r)).role, r);
    const w = [0, 0, 0, 0, 0, 0]; w[r + 1] = 1;
    assert.deepEqual(weights(at(rolePos(r)).morph), w);
  }
  assert.equal(rolePos(-4), rolePos(0));
  assert.equal(rolePos(9), rolePos(2));
  assert.equal(rolePos(NaN), rolePos(0));
});

test('transitions never swoop in: the camera stays at least as far as the nearer stop', () => {
  const dist = (f) => Math.hypot(...f.cam.map((v, i) => v - f.target[i]));
  for (let i = 0; i < L; i++) {
    const lo = Math.min(dist(at(i)), dist(at(i + 1)));
    for (let s = 1; s < 50; s++) {
      const p = i + s / 50;
      assert.ok(dist(at(p)) >= lo - 1e-6, `pos ${p.toFixed(2)}: ${dist(at(p)).toFixed(2)} < ${lo.toFixed(2)}`);
    }
  }
  // Rising from the front to the top view, it backs off past both stops.
  assert.ok(dist(at(0.8)) > dist(at(1)), 'pulls back while the network opens');
});
