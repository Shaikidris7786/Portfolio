// Why duplicates keep coming back: it is usually one of three things. Each has
// a small picture of the trouble (.bad goes when it is fixed, .good appears).
const box = (x, y, w, h, label, small = '') => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="9"/><text x="${x + w / 2}" y="${y + (small ? h / 2 - 3 : h / 2 + 5)}">${label}</text>${small}`;
const small = (x, y, t, cls = '') => `<text class="small ${cls}" x="${x}" y="${y}">${t}</text>`;
const dot = (path, cls = '', begin = 0) => `<circle class="flow ${cls}" r="5"><animateMotion dur="1.1s" begin="${-begin}s" repeatCount="indefinite" path="${path}"/></circle>`;
const tick = (x, y) => `<g class="tick" style="transform-origin:${x}px ${y}px"><circle cx="${x}" cy="${y}" r="12"/><path d="M${x - 6} ${y}l4 5 8-9"/></g>`;
const svg = (label, inner) => `<svg class="source" viewBox="0 0 300 150" role="img" aria-label="${label}">${inner}</svg>`;

const A = 'M76 75H93V34H207V64H224', B = 'M76 75H93V116H207V86H224', LINE = 'M80 75H224';
export const CAUSES = [
  {
    name: 'A job is set up wrong', fixed: 'The job now matches people by email before adding them.',
    picture: svg('One job, not set to match people. The setting is corrected.',
      `<path d="${LINE}"/>${dot(LINE)}${dot('M196 75H224', 'bad', 0.4)}${dot('M196 75H224', 'bad', 0.8)}
      ${box(4, 55, 76, 40, 'Source')}${box(104, 43, 92, 64, 'Job', small(150, 91, 'match: off', 'bad') + small(150, 91, 'match: email', 'good'))}${box(224, 50, 72, 50, 'Contacts')}${tick(192, 45)}`),
  },
  {
    name: 'Two jobs load the same data, set up differently', fixed: 'One job is disconnected. The other does all the work.',
    picture: svg('Two jobs take the same source to the same contacts. One is unplugged.',
      `<path d="M76 75H93V34H110M190 34H207V64H224"/><path class="fades" d="M93 75V116H110M213 116H217V86H224"/><g class="plug"><path d="M190 116H199"/><path class="pin" d="M199 107h9v18h-9z M208 112h5 M208 120h5"/></g>
      ${dot(A)}${dot(B, 'bad')}${dot(B, 'bad', 0.5)}
      ${box(4, 55, 72, 40, 'Source')}${box(110, 12, 80, 44, 'Job A', small(150, 48, 'by email'))}<g class="fades off">${box(110, 94, 80, 44, 'Job B', small(150, 130, 'by name'))}</g>${box(224, 50, 72, 50, 'Contacts')}${tick(290, 50)}`),
  },
  {
    name: 'The data is already duplicated upstream', fixed: 'The records are merged upstream, before any job loads them.',
    picture: svg('The data warehouse itself holds the same person three times. They are merged there.',
      `<path d="M120 75H224"/>${dot('M120 75H224')}${dot('M120 75H224', 'bad', 0.35)}${dot('M120 75H224', 'bad', 0.7)}
      <rect x="4" y="10" width="116" height="130" rx="9"/><text x="62" y="32">Warehouse</text>
      <g class="row bad" style="--up:-60px"><rect x="14" y="104" width="96" height="24" rx="6"/>${small(62, 120, 'IDRIS, S.')}</g><g class="row bad" style="--up:-30px"><rect x="14" y="74" width="96" height="24" rx="6"/>${small(62, 90, 'S. Idris')}</g><g class="row"><rect x="14" y="44" width="96" height="24" rx="6"/>${small(62, 60, 'Shaik Idris')}</g>
      ${box(146, 55, 52, 40, 'Job')}${box(224, 50, 72, 50, 'Contacts')}${tick(116, 14)}`),
  },
];

// A different one every time it is played.
let turn = Math.floor(Math.random() * CAUSES.length);
export const nextCause = () => turn++ % CAUSES.length;
