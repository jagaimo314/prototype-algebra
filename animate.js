// Minimal, dependency-free tween: animates numeric properties on `target`
// to the values in `toProps` over `duration` ms, resolving when done.
export function tween(target, toProps, duration = 300) {
  return new Promise((resolve) => {
    const fromProps = {};
    for (const key in toProps) fromProps[key] = target[key];
    const start = performance.now();

    function step(now) {
      const elapsed = now - start;
      const t = Math.min(1, elapsed / duration);
      const eased = 1 - Math.pow(1 - t, 3); // ease-out cubic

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
