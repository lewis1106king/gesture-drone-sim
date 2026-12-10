import { describe, expect, it } from 'vitest';
import {
  averageNeutral,
  classifyHand,
  emptyGesture,
  isFingerExtended,
  smoothReading,
  toPilotControls,
  type Landmark,
  type NeutralPose,
} from './gestures';

function hand(points: Record<number, Landmark>): Landmark[] {
  const landmarks = Array.from({ length: 21 }, () => ({ x: 0.5, y: 0.6, z: 0 }));
  for (const [index, point] of Object.entries(points)) {
    landmarks[Number(index)] = point;
  }
  return landmarks;
}

/** Right hand, palm toward the camera, fingers up, thumb out. */
function openPalm(): Landmark[] {
  return hand({
    0: { x: 0.5, y: 0.74, z: 0 },
    1: { x: 0.44, y: 0.68, z: 0 },
    2: { x: 0.36, y: 0.64, z: 0 },
    3: { x: 0.3, y: 0.58, z: 0 },
    4: { x: 0.26, y: 0.52, z: 0 },
    5: { x: 0.4, y: 0.56, z: 0 },
    6: { x: 0.38, y: 0.46, z: 0 },
    7: { x: 0.37, y: 0.38, z: 0 },
    8: { x: 0.36, y: 0.3, z: 0 },
    9: { x: 0.5, y: 0.52, z: 0 },
    10: { x: 0.5, y: 0.4, z: 0 },
    11: { x: 0.5, y: 0.32, z: 0 },
    12: { x: 0.5, y: 0.24, z: 0 },
    13: { x: 0.6, y: 0.55, z: 0 },
    14: { x: 0.62, y: 0.45, z: 0 },
    15: { x: 0.63, y: 0.38, z: 0 },
    16: { x: 0.64, y: 0.31, z: 0 },
    17: { x: 0.68, y: 0.6, z: 0 },
    18: { x: 0.71, y: 0.52, z: 0 },
    19: { x: 0.73, y: 0.46, z: 0 },
    20: { x: 0.75, y: 0.4, z: 0 },
  });
}

function fist(): Landmark[] {
  return hand({
    0: { x: 0.5, y: 0.78, z: 0 },
    1: { x: 0.46, y: 0.7, z: 0 },
    2: { x: 0.44, y: 0.64, z: 0 },
    3: { x: 0.48, y: 0.62, z: 0 },
    4: { x: 0.52, y: 0.64, z: 0 },
    5: { x: 0.42, y: 0.62, z: 0 },
    6: { x: 0.43, y: 0.56, z: 0 },
    7: { x: 0.47, y: 0.6, z: 0 },
    8: { x: 0.5, y: 0.68, z: 0 },
    9: { x: 0.5, y: 0.6, z: 0 },
    10: { x: 0.5, y: 0.54, z: 0 },
    11: { x: 0.52, y: 0.6, z: 0 },
    12: { x: 0.53, y: 0.7, z: 0 },
    13: { x: 0.58, y: 0.62, z: 0 },
    14: { x: 0.58, y: 0.56, z: 0 },
    15: { x: 0.56, y: 0.64, z: 0 },
    16: { x: 0.54, y: 0.72, z: 0 },
    17: { x: 0.64, y: 0.66, z: 0 },
    18: { x: 0.63, y: 0.6, z: 0 },
    19: { x: 0.6, y: 0.66, z: 0 },
    20: { x: 0.57, y: 0.74, z: 0 },
  });
}

function rotateAroundWrist(landmarks: Landmark[], radians: number): Landmark[] {
  const wrist = landmarks[0] ?? { x: 0, y: 0, z: 0 };
  const cos = Math.cos(radians);
  const sin = Math.sin(radians);
  return landmarks.map((landmark) => {
    const dx = landmark.x - wrist.x;
    const dy = landmark.y - wrist.y;
    return {
      x: wrist.x + dx * cos - dy * sin,
      y: wrist.y + dx * sin + dy * cos,
      z: landmark.z,
    };
  });
}

function neutralOf(landmarks: Landmark[]): NeutralPose {
  const raw = classifyHand(landmarks, 'Right', undefined, { calibrated: true });
  return { roll: raw.rawRoll, pitch: raw.rawPitch, yaw: raw.rawYaw, pinch: raw.pinchRatio };
}

