import { clamp, finiteOr, type Vec3 } from './math';

/** Flight commands produced by gestures or the keyboard. */
export type FlightCommand = 'idle' | 'hover' | 'fly' | 'land';

export interface ControlInput {
  /** -1 descend … +1 climb. 0 holds altitude while flying. */
  throttle: number;
  /** -1 back … +1 nose-down / forward. */
  pitch: number;
  /** -1 left … +1 right. */
  roll: number;
  /** -1 yaw left … +1 yaw right. */
  yaw: number;
  command: FlightCommand;
}

export interface Attitude {
  roll: number;
  pitch: number;
  yaw: number;
}

export interface DroneState {
  position: Vec3;
  velocity: Vec3;
  rotation: Attitude;
  angularVelocity: Attitude;
  /** 0…1 */
  battery: number;
  landed: boolean;
  motorsArmed: boolean;
  holdAltitude: number;
  holdingAltitude: boolean;
  command: FlightCommand;
}

export const GROUND_Y = 0.22;
export const MASS = 1.15;
export const GRAVITY = 9.81;
export const TAKEOFF_ALTITUDE = 1.7;
const MAX_TILT = 0.58;
const MAX_YAW_RATE = 1.65;
const ATT_KP = 46;
const ATT_KD = 12;
const YAW_KP = 9;
const LINEAR_DRAG = 0.48;
const MAX_DT = 1 / 20;
const TILT_LIMIT = 0.72;
const RATE_LIMIT = 4.5;

export const IDLE_INPUT: ControlInput = {
  throttle: 0,
  pitch: 0,
  roll: 0,
  yaw: 0,
  command: 'idle',
};

export function createInitialState(): DroneState {
  return {
    position: { x: 0, y: GROUND_Y, z: 0 },
    velocity: { x: 0, y: 0, z: 0 },
    rotation: { roll: 0, pitch: 0, yaw: 0 },
    angularVelocity: { roll: 0, pitch: 0, yaw: 0 },
    battery: 1,
    landed: true,
    motorsArmed: false,
    holdAltitude: TAKEOFF_ALTITUDE,
    holdingAltitude: false,
    command: 'idle',
  };
}

export function createAirborneState(altitude = 5): DroneState {
  return {
    ...createInitialState(),
    position: { x: 0, y: altitude, z: 0 },
    landed: false,
    motorsArmed: true,
    holdAltitude: altitude,
    holdingAltitude: true,
    command: 'hover',
  };
}

function cloneState(state: DroneState): DroneState {
  return {
    position: { ...state.position },
    velocity: { ...state.velocity },
    rotation: { ...state.rotation },
    angularVelocity: { ...state.angularVelocity },
    battery: state.battery,
    landed: state.landed,
    motorsArmed: state.motorsArmed,
    holdAltitude: state.holdAltitude,
    holdingAltitude: state.holdingAltitude,
    command: state.command,
  };
}

function axis(value: number): number {
  return clamp(finiteOr(value, 0), -1, 1);
}

/**
 * Semi-implicit step of a stabilized quadcopter.
 *
 * The body is a point mass. Stick inputs set desired roll/pitch (attitude
 * mode) and yaw rate. A PD loop tracks those targets — the same job as a
 * flight-controller attitude PID. Collective thrust is hover (mg) plus a
 * vertical-speed or altitude PD term, so a centered stick holds height the
 * way altitude-hold mode does on a real aircraft. Linear drag stands in for
 * rotor drag. The state argument is not mutated.
 */
