// Sprinkle Catch: hold a side to slide the cup that way, let go to stop. Catch
// the sprinkles, dodge the chillies, and don't let three sprinkles hit the floor.
import { W, H, TINTS, shape, text, cup, cherry } from './draw.js';

const CUP_Y = 410, LEFT = 52, RIGHT = W - 52, SPEED = 310;

export function create({ rng = Math.random } = {}) {
  let gap = 0.5, lastX = W / 2, count = 0;
  const s = {
    score: 0, over: false, reason: '', note: '', x: W / 2, dir: 0, steers: true, items: [], lives: 3, half: 44, cupY: CUP_Y,
    press(x) { s.dir = x < W / 2 ? -1 : 1; },
    release() { s.dir = 0; },
    update(dt) {
      if (s.over) return;
      s.x = Math.min(RIGHT, Math.max(LEFT, s.x + s.dir * SPEED * dt));
      // The cup shrinks as you score: roomy at first, tight from 20 on.
      const want = Math.max(19, 44 - Math.max(0, s.score - 4) * 1.05);
      s.half += (want - s.half) * Math.min(1, dt * 6);
      gap -= dt;
      if (gap <= 0) spawn();
      for (const i of s.items) {
        const was = i.y;
        i.y += i.v * dt; i.a += dt * 3;
        if (was < CUP_Y && i.y >= CUP_Y && Math.abs(i.x - s.x) < (i.kind === 'chilli' ? s.half * 0.77 : s.half)) {
          i.gone = true;
          if (i.kind === 'chilli') return lose('Chilli milkshake. Nobody ordered that.');
          s.score++;
        } else if (i.y > H - 8) {
          i.gone = true;
          if (i.kind === 'sprinkle' && --s.lives <= 0) return lose('Three sprinkles on the floor.');
        }
      }
      s.items = s.items.filter((i) => !i.gone);
    },
    draw(g, pal) {
      g.strokeStyle = pal.line; g.lineWidth = 3; g.beginPath(); g.moveTo(16, H - 6); g.lineTo(W - 16, H - 6); g.stroke();
      for (const i of s.items) {
        g.save(); g.translate(i.x, i.y);
        if (i.kind === 'chilli') {
          g.rotate(Math.sin(i.a) * 0.3);
          shape(g, pal, '#d8435e', (p) => { p.moveTo(-9, -14); p.quadraticCurveTo(12, -12, 5, 20); p.quadraticCurveTo(-13, 8, -9, -14); });
          shape(g, pal, pal.mint, (p) => { p.moveTo(-9, -14); p.quadraticCurveTo(-4, -22, 2, -24); }, 4);
        } else { g.rotate(i.a); shape(g, pal, i.fill, (p) => p.roundRect(-5, -13, 10, 26, 5), 2); }
        g.restore();
      }
      cup(g, pal, s.x, CUP_Y, { rim: s.half, base: s.half * 0.73, h: 50 });
      // Where to press: an arrow on each side, brighter while it is held.
      for (const d of [-1, 1]) {
        const x = d < 0 ? 30 : W - 30, y = 250;
        g.globalAlpha = s.dir === d ? 1 : 0.35;
        shape(g, pal, s.dir === d ? pal.pink : null, (p) => { p.moveTo(x + d * 11, y); p.lineTo(x - d * 9, y - 15); p.lineTo(x - d * 9, y + 15); p.closePath(); });
        g.globalAlpha = 1;
      }
      for (let i = 0; i < s.lives; i++) cherry(g, pal, 24 + i * 28, 34);
      text(g, 'lives', 24 + s.lives * 28, 34, { size: 20, font: 'Caveat, cursive', color: pal.cocoa, align: 'left' });
    },
  };
  function spawn() {
    const v = Math.min(430, 140 + s.score * 9);
    gap = Math.max(0.5, 1.3 - s.score * 0.03);
    // The next sprinkle is always close enough to get to.
    const reach = SPEED * gap * 0.6;
    const x = Math.min(RIGHT, Math.max(LEFT, lastX + (rng() * 2 - 1) * reach));
    s.items.push({ kind: 'sprinkle', x, y: -20, v, a: rng() * 6, fill: TINTS[count % TINTS.length] });
    if (++count > 3 && rng() < Math.min(0.75, 0.25 + s.score * 0.018)) {
      const cx = x > W / 2 ? LEFT + rng() * (x - 110 - LEFT) : x + 110 + rng() * (RIGHT - x - 110);
      s.items.push({ kind: 'chilli', x: cx, y: -20 - rng() * 60, v, a: 0 });
    }
    lastX = x;
  }
  function lose(why) { s.reason = why; s.over = true; }
  return s;
}
