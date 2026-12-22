// Perfect Pour: hold to pour, let go at the line. The last drops keep falling
// for a moment after you let go.
import { W, shape, text } from './draw.js';

const CX = W / 2, BASE = 424, FULL = 270, DRIP = 0.06;

export function create({ rng = Math.random } = {}) {
  let held = 0, wait = 0, spill = 0;
  const s = {
    score: 0, over: false, reason: '', note: '', phase: 'ready', level: 0, target: 0, band: 0, rate: 0,
    press() { if (s.phase === 'ready') { s.phase = 'pour'; held = 0; s.note = ''; } },
    release() {
      if (s.phase !== 'pour') return;
      if (held < 0.12) { s.phase = 'ready'; s.level = 0; s.note = 'Hold to pour, let go at the line.'; return; }
      s.phase = 'drip'; wait = DRIP;
    },
    update(dt) {
      if (s.phase === 'pour') {
        held += dt; s.level += s.rate * dt;
        if (s.level > FULL) { s.level = FULL; lose('It went everywhere.'); }
      } else if (s.phase === 'drip') {
        const d = Math.min(dt, wait); s.level += s.rate * d; wait -= d;
        if (wait <= 0) judge();
      } else if (s.phase === 'next') { wait -= dt; if (wait <= 0) round(); }
      if (s.over) spill += dt;
    },
    draw(g, pal) {
      const wide = (l) => 62 + 26 * (l / FULL);
      if (s.phase === 'pour' || s.phase === 'drip') { g.fillStyle = '#f4a3ba'; g.fillRect(CX - 7, 74, 14, BASE - s.level - 74); }
      // The jug.
      shape(g, pal, pal.mint, (p) => { p.moveTo(CX + 4, 72); p.lineTo(CX + 22, 24); p.lineTo(CX + 104, 40); p.lineTo(CX + 88, 100); p.closePath(); });
      shape(g, pal, null, (p) => { p.moveTo(CX + 102, 52); p.quadraticCurveTo(CX + 136, 66, CX + 92, 90); });
      // The target sits behind the juice and sticks out either side of the glass,
      // so the juice is never covered.
      const y = BASE - s.target, w = wide(s.target);
      g.fillStyle = pal.mint;
      g.globalAlpha = 0.45; g.fillRect(CX - w, y - s.band, w * 2, s.band * 2); g.globalAlpha = 1;
      for (const x of [CX - w - 30, CX + w + 8]) { g.beginPath(); g.roundRect(x, y - s.band, 22, s.band * 2, 5); g.fill(); }
      if (s.level > 0) { g.fillStyle = '#f4a3ba'; g.beginPath(); g.moveTo(CX - 62, BASE); g.lineTo(CX - wide(s.level), BASE - s.level); g.lineTo(CX + wide(s.level), BASE - s.level); g.lineTo(CX + 62, BASE); g.fill(); }
      g.strokeStyle = pal.ink; g.lineWidth = 2; g.setLineDash([6, 6]); g.beginPath(); g.moveTo(CX - w - 30, y); g.lineTo(CX + w + 30, y); g.stroke(); g.setLineDash([]);
      // The juice's surface, as a firm line.
      if (s.level > 0) { g.lineWidth = 3; g.strokeStyle = '#b8325a'; g.beginPath(); g.moveTo(CX - wide(s.level) + 2, BASE - s.level); g.lineTo(CX + wide(s.level) - 2, BASE - s.level); g.stroke(); }
      shape(g, pal, null, (p) => { p.moveTo(CX - 88, BASE - FULL); p.lineTo(CX - 62, BASE); p.quadraticCurveTo(CX, BASE + 8, CX + 62, BASE); p.lineTo(CX + 88, BASE - FULL); }, 3);
      if (s.over && s.level >= FULL) for (const d of [-1, 1]) { g.fillStyle = '#f4a3ba'; g.beginPath(); g.roundRect(CX + d * 94 - 6, BASE - FULL, 12, Math.min(FULL + 20, spill * 700), 6); g.fill(); }
      if (s.phase === 'next') text(g, s.perfect ? 'Perfect!' : 'Nice', CX, 130, { size: 30, font: 'Caveat, cursive', color: pal.cocoa });
    },
  };
  function round() {
    s.phase = 'ready'; s.level = 0;
    s.rate = Math.min(320, 120 + s.score * 13);
    s.band = Math.max(9, 24 - s.score * 1.1);
    s.target = 90 + rng() * 140;
  }
  function judge() {
    const off = s.level - s.target;
    if (off < -s.band) return lose('Not quite to the line.');
    if (off > s.band) return lose('A little past the line.');
    s.perfect = Math.abs(off) <= 4; s.score++; s.phase = 'next'; wait = 0.7;
  }
  function lose(why) { s.phase = 'end'; s.reason = why; s.over = true; }
  round();
  return s;
}
