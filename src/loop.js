/** The game's fixed step, in seconds. */
export const STEP_DT = 1 / 120;

/** Fixed-step loop driver. Call tick(nowSeconds) once per animation frame. */
export function createLoop({ step, render, dt = STEP_DT, maxFrame = 0.1 }) {
  let last = null;
  let acc = 0;
  return {
    tick(now) {
      if (last === null) {
        last = now;
        return;
      }
      acc += Math.min(now - last, maxFrame);
      last = now;
      while (acc >= dt - 1e-9) {
        step(dt);
        acc -= dt;
      }
      render();
    },
  };
}
