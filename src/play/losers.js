// The losers' board, page side. If it can't be reached, the games don't show it.
const API = 'https://shaik-idris.netlify.app/api/losers';
const url = () => (location.hostname.endsWith('netlify.app') ? '/api/losers' : API);
const ask = async (opts) => { const r = await fetch(url(), { ...opts, signal: AbortSignal.timeout(6000) }); if (!r.ok) throw new Error(r.status); return r.json(); };

export const getWorst = () => ask().then((d) => d.worst);
// Sent as plain text so the browser needs no extra permission round trip.
export const addMe = ({ game, score, ms }) => ask({ method: 'POST', body: JSON.stringify({ game, score, ms }) });

// Bad enough for the board? `worst` is null while the board is unknown.
export function badEnough(worst, run) {
  if (!worst || run.ms < 300) return false;
  const last = worst[2];
  return !last || run.score < last.score || (run.score === last.score && run.ms < last.ms);
}
