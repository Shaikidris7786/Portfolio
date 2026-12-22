// The Mess Machine: a mess goes into the blender, a first plan comes out.
import { popup, toContact, wait, calm } from './popup.js';
import { sortMess, messageFor } from './mess-plan.js';
import { visit } from './visit.js';

const EXAMPLES = ['Half our contacts are duplicates', 'Our biggest customer wants to leave', 'We copy numbers into a spreadsheet every day', 'Nobody uses the new tool'];

export async function openMess(returnTo) {
  const d = await popup('mess', 'The Mess Machine', `
    <form class="mess-in">
      <label for="mess-text">What's your messiest customer problem?</label>
      <textarea id="mess-text" rows="3" maxlength="600" required placeholder="Type it as messy as it is."></textarea>
      <p class="mess-eg">Or try: ${EXAMPLES.map((e) => `<button type="button">${e}</button>`).join(' ')}</p>
      <button class="btn" type="submit">Blend it</button>
      <p class="small">It stays in your browser until you choose to send it.</p>
    </form>
    <div class="blender" hidden aria-hidden="true"><div class="words"></div>
      <svg viewBox="0 0 120 130"><path class="lid" d="M28 30 C27 24 30 20 36 20 L84 20 C90 20 93 24 92 30 Z"/><path class="jar" d="M31 31 C33 58 36 88 40 116 C48 121 72 121 80 116 C84 88 87 58 89 31 Z"/><path class="swirl" d="M41 62 C52 54 66 72 79 60 M44 84 C54 76 66 94 76 82 M47 103 C55 97 65 109 73 101"/></svg></div>
    <div class="plan" hidden tabindex="-1">
      <p class="plan-kind"><span></span></p>
      <dl><dt>Who I'd sit with</dt><dd data-k="who"></dd><dt>What I'd look for</dt><dd data-k="look"></dd><dt>What I'd fix first</dt><dd data-k="first"></dd></dl>
      <p class="plan-ask"></p>
      <div class="toy-row"><button class="btn send" type="button">Send it to Shaik</button><button class="plain-btn again" type="button">Another mess</button></div>
      <p class="small">A first guess, picked from your words. The real one starts with listening.</p>
    </div>`, returnTo);
  const q = (s) => d.querySelector(s);
  const form = q('form'), box = q('textarea'), blender = q('.blender'), planBox = q('.plan');
  let plan, text;
  const show = (el) => { for (const x of [form, blender, planBox]) x.hidden = x !== el; };
  box.focus();
  q('.mess-eg').addEventListener('click', (e) => { if (e.target.matches('button')) { box.value = e.target.textContent; box.focus(); } });
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    text = box.value.trim();
    if (!text) { box.value = ''; form.reportValidity(); return; }
    plan = sortMess(text);
    visit.messes++;
    if (!calm()) {
      q('.words').replaceChildren(...text.split(/\s+/).slice(0, 14).map((w, i) => {
        const s = document.createElement('span');
        s.textContent = w.slice(0, 18);
        s.style.cssText = `left:${8 + (i * 37) % 76}%;top:${(i * 23) % 60}px;rotate:${(i * 47) % 50 - 25}deg;animation-delay:${i * 45}ms`;
        return s;
      }));
      show(blender);
      await wait(2000);
      if (!d.open) return;
    }
    q('.plan-kind span').textContent = plan.title;
    for (const el of planBox.querySelectorAll('dd')) el.textContent = plan[el.dataset.k];
    q('.plan-ask').textContent = `My first question: ${plan.ask}`;
    show(planBox);
    planBox.focus();
  });
  q('.send').addEventListener('click', () => toContact(d, messageFor(text, plan), returnTo));
  q('.again').addEventListener('click', () => { form.reset(); show(form); box.focus(); });
}
