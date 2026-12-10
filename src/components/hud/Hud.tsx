import { useEffect, useRef, useSyncExternalStore } from 'react';
import { COURSE, formatTime } from '../../domain/course';
import { COMMAND_LABEL, KEY_LEGEND, SOURCE_LABEL } from '../../content/labels';
import type { SimEngine } from '../../sim/engine';

function Attitude({ roll, pitch, yaw }: { roll: number; pitch: number; yaw: number }) {
  const rollDeg = (-roll * 180) / Math.PI;
  const pitchPx = Math.max(-46, Math.min(46, ((-pitch * 180) / Math.PI) * 1.25));
  const heading = ((yaw * 180) / Math.PI) % 360;
  const headingText = `${Math.round((heading + 360) % 360).toString().padStart(3, '0')}°`;
  const marks = [-30, -20, -10, 10, 20, 30];
  return (
    <svg className="attitude" viewBox="0 0 180 180" aria-hidden="true">
      <circle cx="90" cy="90" r="74" fill="rgba(6,8,12,0.45)" stroke="rgba(255,255,255,0.18)" />
      <defs>
        <clipPath id="attitude-clip">
          <circle cx="90" cy="90" r="68" />
        </clipPath>
      </defs>
      <g clipPath="url(#attitude-clip)">
        <g transform={`rotate(${rollDeg} 90 90)`}>
          <g transform={`translate(0 ${pitchPx})`}>
            <rect x="-40" y="-180" width="260" height="180" fill="#1a3c56" />
            <rect x="-40" y="0" width="260" height="180" fill="#3d2e24" />
            <path d="M10 0 H170" stroke="#f4f0e6" strokeWidth="1.4" />
            {marks.map((mark) => {
              const y = -mark * 1.25;
              const wide = Math.abs(mark) % 20 === 0;
              return (
                <path
                  key={mark}
                  d={wide ? `M58 ${y} H122` : `M70 ${y} H110`}
                  stroke="rgba(244,240,230,0.75)"
                  strokeWidth="1"
                />
              );
            })}
          </g>
        </g>
      </g>
      <path d="M90 22 L85.5 31 H94.5 Z" fill="#f3efe6" />
      <path d="M46 90 H74" stroke="#f7f4ee" strokeWidth="2.4" strokeLinecap="round" />
      <path d="M106 90 H134" stroke="#f7f4ee" strokeWidth="2.4" strokeLinecap="round" />
      <circle cx="90" cy="90" r="2.4" fill="#e6b56a" />
      <text x="90" y="168" textAnchor="middle" fill="#d7e0ea" fontSize="11">
        {headingText}
      </text>
    </svg>
  );
}

function Battery({ value }: { value: number }) {
  const pct = Math.max(0, Math.min(100, Math.round(value * 100)));
  return (
    <div className={`battery ${pct < 20 ? 'is-low' : ''}`} title="배터리">
      <svg viewBox="0 0 28 14" aria-hidden="true">
        <rect x="0.75" y="0.75" width="23" height="12.5" rx="2" fill="none" stroke="currentColor" strokeWidth="1.2" />
        <rect x="24.6" y="4.2" width="2.2" height="5.6" rx="0.6" fill="currentColor" />
        <rect x="2.2" y="2.3" width={Math.max(0.8, 19.6 * (pct / 100))} height="9.4" rx="1" fill="currentColor" />
      </svg>
      <span>{pct}%</span>
    </div>
  );
}

function CourseMap({
  x,
  z,
  nextIndex,
  finished,
}: {
  x: number;
  z: number;
  nextIndex: number;
  finished: boolean;
}) {
  const width = 148;
  const height = 112;
  const project = (px: number, pz: number) => ({
    x: ((px + 8) / 56) * width,
    y: ((14 - pz) / 64) * height,
  });
  const drone = project(x, z);
  return (
    <svg className="course-map" viewBox={`0 0 ${width} ${height}`} aria-hidden="true">
      {COURSE.map((ring, index) => {
        const point = project(ring.position.x, ring.position.z);
        const passed = finished || index < nextIndex;
        const next = !finished && index === nextIndex;
        return (
          <circle
            key={ring.id}
            cx={point.x}
            cy={point.y}
            r={next ? 4.2 : 3}
            fill={next ? '#9cf0d5' : passed ? '#8d7344' : 'rgba(255,255,255,0.35)'}
          />
        );
      })}
      <circle cx={drone.x} cy={drone.y} r="3.2" fill="#f4f7fb" stroke="#071014" strokeWidth="1" />
    </svg>
  );
}

