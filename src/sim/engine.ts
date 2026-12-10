import { createCourse, stepCourse, type CourseState } from '../domain/course';
import {
  averageNeutral,
  classifyHand,
  emptyGesture,
  smoothReading,
  toPilotControls,
  type GestureReading,
  type Handedness,
  type Landmark,
  type NeutralPose,
  type PoseLabel,
} from '../domain/gestures';
import {
  axesFromKeys,
  controlFromKeys,
  gamepadIsActive,
  mergeInput,
  controlFromGamepad,
  type InputPreference,
  type InputSource,
} from '../domain/input';
import { createInitialState, stepPhysics, type ControlInput, type DroneState, type FlightCommand } from '../domain/physics';
import type { Vec3 } from '../domain/math';
import { readBestTime, readMuted, writeBestTime, writeMuted } from '../domain/storage';
import { MotorAudio } from './audio';

export type AppMode = 'menu' | 'tutorial' | 'free' | 'course';
export type CameraPhase = 'off' | 'starting' | 'live' | 'denied' | 'missing' | 'error';

export interface UiSnapshot {
  mode: AppMode;
  paused: boolean;
  result: boolean;
  beatRecord: boolean;
  camera: CameraPhase;
  cameraDetail: string | null;
  calibrated: boolean;
  muted: boolean;
  preference: InputPreference;
  cameraNonce: number;
  cameraRequested: boolean;
  ready: boolean;
}

export interface Telemetry {
  altitude: number;
  speed: number;
  verticalSpeed: number;
  battery: number;
  roll: number;
  pitch: number;
  yaw: number;
  landed: boolean;
  armed: boolean;
  command: FlightCommand;
  source: InputSource;
  warning: string | null;
  pose: PoseLabel;
  stick: { throttle: number; pitch: number; roll: number; yaw: number };
  position: Vec3;
  course: CourseState;
  fps: number;
  debug: boolean;
  pinch: number;
  calibrated: boolean;
}

const BLOCKED_KEYS = new Set([
  'KeyW',
  'KeyA',
  'KeyS',
  'KeyD',
  'KeyQ',
  'KeyE',
  'KeyH',
  'KeyG',
  'KeyR',
  'KeyM',
  'Space',
  'ArrowUp',
  'ArrowDown',
]);

function initialTelemetry(course: CourseState, debug: boolean): Telemetry {
  return {
    altitude: 0,
    speed: 0,
    verticalSpeed: 0,
    battery: 1,
    roll: 0,
    pitch: 0,
    yaw: 0,
    landed: true,
    armed: false,
    command: 'idle',
    source: 'keyboard',
    warning: null,
    pose: 'none',
    stick: { throttle: 0, pitch: 0, roll: 0, yaw: 0 },
    position: { x: 0, y: 0, z: 0 },
    course,
    fps: 0,
    debug,
    pinch: 0,
    calibrated: false,
  };
}

export class SimEngine {
  state: DroneState = createInitialState();
  course: CourseState = createCourse(readBestTime(), false);
  mode: AppMode = 'menu';
  paused = false;
  showResult = false;
  beatRecord = false;
  preference: InputPreference = 'auto';
  camera: CameraPhase = 'off';
  cameraDetail: string | null = null;
  cameraNonce = 0;
  cameraRequested = false;
  shot = false;
  calibrated = false;
  muted = readMuted();
  ready = false;
  debug = false;
  reducedMotion = false;
  landmarks: Landmark[] | null = null;
  hand: GestureReading = emptyGesture();
  audio = new MotorAudio();

  private prev: Vec3 = { x: 0, y: 0, z: 0 };
  private keys = new Set<string>();
  private neutral: NeutralPose = { roll: 0, pitch: 0, yaw: 0, pinch: 0.9 };
  private neutralSamples: NeutralPose[] = [];
  private handAt = 0;
  private handMisses = 0;
  private gamepad: ControlInput | null = null;
  private gamepadActive = false;
  private gamepadHotUntil = 0;
  private frames = 0;
  private fpsWindow = 0;
  private fps = 0;
  private telemetry: Telemetry;
  private ui: UiSnapshot;
  private telemetryListeners = new Set<() => void>();
  private uiListeners = new Set<() => void>();
  private attached = false;

  constructor() {
    const params = typeof location !== 'undefined' ? new URLSearchParams(location.search) : null;
    this.debug = params?.has('debug') ?? false;
    this.shot = params?.has('shot') ?? false;
    this.reducedMotion =
      typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.audio.muted = this.muted;
    this.telemetry = initialTelemetry(this.course, this.debug);
    this.ui = this.buildUi();
    this.prev = { ...this.state.position };
  }

