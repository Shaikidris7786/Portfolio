// Page behaviour for Shaik's site. Small on purpose: the page works without it.
window.__portfolio = window.__portfolio || {};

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
function syncSection() {
  const id = currentSection();
  if (id && document.body.dataset.section !== id) document.body.dataset.section = id;
}
addEventListener('scroll', syncSection, { passive: true });
syncSection();

document.getElementById('year').textContent = new Date().getFullYear();
window.__portfolio.ready = true;
