import test from 'node:test';
import assert from 'node:assert/strict';
import { create as stack } from '../src/games/stack.js';
import { create as pour } from '../src/games/pour.js';
import { create as run } from '../src/games/run.js';
import { create as sprinkle } from '../src/games/catch.js';
import { createOrder } from '../src/games/order.js';

// Small seeded random, so every run is the same.
function seeded(a) {
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const DT = 1 / 60;
// Plays until it is lost, the score is reached or time runs out.
function play(game, bot, { seconds = 240, upTo = Infinity } = {}) {
  let t = 0;
  for (; t < seconds && !game.over && game.score < upTo; t += DT) { bot?.(game); game.update(DT); }
  return t;
}
const median = (list) => [...list].sort((a, b) => a - b)[Math.floor(list.length / 2)];
const seeds = Array.from({ length: 15 }, (_, i) => i + 1);

test('stack: careful drops build a tall tower', () => {
  const g = stack({ rng: seeded(1) });
  play(g, (s) => { if (s.phase === 'swing' && Math.abs(s.swingX() - s.topX()) < 4) s.press(); }, { upTo: 15 });
  assert.equal(g.score, 15);
  assert.equal(g.over, false);
});
test('stack: dropping far off the cup ends it with a reason', () => {
  const g = stack({ rng: seeded(1) });
  play(g, (s) => { if (s.phase === 'swing' && Math.abs(s.swingX() - s.topX()) > 100) s.press(); }, { seconds: 10 });
  assert.equal(g.over, true);
  assert.equal(g.score, 0);
  assert.ok(g.reason);
});
test('stack: leaning the same way every time topples the tower', () => {
  const g = stack({ rng: seeded(1), calm: true });
  play(g, (s) => { const d = s.swingX() - s.topX(); if (s.phase === 'swing' && d > 20 && d < 27) s.press(); }, { seconds: 60 });
  assert.equal(g.over, true);
  assert.ok(g.score >= 2 && g.score < 8, `score ${g.score}`);
});
test('stack: every fifth scoop shares a fact', () => {
  const g = stack({ rng: seeded(1) });
  const bot = (s) => { if (s.phase === 'swing' && Math.abs(s.swingX() - s.topX()) < 4) s.press(); };
  play(g, bot, { upTo: 4 }); assert.equal(g.note, '');
  play(g, bot, { upTo: 5 }); assert.match(g.note, /\d/);
});

// A person aims for the middle but is up to a seventh of a second early or late.
const personAt = (seed) => {
  const rng = seeded(seed + 100);
  let miss = null, last, lead;
  return (s) => {
    if (s.phase !== 'swing') { miss = null; return; }
    if (miss === null) { miss = (rng() * 2 - 1) * 0.14; last = lead = undefined; }
    const d = s.swingX() - s.topX();
    if (last !== undefined) {
      const l = d + ((d - last) / DT) * miss; // where it will be, or was, `miss` seconds away
      if (lead !== undefined && l * lead <= 0) s.press();
      lead = l;
    }
    last = d;
  };
};
test('stack: a person with ordinary timing gets a real tower, not two scoops', () => {
  const scores = seeds.map((seed) => { const g = stack({ rng: seeded(seed) }); play(g, personAt(seed), { upTo: 40 }); return g.score; });
  assert.ok(median(scores) >= 12, `median ${median(scores)} of ${scores}`);
  assert.ok(median(scores) < 40, 'still possible to lose');
});
test('stack: the first scoops fall slowly enough to follow', () => {
  const g = stack({ rng: seeded(1), calm: true });
  while (Math.abs(g.swingX() - g.topX()) > 4) g.update(DT);
  g.press();
  let t = 0; while (g.phase === 'fall') { g.update(DT); t += DT; }
  assert.ok(t >= 0.85 && t <= 1.3, `${t.toFixed(2)} s`);
});

const pourBot = (aim) => (s) => {
  if (s.phase === 'ready') s.press();
  else if (s.phase === 'pour' && s.level >= aim(s)) s.release();
};
test('pour: letting go at the line scores, round after round', () => {
  const g = pour({ rng: seeded(2) });
  play(g, pourBot((s) => s.target - s.rate * 0.06), { upTo: 25 });
  assert.equal(g.score, 25);
});
test('pour: short, over the line and spilling each end it differently', () => {
  const reasons = [(s) => s.target - s.band - 25, (s) => s.target + s.band + 15, () => Infinity].map((aim) => {
    const g = pour({ rng: seeded(2) });
    play(g, pourBot(aim), { seconds: 20 });
    assert.equal(g.over, true);
    assert.equal(g.score, 0);
    return g.reason;
  });
  assert.equal(new Set(reasons).size, 3, reasons.join(' | '));
});
test('pour: a quick tap by someone who has not read the hint does not lose', () => {
  const g = pour({ rng: seeded(2) });
  g.press(); g.update(DT); g.release(); g.update(DT);
  assert.equal(g.over, false);
  assert.equal(g.phase, 'ready');
  assert.match(g.note, /hold/i);
});

// Jumps when the next ice cube is `ahead` seconds away.
const runBot = (ahead) => (s) => {
  const o = s.items.find((i) => i.x + i.w > s.x);
  if (o && s.grounded && (o.x - s.x) / s.speed < ahead()) s.press();
};
test('run: jumping in time clears cube after cube', () => {
  for (const seed of seeds) {
    const g = run({ rng: seeded(seed) });
    play(g, runBot(() => 0.25), { upTo: 40 });
    assert.equal(g.score, 40, `seed ${seed} stopped at ${g.score}`);
  }
});
test('run: a person with ordinary timing does well, and never jumping loses', () => {
  const scores = seeds.map((seed) => {
    const rng = seeded(seed + 50); let aim = 0.25, last = 0;
    const g = run({ rng: seeded(seed) });
    play(g, (s) => { if (s.score !== last) { last = s.score; aim = 0.25 + (rng() * 2 - 1) * 0.12; } runBot(() => aim)(s); }, { upTo: 60 });
    return g.score;
  });
  assert.ok(median(scores) >= 8, `scores ${scores}`);
  const still = run({ rng: seeded(1) });
  assert.ok(play(still, null, { seconds: 20 }) > 1.5, 'time to look before the first cube');
  assert.equal(still.over, true); assert.equal(still.score, 0); assert.ok(still.reason);
});
test('run: pressing just before landing still jumps', () => {
  const g = run({ rng: seeded(1) });
  g.press(); g.update(DT);
  while (!(g.vy > 0 && g.height < 25)) g.update(DT);
  g.press();
  for (let i = 0; i < 12; i++) g.update(DT);
  assert.ok(g.height > 10, `height ${g.height}`);
});

const catchBot = (s) => {
  const t = s.items.filter((i) => i.kind === 'sprinkle' && i.y < s.cupY).sort((a, b) => b.y - a.y)[0];
  if (t && Math.abs(t.x - s.x) > 14) s.press(t.x > s.x ? 300 : 60); else s.release();
};
test('catch: a player who follows the sprinkles does well', () => {
  const scores = seeds.map((n) => { const g = sprinkle({ rng: seeded(n) }); play(g, catchBot, { seconds: 120 }); return g.score; });
  assert.ok(median(scores) >= 15, `scores ${scores}`);
});
test('catch: doing nothing loses in a fair time', () => {
  for (const n of seeds) {
    const g = sprinkle({ rng: seeded(n) });
    const t = play(g, null, { seconds: 90 });
    assert.equal(g.over, true, `seed ${n} never ended`);
    assert.ok(t > 4, `seed ${n} ended after ${t.toFixed(1)}s`);
  }
});
test('catch: hold a side to go that way, let go to stop, and it stays on screen', () => {
  const g = sprinkle({ rng: seeded(4) });
  const go = (n) => { const x = g.x; for (let i = 0; i < n; i++) g.update(DT); return g.x - x; };
  assert.equal(go(10), 0, 'still until asked');
  g.press(300); assert.ok(go(10) > 20);
  g.release(); assert.equal(go(10), 0);
  g.press(60); assert.ok(go(10) < -20);
  go(200); assert.ok(g.x >= 40);
  g.press(300); go(200); assert.ok(g.x <= 320);
});

test('order: playing one again does not use up the game that was suggested', () => {
  for (const seed of seeds) {
    const o = createOrder(['a', 'b', 'c', 'd'], seeded(seed));
    o.played('a'); o.next(); o.played('a'); o.next(); o.played('a');
    const seen = new Set();
    for (let i = 0; i < 3; i++) { const id = o.next(); o.played(id); seen.add(id); }
    assert.deepEqual([...seen].sort(), ['b', 'c', 'd']);
  }
});

test('order: next is always different, and all four come before a repeat', () => {
  const ids = ['a', 'b', 'c', 'd'];
  for (const seed of seeds) {
    const o = createOrder(ids, seeded(seed));
    const go = () => { const id = o.next(); o.played(id); return id; };
    o.played('c');
    const seen = ['c', go(), go(), go()];
    assert.deepEqual([...seen].sort(), ids);
    let last = seen[3];
    for (let i = 0; i < 12; i++) { const n = go(); assert.notEqual(n, last); last = n; }
  }
});
