// The games pop-up: pick one, play with one tap or the spacebar, see your
// score, go on to a different one. Loaded the first time someone wants to play.
import { W, H, palette } from './draw.js';
import { createOrder } from './order.js';
import { create as recipe } from './recipe.js';
import { create as pour } from './pour.js';
import { create as run_ } from './run.js';
import { create as sprinkle } from './catch.js';
import { getWorst, addMe, badEnough } from '../play/losers.js';
import { visit } from '../play/visit.js';

const svg = (d) => `<svg viewBox="0 0 32 32" aria-hidden="true"><path d="${d}"/></svg>`;
const GAMES = {
  recipe: { name: 'Secret Recipe', line: 'Remember the order.', how: 'A customer shows you an order, once. Make it from memory, in the same order. Orders get longer.', keys: 'Tap or click the ingredients, or press 1 to 4.', hint: 'Watch the order, then tap the ingredients (or press 1 to 4).', create: recipe, icon: svg('M5 5h22v15H15l-5 6v-6H5zM11 12.5h.1M16 12.5h.1M21 12.5h.1') },
  pour: { name: 'Perfect Pour', line: 'Hold, then let go at the line.', how: 'Hold to pour. Let go when the juice reaches the green stripe. Too little or too much ends it.', keys: 'Hold your finger, the mouse or space.', hint: 'Hold to pour, let go at the line.', create: pour, icon: svg('M8 11l2.500 18h11L24 11M7 19h18M16 3v13') },
  run: { name: 'Cherry Run', line: 'Hop over the ice.', how: 'The cherry rolls by itself. Hop over every ice cube. It gets faster.', keys: 'Tap, click or press space to hop.', hint: 'Tap or press space to hop.', create: run_, icon: svg('M3 27h26M20 27v-8h8v8M10 17a5 5 0 1 0 .1 0M10 17q0-7 6-9') },
  catch: { name: 'Sprinkle Catch', line: 'Slide the cup. Dodge chillies.', how: 'Catch the sprinkles and dodge the chillies. Three sprinkles on the floor ends it. The cup shrinks as you score.', keys: 'Hold the left or right side to move, or use the ← → keys. Let go to stop.', hint: 'Hold the left or right side, or the ← → keys.', create: sprinkle, icon: svg('M7 19h18l-3 10H10zM10 4l2 4M20 3l-1 4M15 10l2 4M25 10l-2 3') },
};
const order = createOrder(Object.keys(GAMES));
const SETTLE = 0.8;      // seconds of the ending to watch before the score
const TAP_GUARD = 450;   // ms without tapping before the score's buttons work

let bests = {};
try { bests = JSON.parse(localStorage.getItem('games')) || {}; } catch { /* no saved scores */ }

let dialog, q, styles, options = {}, raf = 0, quietSince = 0;
const live = (window.__portfolio = window.__portfolio || {});
live.game = null;

