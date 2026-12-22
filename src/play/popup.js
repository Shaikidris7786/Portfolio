// The frame every pop-up shares: title, close button, styles, focus back.
let styles;
const loadStyles = () => (styles ||= new Promise((ok, fail) => {
  document.head.append(Object.assign(document.createElement('link'), { rel: 'stylesheet', href: new URL('./play.css', import.meta.url).href, onload: ok, onerror: () => { styles = null; fail(new Error('no styles')); } }));
}));
export const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
export const wait = (ms) => new Promise((r) => setTimeout(r, calm() ? 0 : ms));
export { loadStyles };

export async function popup(kind, title, html, returnTo) {
  await loadStyles();
  const d = document.createElement('dialog');
  d.className = `toybox ${kind}`;
  d.setAttribute('aria-labelledby', `${kind}-title`);
  d.innerHTML = `<header><h2 id="${kind}-title">${title}</h2><button class="toy-close" type="button" aria-label="Close">✕</button></header>${html}`;
  d.querySelector('.toy-close').addEventListener('click', () => d.close());
  d.addEventListener('click', (e) => { if (e.target === d) d.close(); });
  d.addEventListener('keydown', (e) => e.stopPropagation());
  d.addEventListener('close', () => { d.remove(); if (!d.dataset.moved) returnTo?.focus({ preventScroll: true }); });
  document.body.append(d);
  d.showModal();
  return d;
}
// Close this pop-up and open the contact form, already filled in.
export async function toContact(d, message, returnTo) {
  const { openContact } = await import('../contact.js');
  d.dataset.moved = '1';
  d.close();
  openContact(message, returnTo);
}
