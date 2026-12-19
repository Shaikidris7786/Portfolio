// Contact form: a modal <dialog> with a Netlify form inside.
// On Netlify the form posts to the site itself; anywhere else (GitHub Pages,
// local dev) it posts cross-origin to the Netlify copy of the site, where the
// response is opaque (no-cors), so a request that goes out counts as sent.
const NETLIFY_ORIGIN = 'https://shaik-idris.netlify.app';
const EMAIL = 'skidris7786@gmail.com';

const dialog = document.getElementById('contact-dialog');
const opener = document.querySelector('.contact-open');

if (dialog && opener) {
  const form = dialog.querySelector('form');
  const status = dialog.querySelector('.contact-status');
  const send = dialog.querySelector('.contact-send');
  const cancel = dialog.querySelector('.contact-cancel');

  const setStatus = (state, text) => {
    status.dataset.state = state;
    status.textContent = text;
  };

  opener.addEventListener('click', () => {
    if (form.dataset.sent === '1') { form.reset(); delete form.dataset.sent; send.hidden = false; cancel.textContent = 'Cancel'; }
    setStatus('', '');
    if (typeof dialog.showModal === 'function') dialog.showModal();
    else dialog.setAttribute('open', '');
    form.querySelector('input[name="name"]').focus();
  });

  const close = () => { if (dialog.open) dialog.close(); };
  cancel.addEventListener('click', close);
  // Click on the backdrop (the dialog box itself, outside the form) closes it.
  dialog.addEventListener('click', (e) => {
    e.stopPropagation(); // keep main.js's tap-to-shake from firing
    if (e.target === dialog) close();
  });
  // Typing in the form must not reach main.js's "s" to shake shortcut.
  dialog.addEventListener('keydown', (e) => e.stopPropagation());
  dialog.addEventListener('close', () => opener.focus());

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!form.reportValidity()) return;
    const body = new URLSearchParams(new FormData(form)).toString();
    const onNetlify = location.hostname.endsWith('netlify.app');
    setStatus('sending', 'Sending…');
    send.disabled = true;
    try {
      if (onNetlify) {
        const res = await fetch('/', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
      } else {
        await fetch(`${NETLIFY_ORIGIN}/`, { method: 'POST', mode: 'no-cors', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body });
      }
      setStatus('sent', 'Thanks — your message is on its way.');
      form.dataset.sent = '1';
      send.hidden = true;
      cancel.textContent = 'Close';
      cancel.focus();
    } catch {
      status.dataset.state = 'error';
      status.textContent = 'Couldn\u2019t send. Email me at ';
      const a = document.createElement('a');
      a.href = `mailto:${EMAIL}`;
      a.textContent = EMAIL;
      status.append(a, ' instead.');
    } finally {
      send.disabled = false;
    }
  });
}
