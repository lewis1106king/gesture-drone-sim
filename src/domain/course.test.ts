import { describe, expect, it } from 'vitest';
import { COURSE, createCourse, crossesRing, formatTime, stepCourse } from './course';
import type { Vec3 } from './math';

const gate = COURSE[0];
if (!gate) throw new Error('course is empty');

describe('course', () => {
  it('counts a segment that passes through the ring and ignores a miss', () => {
    const prev: Vec3 = { x: 0, y: gate.position.y, z: gate.position.z + 4 };
    const next: Vec3 = { x: 0, y: gate.position.y, z: gate.position.z - 4 };
    expect(crossesRing(prev, next, gate)).toBe(true);
    expect(crossesRing({ ...prev, x: 8 }, { ...next, x: 8 }, gate)).toBe(false);
    expect(crossesRing(prev, { ...prev, z: prev.z - 1 }, gate)).toBe(false);
  });

  it('starts the clock on the first gate and stores a best time on the last', () => {
    let course = createCourse(null, true);
    const start = stepCourse(course, { x: 0, y: 2.4, z: -12 }, { x: 0, y: 2.4, z: -20 }, 1 / 60);
    course = start.course;
    expect(course.started).toBe(true);
    expect(course.nextIndex).toBe(1);
    expect(course.elapsedMs).toBe(0);

    course = { ...course, elapsedMs: 12_000, nextIndex: COURSE.length - 1 };
    const last = COURSE[COURSE.length - 1];
    if (!last) throw new Error('missing finish gate');
    const done = stepCourse(
      course,
      { x: last.position.x, y: last.position.y, z: last.position.z + 4 },
      { x: last.position.x, y: last.position.y, z: last.position.z - 4 },
      0.05,
    );
    expect(done.justFinished).toBe(true);
    expect(done.course.finished).toBe(true);
    expect(done.course.bestMs).toBeGreaterThan(12_000);
    expect(done.course.passedId).toBe(last.id);
  });

  it('formats a race clock', () => {
    expect(formatTime(0)).toBe('0:00.0');
    expect(formatTime(12_340)).toBe('0:12.3');
    expect(formatTime(75_600)).toBe('1:15.6');
    expect(formatTime(Number.NaN)).toBe('0:00.0');
  });
});
