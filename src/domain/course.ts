import type { Vec3 } from './math';

export interface Ring {
  id: number;
  position: Vec3;
  radius: number;
  /** Radians. 0 faces world -Z, matching a level drone at yaw 0. */
  heading: number;
}

/**
 * Gates start straight ahead of the pad, then bend right and come back
 * without crossing the camera at spawn.
 */
export const COURSE: readonly Ring[] = [
  { id: 1, position: { x: 0, y: 2.7, z: -15 }, radius: 2.6, heading: 0 },
  { id: 2, position: { x: 0, y: 3.5, z: -30 }, radius: 2.45, heading: 0 },
  { id: 3, position: { x: 8, y: 4.4, z: -44 }, radius: 2.3, heading: 0.45 },
  { id: 4, position: { x: 22, y: 5.0, z: -50 }, radius: 2.25, heading: 1.05 },
  { id: 5, position: { x: 36, y: 4.2, z: -40 }, radius: 2.25, heading: 1.85 },
  { id: 6, position: { x: 42, y: 3.3, z: -24 }, radius: 2.3, heading: 2.45 },
  { id: 7, position: { x: 34, y: 2.8, z: -12 }, radius: 2.35, heading: 3.15 },
  { id: 8, position: { x: 18, y: 2.6, z: -10 }, radius: 2.45, heading: 3.7 },
];

export interface CourseState {
  active: boolean;
  nextIndex: number;
  started: boolean;
  finished: boolean;
  elapsedMs: number;
  bestMs: number | null;
  passedId: number | null;
  flashMs: number;
}

export function createCourse(bestMs: number | null, active: boolean): CourseState {
  return {
    active,
    nextIndex: 0,
    started: false,
    finished: false,
    elapsedMs: 0,
    bestMs,
    passedId: null,
    flashMs: 0,
  };
}

export function ringNormal(heading: number): Vec3 {
  return { x: Math.sin(heading), y: 0, z: -Math.cos(heading) };
}

/** True when the segment from `prev` to `next` passes through the ring disc. */
export function crossesRing(prev: Vec3, next: Vec3, ring: Ring): boolean {
  const normal = ringNormal(ring.heading);
  const d0 =
    (prev.x - ring.position.x) * normal.x +
    (prev.y - ring.position.y) * normal.y +
    (prev.z - ring.position.z) * normal.z;
  const d1 =
    (next.x - ring.position.x) * normal.x +
    (next.y - ring.position.y) * normal.y +
    (next.z - ring.position.z) * normal.z;
  if (d0 * d1 > 0) return false;
  const denom = d0 - d1;
  if (Math.abs(denom) < 1e-8) return false;
  const t = d0 / denom;
  if (t < 0 || t > 1) return false;
  const hx = prev.x + (next.x - prev.x) * t;
  const hy = prev.y + (next.y - prev.y) * t;
  const hz = prev.z + (next.z - prev.z) * t;
  const dist = Math.hypot(hx - ring.position.x, hy - ring.position.y, hz - ring.position.z);
  return dist <= ring.radius * 0.96;
}

export interface CourseStep {
  course: CourseState;
  justFinished: boolean;
  justPassed: boolean;
}

export function stepCourse(course: CourseState, prev: Vec3, next: Vec3, dt: number): CourseStep {
  const elapsedDt = Number.isFinite(dt) && dt > 0 ? Math.min(dt, 0.05) : 0;
  let nextIndex = course.nextIndex;
  let started = course.started;
  let finished = course.finished;
  let elapsedMs = course.elapsedMs;
  let bestMs = course.bestMs;
  let passedId: number | null = null;
  let flashMs = Math.max(0, course.flashMs - elapsedDt * 1000);
  let justFinished = false;

  if (course.active && !finished) {
    if (started) elapsedMs += elapsedDt * 1000;
    const ring = COURSE[nextIndex];
    if (ring && crossesRing(prev, next, ring)) {
      passedId = ring.id;
      flashMs = 1200;
      nextIndex += 1;
      if (!started) started = true;
      if (nextIndex >= COURSE.length) {
        finished = true;
        justFinished = true;
        if (bestMs == null || elapsedMs < bestMs) bestMs = elapsedMs;
      }
    }
  }

  return {
    course: {
      active: course.active,
      nextIndex,
      started,
      finished,
      elapsedMs,
      bestMs,
      passedId: passedId ?? (flashMs > 0 ? course.passedId : null),
      flashMs,
    },
    justFinished,
    justPassed: passedId != null,
  };
}

export function formatTime(ms: number): string {
  if (!Number.isFinite(ms) || ms < 0) return '0:00.0';
  const total = Math.floor(ms);
  const minutes = Math.floor(total / 60_000);
  const seconds = Math.floor((total % 60_000) / 1000);
  const tenths = Math.floor((total % 1000) / 100);
  return `${minutes}:${seconds.toString().padStart(2, '0')}.${tenths}`;
}
