import { describe, expect, it } from 'vitest';
import { emptyGesture } from './gestures';
import { axesFromKeys, controlFromKeys, mergeInput } from './input';
import { IDLE_INPUT } from './physics';

describe('input', () => {
  it('maps mode 2 keys without mixing throttle and pitch', () => {
    const axes = axesFromKeys(new Set(['KeyW', 'KeyD', 'KeyQ', 'ArrowUp', 'KeyH']));
    expect(axes).toMatchObject({ pitch: 1, roll: 1, yaw: -1, throttle: 1, hover: true });
    const control = controlFromKeys(axes, true);
    expect(control.command).toBe('hover');
    expect(control.pitch).toBe(0);
  });

  it('lands from the G key and flies from arrow throttle', () => {
    expect(controlFromKeys(axesFromKeys(new Set(['KeyG'])), true).command).toBe('land');
    const up = controlFromKeys(axesFromKeys(new Set(['ArrowUp'])), false);
    expect(up.command).toBe('fly');
    expect(up.throttle).toBe(1);
    expect(up.pitch).toBe(0);
  });

  it('prefers the hand, then fails safe to hover when the hand disappears', () => {
    const hand = {
      ...emptyGesture(),
      detected: true,
      command: 'fly' as const,
      roll: 0.4,
      pose: 'tilt' as const,
    };
    const live = mergeInput({
      hand,
      handAgeMs: 40,
      keys: { ...IDLE_INPUT, command: 'fly', pitch: 1 },
      gamepad: null,
      gamepadActive: false,
      preference: 'auto',
      airborne: true,
    });
    expect(live.source).toBe('hand');
    expect(live.input.roll).toBe(0.4);

    const lost = mergeInput({
      hand: emptyGesture(),
      handAgeMs: 800,
      keys: IDLE_INPUT,
      gamepad: null,
      gamepadActive: false,
      preference: 'auto',
      airborne: true,
    });
    expect(lost.source).toBe('failsafe');
    expect(lost.input.command).toBe('hover');
    expect(lost.warning).toContain('호버');
  });

  it('lets an active gamepad take over in auto mode', () => {
    const merged = mergeInput({
      hand: { ...emptyGesture(), detected: true, command: 'hover' },
      handAgeMs: 20,
      keys: IDLE_INPUT,
      gamepad: { throttle: 0.2, pitch: 0, roll: -0.5, yaw: 0, command: 'fly' },
      gamepadActive: true,
      preference: 'auto',
      airborne: true,
    });
    expect(merged.source).toBe('gamepad');
    expect(merged.input.roll).toBe(-0.5);
  });
});
