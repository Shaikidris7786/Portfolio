import test from 'node:test';
import assert from 'node:assert/strict';
import { wobble, sprinkleStep } from '../src/milkshake.js';

test('wobble: still before the shake starts', () => {
  assert.equal(wobble(0.5, 1), 0);
});

test('wobble: clearly moving just after a shake', () => {
  assert.ok(Math.abs(wobble(1.1, 1)) > 0.02, `wobble ${wobble(1.1, 1)}`);
});

test('wobble: settled 1.3s after the shake', () => {
  assert.ok(Math.abs(wobble(2.3, 1)) < 0.001, `wobble ${wobble(2.3, 1)}`);
});

test('sprinkleStep: gravity, motion and ageing, without touching its input', () => {
  const s = { p: [0, 1, 0], v: [1, 2, -1], life: 1 };
  const frozen = JSON.stringify(s);
  const n = sprinkleStep(s, 0.1);
  assert.equal(JSON.stringify(s), frozen, 'input mutated');
  assert.ok(Math.abs(n.v[1] - (2 - 0.9)) < 1e-9, `vy ${n.v[1]}`);
  assert.deepEqual(n.v.map((v, i) => i === 1 ? 0 : v), [1, 0, -1]);
  assert.ok(Math.abs(n.p[0] - 0.1) < 1e-9 && Math.abs(n.p[2] + 0.1) < 1e-9, `p ${n.p}`);
  assert.ok(Math.abs(n.life - 0.9) < 1e-9);
});
