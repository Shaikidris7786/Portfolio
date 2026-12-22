// The losers' board: the week's worst scores. A player sends only a game, a
// score and how long it took; the name is made up here, so nobody can write
// anything rude, and nothing about the person is stored.
const GAMES = ['stack', 'pour', 'clean', 'catch'];
const ORIGINS = ['https://shaikidris7786.github.io', 'https://shaik-idris.netlify.app'];
const FIRST = ['Soggy', 'Wobbly', 'Clumsy', 'Sleepy', 'Dizzy', 'Lumpy', 'Tipsy', 'Runny', 'Melted', 'Confused', 'Slippery', 'Hasty', 'Grumpy', 'Butterfingered', 'Lopsided', 'Spilled'];
const LAST = ['Waffle', 'Straw', 'Cherry', 'Napkin', 'Pudding', 'Sprinkle', 'Biscuit', 'Teaspoon', 'Pancake', 'Crumb', 'Muffin', 'Noodle', 'Mango', 'Coaster', 'Blender', 'Wafer'];
const KEEP = 20, SHOW = 3;

// Monday of this week, as a date: a new board every Monday (UTC).
export function weekOf(now) {
  const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
  return d.toISOString().slice(0, 10);
}
const pad = (n, w) => String(n).padStart(w, '0');
const read = (key) => { const [, score, ms, game, a, b] = key.split(/[/_]/); return { score: Number(score), ms: Number(ms), game, name: `${FIRST[a]} ${LAST[b]}` }; };

export async function handle(req, store, now = new Date()) {
  const origin = req.headers.get('origin');
  const own = !origin || ORIGINS.includes(origin) || /^https:\/\/deploy-preview-\d+--shaik-idris\.netlify\.app$/.test(origin);
  const headers = { 'content-type': 'application/json', 'cache-control': 'no-store', vary: 'origin' };
  if (origin && own) headers['access-control-allow-origin'] = origin;
  const send = (status, body) => new Response(JSON.stringify(body), { status, headers });
  if (!own) return send(403, { error: 'not from here' });
  if (req.method !== 'GET' && req.method !== 'POST') return send(405, { error: 'no' });

  const week = weekOf(now);
  const all = (await store.list()).blobs.map((b) => b.key);
  let keys = all.filter((k) => k.startsWith(`${week}/`));
  if (req.method === 'POST') {
    let run;
    try { const t = await req.text(); run = t.length < 300 ? JSON.parse(t) : null; } catch { run = null; }
    const { game, score, ms } = run || {};
    if (!GAMES.includes(game) || !Number.isInteger(score) || score < 0 || score > 999 || !Number.isInteger(ms) || ms < 300 || ms > 36e5) return send(400, { error: 'odd score' });
    const pick = (n) => Math.floor(Math.random() * n);
    const key = `${week}/${pad(score, 3)}_${pad(ms, 7)}_${game}_${pick(FIRST.length)}_${pick(LAST.length)}_${Math.random().toString(36).slice(2, 8)}`;
    const keep = [...keys, key].sort().slice(0, KEEP);
    if (keep.includes(key)) await store.set(key, '1');
    await Promise.all(all.filter((k) => !keep.includes(k)).map((k) => store.delete(k)));
    keys = keep;
    return send(200, { you: read(key).name, worst: keys.sort().slice(0, SHOW).map(read) });
  }
  return send(200, { worst: keys.sort().slice(0, SHOW).map(read) });
}
