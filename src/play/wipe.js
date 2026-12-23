// Before and after: drag across the messy rows to see them clean.
// The range input underneath gives keyboards and screen readers the same thing.
const box = document.querySelector('.wipe'), range = box.querySelector('input');
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
let frame = 0;
function set(v) {
  range.value = Math.max(0, Math.min(100, v));
  box.style.setProperty('--at', `${range.value}%`);
  range.setAttribute('aria-valuetext', `${Math.round(100 - range.value)}% cleaned`);
}
function glide(stops, ms) {
  cancelAnimationFrame(frame);
  if (calm()) return set(stops.at(-1));
  const start = performance.now(), n = stops.length - 1;
  const move = (now) => {
    const t = Math.min(1, (now - start) / ms) * n, i = Math.min(n - 1, Math.floor(t)), k = t - i, e = k * k * (3 - 2 * k);
    set(stops[i] + (stops[i + 1] - stops[i]) * e);
    if (t < n) frame = requestAnimationFrame(move);
  };
  frame = requestAnimationFrame(move);
}
// The tour's turn: all the mess first, then wiped clean.
export const sweep = () => glide([100, 100, 0, 0], 7500);

const to = (e) => { const r = box.getBoundingClientRect(); set(((e.clientX - r.left) / r.width) * 100); };
box.addEventListener('pointerdown', (e) => {
  if (e.button) return;
  cancelAnimationFrame(frame);
  box.setPointerCapture(e.pointerId);
  // A finger may be starting to scroll: wait and see which way it goes.
  if (e.pointerType === 'mouse') to(e);
});
box.addEventListener('pointermove', (e) => { if (box.hasPointerCapture(e.pointerId)) to(e); });
box.addEventListener('click', to);
range.addEventListener('input', () => { cancelAnimationFrame(frame); set(range.value); });

// The first time it shows, it slides a little to say it can be moved.
new IntersectionObserver((entries, io) => {
  if (!entries.some((e) => e.isIntersecting)) return;
  io.disconnect();
  if (!document.querySelector('.tour')) glide([92, 38, 60], 1300);
}, { threshold: 0.6 }).observe(box);
set(60);
