import { deadzone } from './math';
import { emptyGesture, type GestureReading } from './gestures';
import { IDLE_INPUT, type ControlInput, type FlightCommand } from './physics';

export interface KeyAxes {
  pitch: number;
  roll: number;
  yaw: number;
  throttle: number;
  hover: boolean;
  land: boolean;
}

const KEY_PITCH_FWD = ['KeyW'];
const KEY_PITCH_BACK = ['KeyS'];
const KEY_ROLL_RIGHT = ['KeyD'];
const KEY_ROLL_LEFT = ['KeyA'];
const KEY_YAW_RIGHT = ['KeyE'];
const KEY_YAW_LEFT = ['KeyQ'];
const KEY_THR_UP = ['ArrowUp'];
const KEY_THR_DOWN = ['ArrowDown'];

function held(pressed: ReadonlySet<string>, codes: readonly string[]): boolean {
  return codes.some((code) => pressed.has(code));
}

/** Mode 2 desk mapping: right hand aims, left hand yaws and climbs. */
export function axesFromKeys(pressed: ReadonlySet<string>): KeyAxes {
  let pitch = 0;
  let roll = 0;
  let yaw = 0;
  let throttle = 0;
  if (held(pressed, KEY_PITCH_FWD)) pitch += 1;
  if (held(pressed, KEY_PITCH_BACK)) pitch -= 1;
  if (held(pressed, KEY_ROLL_RIGHT)) roll += 1;
  if (held(pressed, KEY_ROLL_LEFT)) roll -= 1;
  if (held(pressed, KEY_YAW_RIGHT)) yaw += 1;
  if (held(pressed, KEY_YAW_LEFT)) yaw -= 1;
  if (held(pressed, KEY_THR_UP)) throttle += 1;
  if (held(pressed, KEY_THR_DOWN)) throttle -= 1;
  return {
    pitch,
    roll,
    yaw,
    throttle,
    hover: pressed.has('KeyH') || pressed.has('Space'),
    land: pressed.has('KeyG'),
  };
}

export function controlFromKeys(keys: KeyAxes, airborne: boolean): ControlInput {
  if (keys.land) {
    return { throttle: 0, pitch: 0, roll: 0, yaw: 0, command: 'land' };
  }
  if (keys.hover) {
    return { throttle: 0, pitch: 0, roll: 0, yaw: 0, command: 'hover' };
  }
  const active = keys.pitch !== 0 || keys.roll !== 0 || keys.yaw !== 0 || keys.throttle !== 0;
  let command: FlightCommand = 'idle';
  if (active) command = 'fly';
  else if (airborne) command = 'hover';
  return {
    throttle: keys.throttle,
    pitch: keys.pitch,
    roll: keys.roll,
    yaw: keys.yaw,
    command,
  };
}

export function controlFromGesture(gesture: GestureReading): ControlInput {
  if (!gesture.detected) return { ...IDLE_INPUT };
  return {
    throttle: gesture.throttle,
    pitch: gesture.pitch,
    roll: gesture.roll,
    yaw: gesture.yaw,
    command: gesture.command === 'idle' ? 'hover' : gesture.command,
  };
}

const STICK_DEAD = 0.14;

export function controlFromGamepad(pad: Gamepad): ControlInput {
  const axis = (index: number) => {
    const value = pad.axes[index] ?? 0;
    return deadzone(Math.max(-1, Math.min(1, value)), STICK_DEAD);
  };
  const yaw = axis(0);
  const throttle = -axis(1);
  const roll = axis(2);
  const pitch = -axis(3);
  const land = pad.buttons[0]?.pressed === true;
  const hover = pad.buttons[1]?.pressed === true;
  if (land) return { throttle: 0, pitch: 0, roll: 0, yaw: 0, command: 'land' };
  if (hover) return { throttle: 0, pitch: 0, roll: 0, yaw: 0, command: 'hover' };
  return { throttle, pitch, roll, yaw, command: 'fly' };
}

export function gamepadIsActive(input: ControlInput): boolean {
  return (
    Math.abs(input.throttle) > 0 ||
    Math.abs(input.pitch) > 0 ||
    Math.abs(input.roll) > 0 ||
    Math.abs(input.yaw) > 0 ||
    input.command === 'land' ||
    input.command === 'hover'
  );
}

export type InputSource = 'hand' | 'keyboard' | 'gamepad' | 'failsafe';
export type InputPreference = 'auto' | 'hand' | 'keyboard';

export interface MergeArgs {
  hand: GestureReading;
  handAgeMs: number;
  keys: ControlInput;
  gamepad: ControlInput | null;
  gamepadActive: boolean;
  preference: InputPreference;
  airborne: boolean;
}

export interface MergedInput {
  input: ControlInput;
  source: InputSource;
  warning: string | null;
}

const HAND_FRESH_MS = 320;
const HAND_LOST_MS = 480;

/**
 * Prefer a live hand in auto mode. A lost hand becomes a hover failsafe
 * instead of freezing the last stick, which is how a link-loss should feel.
 */
export function mergeInput(args: MergeArgs): MergedInput {
  const handFresh = args.hand.detected && args.handAgeMs <= HAND_FRESH_MS;
  const handLost = args.airborne && args.hand.detected === false && args.handAgeMs > HAND_LOST_MS && args.handAgeMs < 10_000;

  if (args.preference === 'keyboard') {
    return { input: args.keys, source: 'keyboard', warning: null };
  }

  if (args.preference === 'hand') {
    if (handFresh) return { input: controlFromGesture(args.hand), source: 'hand', warning: null };
    if (args.airborne) {
      return {
        input: { throttle: 0, pitch: 0, roll: 0, yaw: 0, command: 'hover' },
        source: 'failsafe',
        warning: '손이 보이지 않습니다. 고도를 유지합니다.',
      };
    }
    return { input: args.keys, source: 'keyboard', warning: '손이 보이지 않아 키보드로 바뀝니다.' };
  }

  if (args.gamepad && args.gamepadActive) {
    return { input: args.gamepad, source: 'gamepad', warning: null };
  }
  if (handFresh) return { input: controlFromGesture(args.hand), source: 'hand', warning: null };
  if (handLost && !keysActive(args.keys)) {
    return {
      input: { throttle: 0, pitch: 0, roll: 0, yaw: 0, command: 'hover' },
      source: 'failsafe',
      warning: '손 신호가 끊겨 자동 호버 중입니다.',
    };
  }
  return { input: args.keys, source: 'keyboard', warning: null };
}

function keysActive(input: ControlInput): boolean {
  return (
    input.command === 'land' ||
    input.command === 'hover' ||
    Math.abs(input.throttle) > 0 ||
    Math.abs(input.pitch) > 0 ||
    Math.abs(input.roll) > 0 ||
    Math.abs(input.yaw) > 0
  );
}

export function blankHand(): GestureReading {
  return emptyGesture();
}
