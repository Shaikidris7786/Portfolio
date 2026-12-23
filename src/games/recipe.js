// Secret Recipe: a customer shows an order once; make it from memory.
import { W, shape, text, cup, cherry } from './draw.js';

const SIZES = [2, 3, 3, 4, 4, 5, 5, 6, 6, 7], PATIENCE = 4.5; // seconds to think about each tap
const NAMES = ['Cherry', 'Mint', 'Cocoa', 'Banana'];
const COLOURS = ['#d8435e', '#9fd8c2', '#8f5f47', '#f2c14e'];
const TOP = 366, CELL = W / 4;
const FACTS = ['336,000 duplicates in 1.8 million contacts. My biggest clean-up.', '15+ enterprise accounts, looked after at once.', 'Given 8 accounts at risk. 6 renewed.', '200K task records, recovered by one script.'];

function ingredient(g, pal, i, x, y, k = 1) {
  g.save(); g.translate(x, y); g.scale(k, k);
  if (i === 0) cherry(g, pal, 0, 4, 14);
  if (i === 1) { shape(g, pal, COLOURS[1], (p) => { p.moveTo(-18, 8); p.quadraticCurveTo(-10, -18, 18, -12); p.quadraticCurveTo(14, 16, -18, 8); }); shape(g, pal, null, (p) => { p.moveTo(-18, 8); p.lineTo(8, -5); }, 1.8); }
  if (i === 2) { shape(g, pal, COLOURS[2], (p) => p.roundRect(-16, -16, 32, 32, 5)); shape(g, pal, null, (p) => { p.moveTo(0, -16); p.lineTo(0, 16); p.moveTo(-16, 0); p.lineTo(16, 0); }, 1.8); }
  if (i === 3) shape(g, pal, COLOURS[3], (p) => { p.moveTo(-17, -10); p.quadraticCurveTo(-8, 22, 18, 4); p.quadraticCurveTo(0, 6, -10, -13); p.closePath(); });
  g.restore();
}

export function create({ rng = Math.random } = {}) {
  let t = 0, tapped = -1, tapT = 1, made = [];
  const s = {
    score: 0, over: false, reason: '', note: '', phase: 'show', order: [], at: 0, served: 0,
    get ready() { return s.phase === 'make' && !s.over; },
    press(x, y) { if (y >= TOP - 6) choose(Math.max(0, Math.min(3, Math.floor(x / CELL)))); },
    key(k) { if (!/^[1-4]$/.test(k)) return false; choose(Number(k) - 1); return true; },
    release() {},
    update(dt) {
      tapT += dt;
      if (s.over) return;
      t += dt;
      if (s.phase === 'show' && t > 0.35 + s.order.length * beat() + 0.1) { s.phase = 'make'; t = 0; }
      else if (s.phase === 'make' && t > PATIENCE) lose('The customer gave up waiting.');
      else if (s.phase === 'served' && t > 0.9) deal();
    },
    draw(g, pal) {
      // The customer's bubble: the order, one thing at a time, then your progress.
      shape(g, pal, pal.paper, (p) => { p.roundRect(60, 26, 240, 118, 18); p.moveTo(166, 144); p.lineTo(180, 164); p.lineTo(196, 144); });
      g.fillStyle = pal.paper; g.fillRect(168, 139, 26, 7);
      const now = (t - 0.35) / beat(), i = Math.floor(now);
      if (s.phase === 'show') {
        if (now >= 0 && i < s.order.length && now - i < 0.8) { const pop = Math.min(1, (now - i) * 7); ingredient(g, pal, s.order[i], 180, 78, 1.9 * pop); }
        text(g, 'Remember this…', 180, 128, { size: 20, font: 'Caveat, cursive', color: pal.cocoa });
      } else {
        const say = s.over ? 'Not my order!' : s.phase === 'served' ? 'Perfect. Next!' : 'Now you make it';
        text(g, say, 180, 62, { size: 26, font: 'Caveat, cursive', color: pal.cocoa });
        const n = s.order.length, gap = Math.min(34, 210 / n);
        for (let j = 0; j < n; j++) {
          const x = 180 + (j - (n - 1) / 2) * gap;
          if (j < s.at || s.over) ingredient(g, pal, s.order[j], x, 104, 0.72);
          else shape(g, pal, null, (p) => p.arc(x, 104, 7, 0, 7), 2);
        }
      }
      // Patience running out.
      if (s.phase === 'make' && !s.over) { g.fillStyle = pal.line; g.fillRect(110, 178, 140, 6); g.fillStyle = pal.pink; g.fillRect(110, 178, 140 * Math.max(0, 1 - t / PATIENCE), 6); }
      // What is in the cup so far.
      made.forEach((m, j) => ingredient(g, pal, m, 180 + ((j % 3) - 1) * 30, 246 - Math.floor(j / 3) * 22, 0.85));
      cup(g, pal, 180, 256, { rim: 62, base: 46, h: 74 });
      // The four things to tap.
      for (let j = 0; j < 4; j++) {
        const x = j * CELL + 6, hot = tapped === j && tapT < 0.18;
        g.globalAlpha = s.phase === 'make' || hot ? 1 : 0.4;
        shape(g, pal, hot ? pal.pink : pal.paper, (p) => p.roundRect(x, TOP, CELL - 12, 100, 14));
        ingredient(g, pal, j, x + (CELL - 12) / 2, TOP + 40, 1.15);
        text(g, NAMES[j], x + (CELL - 12) / 2, TOP + 80, { size: 14, color: pal.ink });
        g.globalAlpha = 1;
      }
    },
  };
  const beat = () => Math.max(0.5, 0.8 - s.served * 0.04);
  function choose(i) {
    if (!s.ready) return;
    tapped = i; tapT = 0;
    if (i !== s.order[s.at]) return lose(`That was ${NAMES[i].toLowerCase()}. They wanted ${NAMES[s.order[s.at]].toLowerCase()}.`);
    made.push(i); s.at++; s.score++; t = 0;
    if (s.at < s.order.length) return;
    s.served++; s.phase = 'served';
    s.note = s.served % 3 === 0 ? FACTS[(s.served / 3 - 1) % FACTS.length] : '';
  }
  function deal() {
    const n = SIZES[Math.min(s.served, SIZES.length - 1)];
    s.order = Array.from({ length: n }, () => Math.floor(rng() * 4));
    s.at = 0; made = []; t = 0; s.phase = 'show';
  }
  function lose(why) { s.reason = why; s.over = true; }
  deal();
  return s;
}
