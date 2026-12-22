// Stack the Shake: a scoop swings above the cup; press to drop it. Lopsided
// towers topple, because every scoop has to hold up the ones above it.
import { W, cup, scoop } from './draw.js';

const CX = W / 2, RIM = 404, R = 34, STEP = 38, HOOK = 62;
const SWING = 112, ON = 50, HOLD = 42, NEAT = 10; // px: reach of the swing, and how far off still holds
const GRAVITY = 700;
const FLAVOURS = ['#f4a3ba', '#fff1d6', '#9fd8c2', '#8f5f47'];
const FACTS = ['300,000 duplicate contacts fixed. That was me.', '15+ enterprise accounts, looked after at once.', '6 of 8 at-risk accounts, won back.', '200K task records, recovered by one script.', '$3.5M in accounts, 95% retained.', '100+ office-hours sessions. Still talking.'];

export function create({ rng = Math.random, calm = false } = {}) {
  let ph = rng() * 6, t = 0, drop = null, fall = null, cam = 0, endT = 0;
  const s = {
    score: 0, over: false, reason: '', note: '', phase: 'swing', scoops: [],
    swingX: () => CX + SWING * Math.sin(ph),
    topX: () => (s.scoops.length ? drawnX(s.scoops.length - 1) : CX),
    press() { if (s.phase === 'swing') { drop = { x: s.swingX(), y: HOOK - cam, v: 0 }; s.phase = 'fall'; } },
    release() {},
    update(dt) {
      t += dt;
      const n = s.scoops.length;
      cam += (Math.max(0, 250 - levelY(n)) - cam) * Math.min(1, dt * 5);
      if (s.phase === 'swing') ph += dt * Math.min(2.6, 1.15 + n * 0.05);
      if (s.phase === 'fall') {
        drop.v += GRAVITY * dt; drop.y += drop.v * dt;
        if (drop.y >= levelY(n)) land();
      }
      if (s.phase === 'end') { endT += dt; if (drop) { drop.v += GRAVITY * dt; drop.y += drop.v * dt; drop.x += fall.dir * 90 * dt; } }
    },
    draw(g, pal) {
      g.save(); g.translate(0, cam);
      if (s.phase === 'end' && drop) scoop(g, pal, drop.x, drop.y, R, drop.fill);
      cup(g, pal, CX, RIM);
      s.scoops.forEach((c, i) => {
        if (fall && !drop && i > fall.at) {
          // Topple: everything above the weak scoop tips over and slides away.
          const a = fall.dir * Math.min(1.9, endT * endT * 5), px = fall.at < 0 ? CX : drawnX(fall.at), py = levelY(fall.at) + 10;
          const dx = drawnX(i) - px, dy = levelY(i) - py;
          scoop(g, pal, px + dx * Math.cos(a) - dy * Math.sin(a), py + dx * Math.sin(a) + dy * Math.cos(a) + endT * endT * 260, R, c.fill);
        } else scoop(g, pal, drawnX(i), levelY(i), R, c.fill);
      });
      if (s.phase === 'fall') scoop(g, pal, drop.x, drop.y, R, flavour());
      g.restore();
      if (s.phase === 'swing') {
        g.strokeStyle = pal.line; g.lineWidth = 2; g.beginPath(); g.moveTo(CX, -40); g.lineTo(s.swingX(), HOOK - R); g.stroke();
        // The first few drops show where the scoop would land.
        if (s.scoops.length < 4) { g.setLineDash([3, 9]); g.beginPath(); g.moveTo(s.swingX(), HOOK + 24); g.lineTo(s.swingX(), levelY(s.scoops.length) + cam - 6); g.strokeStyle = pal.cocoa; g.stroke(); g.setLineDash([]); }
        scoop(g, pal, s.swingX(), HOOK, R, flavour());
      }
    },
  };
  const flavour = () => FLAVOURS[s.scoops.length % FLAVOURS.length];
  const levelY = (i) => RIM - 20 - i * STEP;
  // The tower sways more as it grows; the top moves most.
  const sway = () => (calm ? 0 : Math.min(8, s.scoops.length * 0.55) * Math.sin(t * 2.1));
  const drawnX = (i) => s.scoops[i].x + sway() * ((i + 1) / s.scoops.length);

  function land() {
    const n = s.scoops.length, base = s.topX(), dx = drop.x - base;
    if (Math.abs(dx) > ON) {
      fall = { dir: Math.sign(dx) }; drop.fill = flavour(); drop.v = 60;
      return lose(n ? 'It slid right off the top.' : 'That one missed the cup.');
    }
    const fill = flavour();
    s.scoops.push({ x: (Math.abs(dx) < NEAT ? base : drop.x) - sway(), fill });
    drop = null; s.score++;
    s.note = s.score % 5 === 0 ? FACTS[(s.score / 5 - 1) % FACTS.length] : '';
    // Does each scoop (and the cup, -1) still hold the middle of what is above it?
    let sum = 0, count = 0;
    for (let i = s.scoops.length - 1; i >= 0; i--) {
      sum += s.scoops[i].x; count++;
      const off = sum / count - (i ? s.scoops[i - 1].x : CX);
      if (Math.abs(off) > (i ? HOLD : ON)) { fall = { at: i - 1, dir: Math.sign(off) }; return lose('Timber! It leaned too far.'); }
    }
    s.phase = 'swing';
  }
  function lose(why) { s.phase = 'end'; s.reason = why; s.over = true; }
  return s;
}
