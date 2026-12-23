// "Break this page": duplicates of Shaik all over his own first screen. Merge
// them by hand, and learn why the source matters more than the mess.
import { loadStyles, calm } from './popup.js';
import { createMend } from './mend.js';
import { visit } from './visit.js';
import { CAUSES, nextCause } from './source.js';

const COPIES = [
  ['name', 'Shaik Idris'], ['btn', 'Resume_final_v2'], ['name', 'IDRIS, SHAIK'], ['text', 'since 09/2026'],
  ['btn', 'Download resume'], ['name', 'Shaik Idris (1)'], ['text', 'since Sept. 2026'], ['name', 'S. Idris'],
  ['btn', 'Resume_FINAL(3)'], ['name', 'Shaikh Idriss'], ['text', 'since 26-09'], ['name', 'shaik idris'],
];
const SLOTS = 8;
let active = null;

export async function breakPage(returnTo) {
  if (active) return;
  await loadStyles();
  const m = createMend(SLOTS), used = new Set();
  let next = 0;
  const layer = Object.assign(document.createElement('div'), { className: 'dupes' });
  const bar = Object.assign(document.createElement('div'), { className: 'mend' });
  bar.innerHTML = '<p role="status"></p><div><button class="plain-btn quit" type="button">Put it back</button></div>';
  // The big moment gets the middle of the screen, not a corner of the bar.
  const card = Object.assign(document.createElement('div'), { className: 'leak', hidden: true });
  card.setAttribute('role', 'group');
  card.innerHTML = '<h3></h3><div class="picture"></div><p role="status"></p><button class="btn" type="button"></button>';
  let act, busy = false;
  // Every pause goes through here, so leaving early cancels what was coming.
  const timers = new Set();
  const later = (ms, fn) => { const id = setTimeout(() => { timers.delete(id); fn(); }, ms); timers.add(id); };
  card.querySelector('button').addEventListener('click', () => act());
  function show(title, line, label, then) {
    act = then;
    card.querySelector('h3').textContent = title; card.querySelector('p').textContent = line; card.querySelector('button').textContent = label;
    card.querySelector('.picture').replaceChildren();
    card.querySelector('button').hidden = card.hidden = false;
    card.querySelector('button').focus({ preventScroll: true });
  }
  const q = (s) => bar.querySelector(s);
  const tell = (t) => { q('p').textContent = t; layer.classList.toggle('is-few', m.left <= 3); place(); };

  // The copies stay on the screen itself, between the header and the bar, each
  // in its own patch: nothing you do to the page can carry or cover one.
  function place() {
    const top = document.querySelector('.site-header').getBoundingClientRect().bottom + 10, h = bar.getBoundingClientRect().top - 10 - top;
    const full = document.documentElement.clientWidth, w = Math.min(full, 1100), edge = (full - w) / 2, cols = h < 300 && w > 560 ? 4 : 2, rows = SLOTS / cols;
    for (const b of layer.children) {
      const s = Number(b.dataset.slot), row = Math.floor(s / cols), col = s % cols, spare = Math.max(0, w / cols - b.offsetWidth - 20);
      b.style.left = `${edge + (w / cols) * col + 8 + ((s * 53) % 30) / 30 * spare}px`;
      b.style.top = `${top + Math.max(0, h / rows - b.offsetHeight) * (col % 2 ? 0.9 : 0.1) + (h / rows) * row}px`;
    }
  }
  function spawn(n) {
    for (let i = 0; i < n; i++) {
      let slot = 0; while (used.has(slot)) slot++;
      used.add(slot);
      const [kind, text] = COPIES[next++ % COPIES.length];
      const b = Object.assign(document.createElement('button'), { type: 'button', className: `dupe dupe--${kind}`, textContent: text });
      b.dataset.slot = slot;
      b.setAttribute('aria-label', `Merge duplicate: ${text}`);
      b.style.setProperty('--turn', `${(slot * 31 + next * 7) % 13 - 6}deg`);
      layer.append(b);
    }
    place();
  }
  layer.addEventListener('click', (e) => {
    const b = e.target.closest('.dupe');
    if (!b || busy || b.classList.contains('is-gone')) return;
    b.classList.add('is-gone');
    used.delete(Number(b.dataset.slot));
    setTimeout(() => b.remove(), calm() ? 0 : 260);
    const back = m.merge();
    visit.merged++;
    if (back) return comeBack(back);
    if (m.done) return finish();
    tell(`${m.left} ${m.left === 1 ? 'duplicate' : 'duplicates'} left`);
    if (card.hidden) layer.querySelector('.dupe:not(.is-gone)')?.focus({ preventScroll: true });
  });
  // New copies turn up one at a time, with time to notice them, before
  // anything is said about it.
  function comeBack(n) {
    busy = true;
    const had = m.left - n;
    tell(`${had} duplicates left`);
    for (let i = 1; i <= n; i++) later(300 + i * 450, () => {
      spawn(1); layer.lastChild.classList.add('is-back');
      tell(i < n ? `${had + i} duplicates… wait, what?` : `${m.left} duplicates again. These are new ones.`);
    });
    later(300 + n * 450 + 2200, () => show('Different duplicates turned up', 'You merged some, and new ones took their place. Something is still making them. Let’s fix the source.', 'Fix the source', fixSource));
  }
  // Check the three usual causes, find one, and watch it being fixed.
  function fixSource() {
    m.fixSource();
    act = () => {};
    const found = nextCause(), cause = CAUSES[found], b = card.querySelector('button'), picture = card.querySelector('.picture');
    const say = (title, line) => { card.querySelector('h3').textContent = title; card.querySelector('p').textContent = line; };
    say('Finding the source…', 'It is usually one of these three.');
    b.hidden = true;
    picture.innerHTML = `<ol class="causes">${CAUSES.map((c) => `<li>${c.name}</li>`).join('')}</ol>`;
    const items = [...picture.querySelectorAll('li')], LOOK = 600;
    items.forEach((li, i) => later(300 + i * LOOK, () => { items[i - 1]?.classList.remove('is-looking'); li.classList.add('is-looking'); }));
    later(300 + items.length * LOOK, () => {
      items.forEach((li, i) => { li.classList.remove('is-looking'); li.classList.add(i === found ? 'is-found' : 'is-clear'); });
      say('Found it', 'This time, it is this one.');
    });
    const fix = 300 + items.length * LOOK + 1400;
    later(fix, () => { say('Fixing the source…', cause.name + '.'); picture.innerHTML = cause.picture; });
    later(fix + 1400, () => picture.firstChild.classList.add('is-cut'));
    later(fix + 2300, () => {
      picture.firstChild.classList.add('is-done');
      say('Source fixed', `${cause.fixed} In real life it can be any of the three, or all at once.`);
      b.textContent = `Merge the last ${m.left}`; b.hidden = false; b.focus({ preventScroll: true });
      act = () => {
        card.hidden = true; busy = false;
        for (const d of layer.children) d.classList.remove('is-back');
        tell(`${m.left} duplicates left, and no new ones coming.`);
        layer.querySelector('.dupe:not(.is-gone)')?.focus({ preventScroll: true });
      };
    });
  }
  function finish() {
    bar.remove();
    show('Clean!', `You merged ${m.merged} by hand. My largest project had 336,000 duplicates in 1.8 million contacts.`, 'Close', close);
  }
  const onKey = (e) => { if (e.key === 'Escape' && !document.querySelector('dialog[open]')) close(); };
  function close() {
    timers.forEach(clearTimeout);
    layer.remove(); bar.remove(); card.remove();
    removeEventListener('keydown', onKey); removeEventListener('resize', place);
    active = null;
    returnTo?.focus();
  }
  q('.quit').addEventListener('click', close);
  addEventListener('keydown', onKey); addEventListener('resize', place);
  active = { close };
  document.body.append(layer, bar, card);
  scrollTo({ top: 0, behavior: calm() ? 'instant' : 'smooth' });
  spawn(SLOTS);
  tell(`Oh no. ${SLOTS} duplicates. Tap each one to merge it.`);
  layer.firstChild.focus({ preventScroll: true });
}