describe('classifyHand', () => {
  it('rejects a short landmark list', () => {
    expect(classifyHand([{ x: 0, y: 0, z: 0 }]).detected).toBe(false);
  });

  it('reads an open palm as hover once the neutral pose matches', () => {
    const palm = openPalm();
    const reading = classifyHand(palm, 'Right', neutralOf(palm));
    expect(reading.pose).toBe('open-palm');
    expect(reading.command).toBe('hover');
    expect(reading.throttle).toBe(0);
    expect(reading.roll).toBe(0);
    expect(isFingerExtended(palm, 12, 10)).toBe(true);
  });

  it('keeps hover through a little noise, then leaves when the hand tilts', () => {
    const palm = openPalm();
    const neutral = neutralOf(palm);
    const calm = classifyHand(palm, 'Right', neutral, { previousCommand: 'hover' });
    expect(calm.command).toBe('hover');
    const tilted = rotateAroundWrist(palm, 0.55);
    const reading = classifyHand(tilted, 'Right', neutral, { previousCommand: 'hover' });
    expect(reading.command).toBe('fly');
    expect(Math.abs(reading.roll)).toBeGreaterThan(0.35);
  });

  it('treats a fist as land even if the thumb meets the index', () => {
    const reading = classifyHand(fist(), 'Right', neutralOf(openPalm()));
    expect(reading.pose).toBe('fist');
    expect(reading.command).toBe('land');
  });

  it('maps a tighter pinch to a descent and a wider gap to a climb', () => {
    const palm = openPalm();
    const neutral = neutralOf(palm);
    const closed = palm.map((landmark, index) => (index === 4 ? { ...(palm[8] ?? landmark) } : landmark));
    const down = classifyHand(closed, 'Right', neutral);
    expect(down.command).toBe('fly');
    expect(down.pose).toBe('pinch');
    expect(down.throttle).toBeLessThan(-0.35);

    const wider = palm.map((landmark, index) =>
      index === 4 ? { x: landmark.x - 0.08, y: landmark.y, z: landmark.z } : landmark,
    );
    const up = classifyHand(wider, 'Right', neutral);
    expect(up.throttle).toBeGreaterThan(0.2);
  });

  it('yaws when the index finger points sideways', () => {
    const palm = openPalm();
    const neutral = neutralOf(palm);
    const pointed = palm.map((landmark, index) => {
      if (index === 8) return { x: 0.62, y: 0.56, z: 0 };
      if (index === 6 || index === 7) return { x: 0.5, y: 0.56, z: 0 };
      if ([10, 11, 12, 14, 15, 16, 18, 19, 20].includes(index)) {
        return { x: landmark.x, y: 0.7, z: 0 };
      }
      return landmark;
    });
    const reading = classifyHand(pointed, 'Right', neutral);
    expect(reading.yaw).toBeGreaterThan(0.3);
  });

  it('drops the pinky in image space as a positive raw roll', () => {
    const palm = openPalm();
    const base = classifyHand(palm, 'Right');
    const dropped = rotateAroundWrist(palm, 0.4);
    const tilted = classifyHand(dropped, 'Right');
    expect(tilted.rawRoll - base.rawRoll).toBeGreaterThan(0.25);
  });

  it('mirrors roll and yaw for the pilot preview', () => {
    const reading = classifyHand(rotateAroundWrist(openPalm(), 0.4), 'Right');
    const pilot = toPilotControls(reading, true);
    expect(pilot.rawRoll).toBeCloseTo(-reading.rawRoll);
    expect(pilot.rawYaw).toBeCloseTo(-reading.rawYaw);
    expect(toPilotControls(emptyGesture(), true).detected).toBe(false);
  });

  it('smooths axes and averages a neutral pose', () => {
    const prev = emptyGesture();
    prev.detected = true;
    prev.roll = 0;
    const next = { ...prev, roll: 1, command: 'fly' as const, pose: 'tilt' as const };
    expect(smoothReading(prev, next, 0.5).roll).toBeCloseTo(0.5);
    const neutral = averageNeutral([
      { roll: 0.2, pitch: 0, yaw: 0, pinch: 0.8 },
      { roll: 0.4, pitch: 0.2, yaw: -0.2, pinch: 1 },
    ]);
    expect(neutral.roll).toBeCloseTo(0.3);
    expect(neutral.pinch).toBeCloseTo(0.9);
  });
});
