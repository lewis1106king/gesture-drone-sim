import { clamp, deadzone } from './math';
import type { FlightCommand } from './physics';

export interface Landmark {
  x: number;
  y: number;
  z: number;
}

export type Handedness = 'Left' | 'Right';

export type PoseLabel = 'none' | 'open-palm' | 'fist' | 'point' | 'pinch' | 'tilt';

export interface NeutralPose {
  roll: number;
  pitch: number;
  yaw: number;
  pinch: number;
}

/** A relaxed open palm, overwritten once the pilot holds still. */
export const DEFAULT_NEUTRAL: NeutralPose = {
  roll: 0,
  pitch: 0,
  yaw: 0,
  pinch: 0.85,
};

export interface GestureReading {
  detected: boolean;
  pose: PoseLabel;
  command: FlightCommand;
  throttle: number;
  pitch: number;
  roll: number;
  yaw: number;
  pinchRatio: number;
  extended: number;
  confidence: number;
  rawRoll: number;
  rawPitch: number;
  rawYaw: number;
}

const EMPTY: GestureReading = {
  detected: false,
  pose: 'none',
  command: 'idle',
  throttle: 0,
  pitch: 0,
  roll: 0,
  yaw: 0,
  pinchRatio: 0,
  extended: 0,
  confidence: 0,
  rawRoll: 0,
  rawPitch: 0,
  rawYaw: 0,
};

export function emptyGesture(): GestureReading {
  return { ...EMPTY };
}

export function landmarkDistance(a: Landmark, b: Landmark): number {
  const dx = a.x - b.x;
  const dy = a.y - b.y;
  const dz = (a.z - b.z) * 0.65;
  return Math.hypot(dx, dy, dz);
}

/** Tip is extended when it sits farther from the wrist than the PIP joint. */
export function isFingerExtended(landmarks: readonly Landmark[], tip: number, pip: number): boolean {
  const wrist = landmarks[0];
  const tipLm = landmarks[tip];
  const pipLm = landmarks[pip];
  if (!wrist || !tipLm || !pipLm) return false;
  return landmarkDistance(tipLm, wrist) > landmarkDistance(pipLm, wrist) * 1.12;
}

function at(landmarks: readonly Landmark[], index: number): Landmark {
  return landmarks[index] ?? { x: 0, y: 0, z: 0 };
}

export interface ClassifyOptions {
  calibrated?: boolean;
  previousCommand?: FlightCommand;
}

/**
 * Map 21 MediaPipe hand landmarks to stick axes.
 *
 * Image space has +x right and +y down. The preview is mirrored, so
 * `toPilotControls` flips roll and yaw before they reach the aircraft.
 *
 * - Fist (four fingers curled, thumb wrapped) → land
 * - Open palm, nearly level → hover, sticks zeroed
 * - Pinch gap between thumb and index → throttle
 *   (tighter than neutral descends, wider climbs)
 * - Knuckle-line tilt → roll
 * - Finger depth vs. the wrist → pitch
 * - Index direction off vertical → yaw
 */
