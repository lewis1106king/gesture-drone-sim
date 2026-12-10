import type { PoseLabel } from '../domain/gestures';
import type { InputSource } from '../domain/input';
import type { FlightCommand } from '../domain/physics';

export const COMMAND_LABEL: Record<FlightCommand, string> = {
  idle: '대기',
  hover: '호버',
  fly: '비행',
  land: '착륙',
};

export const SOURCE_LABEL: Record<InputSource, string> = {
  hand: '손',
  keyboard: '키보드',
  gamepad: '게임패드',
  failsafe: '자동 호버',
};

export const POSE_LABEL: Record<PoseLabel, string> = {
  none: '손 없음',
  'open-palm': '손바닥',
  fist: '주먹',
  point: '가리키기',
  pinch: '집기',
  tilt: '기울임',
};

export const KEY_LEGEND = 'W S 피치  ·  A D 롤  ·  Q E 요  ·  ↑ ↓ 스로틀  ·  H 호버  ·  G 착륙';
