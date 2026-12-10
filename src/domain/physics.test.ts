import { describe, expect, it } from 'vitest';
import {
  createAirborneState,
  createInitialState,
  simulate,
  stepPhysics,
  type ControlInput,
} from './physics';

const hover: ControlInput = { throttle: 0, pitch: 0, roll: 0, yaw: 0, command: 'hover' };
const fly = (partial: Partial<ControlInput>): ControlInput => ({
  throttle: 0,
  pitch: 0,
  roll: 0,
  yaw: 0,
  command: 'fly',
  ...partial,
});

describe('stepPhysics', () => {
  it('leaves the state unchanged when dt is not positive', () => {
    const state = createAirborneState(4);
    const next = stepPhysics(state, hover, 0);
    expect(next.position.y).toBe(4);
    expect(stepPhysics(state, hover, -1).position.y).toBe(4);
    expect(state.position.y).toBe(4);
  });

  it('takes off into a hover when the palm command is hover', () => {
    const next = simulate(createInitialState(), hover, 3);
    expect(next.landed).toBe(false);
    expect(next.motorsArmed).toBe(true);
    expect(next.position.y).toBeGreaterThan(1.2);
    expect(next.position.y).toBeLessThan(2.5);
  });

  it('holds altitude with the stick centered', () => {
    const next = simulate(createAirborneState(5), hover, 4);
    expect(Math.abs(next.position.y - 5)).toBeLessThan(0.35);
    expect(Math.abs(next.velocity.y)).toBeLessThan(0.4);
  });

  it('climbs on positive throttle and descends on negative throttle', () => {
    const up = simulate(createAirborneState(5), fly({ throttle: 1 }), 1.2);
    const down = simulate(createAirborneState(8), fly({ throttle: -1 }), 1.2);
    expect(up.position.y).toBeGreaterThan(6.5);
    expect(down.position.y).toBeLessThan(6.5);
  });

  it('falls when collective thrust is cut', () => {
    const next = simulate(createAirborneState(12), fly({ throttle: -1 }), 1);
    expect(next.position.y).toBeLessThan(10);
    expect(Number.isFinite(next.position.y)).toBe(true);
  });

  it('rolls right and pitches forward along the body axes', () => {
    const rolled = simulate(createAirborneState(6), fly({ roll: 1 }), 1.6);
    const pitched = simulate(createAirborneState(6), fly({ pitch: 1 }), 1.6);
    expect(rolled.position.x).toBeGreaterThan(0.7);
    expect(pitched.position.z).toBeLessThan(-0.7);
  });

  it('turns a forward stick to the right when yaw is positive', () => {
    const turned = createAirborneState(6);
    turned.rotation.yaw = Math.PI / 2;
    const next = simulate(turned, fly({ pitch: 1 }), 1.4);
    expect(next.position.x).toBeGreaterThan(0.5);
  });

  it('lands and disarms from a hover', () => {
    const next = simulate(createAirborneState(8), { ...hover, command: 'land' }, 8);
    expect(next.landed).toBe(true);
    expect(next.motorsArmed).toBe(false);
    expect(next.position.y).toBeLessThan(0.3);
  });

  it('drains the battery while the motors are armed', () => {
    const next = simulate(createAirborneState(4), hover, 8);
    expect(next.battery).toBeLessThan(0.98);
    expect(next.battery).toBeGreaterThan(0.7);
  });

  it('stays finite after a large time step', () => {
    const next = stepPhysics(createAirborneState(5), fly({ pitch: 1, roll: -1, throttle: 0.5 }), 2);
    expect(Number.isFinite(next.position.x)).toBe(true);
    expect(Number.isFinite(next.position.y)).toBe(true);
    expect(Number.isFinite(next.position.z)).toBe(true);
    expect(Math.abs(next.rotation.roll)).toBeLessThan(1.2);
  });
});