export function classifyHand(
  landmarks: readonly Landmark[],
  handedness: Handedness = 'Right',
  neutral: NeutralPose = DEFAULT_NEUTRAL,
  options: ClassifyOptions = {},
): GestureReading {
  if (landmarks.length < 21) return emptyGesture();

  const wrist = at(landmarks, 0);
  const palm = Math.max(0.001, landmarkDistance(wrist, at(landmarks, 9)));
  const extendedFlags = [
    isFingerExtended(landmarks, 8, 6),
    isFingerExtended(landmarks, 12, 10),
    isFingerExtended(landmarks, 16, 14),
    isFingerExtended(landmarks, 20, 18),
  ];
  const extended = extendedFlags.filter(Boolean).length;
  const indexExtended = extendedFlags[0] === true;
  const middleExtended = extendedFlags[1] === true;

  const thumbTip = at(landmarks, 4);
  const thumbWrapped =
    landmarkDistance(thumbTip, at(landmarks, 9)) < palm * 0.95 &&
    landmarkDistance(thumbTip, wrist) < palm * 1.55;
  const fist = extended <= 1 && thumbWrapped;

  const pinchRatio = landmarkDistance(thumbTip, at(landmarks, 8)) / palm;

  const indexMcp = at(landmarks, 5);
  const pinkyMcp = at(landmarks, 17);
  let vx = pinkyMcp.x - indexMcp.x;
  let vy = pinkyMcp.y - indexMcp.y;
  if (handedness === 'Left') {
    vx = -vx;
    vy = -vy;
  }
  const rawRoll = Math.atan2(vy, vx);

  const middleTip = at(landmarks, 12);
  const along = Math.max(0.04, wrist.y - middleTip.y);
  const depth = middleTip.z - wrist.z;
  const rawPitch = Math.atan2(depth, along);

  const indexTip = at(landmarks, 8);
  const rawYaw = Math.atan2(indexTip.x - indexMcp.x, -(indexTip.y - indexMcp.y));

  const calibrated = options.calibrated !== false;
  let roll = deadzone(clamp((rawRoll - neutral.roll) / 0.48, -1, 1), 0.08);
  let pitch = deadzone(clamp(-(rawPitch - neutral.pitch) / 0.5, -1, 1), 0.08);
  let yaw = deadzone(clamp((rawYaw - neutral.yaw) / 0.6, -1, 1), 0.1);

  let throttle = 0;
  if (calibrated) {
    throttle = deadzone(clamp((pinchRatio - neutral.pinch) / 0.32, -1, 1), 0.1);
  } else if (pinchRatio < 0.48) {
    throttle = deadzone(clamp((pinchRatio - 0.48) / 0.28, -1, 0), 0.08);
  }

  const stick = Math.hypot(roll, pitch, yaw);
  const previous = options.previousCommand ?? 'idle';
  let command: FlightCommand = 'fly';
  let pose: PoseLabel = 'tilt';

  if (fist) {
    command = 'land';
    pose = 'fist';
  } else if (extended >= 4 && pinchRatio > 0.72) {
    const enter = stick < 0.24 && Math.abs(throttle) < 0.22;
    const stay = previous === 'hover' && stick < 0.42 && Math.abs(throttle) < 0.4;
    if (enter || stay) {
      command = 'hover';
      pose = 'open-palm';
    } else {
      command = 'fly';
      pose = 'tilt';
    }
  } else if (pinchRatio < 0.7) {
    command = 'fly';
    pose = 'pinch';
  } else if (indexExtended && !middleExtended && Math.abs(yaw) > 0.32) {
    command = 'fly';
    pose = 'point';
  } else {
    command = 'fly';
    pose = stick > 0.2 ? 'tilt' : 'open-palm';
  }

  if (command === 'hover' || command === 'land') {
    roll = 0;
    pitch = 0;
    yaw = 0;
    throttle = 0;
  }

  const confidence = palm > 0.06 && palm < 0.85 ? clamp(palm / 0.22, 0.35, 1) : 0.2;

  return {
    detected: true,
    pose,
    command,
    throttle,
    pitch,
    roll,
    yaw,
    pinchRatio,
    extended,
    confidence,
    rawRoll,
    rawPitch,
    rawYaw,
  };
}

/** Mirror correction so the pilot's right matches aircraft right. */
export function toPilotControls(reading: GestureReading, mirrored = true): GestureReading {
  if (!mirrored || !reading.detected) return reading;
  return {
    ...reading,
    roll: -reading.roll,
    yaw: -reading.yaw,
    rawRoll: -reading.rawRoll,
    rawYaw: -reading.rawYaw,
  };
}

export function smoothReading(prev: GestureReading, next: GestureReading, alpha: number): GestureReading {
  if (!next.detected) return next;
  const a = clamp(alpha, 0, 1);
  const rate = next.command === 'land' ? Math.min(1, a * 1.8) : a;
  return {
    ...next,
    throttle: prev.throttle + (next.throttle - prev.throttle) * rate,
    pitch: prev.pitch + (next.pitch - prev.pitch) * rate,
    roll: prev.roll + (next.roll - prev.roll) * rate,
    yaw: prev.yaw + (next.yaw - prev.yaw) * rate,
  };
}

export function averageNeutral(samples: readonly NeutralPose[]): NeutralPose {
  if (samples.length === 0) return { ...DEFAULT_NEUTRAL };
  const acc = samples.reduce(
    (sum, sample) => ({
      roll: sum.roll + sample.roll,
      pitch: sum.pitch + sample.pitch,
      yaw: sum.yaw + sample.yaw,
      pinch: sum.pinch + sample.pinch,
    }),
    { roll: 0, pitch: 0, yaw: 0, pinch: 0 },
  );
  const n = samples.length;
  return {
    roll: acc.roll / n,
    pitch: acc.pitch / n,
    yaw: acc.yaw / n,
    pinch: acc.pinch / n,
  };
}