function build() {
  styles = new Promise((ok, fail) => {
    const link = Object.assign(document.createElement('link'), { rel: 'stylesheet', href: new URL('./games.css', import.meta.url).href, onload: ok, onerror: fail });
    document.head.append(link);
  });
  dialog = document.createElement('dialog');
  dialog.className = 'games';
  dialog.setAttribute('aria-labelledby', 'games-title');
  dialog.innerHTML = `
    <header><h2 id="games-title">Pick a game</h2><p class="game-score"></p><button class="game-close" type="button" aria-label="Close the games">✕</button></header>
    <div class="game-menu">
      ${Object.entries(GAMES).map(([id, g]) => `<button class="game-pick" type="button" data-game="${id}">${g.icon}<b>${g.name}</b><span>${g.line}</span><small></small></button>`).join('')}
      <button class="game-pick game-pick--any" type="button" data-game="any"><b>Surprise me</b></button>
      <div class="losers" hidden><b>This week's worst</b><ol></ol></div>
    </div>
    <div class="game-stage" hidden>
      <canvas role="img"></canvas>
      <div class="game-intro" hidden><span class="game-icon"></span><p class="game-how"></p><p class="game-keys"></p><button class="btn game-start" type="button">Start game</button></div>
      <div class="game-over" hidden><p class="game-why"></p><p class="game-total"></p><p class="game-best"></p>
        <button class="game-shame" type="button" hidden>Bad enough for the losers' board. Add me?</button><p class="game-shamed" role="status" hidden></p>
        <button class="btn game-next" type="button"></button>
        <div><button class="game-again" type="button">Play again</button><button class="game-all" type="button">All games</button></div></div>
    </div>
    <p class="game-hint" role="status" hidden></p>`;
  document.body.append(dialog);
  q = (s) => dialog.querySelector(s);

  dialog.addEventListener('close', () => { stop(); options.returnTo?.focus({ preventScroll: true }); });
  dialog.addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.matches('.game-close')) return dialog.close();
    if (b.closest('.game-over') && performance.now() - quietSince < TAP_GUARD) { quietSince = performance.now(); return; }
    if (b.dataset.game) return intro(b.dataset.game === 'any' ? order.next() : b.dataset.game);
    if (b.matches('.game-start')) return begin();
    if (b.matches('.game-next')) return intro(b.dataset.next);
    if (b.matches('.game-again')) { intro(live.game.id); return begin(); }
    if (b.matches('.game-all')) menu();
    if (b.matches('.game-shame')) shame();
  });

  // One control for every game: press, and for pouring, release.
  const canvas = q('canvas');
  // Where it was pressed matters only to some games.
  let held = null; // the arrow key being held
  const press = (x, y) => { if (playing()) live.game.state.press(x, y); };
  const release = () => { held = null; live.game?.state.release(); };
  const at = (e) => { const r = canvas.getBoundingClientRect(); return [((e.clientX - r.left) / r.width) * W, ((e.clientY - r.top) / r.height) * H]; };
  canvas.addEventListener('pointerdown', (e) => { if (e.button === 0) { e.preventDefault(); press(...at(e)); } });
  canvas.addEventListener('pointermove', (e) => { if (e.buttons & 1 && live.game?.state.steers) press(...at(e)); });
  for (const type of ['pointerup', 'pointercancel', 'blur']) window.addEventListener(type, release);
  dialog.addEventListener('keydown', (e) => {
    e.stopPropagation();
    if (!playing()) return;
    if (live.game.state.steers && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) { e.preventDefault(); held = e.key; press(e.key === 'ArrowLeft' ? 0 : W); return; }
    if (live.game.state.key) { if (!e.repeat && live.game.state.key(e.key)) e.preventDefault(); return; }
    if (e.key !== ' ' || live.game.state.steers) return;
    if (e.target.closest('.game-close')) return;
    e.preventDefault();
    if (!e.repeat) press();
  });
  dialog.addEventListener('keyup', (e) => { if (e.key === ' ') { if (playing() && !e.target.closest('.game-close')) e.preventDefault(); release(); } else if (e.key === held) release(); });
}

const playing = () => live.game?.started && q('.game-over').hidden;

export async function openGames(opts = {}) {
  options = opts;
  if (!dialog) build();
  try { await styles; } catch (e) { dialog.remove(); dialog = null; throw e; }
  if (dialog.open) return;
  dialog.showModal();
  menu();
}

function menu() {
  stop();
  q('h2').textContent = 'Pick a game';
  q('.game-score').textContent = '';
  q('.game-menu').hidden = false;
  q('.game-stage').hidden = q('.game-hint').hidden = true;
  for (const b of dialog.querySelectorAll('.game-pick small')) { const best = bests[b.parentElement.dataset.game]; b.textContent = best ? `Best ${best}` : ''; }
  q('.game-pick').focus();
  getWorst().then(showWorst, () => showWorst(null));
}

