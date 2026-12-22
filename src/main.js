// Page behaviour for Shaik's site. Small on purpose: the page works without it.
import { hyderabad, drinkAt } from './play/clock.js';
import { visit } from './play/visit.js';

window.__portfolio = window.__portfolio || {};

// ---------- Theme: auto, light or dark ----------
// Auto follows the device. index.html sets the theme before first paint; the
// button steps through the three, starting with whichever looks different.
const root = document.documentElement;
const themeBtn = document.querySelector('.theme-btn');
const themeTip = document.querySelector('.theme-tip');
const deviceDark = matchMedia('(prefers-color-scheme: dark)');
const THEME_NAMES = { auto: 'Auto, matches your device', light: 'Light', dark: 'Dark' };
const isDark = () => root.dataset.theme === 'dark';
function applyTheme(mode) {
  const dark = mode === 'dark' || (mode === 'auto' && deviceDark.matches);
  root.dataset.mode = mode;
  if (dark) root.dataset.theme = 'dark'; else delete root.dataset.theme;
  document.querySelector('meta[name="theme-color"]').content = dark ? '#1c1613' : '#fdfbf7';
  themeBtn.setAttribute('aria-label', `Theme: ${THEME_NAMES[mode]}`);
  themeBtn.title = `Theme: ${THEME_NAMES[mode]}`;
  window.__portfolio.shake?.setDark(dark);
}
if (themeBtn) {
  let tipTimer;
  applyTheme(root.dataset.mode || 'auto');
  deviceDark.addEventListener('change', () => { if (root.dataset.mode === 'auto') applyTheme('auto'); });
  themeBtn.addEventListener('click', () => {
    const order = deviceDark.matches ? ['auto', 'light', 'dark'] : ['auto', 'dark', 'light'];
    const mode = order[(order.indexOf(root.dataset.mode) + 1) % 3];
    applyTheme(mode);
    themeTip.textContent = THEME_NAMES[mode];
    themeTip.classList.add('is-on');
    clearTimeout(tipTimer);
    tipTimer = setTimeout(() => themeTip.classList.remove('is-on'), 1600);
    try { localStorage.setItem('theme', mode); } catch { /* storage blocked: lasts for this visit */ }
  });
}

// ---------- Say "Shaik" ----------
const sayBtn = document.querySelector('.say-btn');
if (sayBtn && 'speechSynthesis' in window) {
  sayBtn.addEventListener('click', () => {
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance('Shake'); // Shaik, as in milkshake
    u.lang = 'en-US'; u.rate = 0.85;
    speechSynthesis.speak(u);
  });
} else if (sayBtn) sayBtn.hidden = true;

