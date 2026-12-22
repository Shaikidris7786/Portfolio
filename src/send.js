// Sends a Netlify form. On Netlify it posts to the site itself; anywhere else
// (GitHub Pages, local dev) it posts to the Netlify copy, where the answer
// can't be read (no-cors), so a request that goes out counts as sent.
export const NETLIFY_ORIGIN = 'https://shaik-idris.netlify.app';
export const onNetlify = location.hostname.endsWith('netlify.app');

export async function sendForm(form) {
  const body = new URLSearchParams(new FormData(form)).toString();
  const headers = { 'Content-Type': 'application/x-www-form-urlencoded' };
  if (!onNetlify) return void await fetch(`${NETLIFY_ORIGIN}/`, { method: 'POST', mode: 'no-cors', headers, body });
  const res = await fetch('/', { method: 'POST', headers, body });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
}
