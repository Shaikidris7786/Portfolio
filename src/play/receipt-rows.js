// Turns a visit into receipt lines: [how many, of what].
const s = (n, one, many) => [n, n === 1 ? one : many];
export function receiptRows(v) {
  const items = [[1, `career history (${v.sections} ${v.sections === 1 ? 'page' : 'pages'})`]];
  if (v.roles) items.push(s(v.roles, 'role, opened', 'roles, opened'));
  if (v.shakes) items.push(s(v.shakes, 'milkshake, shaken', 'milkshakes, shaken'));
  if (v.lost) items.push(s(v.lost, 'game, lost', 'games, all lost'));
  if (v.merged) items.push(s(v.merged, 'duplicate, merged', 'duplicates, merged'));
  if (v.messes) items.push(s(v.messes, 'mess, sorted', 'messes, sorted'));
  if (v.call) items.push([1, `angry VP (${{ green: 'renewed', amber: 'thinking', red: 'gone' }[v.call]})`]);
  if (v.notes) items.push(s(v.notes, 'kind note, left', 'kind notes, left'));
  const m = Math.floor(v.seconds / 60), sec = Math.round(v.seconds % 60);
  return { items, time: m ? `${m} min ${sec} s` : `${sec} s` };
}