// ---------- Which section is being read ----------
// body[data-section] names the section under the upper third of the screen
// (analytics.js counts each one once per visit).
const sections = [...document.querySelectorAll('main > section[id]')];
function currentSection() {
  const line = innerHeight * 0.35;
  let id = sections[0]?.id;
  for (const s of sections) if (s.getBoundingClientRect().top <= line) id = s.id;
  // At the very bottom the last section is the one being read, however short.
  if (scrollY + innerHeight >= document.documentElement.scrollHeight - 2) id = sections.at(-1)?.id;
  return id;
}
// The header shows where you are: the chapter link is marked, a thin line
// fills with how far down you are, and on phones the chapter's name shows.
const header = document.querySelector('.site-header');
const chapterLinks = [...document.querySelectorAll('.chapters a')];
const nowChapter = document.querySelector('.now-chapter');
const progressBar = document.querySelector('.progress');
const backToTop = document.getElementById('back-to-top');
function syncSection() {
  const id = currentSection();
  if (id && document.body.dataset.section !== id) {
    document.body.dataset.section = id;
    visit.seen.add(id);
    for (const a of chapterLinks) a.setAttribute('aria-current', String(a.hash === `#${id}`));
    if (nowChapter) nowChapter.textContent = document.getElementById(id)?.dataset.chapter ?? '';
  }
  const max = document.documentElement.scrollHeight - innerHeight;
  progressBar?.style.setProperty('--p', (max > 0 ? scrollY / max : 0).toFixed(3));
  if (backToTop) backToTop.hidden = scrollY < innerHeight * 0.8;
}
nowChapter?.addEventListener('click', () => {
  const open = !header.classList.contains('is-open');
  header.classList.toggle('is-open', open);
  nowChapter.setAttribute('aria-expanded', String(open));
});
for (const a of chapterLinks) a.addEventListener('click', () => { header.classList.remove('is-open'); nowChapter?.setAttribute('aria-expanded', 'false'); });
backToTop?.addEventListener('click', () => {
  scrollTo({ top: 0, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' });
  document.querySelector('.wordmark')?.focus({ preventScroll: true });
});
addEventListener('scroll', syncSection, { passive: true });
syncSection();

// ---------- Doodles draw in when their section first shows ----------
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const seen = new IntersectionObserver((entries) => {
  for (const e of entries) if (e.isIntersecting) { e.target.classList.add('is-in'); seen.unobserve(e.target); }
}, { threshold: 0.2 });
for (const s of sections) seen.observe(s);

// ---------- Project cards lean toward the cursor ----------
if (!reduced && matchMedia('(hover: hover) and (pointer: fine)').matches) {
  for (const card of document.querySelectorAll('.card-built')) {
    card.addEventListener('pointermove', (e) => {
      const r = card.getBoundingClientRect();
      const x = (e.clientX - r.left) / r.width - 0.5, y = (e.clientY - r.top) / r.height - 0.5;
      card.style.setProperty('--ry', `${(x * 12).toFixed(2)}deg`);
      card.style.setProperty('--rx', `${(-y * 12).toFixed(2)}deg`);
      card.classList.add('is-tilting');
    });
    card.addEventListener('pointerleave', () => card.classList.remove('is-tilting'));
  }
}

// ---------- The milkshake ----------
// The drawn one is in the page from the start; the 3D one replaces it once
// the page has loaded, if this browser can do WebGL.
const slot = document.getElementById('shake-slot');
let shakeIt = () => {
  slot.classList.remove('is-shaking'); void slot.offsetWidth; slot.classList.add('is-shaking');
};
function hasWebGL() {
  try { const c = document.createElement('canvas'); return !!(c.getContext('webgl2') || c.getContext('webgl')); }
  catch { return false; }
}
// A tap or Enter shakes it, then opens the games. Their code downloads on the
// first sign of interest; if it can't, the milkshake simply shakes.
// The drink follows the time of day in Hyderabad.
const drinkNow = () => drinkAt(hyderabad().h);
function pourDrink() {
  if (slot) slot.dataset.drink = drinkNow();
  window.__portfolio.shake?.setDrink(drinkNow());
}
pourDrink();
setInterval(pourDrink, 60000);
let gamesSoon = 0;
const loadGames = () => import('./games/index.js');
function playGames() {
  if (gamesSoon) return;
  visit.shakes++;
  gamesSoon = setTimeout(async () => {
    try { (await loadGames()).openGames({ returnTo: slot, calm: reduced }); } catch { /* offline: it still shook */ }
    gamesSoon = 0;
  }, reduced ? 0 : 450);
}
async function mount3D() {
  if (!slot) return;
  try {
    if (!hasWebGL()) throw new Error('no WebGL');
    const [THREE, { mountMilkshake }] = await Promise.all([import('../vendor/three.min.js'), import('./milkshake.js')]);
    const doodleShake = shakeIt;
    const shake = await mountMilkshake(slot, {
      THREE, reducedMotion: reduced, dark: isDark(), drink: drinkNow(), onTap: playGames,
      onLost: () => { shakeIt = doodleShake; delete window.__portfolio.shake; window.__portfolio.shakeFallback = true; },
    });
    shake.setDark(isDark()); // in case it was switched while loading
    shakeIt = () => shake.shake();
    window.__portfolio.shake = shake;
  } catch {
    window.__portfolio.shakeFallback = true;
  }
}
if (slot) {
  slot.addEventListener('click', (e) => { if (!slot.classList.contains('has-3d')) { shakeIt(); playGames(); } });
  for (const type of ['pointerdown', 'focus']) slot.addEventListener(type, () => loadGames().catch(() => {}), { once: true });
  slot.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); if (!e.repeat) { shakeIt(); playGames(); } }
  });
  addEventListener('keydown', (e) => {
    if (e.key !== 's' || e.repeat || e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.target.closest?.('input, textarea, select, [contenteditable], dialog')) return;
    visit.shakes++;
    shakeIt();
  });
  // Lazy: the 3D code (the page's only big download) waits until the page has
  // loaded and the milkshake is on, or nearly on, the screen.
  const near = new IntersectionObserver((entries) => {
    if (!entries.some((e) => e.isIntersecting)) return;
    near.disconnect();
    idle();
  }, { rootMargin: '200px' });
  // A link to a section glides down past the hero first; let that finish.
  const gliding = location.hash.length > 1 && location.hash !== '#top';
  const start = () => setTimeout(() => near.observe(slot), gliding ? 1500 : 0);
  const idle = () => (window.requestIdleCallback ? requestIdleCallback(mount3D, { timeout: 1200 }) : setTimeout(mount3D, 200));
  if (document.readyState === 'complete') start(); else addEventListener('load', start, { once: true });
}

document.getElementById('year').textContent = new Date().getFullYear();
window.__portfolio.ready = true;
