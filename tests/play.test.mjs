import test from 'node:test';
import assert from 'node:assert/strict';
import { indiaTime, drinkAt, clockLine } from '../src/play/clock.js';
import { sortMess, messageFor } from '../src/play/mess-plan.js';
import { ROUNDS, createCall } from '../src/play/call.js';
import { receiptRows } from '../src/play/receipt-rows.js';
import { createMend } from '../src/play/mend.js';
import { badEnough } from '../src/play/losers.js';
import { handle, weekOf } from '../netlify/losers-core.mjs';

test('clock: Indian time from any moment, midnight included', () => {
  assert.deepEqual(indiaTime(new Date('2026-12-22T10:00:00Z')), { h: 15, text: '3:30 pm' });
  assert.deepEqual(indiaTime(new Date('2026-12-22T18:35:00Z')), { h: 0, text: '12:05 am' });
});
test('clock: coffee in the morning, a shake by day, chocolate late', () => {
  assert.deepEqual([4, 5, 10, 11, 21, 22, 0].map(drinkAt), ['chocolate', 'coffee', 'coffee', 'shake', 'shake', 'chocolate', 'chocolate']);
  assert.match(clockLine(new Date('2026-12-22T20:30:00Z')), /2:00 am in Bangalore.*breakfast/);
  for (let h = 0; h < 24; h++) assert.match(clockLine(new Date(Date.UTC(2026, 0, 1, h))), /^It's \d+:\d\d [ap]m in Bangalore\. .+\.$/);
});

test('mess: reads what kind of mess it is', () => {
  const kind = (t) => sortMess(t).kind;
  assert.equal(kind('Half our contacts are duplicates'), 'data');
  assert.equal(kind('Our biggest customer is angry and wants to cancel the renewal'), 'leaving');
  assert.equal(kind('My team copies numbers into a spreadsheet by hand every day'), 'manual');
  assert.equal(kind('Salesforce and our billing system never sync'), 'systems');
  assert.equal(kind('Nobody uses the new tool after onboarding'), 'adoption');
  assert.equal(kind('Two dashboards show different numbers for the same KPI'), 'numbers');
  assert.equal(kind('Everything is on fire'), 'other');
  assert.equal(kind('चीज़ें गड़बड़ हैं 🔥'), 'other');
});
test('mess: every plan is complete, and the message carries their words', () => {
  for (const t of ['duplicates', 'cancel', 'by hand', 'sync', 'nobody uses', 'dashboard', 'xyz']) {
    const p = sortMess(t);
    for (const key of ['title', 'who', 'look', 'first', 'ask']) assert.ok(p[key]?.length > 8, `${t}: ${key}`);
    const m = messageFor(t, p);
    assert.ok(m.includes(t) && m.includes(p.ask));
  }
});

test('call: the best replies turn the account green, the worst lose it', () => {
  const run = (pick) => { const c = createCall(); while (!c.done) c.choose(pick(c.round.replies)); return c; };
  const by = (dir) => (r) => r.reduce((a, b, i) => ((b.move - r[a].move) * dir > 0 ? i : a), 0);
  const best = run(by(1)), worst = run(by(-1));
  assert.equal(best.colour, 'green'); assert.equal(worst.colour, 'red');
  assert.ok(best.health <= 100 && worst.health >= 0);
  assert.equal(best.history.length, ROUNDS.length);
  assert.equal(createCall().colour, 'red');
});
test('call: each round has exactly one best reply, and it is not always first', () => {
  for (const r of ROUNDS) assert.equal(r.replies.filter((x) => x.move > 0).length, 1);
  assert.ok(new Set(ROUNDS.map((r) => r.replies.findIndex((x) => x.move > 0))).size > 1);
});

test('receipt: only charges for what they did, with plurals right', () => {
  const none = receiptRows({ sections: 1, roles: 0, shakes: 0, lost: 0, merged: 0, messes: 0, call: null, notes: 0, seconds: 9 });
  assert.deepEqual(none.items.map((i) => i[1]), ['career history (1 page)']);
  assert.equal(none.time, '9 s');
  const all = receiptRows({ sections: 6, roles: 1, shakes: 3, lost: 2, merged: 8, messes: 1, call: 'green', notes: 1, seconds: 252 });
  assert.equal(all.items.length, 8);
  assert.ok(all.items.some(([n, t]) => n === 3 && t === 'milkshakes, shaken'));
  assert.ok(all.items.some(([n, t]) => n === 1 && t === 'role, opened'));
  assert.equal(all.time, '4 min 12 s');
});

// ---------- The losers' board (server side) ----------
function fakeStore() {
  const m = new Map();
  return { m, list: async () => ({ blobs: [...m.keys()].map((key) => ({ key })) }), set: async (k, v) => { m.set(k, v); }, delete: async (k) => { m.delete(k); } };
}
const NOW = new Date('2026-12-22T10:00:00Z');
const post = (body, origin = 'https://shaik-idris.netlify.app') => new Request('https://x/api/losers', { method: 'POST', headers: { origin }, body: typeof body === 'string' ? body : JSON.stringify(body) });
const get = () => new Request('https://x/api/losers');

test('losers: worst score first, then the quickest loss', async () => {
  const s = fakeStore();
  for (const [score, ms] of [[3, 9000], [0, 2500], [0, 900], [1, 700]]) assert.equal((await handle(post({ game: 'pour', score, ms }), s, NOW)).status, 200);
  const { worst } = await (await handle(get(), s, NOW)).json();
  assert.deepEqual(worst.map((w) => [w.score, w.ms]), [[0, 900], [0, 2500], [1, 700]]);
  for (const w of worst) { assert.match(w.name, /^[A-Z][a-z]+ [A-Z][a-z]+$/); assert.equal(w.game, 'pour'); }
});
test('losers: a new week starts empty and old weeks are cleared away', async () => {
  const s = fakeStore();
  await handle(post({ game: 'recipe', score: 0, ms: 900 }), s, NOW);
  const later = new Date('2026-12-29T10:00:00Z');
  assert.notEqual(weekOf(NOW), weekOf(later));
  assert.deepEqual((await (await handle(get(), s, later)).json()).worst, []);
  await handle(post({ game: 'recipe', score: 1, ms: 900 }), s, later);
  assert.equal(s.m.size, 1);
});
test('losers: junk is refused and storage cannot be filled up', async () => {
  const s = fakeStore();
  for (const bad of ['nope', 'null', {}, { game: 'chess', score: 0, ms: 900 }, { game: 'pour', score: -1, ms: 900 }, { game: 'pour', score: 1.5, ms: 900 }, { game: 'pour', score: 0, ms: 5 }, { game: 'pour', score: 0, ms: 'x' }, 'x'.repeat(5000)]) {
    assert.equal((await handle(post(bad), s, NOW)).status, 400, JSON.stringify(bad).slice(0, 60));
  }
  assert.equal(s.m.size, 0);
  for (let i = 0; i < 60; i++) await handle(post({ game: 'odd', score: i, ms: 1000 + i }), s, NOW);
  assert.ok(s.m.size <= 20, `${s.m.size} kept`);
  assert.equal((await handle(new Request('https://x/api/losers', { method: 'DELETE' }), s, NOW)).status, 405);
});
test('losers: only his own site may post from a browser', async () => {
  const s = fakeStore();
  const ok = await handle(post({ game: 'pour', score: 0, ms: 900 }), s, NOW);
  assert.equal(ok.headers.get('access-control-allow-origin'), 'https://shaik-idris.netlify.app');
  assert.equal((await handle(post({ game: 'pour', score: 0, ms: 900 }, 'https://evil.example'), s, NOW)).status, 403);
});

test('mend: duplicates keep returning until the source is fixed', () => {
  const m = createMend(8);
  assert.equal(m.left, 8);
  let back = 0;
  for (let i = 0; i < 40; i++) back += m.merge();
  assert.ok(back > 0 && m.left > 0 && !m.done);
  m.fixSource();
  while (m.left) assert.equal(m.merge(), 0);
  assert.ok(m.done); assert.equal(m.merge(), 0);
  assert.equal(m.merged, 8 + back);
});
test('mend: the source can be fixed first', () => {
  const m = createMend(3); m.fixSource(); m.merge(); m.merge(); m.merge();
  assert.ok(m.done); assert.equal(m.merged, 3);
});
test('losers: a place is offered only for beating the worst three at being bad', () => {
  const w = [{ score: 0, ms: 900 }, { score: 1, ms: 900 }, { score: 2, ms: 900 }];
  assert.equal(badEnough(null, { score: 0, ms: 900 }), false);
  assert.equal(badEnough([], { score: 50, ms: 900 }), true);
  assert.equal(badEnough(w, { score: 2, ms: 800 }), true);
  assert.equal(badEnough(w, { score: 2, ms: 950 }), false);
  assert.equal(badEnough(w, { score: 0, ms: 200 }), false);
});

// ---------- The 60-second tour ----------
import { STEPS } from '../src/play/tour-plan.js';
import { readFileSync } from 'node:fs';
test('tour: it is sixty seconds, with time to read every line', () => {
  assert.equal(STEPS.reduce((n, s) => n + s.seconds, 0), 60);
  for (const s of STEPS) assert.ok(s.say.split(/\s+/).length / s.seconds <= 3, `too fast: ${s.say}`);
});
test('red accounts: given 8, renewed 6, lost 2, told the same way everywhere', () => {
  const page = readFileSync(new URL('../index.html', import.meta.url), 'utf8').replace(/<[^>]+>/g, '');
  const tour = STEPS.map((s) => s.say).join(' ');
  for (const text of [tour, page]) assert.match(text, /given 8[^.]*at risk of leaving[\s\S]{0,80}\b6\b[^.]*renew[^.]*lost 2/i);
  assert.doesNotMatch(tour + page, /won back|brought 6 of 8 back|6 of 8 recovered|accounts recovered/i);
});
test('largest project: 336,000 duplicates in 1.8 million contacts, the same everywhere', () => {
  const all = ['../index.html', '../src/play/tour-plan.js', '../src/play/breaker.js', '../src/games/recipe.js'].map((f) => readFileSync(new URL(f, import.meta.url), 'utf8')).join('\n');
  assert.doesNotMatch(all, /300,000|300K/);
  assert.match(STEPS.map((s) => s.say).join(' '), /336,000 duplicates in 1\.8 million contacts/);
});
test('tour: customer success is the job, messy data one part of it', () => {
  const say = STEPS.map((s) => s.say).join(' ');
  assert.match(say, /set customers up for success[^.]*renew/i);
  assert.ok(say.search(/success/i) < say.search(/messy data/i));
  assert.doesNotMatch(say, /data is my speciality/i);
});
test('tour: every number it says is already on the page', () => {
  const page = readFileSync(new URL('../index.html', import.meta.url), 'utf8').replace(/<[^>]+>/g, '');
  for (const s of STEPS) for (const n of s.say.match(/\$?\d[\d,.]*\d[+%MK]?|\b\d\b/g) ?? []) assert.ok(page.includes(n), `${n} is not on the page`);
});
