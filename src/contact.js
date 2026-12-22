// Contact form: a modal <dialog> with a Netlify form inside.
import { sendForm } from './send.js';
const EMAIL = 'skidris7786@gmail.com';

const dialog = document.getElementById('contact-dialog');
const opener = document.querySelector('.contact-open');
// Opens the form, optionally with a message already written.
export let openContact = () => {};

if (dialog && opener) {
  const form = dialog.querySelector('form');
  const status = dialog.querySelector('.contact-status');
  const send = dialog.querySelector('.contact-send');
  const cancel = dialog.querySelector('.contact-cancel');

  const setStatus = (state, text) => {
    status.dataset.state = state;
    status.textContent = text;
  };

  let returnTo = opener;
  openContact = (message = '', from = opener) => {
    returnTo = from;
    if (form.dataset.sent === '1') { form.reset(); delete form.dataset.sent; send.hidden = false; cancel.textContent = 'Cancel'; }
    setStatus('', '');
    if (typeof dialog.showModal === 'function') dialog.showModal();
    else dialog.setAttribute('open', '');
    const box = form.elements.message, draft = box.value.trim();
    if (message && !draft.includes(message.trim())) box.value = draft ? `${draft}\n\n${message}` : message;
    form.querySelector('input[name="name"]').focus();
  };
  opener.addEventListener('click', () => openContact());

  const close = () => { if (dialog.open) dialog.close(); };
  cancel.addEventListener('click', close);
  // Click on the backdrop (the dialog box itself, outside the form) closes it.
  dialog.addEventListener('click', (e) => {
    e.stopPropagation(); // keep main.js's tap-to-shake from firing
    if (e.target === dialog) close();
  });
  // Typing in the form must not reach main.js's "s" to shake shortcut.
  dialog.addEventListener('keydown', (e) => e.stopPropagation());
  dialog.addEventListener('close', () => returnTo.focus());

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!form.reportValidity()) return;
    setStatus('sending', 'Sending…');
    send.disabled = true;
    try {
      await sendForm(form);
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
