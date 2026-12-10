export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export function clamp(value: number, min: number, max: number): number {
  if (value < min) return min;
  if (value > max) return max;
  return value;
}

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export function deadzone(value: number, zone: number): number {
  const av = Math.abs(value);
  if (av <= zone) return 0;
  const sign = value < 0 ? -1 : 1;
  const span = 1 - zone;
  if (span <= 0) return 0;
  return clamp(((av - zone) / span) * sign, -1, 1);
}

export function finiteOr(value: number, fallback: number): number {
  return Number.isFinite(value) ? value : fallback;
}
