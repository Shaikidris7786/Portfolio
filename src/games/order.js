// Which game comes next: always a different one, all of them before a repeat.
export function createOrder(ids, rng = Math.random) {
  let seen = [], last = null;
  return {
    played(id) {
      if (seen.length === ids.length) seen = [];
      last = id;
      if (!seen.includes(id)) seen.push(id);
    },
    // A suggestion only; it counts once it is played.
    next() {
      const fresh = ids.filter((id) => !seen.includes(id) && id !== last);
      const left = fresh.length ? fresh : ids.filter((id) => id !== last);
      return left[Math.floor(rng() * left.length)];
    },
  };
}
