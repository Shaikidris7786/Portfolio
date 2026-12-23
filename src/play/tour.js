// The 60-second tour: scrolls through the page with a caption bar. The moment
// the reader takes over, it waits for them.
import { STEPS } from './tour-plan.js';
import { loadStyles, calm } from './popup.js';
import { sweep } from './wipe.js';

export async function openTour() {
  if (document.querySelector('.tour')) return;
  await loadStyles();
  if (document.querySelector('.tour')) return;
  document.querySelector('.mend .quit, .leak .btn')?.click(); // one bar at a time
  document.querySelector('.mend .quit')?.click();
  const bar = Object.assign(document.createElement('div'), { className: 'tour' });
  bar.setAttribute('role', 'region');
  bar.setAttribute('aria-label', '60-second tour');
  bar.innerHTML = `<div class="tour-time" aria-hidden="true">${STEPS.map((s) => `<i style="flex:${s.seconds}"><b></b></i>`).join('')}</div>
    <p role="status"></p>
    <div class="tour-end" hidden><button class="btn btn--small tour-talk" type="button">Send me a message</button><a class="btn btn--ghost btn--small" href="assets/Shaik_Idris_Resume.pdf" download="Shaik_Idris_Resume.pdf">Resume</a></div>
    <div class="tour-keys"><button class="plain-btn back" type="button">Back</button><button class="plain-btn hold" type="button">Pause</button><button class="plain-btn next" type="button">Next</button><button class="plain-btn stop" type="button">End tour</button></div>`;
  // Everything but the part being talked about is dimmed and blurred: a sheet
  // over the page with a hole that follows the part as the page scrolls.
  const veil = Object.assign(document.createElement('div'), { className: 'tour-veil' });
  const q = (s) => bar.querySelector(s), fills = [...bar.querySelectorAll('.tour-time b')], last = STEPS.length - 1;
  let step = 0, spent = 0, playing = true, target = null, frame = 0, before = performance.now();

  const paint = () => fills.forEach((f, i) => { f.style.width = `${i < step ? 100 : i > step ? 0 : (spent / STEPS[i].seconds) * 100}%`; });
  function spot() {
    const r = target.getBoundingClientRect(), p = target.matches('.wipe') ? 26 : target.matches('h1, h2') ? 6 : 12, k = 12;
    const [l, t, x, b] = [r.left - p, r.top - p, r.right + p, r.bottom + p].map(Math.round), hole = `${l} ${t} ${x} ${b}`, size = `${innerWidth} ${innerHeight}`;
    if (veil.dataset.hole === hole && veil.dataset.size === size) return;
    veil.dataset.hole = hole; veil.dataset.size = size;
    veil.style.clipPath = `path(evenodd, "M0 0H${innerWidth}V${innerHeight}H0Z M${l + k} ${t}H${x - k}Q${x} ${t} ${x} ${t + k}V${b - k}Q${x} ${b} ${x - k} ${b}H${l + k}Q${l} ${b} ${l} ${b - k}V${t + k}Q${l} ${t} ${l + k} ${t}Z")`;
  }
  function hold(stop) { playing = !stop; if (!stop) veil.classList.remove('is-off'); q('.hold').textContent = stop ? 'Play' : 'Pause'; }
  // The middle of the space between the header and the bar, or its top if it is taller.
  function show() {
    const { at, say, wipe } = STEPS[step];
    target?.classList.remove('is-toured');
    target = document.querySelector(at);
    target.classList.add('is-toured');
    q('p').textContent = say;
    veil.classList.remove('is-off');
    // A wave from the bar, so the eye finds the new line.
    bar.classList.remove('is-new'); void bar.offsetWidth; bar.classList.add('is-new');
    q('.tour-end').hidden = step !== last;
    q('.back').disabled = step === 0;
    q('.next').hidden = q('.hold').hidden = step === last;
    document.documentElement.style.scrollPaddingBottom = `${innerHeight - bar.getBoundingClientRect().top + 16}px`;
    const top = document.querySelector('.site-header').getBoundingClientRect().bottom, r = target.getBoundingClientRect();
    const tall = r.height > bar.getBoundingClientRect().top - top - 32;
    target.scrollIntoView({ behavior: calm() ? 'instant' : 'smooth', block: tall ? 'start' : 'center', inline: 'center' });
    if (wipe) sweep();
    paint();
  }
  function go(n) { step = Math.max(0, Math.min(last, n)); spent = 0; show(); }
  function tick(dt) {
    if (!playing) return;
    spent += dt;
    if (spent < STEPS[step].seconds) return paint();
    if (step < last) return go(step + 1);
    spent = STEPS[last].seconds; paint(); hold(true);
  }
  const loop = (now) => { if (!document.hidden && !document.querySelector('dialog[open]')) tick(Math.min(0.1, (now - before) / 1000)); before = now; spot(); frame = requestAnimationFrame(loop); };

  function close() {
    cancelAnimationFrame(frame);
    for (const [type, fn] of LISTEN) removeEventListener(type, fn, true);
    target?.classList.remove('is-toured');
    document.documentElement.style.scrollPaddingBottom = '';
    bar.remove(); veil.remove();
    delete window.__portfolio.tour;
    // Keyboard readers carry on from where the tour left them.
    const here = target?.closest('section');
    if (here) { here.tabIndex = -1; here.focus({ preventScroll: true }); }
  }
  const outside = (e) => !bar.contains(e.target);
  const takeOver = (e) => { if (!outside(e)) return; veil.classList.add('is-off'); if (step !== last) hold(true); };
  const LISTEN = [
    ['wheel', takeOver], ['touchmove', takeOver], ['pointerdown', takeOver],
    ['keydown', (e) => {
      if (document.querySelector('dialog[open]')) return;
      if (e.key === 'Escape') close();
      else if (['ArrowDown', 'ArrowUp', 'PageDown', 'PageUp', 'Home', 'End'].includes(e.key)) { veil.classList.add('is-off'); hold(true); }
    }],
    // Starting anything else ends the tour.
    ['click', (e) => { if (outside(e) && e.target.closest('[data-toy]:not([data-toy="tour"]), .shake-slot, .play-btn, .contact-open, .kind-open')) close(); }],
  ];
  for (const [type, fn] of LISTEN) addEventListener(type, fn, { capture: true, passive: true });

  q('.hold').addEventListener('click', () => { if (playing) hold(true); else { hold(false); show(); } });
  q('.next').addEventListener('click', () => go(step + 1));
  q('.back').addEventListener('click', () => { hold(false); go(step - 1); });
  q('.stop').addEventListener('click', close);
  q('.tour-talk').addEventListener('click', async () => { const { openContact } = await import('../contact.js'); close(); openContact(); });

  document.body.append(veil, bar);
  bar.classList.add('is-first');
  bar.addEventListener('animationend', (e) => { if (e.animationName === 'tour-bob') bar.classList.remove('is-first'); });
  window.__portfolio.tour = { tick, get step() { return step; }, get time() { return STEPS.slice(0, step).reduce((n, s) => n + s.seconds, 0) + spent; } };
  q('.hold').focus({ preventScroll: true });
  show(); spot();
  frame = requestAnimationFrame((now) => { before = now; loop(now); });
}
