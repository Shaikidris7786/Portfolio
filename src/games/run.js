// Cherry Run: a cherry rolls along the counter; press to hop over the ice.
import { W, shape } from './draw.js';

const FLOOR = 372, X = 86, R = 17, GRAVITY = 2100, HOP = 760, EARLY = 0.12;
const CUBES = [[1, 1], [1, 1], [2, 1], [1, 2]]; // across, up
const SIDE = 27;

export function create({ rng = Math.random, calm = false } = {}) {
  let gap = 1.9, wanted = 0, roll = 0, end = 0, count = 0;
  const s = {
    score: 0, over: false, reason: '', note: '', x: X, height: 0, vy: 0, grounded: true, speed: 175, items: [],
    press() { if (!s.over) { wanted = EARLY; hop(); } },
    release() {},
    update(dt) {
      if (s.over) { end += dt; return; }
      s.speed = Math.min(340, 175 + s.score * 5);
      roll += (s.speed * dt) / R;
      if (!s.grounded) {
        s.vy += GRAVITY * dt; s.height -= s.vy * dt;
        if (s.height <= 0) { s.height = 0; s.vy = 0; s.grounded = true; }
      }
      // A press just before landing counts as soon as it lands.
      wanted -= dt; hop();
      if ((gap -= dt) <= 0) {
        const [across, up] = CUBES[count++ < 3 ? 0 : Math.floor(rng() * CUBES.length)];
        s.items.push({ x: W + 20, w: across * SIDE, h: up * SIDE, across, up, passed: false });
        gap = 1.15 + rng() * 0.9;
      }
      for (const o of s.items) {
        o.x -= s.speed * dt;
        // A little kinder than it looks: the cherry's edge may brush the ice.
        if (o.x < X + R - 7 && o.x + o.w > X - R + 7 && s.height < o.h - 6) { s.over = true; s.reason = 'Brr! Straight into the ice.'; return; }
        if (!o.passed && o.x + o.w < X - R) { o.passed = true; s.score++; }
      }
      s.items = s.items.filter((o) => o.x > -80);
    },
    draw(g, pal) {
      g.strokeStyle = pal.ink; g.lineWidth = 2.5; g.beginPath(); g.moveTo(0, FLOOR); g.lineTo(W, FLOOR); g.stroke();
      g.strokeStyle = pal.line; g.lineWidth = 4;
      for (let i = 0; i < 6; i++) { const x = (((i * 80 - roll * R) % 480) + 480) % 480 - 60; g.beginPath(); g.moveTo(x, FLOOR + 24 + (i % 2) * 26); g.lineTo(x + 34, FLOOR + 24 + (i % 2) * 26); g.stroke(); }
      for (const o of s.items) for (let i = 0; i < o.across; i++) for (let j = 0; j < o.up; j++) {
        const x = o.x + i * SIDE, y = FLOOR - (j + 1) * SIDE;
        shape(g, pal, '#bfe6d7', (p) => p.roundRect(x, y, SIDE, SIDE, 6));
        g.strokeStyle = '#ffffff'; g.lineWidth = 2.5; g.beginPath(); g.moveTo(x + 7, y + 14); g.lineTo(x + 14, y + 7); g.stroke();
      }
      const y = FLOOR - R - s.height;
      g.save(); g.translate(X, y);
      if (s.over && !calm) g.translate(Math.sin(end * 40) * 4 * Math.max(0, 1 - end * 2), 0);
      g.rotate(calm ? 0 : roll);
      shape(g, pal, null, (p) => { p.moveTo(0, -R + 2); p.quadraticCurveTo(3, -R - 12, 14, -R - 16); }, 3);
      shape(g, pal, '#d8435e', (p) => p.arc(0, 0, R, 0, Math.PI * 2));
      g.fillStyle = '#ffffff'; g.globalAlpha = 0.7; g.beginPath(); g.arc(-6, -6, 3.5, 0, 7); g.fill();
      g.restore();
    },
  };
  function hop() { if (wanted > 0 && s.grounded) { s.grounded = false; s.vy = -HOP; wanted = 0; } }
  return s;
}