  subscribeTelemetry = (listener: () => void): (() => void) => {
    this.telemetryListeners.add(listener);
    return () => this.telemetryListeners.delete(listener);
  };

  subscribeUi = (listener: () => void): (() => void) => {
    this.uiListeners.add(listener);
    return () => this.uiListeners.delete(listener);
  };

  getTelemetry = (): Telemetry => this.telemetry;
  getUi = (): UiSnapshot => this.ui;

  attach(): () => void {
    if (this.attached) return () => undefined;
    this.attached = true;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      this.audio.unlock();
      const target = event.target;
      const onControl =
        target instanceof HTMLElement &&
        (target.tagName === 'BUTTON' || target.tagName === 'A' || target.tagName === 'INPUT');
      if (!onControl && BLOCKED_KEYS.has(event.code)) event.preventDefault();
      if (event.repeat) return;
      this.keys.add(event.code);
      if (event.code === 'Escape') {
        if (this.showResult) {
          this.showResult = false;
          this.bumpUi();
          return;
        }
        if (this.mode !== 'menu') this.setPaused(!this.paused);
      } else if (event.code === 'KeyR' && this.mode !== 'menu') {
        this.restart();
      } else if (event.code === 'KeyM') {
        this.setMuted(!this.muted);
      }
    };
    const onKeyUp = (event: KeyboardEvent) => {
      this.keys.delete(event.code);
    };
    const onBlur = () => {
      this.keys.clear();
    };
    const onPointer = () => this.audio.unlock();
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    window.addEventListener('pointerdown', onPointer);
    return () => {
      this.attached = false;
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
      window.removeEventListener('pointerdown', onPointer);
    };
  }

  setMode(mode: AppMode): void {
    this.mode = mode;
    this.paused = false;
    this.showResult = false;
    this.beatRecord = false;
    const course = mode === 'course';
    this.resetCraft(course);
    if (mode === 'menu') {
      this.camera = 'off';
      this.cameraRequested = false;
      this.landmarks = null;
      this.hand = emptyGesture();
    }
    this.bumpUi();
  }

  setPaused(paused: boolean): void {
    this.paused = paused;
    this.bumpUi();
  }

  setPreference(preference: InputPreference): void {
    this.preference = preference;
    this.bumpUi();
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    this.audio.muted = muted;
    writeMuted(muted);
    if (muted) this.audio.update(false, 0);
    this.bumpUi();
  }

  requestCamera(): void {
    this.cameraRequested = true;
    this.cameraNonce += 1;
    this.camera = 'starting';
    this.cameraDetail = null;
    this.bumpUi();
  }

  setCamera(phase: CameraPhase, detail: string | null = null): void {
    this.camera = phase;
    this.cameraDetail = detail;
    this.bumpUi();
  }

  restart(): void {
    this.showResult = false;
    this.beatRecord = false;
    this.paused = false;
    this.resetCraft(this.mode === 'course');
    this.bumpUi();
  }

  dismissResult(): void {
    this.showResult = false;
    this.bumpUi();
  }

  ingestHand(landmarks: Landmark[] | null, handedness: Handedness): void {
    this.landmarks = landmarks;
    if (!landmarks) {
      this.handMisses += 1;
      if (this.handMisses > 6) this.hand = emptyGesture();
      return;
    }
    this.handMisses = 0;
    const classified = classifyHand(landmarks, handedness, this.neutral, {
      calibrated: this.calibrated,
      previousCommand: this.hand.command,
    });
    if (
      !this.calibrated &&
      classified.extended >= 4 &&
      classified.pinchRatio > 0.72 &&
      Math.hypot(classified.rawRoll, classified.rawPitch) < 0.6
    ) {
      this.neutralSamples.push({
        roll: classified.rawRoll,
        pitch: classified.rawPitch,
        yaw: classified.rawYaw,
        pinch: classified.pinchRatio,
      });
      if (this.neutralSamples.length >= 16) {
        this.neutral = averageNeutral(this.neutralSamples);
        this.calibrated = true;
        this.bumpUi();
      }
    }
    const pilot = toPilotControls(classified, true);
    this.hand = this.hand.detected ? smoothReading(this.hand, pilot, 0.42) : pilot;
    this.handAt = performance.now();
  }

  step(dt: number): void {
    const frame = Number.isFinite(dt) ? Math.min(Math.max(dt, 0), 0.05) : 0;
    this.frames += 1;
    this.fpsWindow += frame;
    if (this.fpsWindow >= 0.4) {
      this.fps = this.frames / this.fpsWindow;
      this.frames = 0;
      this.fpsWindow = 0;
    }

    if (!this.ready) {
      this.ready = true;
      this.bumpUi();
    }

    if (this.mode === 'menu' || this.paused) {
      this.audio.update(false, 0);
      return;
    }

    this.pollGamepad();
    const airborne = !this.state.landed;
    const keys = controlFromKeys(axesFromKeys(this.keys), airborne);
    const handAge = this.handAt === 0 ? 99_999 : performance.now() - this.handAt;
    const merged = mergeInput({
      hand: this.hand,
      handAgeMs: handAge,
      keys,
      gamepad: this.gamepad,
      gamepadActive: this.gamepadActive,
      preference: this.preference,
      airborne,
    });

    const previous = this.state;
    this.prev = { x: previous.position.x, y: previous.position.y, z: previous.position.z };
    if (frame <= 0) return;
    this.state = stepPhysics(previous, merged.input, frame);

    if (this.mode === 'course') {
      const stepped = stepCourse(this.course, this.prev, this.state.position, frame);
      const previousBest = this.course.bestMs;
      this.course = stepped.course;
      if (stepped.justFinished) {
        this.beatRecord = previousBest == null || stepped.course.elapsedMs < previousBest;
        writeBestTime(stepped.course.elapsedMs);
        this.course = { ...this.course, bestMs: readBestTime() ?? this.course.bestMs };
        this.showResult = true;
        this.audio.blip(1040);
        this.bumpUi();
      } else if (stepped.justPassed) {
        this.audio.blip();
      }
    }

    const speed = Math.hypot(this.state.velocity.x, this.state.velocity.z);
    let warning = merged.warning;
    if (!warning && this.state.motorsArmed && this.state.battery < 0.18) {
      warning =
        this.state.battery < 0.08
          ? '배터리가 거의 없습니다. 지금 착륙하세요.'
          : '배터리가 얼마 남지 않았습니다.';
    }
    if (!warning && merged.source === 'hand' && !this.calibrated) {
      warning = '손바닥을 잠시 펴 두면 중립을 맞춥니다.';
    }

    const effort = this.state.motorsArmed
      ? 0.8 + Math.min(0.7, Math.abs(merged.input.throttle)) + Math.min(0.45, speed / 14)
      : 0;
    this.audio.update(this.state.motorsArmed && !this.paused, effort);

    this.telemetry = {
      altitude: Math.max(0, this.state.position.y - 0.22),
      speed,
      verticalSpeed: this.state.velocity.y,
      battery: this.state.battery,
      roll: this.state.rotation.roll,
      pitch: this.state.rotation.pitch,
      yaw: this.state.rotation.yaw,
      landed: this.state.landed,
      armed: this.state.motorsArmed,
      command: this.state.landed ? 'idle' : this.state.command,
      source: merged.source,
      warning,
      pose: this.hand.pose,
      stick: {
        throttle: merged.input.throttle,
        pitch: merged.input.pitch,
        roll: merged.input.roll,
        yaw: merged.input.yaw,
      },
      position: this.state.position,
      course: this.course,
      fps: this.fps,
      debug: this.debug,
      pinch: this.hand.pinchRatio,
      calibrated: this.calibrated,
    };
    for (const listener of this.telemetryListeners) listener();
  }

  private resetCraft(courseActive: boolean): void {
    this.state = createInitialState();
    this.prev = { ...this.state.position };
    this.course = createCourse(this.course.bestMs ?? readBestTime(), courseActive);
    this.hand = emptyGesture();
    this.keys.clear();
  }

  private pollGamepad(): void {
    if (typeof navigator === 'undefined' || !navigator.getGamepads) {
      this.gamepad = null;
      this.gamepadActive = false;
      return;
    }
    const pads = navigator.getGamepads();
    let found: ControlInput | null = null;
    for (let i = 0; i < pads.length; i += 1) {
      const pad = pads[i];
      if (!pad || !pad.connected) continue;
      found = controlFromGamepad(pad);
      if (gamepadIsActive(found)) this.gamepadHotUntil = performance.now() + 1600;
    }
    this.gamepad = found;
    this.gamepadActive = found != null && this.gamepadHotUntil > performance.now();
  }

  private buildUi(): UiSnapshot {
    return {
      mode: this.mode,
      paused: this.paused,
      result: this.showResult,
      beatRecord: this.beatRecord,
      camera: this.camera,
      cameraDetail: this.cameraDetail,
      calibrated: this.calibrated,
      muted: this.muted,
      preference: this.preference,
      cameraNonce: this.cameraNonce,
      cameraRequested: this.cameraRequested,
      ready: this.ready,
    };
  }

  private bumpUi(): void {
    this.ui = this.buildUi();
    for (const listener of this.uiListeners) listener();
  }
}
