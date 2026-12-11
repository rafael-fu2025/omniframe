export function clamp(v, min = 0, max = 1) {
  return Math.max(min, Math.min(max, v));
}

export function lerp(a, b, t) {
  return a + (b - a) * t;
}

export function remap(v, inMin, inMax, outMin = 0, outMax = 1, shouldClamp = true) {
  if (inMax === inMin) return outMin;
  let t = (v - inMin) / (inMax - inMin);
  if (shouldClamp) t = clamp(t, 0, 1);
  return lerp(outMin, outMax, t);
}

export function easeOutCubic(t) {
  const x = clamp(t);
  return 1 - Math.pow(1 - x, 3);
}

export function easeInOutCubic(t) {
  const x = clamp(t);
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
}

export function easeOutBack(t, overshoot = 1.70158) {
  const x = clamp(t);
  const c3 = overshoot + 1;
  return 1 + c3 * Math.pow(x - 1, 3) + overshoot * Math.pow(x - 1, 2);
}

// Analytical damped spring for deterministic frame-accurate bounce
export function spring(t, { stiffness = 180, damping = 16, mass = 1 } = {}) {
  if (t <= 0) return 0;
  const w0 = Math.sqrt(stiffness / mass);
  const zeta = damping / (2 * Math.sqrt(stiffness * mass));
  if (zeta < 1) {
    const wd = w0 * Math.sqrt(1 - zeta * zeta);
    return 1 - Math.exp(-zeta * w0 * t) * (Math.cos(wd * t) + (zeta * w0 / wd) * Math.sin(wd * t));
  }
  return 1 - Math.exp(-w0 * t) * (1 + w0 * t);
}

export function stagger(t, index, step = 0.08, duration = 0.45) {
  return clamp((t - index * step) / duration, 0, 1);
}
