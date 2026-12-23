// A receipt instead of a goodbye: what this visit came to, as a picture.
import { popup, toContact } from './popup.js';
import { receiptRows } from './receipt-rows.js';
import { visit } from './visit.js';

const NAME = 'shaiks-shakes-receipt.png';
const W = 340, SCALE = 3, SITE = 'shaik-idris.netlify.app';
const LINKS = [[SITE, `https://${SITE}/`], ['linkedin.com/in/shaikidris03', 'https://www.linkedin.com/in/shaikidris03']];

function draw(canvas, r) {
  const H = 366 + r.items.length * 24;
  canvas.width = W * SCALE; canvas.height = H * SCALE;
  const g = canvas.getContext('2d');
  g.scale(SCALE, SCALE);
  g.fillStyle = '#fffdf9';
  g.beginPath(); g.moveTo(0, 0); g.lineTo(W, 0); g.lineTo(W, H - 8);
  for (let x = W; x > 0; x -= 17) { g.lineTo(x - 8.5, H); g.lineTo(x - 17, H - 8); }
  g.closePath(); g.fill();
  const t = (s, x, y, font, align = 'left', color = '#1f1a17') => { g.font = font; g.textAlign = align; g.fillStyle = color; g.fillText(s, x, y); };
  const mono = '500 13px ui-monospace, Menlo, Consolas, monospace', rule = (y) => { g.strokeStyle = '#b9aea2'; g.setLineDash([4, 4]); g.beginPath(); g.moveTo(22, y); g.lineTo(W - 22, y); g.stroke(); };
  // The milkshake mark.
  g.lineWidth = 2; g.strokeStyle = '#1f1a17'; g.lineJoin = g.lineCap = 'round';
  g.fillStyle = '#f4a3ba'; g.beginPath(); g.moveTo(158, 42); g.lineTo(161, 66); g.lineTo(179, 66); g.lineTo(182, 42); g.closePath(); g.fill(); g.stroke();
  g.beginPath(); g.moveTo(172, 33); g.lineTo(178, 18); g.stroke();
  g.fillStyle = '#fffaf3'; g.beginPath(); g.ellipse(170, 38, 15, 7, 0, 0, 7); g.fill(); g.stroke();
  t('Shaik’s Shakes', W / 2, 96, '700 25px Fraunces, Georgia, serif', 'center');
  t(new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }), W / 2, 117, mono, 'center', '#5b524b');
  rule(134);
  let y = 158;
  for (const [n, what] of r.items) { t(`${n} × ${what}`, 22, y, mono); t('free', W - 22, y, mono, 'right', '#5b524b'); y += 24; }
  t('Time at the counter', 22, y, mono); t(r.time, W - 22, y, mono, 'right');
  rule(y + 16); y += 44;
  t('Total', 22, y, '700 20px Fraunces, Georgia, serif'); t('one hello', W - 22, y, '700 20px Fraunces, Georgia, serif', 'right');
  t('Thanks for coming. — Shaik', W / 2, y + 40, '600 21px Caveat, cursive', 'center', '#6b4a3a');
  // The two links: drawn here so a saved picture has them, and laid over with
  // real links in the pop-up. Returns where each one sits, as parts of the height.
  return LINKS.map(([name], i) => {
    const at = y + 72 + i * 28;
    t(name, W / 2, at, '600 13px ui-monospace, Menlo, Consolas, monospace', 'center', '#a02c50');
    const w = g.measureText(name).width; g.strokeStyle = '#a02c50'; g.lineWidth = 1.2; g.setLineDash([]); g.beginPath(); g.moveTo(W / 2 - w / 2, at + 4); g.lineTo(W / 2 + w / 2, at + 4); g.stroke();
    return [(at - 18) / H, 26 / H];
  });
}

export async function openReceipt(returnTo) {
  const r = receiptRows({ ...visit, sections: Math.max(1, visit.seen.size), roles: visit.opened.size, seconds: performance.now() / 1000 });
  await document.fonts?.ready;
  const d = await popup('receipt', 'Your receipt', `
    <div class="paper"><div class="bill"><canvas role="img"></canvas></div></div>
    <div class="toy-row"><button class="btn pay" type="button">Pay with a hello</button><button class="btn btn--ghost save" type="button">Save picture</button><button class="btn btn--ghost share" type="button" hidden>Share</button></div>`, returnTo);
  const q = (s) => d.querySelector(s), canvas = q('canvas');
  const spots = draw(canvas, r);
  LINKS.forEach(([name, href], i) => {
    const a = Object.assign(document.createElement('a'), { href, target: '_blank', rel: 'noopener' });
    a.setAttribute('aria-label', name);
    a.style.top = `${spots[i][0] * 100}%`; a.style.height = `${spots[i][1] * 100}%`;
    q('.bill').append(a);
  });
  canvas.setAttribute('aria-label', `Receipt from Shaik's Shakes: ${r.items.map(([n, w]) => `${n} ${w}`).join('; ')}. Time: ${r.time}. Total: one hello. Links: ${LINKS.map(([name]) => name).join(' and ')}.`);
  q('.pay').focus();
  const picture = new Promise((ok) => canvas.toBlob(ok, 'image/png'));
  q('.save').addEventListener('click', async () => {
    const blob = await picture;
    const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(blob), download: NAME });
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  });
  q('.pay').addEventListener('click', () => toContact(d, 'Hello! ', returnTo));
  const file = new File([await picture], NAME, { type: 'image/png' });
  if (navigator.canShare?.({ files: [file] })) {
    q('.share').hidden = false;
    q('.share').addEventListener('click', () => navigator.share({ files: [file], text: `My receipt from https://${SITE}/` }).catch(() => {}));
  }
}
