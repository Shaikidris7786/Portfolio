// Clean the Data: contacts arrive one at a time. Press when one is the same
// person as the one before, and it goes in the blender.
import { W, TINTS, shape, text, cup } from './draw.js';

const NAMES = ['Asha', 'Ben', 'Chloe', 'Dev', 'Elif', 'Femi', 'Gita', 'Hugo'];
const HAIRS = 5, SLIDE = 0.22;

export function create({ rng = Math.random } = {}) {
  const pick = (n) => Math.floor(rng() * n);
  let k = 0, since = 0, done = 0, bad = 0;
  const s = {
    score: 0, over: false, reason: '', note: '', prev: null, current: null, isDup: false, handled: false,
    press() {
      if (s.over || !s.prev || s.handled) return;
      if (!s.isDup) { bad = 1; return lose(`${s.current.name} was new. That was a real customer!`); }
      s.handled = true; done = 0; s.score++;
    },
    release() {},
    update(dt) {
      if (s.over) return;
      k += dt;
      if (s.handled) { done += dt; if (done > 0.38) next(); return; }
      if (k < window_()) return;
      if (s.isDup) { bad = 1; lose('A duplicate got through.'); } else next();
    },
    draw(g, pal) {
      text(g, 'before', 92, 62, { size: 22, font: 'Caveat, cursive', color: pal.cocoa });
      text(g, 'now', 250, 40, { size: 22, font: 'Caveat, cursive', color: pal.cocoa });
      if (s.prev) card(g, pal, s.prev, 92, 160, 0.82);
      const slide = Math.max(0, 1 - k / SLIDE), sink = s.handled ? done / 0.38 : 0;
      g.save();
      g.beginPath(); g.rect(0, 0, W, 392); g.clip();
      card(g, pal, s.current, 250 + slide * slide * 220 - sink * 70, 160 + sink * sink * 280, 1.12 * (1 - sink * 0.6), bad ? '#d8435e' : null);
      g.restore();
      cup(g, pal, W / 2, 386, { rim: 58, base: 44, h: 70 });
      // How long is left on this card.
      if (s.prev && !s.handled && !s.over) { g.fillStyle = pal.line; g.fillRect(180, 272, 140, 5); g.fillStyle = pal.pink; g.fillRect(180, 272, 140 * Math.max(0, 1 - k / window_()), 5); }
    },
  };
  const window_ = () => Math.max(0.8, 1.75 - s.score * 0.05);
  function next() {
    // A caught duplicate is gone; the one before it stays.
    if (!s.handled && s.current) s.prev = s.current;
    k = 0; s.handled = false;
    s.isDup = !!s.prev && (since >= 3 || rng() < 0.4);
    since = s.isDup || !s.prev ? 0 : since + 1;
    if (s.isDup) { s.current = { ...s.prev }; return; }
    // Later on, some new people share a name but not a face.
    const trap = s.prev && s.score >= 5 && rng() < 0.3;
    let name = trap ? s.prev.name : NAMES[pick(NAMES.length)];
    if (!trap && s.prev && name === s.prev.name) name = NAMES[(NAMES.indexOf(name) + 1) % NAMES.length];
    const hair = trap ? (s.prev.hair + 1 + pick(HAIRS - 1)) % HAIRS : pick(HAIRS);
    const tint = trap ? (s.prev.tint + 1 + pick(TINTS.length - 1)) % TINTS.length : pick(TINTS.length);
    s.current = { name, hair, tint };
  }
  function lose(why) { s.reason = why; s.over = true; }
  next();
  return s;
}

function card(g, pal, who, x, y, scale, edge) {
  g.save(); g.translate(x, y); g.scale(scale, scale);
  shape(g, edge ? { ...pal, ink: edge } : pal, pal.card, (p) => p.roundRect(-58, -78, 116, 156, 12), edge ? 5 : 2.5);
  const c = TINTS[who.tint], fy = -20;
  if (who.hair === 4) shape(g, pal, pal.cocoa, (p) => p.roundRect(-34, fy - 34, 68, 72, 26)); // long
  shape(g, pal, c, (p) => p.arc(0, fy, 28, 0, Math.PI * 2));
  if (who.hair === 0) shape(g, pal, pal.cocoa, (p) => { p.arc(0, fy - 4, 28, Math.PI, 0); p.closePath(); }); // cap
  if (who.hair === 1) { shape(g, pal, pal.cocoa, (p) => p.arc(0, fy - 36, 11, 0, Math.PI * 2)); shape(g, pal, pal.cocoa, (p) => { p.arc(0, fy, 28, Math.PI * 1.15, Math.PI * 1.85); p.closePath(); }); } // bun
  if (who.hair === 2) for (const a of [-1, -0.5, 0, 0.5, 1]) shape(g, pal, pal.cocoa, (p) => p.arc(a * 25, fy - 26 + Math.abs(a) * 12, 9, 0, Math.PI * 2)); // curls
  if (who.hair === 3) shape(g, pal, pal.cocoa, (p) => { p.moveTo(-27, fy - 8); for (let i = 0; i < 5; i++) { p.lineTo(-21 + i * 11, fy - 42); p.lineTo(-15 + i * 11, fy - 20); } p.lineTo(27, fy - 8); p.closePath(); }); // spikes
  g.fillStyle = '#1f1a17';
  for (const d of [-9, 9]) { g.beginPath(); g.arc(d, fy + 3, 2.6, 0, Math.PI * 2); g.fill(); }
  g.strokeStyle = '#1f1a17'; g.lineWidth = 2; g.beginPath(); g.arc(0, fy + 9, 7, 0.2, Math.PI - 0.2); g.stroke();
  text(g, who.name, 0, 38, { size: 21, font: 'Fraunces, Georgia, serif', weight: 700, color: pal.ink });
  g.fillStyle = pal.line; g.fillRect(-32, 56, 64, 5);
  g.restore();
}
