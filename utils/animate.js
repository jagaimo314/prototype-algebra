// How a move is distributed over its duration.
//
// **`out` is for something arriving somewhere** — a card coming to rest on the table, a
// drawing being brought to a stop. It has a speed that changes, so it reads as a thing being
// placed by a hand.
//
// **`linear` is for machinery.** A conveyor runs at one rate: everything standing on the deck
// travels at the speed of everything else, whatever moment it started, and two boxes a fixed
// distance apart stay that distance apart for the whole run. Easing breaks both of those — a
// box that started later is briefly moving faster than the one in front of it, so a rigid row
// visibly stretches and closes up on its way down the belt. See `test/inverse.js`.
export const EASE = {
  out: (t) => 1 - Math.pow(1 - t, 3),
  linear: (t) => t,
};

// Minimal, dependency-free tween: animates numeric properties on `target`
// to the values in `toProps` over `duration` ms, resolving when done.
export function tween(target, toProps, duration = 300, ease = EASE.out) {
  return new Promise((resolve) => {
    const fromProps = {};
    for (const key in toProps) fromProps[key] = target[key];
    const start = performance.now();

    function step(now) {
      // A page that rebuilds its board mid-animation — see `test/inverse.js`'s Replay —
      // destroys objects with tweens still running on them. Resolving rather than throwing
      // lets the caller reach its own "is this still the current run?" check, which is where
      // that decision actually belongs.
      if (target.destroyed) return resolve();

      const elapsed = now - start;
      const t = Math.min(1, elapsed / duration);
      const eased = ease(t);

      for (const key in toProps) {
        target[key] = fromProps[key] + (toProps[key] - fromProps[key]) * eased;
      }

      if (t < 1) {
        requestAnimationFrame(step);
      } else {
        resolve();
      }
    }

    requestAnimationFrame(step);
  });
}
