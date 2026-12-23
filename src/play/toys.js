// Wires up "Try my job", the kindness wall, the receipt and the clock line.
// Everything heavier than this downloads when someone first wants it.
import { sendForm } from '../send.js';
import { clockLine } from './clock.js';
import { visit } from './visit.js';
import './wipe.js';

const TOYS = {
  mess: () => import('./mess.js').then((m) => m.openMess),
  call: () => import('./vp.js').then((m) => m.openCall),
  break: () => import('./breaker.js').then((m) => m.breakPage),
  tour: () => import('./tour.js').then((m) => m.openTour),
  receipt: () => import('./receipt.js').then((m) => m.openReceipt),
};
for (const b of document.querySelectorAll('[data-toy]')) {
  const load = TOYS[b.dataset.toy];
  let busy = false;
  b.addEventListener('pointerenter', () => load().catch(() => {}), { once: true });
  b.addEventListener('click', async () => {
    if (busy) return;
    busy = true;
    try { await (await load())(b); } catch { /* offline: the page still reads fine */ }
    busy = false;
  });
}

// ---------- What the receipt remembers ----------
for (const job of document.querySelectorAll('details.job')) job.querySelector('summary').addEventListener('click', () => { if (!job.open) visit.opened.add(job); });

// ---------- What time it is for Shaik ----------
const clock = document.querySelector('.clock');
const tick = () => { clock.textContent = clockLine(); };
tick(); clock.hidden = false;
setInterval(tick, 30000);

// ---------- The kindness wall ----------
// Notes arrive as a Netlify form. The ones Shaik approves go into
// kind-notes.json, newest first; the wall shows the first six.
const wall = document.querySelector('.wall');
new IntersectionObserver(async (entries, io) => {
  if (!entries.some((e) => e.isIntersecting)) return;
  io.disconnect();
  try {
    const notes = await (await fetch(new URL('./kind-notes.json', import.meta.url))).json();
    for (const { note, from } of notes.slice(0, 6)) {
      const li = Object.assign(document.createElement('li'), { className: 'kind', textContent: note });
      if (from) li.append(Object.assign(document.createElement('small'), { textContent: `— ${from}` }));
      wall.append(li);
    }
  } catch { /* the wall keeps Shaik's own note */ }
}, { rootMargin: '300px' }).observe(wall);

const dialog = document.getElementById('kind-dialog'), opener = document.querySelector('.kind-open');
const form = dialog.querySelector('form'), status = dialog.querySelector('[role="status"]'), send = form.querySelector('[type="submit"]'), cancel = form.querySelector('.contact-cancel');
opener.addEventListener('click', () => { status.textContent = ''; send.hidden = false; cancel.textContent = 'Cancel'; dialog.showModal(); form.elements.note.focus(); });
cancel.addEventListener('click', () => dialog.close());
dialog.addEventListener('click', (e) => { if (e.target === dialog) dialog.close(); });
dialog.addEventListener('keydown', (e) => e.stopPropagation());
dialog.addEventListener('close', () => opener.focus({ preventScroll: true }));
form.addEventListener('submit', async (e) => {
  e.preventDefault();
  send.disabled = true; status.textContent = 'Sending…';
  try {
    await sendForm(form);
    status.textContent = 'Thank you. It goes up once Shaik has read it.';
    visit.notes++; form.reset(); send.hidden = true; cancel.textContent = 'Close'; cancel.focus();
  } catch { status.textContent = "Couldn't send. Please try again in a minute."; }
  send.disabled = false;
});