export function Hud({ engine }: { engine: SimEngine }) {
  const telemetry = useSyncExternalStore(engine.subscribeTelemetry, engine.getTelemetry, engine.getTelemetry);
  const liveRef = useRef<HTMLDivElement>(null);
  const course = telemetry.course;
  const inCourse = engine.mode === 'course';

  useEffect(() => {
    const node = liveRef.current;
    if (!node) return;
    const id = window.setInterval(() => {
      const current = engine.getTelemetry();
      node.textContent = `고도 ${current.altitude.toFixed(0)}미터, 속도 ${current.speed.toFixed(0)}미터 매초, 배터리 ${Math.round(current.battery * 100)}퍼센트`;
    }, 3000);
    return () => window.clearInterval(id);
  }, [engine]);

  return (
    <div className="hud" data-testid="hud">
      <div ref={liveRef} className="sr-only" aria-live="polite" />
      <header className="hud-top">
        <div className="brand-lockup">
          <span>제스처 드론</span>
          <strong className={`mode mode-${telemetry.command}`}>{COMMAND_LABEL[telemetry.command]}</strong>
        </div>
        {inCourse ? (
          <div className="race" data-testid="course-timer">
            <span className="race-time">{course.started ? formatTime(course.elapsedMs) : '0:00.0'}</span>
            <span className="race-meta">
              {course.finished ? '완주' : `${Math.min(course.nextIndex + 1, COURSE.length)} / ${COURSE.length}`}
              {course.bestMs != null ? `  ·  최고 ${formatTime(course.bestMs)}` : ''}
            </span>
            {course.flashMs > 0 && course.passedId ? <em>링 {course.passedId} 통과</em> : null}
          </div>
        ) : (
          <div className="race race-quiet">
            <span className="race-meta">{SOURCE_LABEL[telemetry.source]}</span>
          </div>
        )}
        <Battery value={telemetry.battery} />
      </header>

      <div className="tape tape-left">
        <span>속도</span>
        <strong data-testid="speed">{telemetry.speed.toFixed(1)}</strong>
        <small>m/s</small>
        <em>상승 {telemetry.verticalSpeed.toFixed(1)}</em>
      </div>
      <div className="tape tape-right">
        <span>고도</span>
        <strong data-testid="altitude">{telemetry.altitude.toFixed(1)}</strong>
        <small>m</small>
        <em>{telemetry.armed ? '모터 구동' : '모터 정지'}</em>
      </div>

      <div className="hud-bottom">
        <p className="legend">{KEY_LEGEND}</p>
        <Attitude roll={telemetry.roll} pitch={telemetry.pitch} yaw={telemetry.yaw} />
        <div className="hud-side">
          {inCourse ? (
            <CourseMap
              x={telemetry.position.x}
              z={telemetry.position.z}
              nextIndex={course.nextIndex}
              finished={course.finished}
            />
          ) : (
            <p className="source-chip">{SOURCE_LABEL[telemetry.source]}</p>
          )}
        </div>
      </div>

      {telemetry.warning ? <p className="toast">{telemetry.warning}</p> : null}
      {telemetry.debug ? (
        <p className="debug-readout">
          {telemetry.fps.toFixed(0)} fps · {telemetry.position.x.toFixed(1)}, {telemetry.position.y.toFixed(1)},{' '}
          {telemetry.position.z.toFixed(1)} · 집기 {telemetry.pinch.toFixed(2)}
        </p>
      ) : null}
    </div>
  );
}