// ---------- The losers' board: the week's worst scores ----------
let worst = null, run = null;
function showWorst(list) {
  worst = list;
  q('.losers').hidden = !list?.length;
  q('.losers ol').replaceChildren(...(list || []).map((w) => {
    const li = document.createElement('li');
    li.textContent = `${w.name} · ${GAMES[w.game]?.name ?? 'a retired game'} · ${w.score}`;
    return li;
  }));
}
async function shame() {
  const b = q('.game-shame'), said = q('.game-shamed'), mine = run;
  b.hidden = true; said.hidden = false; said.textContent = 'Adding you…';
  let text = "Couldn't reach the board. You got away with it.";
  try { const r = await addMe(mine); showWorst(r.worst); text = `You are ${r.you}. Congratulations?`; } catch { /* said above */ }
  if (run === mine) said.textContent = text;
  q('.game-next').focus({ preventScroll: true });
}

// The game's first picture, with how to play on top. Nothing moves until Start.
function intro(id) {
  stop();
  order.played(id);
  const def = GAMES[id], state = def.create({ calm: options.calm });
  live.game = { id, state, started: false };
  q('h2').textContent = def.name;
  q('.game-menu').hidden = q('.game-over').hidden = true;
  q('.game-stage').hidden = q('.game-hint').hidden = q('.game-intro').hidden = false;
  q('.game-icon').innerHTML = def.icon;
  q('.game-how').textContent = def.how;
  q('.game-keys').textContent = def.keys;
  q('.game-start').focus({ preventScroll: true });
  const canvas = q('canvas');
  canvas.setAttribute('aria-label', `${def.name}. ${def.hint}`);
  canvas.tabIndex = -1;
  const scale = Math.min(devicePixelRatio || 1, 2) * Math.max(1, canvas.clientWidth / W);
  canvas.width = Math.round(W * scale); canvas.height = Math.round(H * scale);
  const g = canvas.getContext('2d');
  let began = 0, ms = 0, last = performance.now(), ended = 0, shown = '', theme, pal;
  const frame = (now) => {
    raf = requestAnimationFrame(frame);
    const dt = Math.min(0.034, Math.max(0, (now - last) / 1000)); last = now;
    if (theme !== document.documentElement.dataset.theme || !pal) { theme = document.documentElement.dataset.theme; pal = palette(); }
    if (live.game.started) { began ||= now; state.update(dt); }
    g.setTransform(scale, 0, 0, scale, 0, 0);
    g.clearRect(0, 0, W, H);
    state.draw(g, pal);
    const line = `Score ${state.score}`;
    if (shown !== line) q('.game-score').textContent = shown = line;
    const hint = state.note || def.hint;
    if (q('.game-hint').textContent !== hint) q('.game-hint').textContent = hint;
    if (state.over && !ms) ms = Math.round(now - began);
    if (state.over && (ended += dt) > SETTLE) { cancelAnimationFrame(raf); raf = 0; finish(id, state, ms); }
  };
  raf = requestAnimationFrame(frame);
}

function begin() {
  live.game.started = true;
  q('.game-intro').hidden = true;
  q('canvas').focus({ preventScroll: true });
}

function finish(id, state, ms) {
  visit.lost++;
  run = { game: id, score: state.score, ms };
  q('.game-shame').hidden = !badEnough(worst, run);
  q('.game-shamed').hidden = true;
  const best = bests[id] || 0, isBest = state.score > best;
  if (isBest) { bests[id] = state.score; try { localStorage.setItem('games', JSON.stringify(bests)); } catch { /* kept for this visit */ } }
  q('.game-why').textContent = state.reason;
  q('.game-total').textContent = `Score ${state.score}`;
  q('.game-best').textContent = isBest ? 'New best!' : `Best ${best}`;
  const next = order.next(), b = q('.game-next');
  b.dataset.next = next;
  b.textContent = `Next game: ${GAMES[next].name}`;
  q('.game-over').hidden = false;
  quietSince = performance.now();
  b.focus({ preventScroll: true });
}

function stop() { cancelAnimationFrame(raf); raf = 0; live.game = null; }