export function stepPhysics(state: DroneState, input: ControlInput, dt: number): DroneState {
  if (!Number.isFinite(dt) || dt <= 0) return cloneState(state);
  const step = Math.min(dt, MAX_DT);
  const next = cloneState(state);

  const throttle = axis(input.throttle);
  const pitchIn = axis(input.pitch);
  const rollIn = axis(input.roll);
  const yawIn = axis(input.yaw);
  let command: FlightCommand = input.command;
  if (next.battery <= 0.02 && !next.landed) command = 'land';

  const wantsTakeoff =
    next.landed &&
    next.battery > 0.02 &&
    (command === 'hover' || (command === 'fly' && (throttle > 0.32 || Math.abs(pitchIn) + Math.abs(rollIn) > 0.45)));

  if (wantsTakeoff) {
    next.landed = false;
    next.motorsArmed = true;
    next.holdAltitude = TAKEOFF_ALTITUDE;
    next.holdingAltitude = command !== 'fly' || throttle <= 0.32;
  }

  if (next.landed || !next.motorsArmed) {
    next.position.y = GROUND_Y;
    next.velocity.x = 0;
    next.velocity.y = 0;
    next.velocity.z = 0;
    next.angularVelocity.roll = 0;
    next.angularVelocity.pitch = 0;
    next.angularVelocity.yaw = 0;
    next.rotation.roll *= 0.4;
    next.rotation.pitch *= 0.4;
    next.command = command === 'land' ? 'idle' : command;
    return next;
  }

  const leveling = command === 'hover' || command === 'land' || command === 'idle';
  const desiredRoll = leveling ? 0 : rollIn * MAX_TILT;
  const desiredPitch = leveling ? 0 : pitchIn * MAX_TILT;
  const desiredYawRate = leveling ? 0 : yawIn * MAX_YAW_RATE;

  const rollAcc = ATT_KP * (desiredRoll - next.rotation.roll) - ATT_KD * next.angularVelocity.roll;
  const pitchAcc = ATT_KP * (desiredPitch - next.rotation.pitch) - ATT_KD * next.angularVelocity.pitch;
  const yawAcc = YAW_KP * (desiredYawRate - next.angularVelocity.yaw);

  next.angularVelocity.roll = clamp(next.angularVelocity.roll + rollAcc * step, -RATE_LIMIT, RATE_LIMIT);
  next.angularVelocity.pitch = clamp(next.angularVelocity.pitch + pitchAcc * step, -RATE_LIMIT, RATE_LIMIT);
  next.angularVelocity.yaw = clamp(next.angularVelocity.yaw + yawAcc * step, -RATE_LIMIT, RATE_LIMIT);
  next.rotation.roll = clamp(next.rotation.roll + next.angularVelocity.roll * step, -TILT_LIMIT, TILT_LIMIT);
  next.rotation.pitch = clamp(next.rotation.pitch + next.angularVelocity.pitch * step, -TILT_LIMIT, TILT_LIMIT);
  next.rotation.yaw += next.angularVelocity.yaw * step;

  let thrustScale = 1;
  if (command === 'land') {
    next.holdingAltitude = false;
    const targetVy = next.position.y > 0.85 ? -1.45 : -0.42;
    const vErr = targetVy - next.velocity.y;
    thrustScale = clamp(1 + 0.9 * vErr, 0.12, 1.2);
  } else if (command === 'hover' || command === 'idle' || Math.abs(throttle) < 0.08) {
    if (!next.holdingAltitude) {
      next.holdAltitude = Math.max(next.position.y, 0.7);
    }
    if (command === 'hover' && state.command !== 'hover' && !wantsTakeoff) {
      next.holdAltitude = Math.max(next.position.y, 0.9);
    }
    next.holdingAltitude = true;
    const altErr = next.holdAltitude - next.position.y;
    thrustScale = clamp(1 + 1.35 * altErr - 1.15 * next.velocity.y, 0.2, 1.8);
  } else {
    next.holdingAltitude = false;
    const targetVy = throttle * 3.5;
    const vErr = targetVy - next.velocity.y;
    thrustScale = clamp(1 + 1.05 * vErr, 0.02, 1.95);
  }

  if (next.battery < 0.08) thrustScale = Math.min(thrustScale, 0.9);

  const thrust = MASS * GRAVITY * thrustScale;
  const cr = Math.cos(next.rotation.roll);
  const sr = Math.sin(next.rotation.roll);
  const cp = Math.cos(next.rotation.pitch);
  const sp = Math.sin(next.rotation.pitch);
  const cy = Math.cos(next.rotation.yaw);
  const sy = Math.sin(next.rotation.yaw);

  // Body up in world axes. +pitch (nose down) accelerates toward -Z.
  // +roll (right wing down) accelerates toward +X.
  // +yaw turns that nose from -Z toward +X, the pilot's right.
  const tx = sr * cp;
  const ty = cr * cp;
  const tz = -sp;
  const wx = tx * cy - tz * sy;
  const wy = ty;
  const wz = tx * sy + tz * cy;

  const accel = thrust / MASS;
  let ax = accel * wx - LINEAR_DRAG * next.velocity.x;
  let ay = accel * wy - GRAVITY - LINEAR_DRAG * next.velocity.y;
  const az = accel * wz - LINEAR_DRAG * next.velocity.z;

  const fence = 110;
  if (Math.abs(next.position.x) > fence) {
    ax -= Math.sign(next.position.x) * (Math.abs(next.position.x) - fence) * 1.4;
  }
  let azFence = az;
  if (Math.abs(next.position.z) > fence) {
    azFence -= Math.sign(next.position.z) * (Math.abs(next.position.z) - fence) * 1.4;
  }

  next.velocity.x += ax * step;
  next.velocity.y += ay * step;
  next.velocity.z += azFence * step;
  next.position.x += next.velocity.x * step;
  next.position.y += next.velocity.y * step;
  next.position.z += next.velocity.z * step;

  if (next.position.y <= GROUND_Y) {
    next.position.y = GROUND_Y;
    if (next.velocity.y < 0) next.velocity.y = 0;
    const bleed = Math.max(0, 1 - 6 * step);
    next.velocity.x *= bleed;
    next.velocity.z *= bleed;
    const slow = Math.hypot(next.velocity.x, next.velocity.z) < 0.4;
    const level = Math.abs(next.rotation.roll) < 0.4 && Math.abs(next.rotation.pitch) < 0.4;
    if (command === 'land' && slow && level) {
      next.landed = true;
      next.motorsArmed = false;
      next.velocity.x = 0;
      next.velocity.y = 0;
      next.velocity.z = 0;
      next.holdingAltitude = false;
      next.angularVelocity.roll = 0;
      next.angularVelocity.pitch = 0;
      next.angularVelocity.yaw = 0;
    }
  }

  if (next.motorsArmed) {
    const speed = Math.hypot(next.velocity.x, next.velocity.y, next.velocity.z);
    const drain = (0.0042 + 0.0024 * Math.abs(thrustScale - 1) + 0.0004 * speed) * step;
    next.battery = clamp(next.battery - drain, 0, 1);
  }

  next.command = next.landed ? 'idle' : command;
  return next;
}

export function simulate(state: DroneState, input: ControlInput, seconds: number, dt = 1 / 60): DroneState {
  let current = state;
  const steps = Math.max(0, Math.round(seconds / dt));
  for (let i = 0; i < steps; i += 1) current = stepPhysics(current, input, dt);
  return current;
}
