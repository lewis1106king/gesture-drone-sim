import { useEffect, useRef, type RefObject } from 'react';
import { useSyncExternalStore } from 'react';
import type { Landmark } from '../../domain/gestures';
import { POSE_LABEL } from '../../content/labels';
import type { SimEngine } from '../../sim/engine';

const BONES: readonly [number, number][] = [
  [0, 1], [1, 2], [2, 3], [3, 4],
  [0, 5], [5, 6], [6, 7], [7, 8],
  [5, 9], [9, 10], [10, 11], [11, 12],
  [9, 13], [13, 14], [14, 15], [15, 16],
  [13, 17], [17, 18], [18, 19], [19, 20],
  [0, 17],
];

function drawHand(
  canvas: HTMLCanvasElement,
  video: HTMLVideoElement,
  landmarks: Landmark[] | null,
) {
  const bounds = canvas.getBoundingClientRect();
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const width = Math.max(1, Math.round(bounds.width * dpr));
  const height = Math.max(1, Math.round(bounds.height * dpr));
  if (canvas.width !== width || canvas.height !== height) {
    canvas.width = width;
    canvas.height = height;
  }
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.clearRect(0, 0, width, height);
  if (!landmarks || video.videoWidth === 0) return;
  const scale = Math.min(width / video.videoWidth, height / video.videoHeight);
  const drawnW = video.videoWidth * scale;
  const drawnH = video.videoHeight * scale;
  const offsetX = (width - drawnW) / 2;
  const offsetY = (height - drawnH) / 2;
  const xOf = (value: number) => offsetX + value * drawnW;
  const yOf = (value: number) => offsetY + value * drawnH;
  ctx.lineWidth = Math.max(1.5, 2 * dpr);
  ctx.strokeStyle = 'rgba(156, 240, 213, 0.9)';
  ctx.lineCap = 'round';
  for (const [start, end] of BONES) {
    const a = landmarks[start];
    const b = landmarks[end];
    if (!a || !b) continue;
    ctx.beginPath();
    ctx.moveTo(xOf(a.x), yOf(a.y));
    ctx.lineTo(xOf(b.x), yOf(b.y));
    ctx.stroke();
  }
  ctx.fillStyle = '#f4fbf8';
  for (const landmark of landmarks) {
    ctx.beginPath();
    ctx.arc(xOf(landmark.x), yOf(landmark.y), 2.4 * dpr, 0, Math.PI * 2);
    ctx.fill();
  }
}

export function HandPip({
  engine,
  videoRef,
  prominent,
}: {
  engine: SimEngine;
  videoRef: RefObject<HTMLVideoElement | null>;
  prominent: boolean;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const ui = useSyncExternalStore(engine.subscribeUi, engine.getUi, engine.getUi);
  const telemetry = useSyncExternalStore(engine.subscribeTelemetry, engine.getTelemetry, engine.getTelemetry);

  useEffect(() => {
    let frame = 0;
    const tick = () => {
      const canvas = canvasRef.current;
      const video = videoRef.current;
      if (canvas && video) drawHand(canvas, video, engine.landmarks);
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [engine, videoRef]);

  const status =
    ui.camera === 'live'
      ? POSE_LABEL[telemetry.pose]
      : ui.camera === 'starting'
        ? '준비 중'
        : ui.camera === 'off'
          ? '대기'
          : ui.camera === 'denied'
            ? '권한 없음'
            : ui.camera === 'missing'
              ? '카메라 없음'
              : '연결 실패';

  return (
    <section className={`pip ${prominent ? 'pip-prominent' : ''}`} aria-label="손 미리보기">
      <div className="pip-stage">
        <video ref={videoRef} className="pip-video" autoPlay playsInline muted />
        <canvas ref={canvasRef} className="pip-canvas" />
      </div>
      <div className="pip-meta">
        <span>손</span>
        <strong>{status}</strong>
      </div>
      {ui.camera === 'off' ? (
        <button type="button" className="pip-retry" onClick={() => engine.requestCamera()}>
          손 조종 켜기
        </button>
      ) : null}
      {ui.camera !== 'live' && ui.camera !== 'starting' && ui.camera !== 'off' ? (
        <button type="button" className="pip-retry" onClick={() => engine.requestCamera()}>
          다시 시도
        </button>
      ) : null}
    </section>
  );
}
