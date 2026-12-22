// The red account: a made-up VP is texting, and every reply moves the account.
import { popup, wait } from './popup.js';
import { ROUNDS, ENDINGS, createCall } from './call.js';
import { visit } from './visit.js';

export function openCall(returnTo) { return play(returnTo); }
async function play(returnTo) {
  const d = await popup('vp', 'Save the red account', `
    <p class="small">A made-up customer. The best replies are how I'd really answer.</p>
    <div class="health" role="meter" aria-label="Account health" aria-valuemin="0" aria-valuemax="100"><i></i><b></b></div>
    <div class="chat" role="log" aria-label="Messages" tabindex="0"></div>
    <div class="replies"></div>`, returnTo);
  const q = (s) => d.querySelector(s);
  const chat = q('.chat'), replies = q('.replies');
  const el = (tag, cls, text) => Object.assign(document.createElement(tag), { className: cls, textContent: text });
  const say = (who, text) => { chat.append(el('p', `bubble ${who}`, text)); chat.scrollTop = chat.scrollHeight; };
  let call;

  function health() {
    const h = q('.health');
    h.dataset.colour = call.colour;
    h.setAttribute('aria-valuenow', call.health);
    h.setAttribute('aria-valuetext', `${call.colour}, ${call.health} of 100`);
    h.style.setProperty('--h', `${call.health}%`);
    h.querySelector('b').textContent = call.colour;
  }
  function ask() {
    say('them', call.round.says);
    replies.replaceChildren(...call.round.replies.map((r, i) => {
      const b = Object.assign(el('button', 'reply', r.text), { type: 'button' });
      b.addEventListener('click', () => answer(i));
      return b;
    }));
    chat.scrollTop = chat.scrollHeight;
    replies.firstChild.focus({ preventScroll: true });
  }
  async function answer(i) {
    replies.replaceChildren();
    chat.focus({ preventScroll: true });
    const r = call.choose(i);
    say('me', r.text);
    await wait(650);
    say('them', r.back);
    health();
    await wait(900);
    if (!d.open) return;
    if (call.done) end(); else ask();
  }
  function end() {
    visit.call = call.colour;
    const [title, line] = ENDINGS[call.colour];
    const box = el('div', 'vp-end', '');
    const list = el('ol', '', '');
    ROUNDS.forEach((r, i) => {
      const best = r.replies.findIndex((x) => x.move > 0);
      const li = el('li', call.history[i] === best ? 'same' : '', r.replies[best].text);
      if (call.history[i] === best) li.append(el('small', '', 'You said this too.'));
      list.append(li);
    });
    const again = Object.assign(el('button', 'btn', 'Try again'), { type: 'button' });
    again.addEventListener('click', start);
    box.append(el('h3', '', title), el('p', '', line), el('h4', '', "What I'd have said"), list, again);
    chat.hidden = true;
    replies.replaceChildren(box);
    again.focus({ preventScroll: true });
  }
  function start() { call = createCall(); chat.hidden = false; chat.replaceChildren(); health(); ask(); }
  start();
}
