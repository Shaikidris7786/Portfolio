// Shared drawing: every game paints on a 360 × 480 sheet with ink outlines,
// in the page's own colours (light or dark).
export const W = 360, H = 480;
export const TINTS = ['#f4a3ba', '#9fd8c2', '#f2c14e', '#b98a6f'];

export function palette() {
  const css = getComputedStyle(document.documentElement);
  const v = (name) => css.getPropertyValue(name).trim();
  return { paper: v('--paper'), card: v('--card'), ink: v('--ink'), ink2: v('--ink-2'), line: v('--line'), pink: v('--pink'), mint: v('--mint'), mint2: v('--mint-2'), cocoa: v('--cocoa') };
}

export function shape(g, pal, fill, path, width = 2.5) {
  g.beginPath(); path(g);
  if (fill) { g.fillStyle = fill; g.fill(); }
  g.lineWidth = width; g.strokeStyle = pal.ink; g.lineJoin = g.lineCap = 'round'; g.stroke();
}

export function text(g, str, x, y, { size = 16, font = 'Inter, system-ui, sans-serif', weight = 600, color, align = 'center' }) {
  g.font = `${weight} ${size}px ${font}`; g.textAlign = align; g.textBaseline = 'middle'; g.fillStyle = color;
  g.fillText(str, x, y);
}

// A cup: wider at the rim, with a pale band. (x, y) is the middle of the rim.
export function cup(g, pal, x, y, { rim = 52, base = 38, h = 66, fill = '#f4a3ba' } = {}) {
  shape(g, pal, fill, (p) => { p.moveTo(x - rim, y); p.lineTo(x - base, y + h); p.quadraticCurveTo(x, y + h + 6, x + base, y + h); p.lineTo(x + rim, y); p.closePath(); });
  shape(g, pal, '#fdf2f5', (p) => p.roundRect(x - rim - 3, y - 6, rim * 2 + 6, 13, 5));
}

export function scoop(g, pal, x, y, r, fill) {
  shape(g, pal, fill, (p) => {
    p.arc(x, y, r, Math.PI, 0);
    const n = 5, w = (r * 2 + 8) / n;
    p.lineTo(x + r + 4, y + 2);
    for (let i = 0; i < n; i++) { const x1 = x + r + 4 - i * w; p.quadraticCurveTo(x1 - w / 2, y + 16, x1 - w, y + 3); }
    p.closePath();
  });
}

export function cherry(g, pal, x, y, r = 9) {
  shape(g, pal, null, (p) => { p.moveTo(x, y - r); p.quadraticCurveTo(x + 2, y - r * 2, x + 9, y - r * 2.3); }, 2);
  shape(g, pal, '#d8435e', (p) => p.arc(x, y, r, 0, Math.PI * 2));
}
