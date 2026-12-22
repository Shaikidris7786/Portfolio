// What this visitor did on this visit, for the receipt. Lives in memory only.
export const visit = { start: Date.now(), seen: new Set(), opened: new Set(), shakes: 0, lost: 0, merged: 0, messes: 0, call: null, notes: 0 };
