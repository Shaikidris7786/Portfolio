// Odd One Out: a tray of milkshakes, one of them not quite like the others.
import { W, TINTS, shape, text, cup, cherry } from './draw.js';

const TOP = 104, BOARD = 344, EDGE = (W - BOARD) / 2;
// By score: how many a side, and what can be different.
const STAGES = [
  [0, 2, ['flavour', 'cherry']],
  [3, 3, ['flavour', 'cherry', 'straw']],
  [9, 4, ['cherry', 'straw', 'cream']],
  [17, 5, ['cherry', 'straw', 'cream']],
  [25, 5, ['straw', 'cream', 'dot']],
];
const MIXED = 12; // from here the flavours are mixed, to throw you off
const WAS = { flavour: 'It was the one in a different flavour.', cherry: 'It was the one with no cherry.', straw: 'It was the one with its straw the other way.', cream: 'It was the one with less cream.', dot: 'It was the one with a dot on its cup.' };

function milkshake(g, pal, { fill, cherry: top, straw, cream, dot }, x, y, k) {
  g.save(); g.translate(x, y); g.scale(k, k);
  shape(g, pal, pal.pink, (p) => { p.moveTo(straw * 5, -14); p.lineTo(straw * 17, -45); p.lineTo(straw * 23, -43); p.lineTo(straw * 12, -12); p.closePath(); }, 2);
  shape(g, pal, '#fdf2e2', (p) => { p.ellipse(0, -8, 25, cream ? 17 : 8, 0, Math.PI, 0); p.closePath(); }, 2.2);
  if (top) cherry(g, pal, -4, cream ? -29 : -20, 6.5);
  cup(g, pal, 0, -5, { rim: 27, base: 19, h: 46, fill: TINTS[fill] });
  if (dot) shape(g, pal, '#fdf2f5', (p) => p.arc(0, 20, 5.5, 0, 7), 2);
  g.restore();
}

export function create({ rng = Math.random } = {}) {
  let t = 0, cursor = -1, wrong = -1;
  const any = (list) => list[Math.floor(rng() * list.length)];
  const s = {
    score: 0, over: false, reason: '', note: '', phase: 'look', round: 0, n: 0, odd: 0, kind: '', mixed: false, items: [],
    get limit() { return Math.max(1.9, 6.5 - s.score * 0.15); },
    cell(i) { const side = Math.sqrt(s.n), size = BOARD / side; return { x: EDGE + (i % side) * size, y: TOP + Math.floor(i / side) * size, size }; },
    press(x, y) {
      const side = Math.sqrt(s.n), size = BOARD / side, col = Math.floor((x - EDGE) / size), row = Math.floor((y - TOP) / size);
      if (col >= 0 && row >= 0 && col < side && row < side) pick(row * side + col);
    },
    key(k) {
      const side = Math.sqrt(s.n), move = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -side, ArrowDown: side }[k];
      if (move) {
        if (cursor < 0) cursor = 0;
        else if (Math.abs(move) === 1 ? Math.floor((cursor + move) / side) === Math.floor(cursor / side) : cursor + move >= 0 && cursor + move < s.n) cursor += move;
        return true;
      }
      if (k !== 'Enter' && k !== ' ') return false;
      if (cursor >= 0) pick(cursor);
      return true;
    },
    release() {},
    update(dt) {
      if (s.over) return;
      t += dt;
      if (s.phase === 'found') { if (t > 0.28) deal(); }
      else if (t > s.limit) lose(`Too slow. ${WAS[s.kind]}`);
    },
    draw(g, pal) {
      const say = s.over ? 'That one!' : s.phase === 'found' ? 'Yes!' : s.mixed ? 'Ignore the flavours' : 'Which one is different?';
      text(g, say, W / 2, 40, { size: 30, font: 'Caveat, cursive', color: pal.cocoa });
      const left = s.phase === 'found' ? 1 : Math.max(0, 1 - t / s.limit);
      g.fillStyle = pal.line; g.fillRect(80, 72, 200, 7);
      g.fillStyle = pal.pink; g.fillRect(80, 72, 200 * left, 7);
      s.items.forEach((it, i) => {
        const c = s.cell(i), x = c.x + c.size / 2, y = c.y + c.size / 2, r = c.size / 2 - 3;
        const show = i === s.odd && (s.over || s.phase === 'found');
        if (show || i === wrong || i === cursor) shape(g, pal, show ? pal.mint2 : null, (p) => p.roundRect(x - r, y - r, r * 2, r * 2, 12), show ? 3.5 : 2);
        if (i === wrong) { g.globalAlpha = 0.45; }
        milkshake(g, pal, it, x, y + c.size * 0.02, c.size / 104);
        g.globalAlpha = 1;
      });
    },
  };
  function deal() {
    const [, side, kinds] = STAGES.findLast(([from]) => s.score >= from);
    s.n = side * side; s.odd = Math.floor(rng() * s.n); s.kind = any(kinds); s.mixed = s.score >= MIXED;
    s.round++; s.phase = 'look'; t = 0; cursor = cursor < 0 ? -1 : 0;
    const base = { fill: Math.floor(rng() * TINTS.length), cherry: true, straw: rng() < 0.5 ? 1 : -1, cream: true, dot: false };
    // Mixed flavours come in equal shares, so none is ever on its own.
    const fills = Array.from({ length: s.n }, (_, i) => (s.mixed ? i % 3 : base.fill));
    if (s.mixed) for (let i = s.n - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [fills[i], fills[j]] = [fills[j], fills[i]]; }
    s.items = fills.map((fill) => ({ ...base, fill }));
    const o = s.items[s.odd];
    if (s.kind === 'flavour') o.fill = (base.fill + 1 + Math.floor(rng() * (TINTS.length - 1))) % TINTS.length;
    if (s.kind === 'cherry') o.cherry = false;
    if (s.kind === 'straw') o.straw *= -1;
    if (s.kind === 'cream') o.cream = false;
    if (s.kind === 'dot') o.dot = true;
  }
  function pick(i) {
    if (s.over || s.phase !== 'look') return;
    if (i !== s.odd) { wrong = i; return lose(WAS[s.kind]); }
    s.score++; s.phase = 'found'; t = 0;
  }
  function lose(why) { s.reason = why; s.over = true; }
  deal();
  return s;
}
