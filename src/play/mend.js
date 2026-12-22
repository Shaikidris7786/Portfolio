// The broken page's rule: merged duplicates keep coming back until the thing
// that creates them is fixed. That was the real work, too.
export function createMend(size) {
  const m = {
    left: size, merged: 0, fixed: false,
    get done() { return m.fixed && m.left === 0; },
    fixSource() { m.fixed = true; },
    merge() { // returns how many came back
      if (!m.left) return 0;
      m.left--; m.merged++;
      if (m.fixed || m.left > 3) return 0;
      m.left += 3;
      return 3;
    },
  };
  return m;
}
