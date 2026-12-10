import { useEffect, useState, useSyncExternalStore, type ReactNode } from 'react';
import type { Telemetry } from '../../sim/engine';
import type { SimEngine } from '../../sim/engine';

interface Step {
  id: string;
  title: string;
  body: string;
  hint: string;
  glyph: 'palm' | 'roll' | 'pitch' | 'yaw' | 'pinch' | 'fist' | 'done';
  test: (telemetry: Telemetry) => boolean;
}

const STEPS: Step[] = [
  {
    id: 'hover',
    glyph: 'palm',
    title: '손바닥을 펴면 호버입니다',
    body: '카메라를 향해 손바닥을 보여 주세요. 손가락이 펴지고 손목이 거의 수평이면 기체가 떠서 그 높이를 지킵니다. 키보드는 H입니다.',
    hint: '손바닥  ·  H',
    test: (telemetry) => telemetry.command === 'hover' && !telemetry.landed && telemetry.altitude > 0.8,
  },
  {
    id: 'roll',
    glyph: 'roll',
    title: '좌우로 기울이면 옆으로 갑니다',
    body: '손을 오른쪽으로 기울이면 오른쪽 날개가 내려가고, 기체가 오른쪽으로 미끄러집니다. 키보드는 A와 D입니다.',
    hint: '롤  ·  A / D',
    test: (telemetry) => Math.abs(telemetry.stick.roll) > 0.45,
  },
  {
    id: 'pitch',
    glyph: 'pitch',
    title: '앞뒤로 기울이면 전진합니다',
    body: '손가락 끝을 카메라 쪽으로 조금 숙이면 기수가 내려가며 앞으로 나갑니다. 키보드는 W와 S입니다.',
    hint: '피치  ·  W / S',
    test: (telemetry) => Math.abs(telemetry.stick.pitch) > 0.45,
  },
  {
    id: 'yaw',
    glyph: 'yaw',
    title: '검지로 기수를 돌립니다',
    body: '검지를 좌우로 가리키면 기체가 그쪽으로 돌아봅니다. 키보드는 Q와 E입니다.',
    hint: '요  ·  Q / E',
    test: (telemetry) => Math.abs(telemetry.stick.yaw) > 0.45,
  },
  {
    id: 'pinch',
    glyph: 'pinch',
    title: '엄지와 검지 간격이 스로틀입니다',
    body: '두 손가락을 붙이면 내려가고, 간격을 벌리면 올라갑니다. 다시 손바닥을 펴면 그 높이에서 호버합니다. 키보드는 위아래 화살표입니다.',
    hint: '집기  ·  ↑ / ↓',
    test: (telemetry) => Math.abs(telemetry.stick.throttle) > 0.45,
  },
  {
    id: 'land',
    glyph: 'fist',
    title: '주먹을 쥐면 착륙합니다',
    body: '손가락을 모두 오므리면 기체가 수평을 유지한 채 내려앉고 모터가 멈춥니다. 키보드는 G입니다.',
    hint: '주먹  ·  G',
    test: (telemetry) => telemetry.command === 'land',
  },
  {
    id: 'done',
    glyph: 'done',
    title: '이제 코스를 날아 보세요',
    body: '링을 번호 순서대로 통과하면 기록이 시작됩니다. 최고 기록은 이 브라우저에만 저장됩니다.',
    hint: '준비 끝',
    test: () => false,
  },
];

function Glyph({ name }: { name: Step['glyph'] }) {
  const common = {
    viewBox: '0 0 72 72',
    className: 'glyph',
    'aria-hidden': true as const,
  };
  const stroke = {
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 1.6,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
  };
  const shapes: Record<Step['glyph'], ReactNode> = {
    palm: <path {...stroke} d="M24 46 V30 M30 46 V22 M36 46 V20 M42 46 V24 M48 44 V32 M22 46 h28" />,
    roll: <path {...stroke} d="M16 40c8-14 32-14 40 0 M22 28l-6 8 8 2 M50 28l6 8-8 2" />,
    pitch: <path {...stroke} d="M36 16 v28 M28 26 l8-10 8 10 M24 52 h24" />,
    yaw: <path {...stroke} d="M18 40 h22 l8-16 M40 40 l10 8" />,
    pinch: <path {...stroke} d="M26 46c6-16 8-16 10 0 M46 44c-8-6-12-2-14 6" />,
    fist: <path {...stroke} d="M24 30 h24 v16 a8 8 0 0 1-8 8 H32 a8 8 0 0 1-8-8 Z M24 36 h24" />,
    done: <path {...stroke} d="M20 38 l10 10 22-22" />,
  };
  return <svg {...common}>{shapes[name]}</svg>;
}

export function Tutorial({
  engine,
  onFree,
  onCourse,
  onClose,
}: {
  engine: SimEngine;
  onFree: () => void;
  onCourse: () => void;
  onClose: () => void;
}) {
  const telemetry = useSyncExternalStore(engine.subscribeTelemetry, engine.getTelemetry, engine.getTelemetry);
  const [index, setIndex] = useState(0);
  const step = STEPS[index];
  const last = index >= STEPS.length - 1;
  const recognized = step ? step.test(telemetry) : false;

  useEffect(() => {
    if (!step || !recognized || step.id === 'done') return;
    const timer = window.setTimeout(() => {
      setIndex((current) => Math.min(STEPS.length - 1, current + 1));
    }, 720);
    return () => window.clearTimeout(timer);
  }, [recognized, step]);

  if (!step) return null;

  return (
    <section className="tutorial" aria-label="조종 연습">
      <div className="tutorial-card">
        <div className="tutorial-top">
          <Glyph name={step.glyph} />
          <p>
            {index + 1} / {STEPS.length}
          </p>
        </div>
        <h2>{step.title}</h2>
        <p>{step.body}</p>
        <p className={`recognize ${recognized ? 'is-on' : ''}`}>{recognized ? '인식했습니다' : step.hint}</p>
        <div className="dots" aria-hidden="true">
          {STEPS.map((item, dot) => (
            <i key={item.id} className={dot === index ? 'is-on' : dot < index ? 'is-done' : ''} />
          ))}
        </div>
        <div className="tutorial-actions">
          <button type="button" className="btn btn-ghost" onClick={onClose}>
            메뉴
          </button>
          <button
            type="button"
            className="btn btn-ghost"
            disabled={index === 0}
            onClick={() => setIndex((current) => Math.max(0, current - 1))}
          >
            이전
          </button>
          {last ? (
            <>
              <button type="button" className="btn btn-secondary" onClick={onFree}>
                자유 비행
              </button>
              <button type="button" className="btn btn-primary" onClick={onCourse}>
                링 코스
              </button>
            </>
          ) : (
            <button type="button" className="btn btn-primary" onClick={() => setIndex((current) => current + 1)}>
              다음
            </button>
          )}
        </div>
      </div>
    </section>
  );
}
