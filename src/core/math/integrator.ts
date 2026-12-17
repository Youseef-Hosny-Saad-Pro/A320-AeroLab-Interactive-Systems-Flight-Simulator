/**
 * Classical 4th-order Runge-Kutta (RK4) integrator for N-dimensional state arrays.
 */
export function rk4Step(
  state: readonly number[],
  t: number,
  dt: number,
  derivative: (y: readonly number[], time: number) => number[],
): number[] {
  const n = state.length;
  const k1 = derivative(state, t);

  const y2 = new Array<number>(n);
  for (let i = 0; i < n; i++) y2[i] = state[i] + 0.5 * dt * k1[i];
  const k2 = derivative(y2, t + 0.5 * dt);

  const y3 = new Array<number>(n);
  for (let i = 0; i < n; i++) y3[i] = state[i] + 0.5 * dt * k2[i];
  const k3 = derivative(y3, t + 0.5 * dt);

  const y4 = new Array<number>(n);
  for (let i = 0; i < n; i++) y4[i] = state[i] + dt * k3[i];
  const k4 = derivative(y4, t + dt);

  const next = new Array<number>(n);
  const factor = dt / 6;
  for (let i = 0; i < n; i++) {
    next[i] = state[i] + factor * (k1[i] + 2 * k2[i] + 2 * k3[i] + k4[i]);
  }
  return next;
}

/**
 * Piecewise linear 1D table lookup with endpoint clamping.
 */
export function interp1D(
  xs: readonly number[],
  ys: readonly number[],
  x: number,
): number {
  if (xs.length === 0 || xs.length !== ys.length) {
    throw new Error('interp1D requires non-empty arrays of equal length');
  }
  if (xs.length === 1 || x <= xs[0]) return ys[0];
  const last = xs.length - 1;
  if (x >= xs[last]) return ys[last];

  for (let i = 0; i < last; i++) {
    const x0 = xs[i];
    const x1 = xs[i + 1];
    if (x >= x0 && x <= x1) {
      const span = x1 - x0;
      const t = span <= 1e-12 ? 0 : (x - x0) / span;
      return ys[i] + t * (ys[i + 1] - ys[i]);
    }
  }
  return ys[last];
}
