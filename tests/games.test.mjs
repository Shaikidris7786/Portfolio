import test from 'node:test';
import assert from 'node:assert/strict';
import { create as recipe } from '../src/games/recipe.js';
import { create as pour } from '../src/games/pour.js';
import { create as run } from '../src/games/run.js';
import { create as odd } from '../src/games/odd.js';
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

const cook = (g, pick = (want) => want) => { // plays one tap as soon as it is allowed
  if (g.phase === 'make' && g.ready) g.key(String(pick(g.order[g.at]) + 1));
};
test('recipe: remembering every order keeps you going, and orders grow', () => {
  const g = recipe({ rng: seeded(1) }), sizes = new Set();
  play(g, (s) => { sizes.add(s.order.length); cook(s); }, { upTo: 30 });
  assert.equal(g.over, false); assert.ok(g.score >= 30);
  assert.ok(sizes.has(3) && Math.max(...sizes) >= 5, [...sizes].join());
});
test('recipe: a wrong ingredient or dawdling each end it', () => {
  const a = recipe({ rng: seeded(1) }); play(a, (s) => cook(s, (w) => (w + 1) % 4), { seconds: 30 });
  const b = recipe({ rng: seeded(1) }); play(b, null, { seconds: 40 });
  assert.ok(a.over && b.over); assert.notEqual(a.reason, b.reason); assert.equal(a.score, 0);
});
test('recipe: tapping while the order is still being given does nothing', () => {
  const g = recipe({ rng: seeded(2) });
  g.update(DT); assert.equal(g.phase, 'show');
  for (const x of [45, 135, 225, 315]) g.press(x, 420);
  assert.equal(g.score, 0); assert.equal(g.over, false);
});
test('recipe: the four places to tap match the four keys', () => {
  [45, 135, 225, 315].forEach((x, i) => {
    const g = recipe({ rng: seeded(3) }); play(g, null, { seconds: 0.01 });
    while (g.phase === 'show') g.update(DT);
    g.press(x, 420);
    assert.equal(g.over, g.order[0] !== i);
  });
});
test('recipe: every third order shares a fact', () => {
  const g = recipe({ rng: seeded(1) }); let served = 0;
  play(g, (s) => { if (s.served !== served) { served = s.served; assert.equal(/\d/.test(s.note), served % 3 === 0, `order ${served}: ${s.note}`); } cook(s); }, { upTo: 40 });
  assert.ok(served >= 6);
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

// Jumps so the middle of the hop is over the middle of the ice, give or take `off` seconds.
const runBot = (off = () => 0) => (s) => {
  const o = s.items.find((i) => i.x + i.w > s.x);
  if (o && s.grounded && (o.x + o.w / 2 - s.x) / s.speed < 0.362 + off()) s.press();
};
// Ordinary people: usually close, now and then well off.
const person = (seed) => { const r = seeded(seed + 50); return () => (r() + r() + r() - 1.5) * 0.17; };
const runs = (upTo = 200) => seeds.map((seed) => {
  const slip = person(seed); let off = slip(), last = 0;
  const g = run({ rng: seeded(seed) });
  const t = play(g, (s) => { if (s.score !== last) { last = s.score; off = slip(); } runBot(() => off)(s); }, { upTo });
  return { score: g.score, t };
});
test('run: perfect hops can always clear it, however fast it gets', () => {
  for (const seed of seeds) {
    const g = run({ rng: seeded(seed) });
    play(g, runBot(), { upTo: 60 });
    assert.equal(g.score, 60, `seed ${seed} stopped at ${g.score}`);
  }
});
test('run: a warm-up at first, then most people are out around 25 to 30', () => {
  const r = runs(), scores = r.map((x) => x.score);
  assert.ok(median(scores) >= 20 && median(scores) <= 34, `scores ${scores}`);
  assert.ok(scores.filter((n) => n < 8).length <= 2, `too hard too soon: ${scores}`);
  assert.ok(median(r.map((x) => x.t)) < 60, 'over within a minute');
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

const at = (g, i) => { const c = g.cell(i); return [c.x + c.size / 2, c.y + c.size / 2]; };
// A person: takes longer the more shakes there are and the subtler the difference.
const LOOK = { flavour: 0.012, cherry: 0.03, straw: 0.05, cream: 0.065, dot: 0.08 };
const looker = (seed, pace = 1) => {
  const r = seeded(seed + 77); let round = -1, found = 0, t = 0;
  return (g) => {
    if (g.phase !== 'look') return;
    if (g.round !== round) { round = g.round; t = 0; found = pace * (0.5 + g.n * LOOK[g.kind] * (0.3 + 1.4 * r()) * (g.mixed ? 1.25 : 1)); }
    if ((t += DT) >= found) g.press(...at(g, g.odd));
  };
};
test('odd one out: easy to begin with, and most people are out around 25 to 30', () => {
  const r = seeds.map((n) => { const g = odd({ rng: seeded(n) }); const t = play(g, looker(n), { seconds: 200 }); return { score: g.score, t }; });
  const scores = r.map((x) => x.score);
  assert.ok(median(scores) >= 20 && median(scores) <= 34, `scores ${scores}`);
  assert.ok(scores.every((n) => n >= 8), `too hard too soon: ${scores}`);
  assert.ok(median(r.map((x) => x.t)) < 60, 'over within a minute');
});
test('odd one out: exactly one is different, and flavours never give a false answer', () => {
  for (const n of seeds) {
    const g = odd({ rng: seeded(n) }); let round = -1;
    play(g, (s) => {
      if (s.phase !== 'look') return;
      if (s.round !== round) {
        round = s.round;
        const look = (i) => JSON.stringify({ ...i, fill: s.mixed ? 0 : i.fill });
        const same = s.items.filter((i) => look(i) === look(s.items[(s.odd + 1) % s.n]));
        assert.equal(same.length, s.n - 1, `round ${round} (${s.kind})`);
        if (s.mixed) for (const f of new Set(s.items.map((i) => i.fill))) assert.ok(s.items.filter((i) => i.fill === f).length >= 2, 'a flavour on its own would look like the odd one');
      }
      s.press(...at(s, s.odd));
    }, { upTo: 40 });
    assert.equal(g.score, 40);
  }
});
test('odd one out: the wrong shake or running out of time ends it, and it says which one it was', () => {
  const a = odd({ rng: seeded(1) }); a.update(DT); a.press(...at(a, (a.odd + 1) % a.n));
  const b = odd({ rng: seeded(1) }); const t = play(b, null, { seconds: 30 });
  assert.ok(a.over && b.over); assert.notEqual(a.reason, b.reason); assert.equal(a.score, 0);
  assert.ok(t > 4, 'time to look on the first one');
  assert.match(a.reason, /flavour|cherry/);
});
test('odd one out: a tap between shakes does nothing; keys can play it too', () => {
  const g = odd({ rng: seeded(3) }); g.update(DT);
  g.press(180, 5); assert.equal(g.over, false);
  assert.equal(g.key('x'), false);
  const side = Math.sqrt(g.n);
  for (let k = 0; k < side; k++) { g.key('ArrowLeft'); g.key('ArrowUp'); }
  for (let k = 0; k < g.odd % side; k++) g.key('ArrowRight');
  for (let k = 0; k < Math.floor(g.odd / side); k++) g.key('ArrowDown');
  assert.equal(g.key('Enter'), true); assert.equal(g.score, 1);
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
