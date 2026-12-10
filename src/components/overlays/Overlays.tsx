import { formatTime } from '../../domain/course';
import type { SimEngine } from '../../sim/engine';

export function PauseOverlay({
  engine,
  onResume,
  onRestart,
  onMenu,
}: {
  engine: SimEngine;
  onResume: () => void;
  onRestart: () => void;
  onMenu: () => void;
}) {
  return (
    <div className="modal-root">
      <div className="modal" role="dialog" aria-modal="true" aria-labelledby="pause-title">
        <p className="eyebrow">일시정지</p>
        <h2 id="pause-title">비행을 멈춰 두었습니다</h2>
        <p>소리는 {engine.muted ? '꺼져' : '켜져'} 있습니다. M으로 바꿀 수 있습니다.</p>
        <div className="modal-actions">
          <button type="button" className="btn btn-primary" autoFocus onClick={onResume}>
            이어하기
          </button>
          <button type="button" className="btn btn-secondary" onClick={onRestart}>
            다시 시작
          </button>
          <button type="button" className="btn btn-ghost" onClick={onMenu}>
            메뉴로
          </button>
        </div>
      </div>
    </div>
  );
}

export function ResultOverlay({
  engine,
  beatRecord,
  onRetry,
  onMenu,
}: {
  engine: SimEngine;
  beatRecord: boolean;
  onRetry: () => void;
  onMenu: () => void;
}) {
  const elapsed = formatTime(engine.course.elapsedMs);
  const best = engine.course.bestMs != null ? formatTime(engine.course.bestMs) : elapsed;
  return (
    <div className="modal-root">
      <div className="modal" role="dialog" aria-modal="true" aria-labelledby="result-title">
        <p className="eyebrow">{beatRecord ? '최고 기록' : '완주'}</p>
        <h2 id="result-title">코스를 마쳤습니다</h2>
        <p className="result-time">{elapsed}</p>
        <p>{beatRecord ? '이 브라우저의 최고 기록을 바꿨습니다.' : `최고 기록 ${best}`}</p>
        <div className="modal-actions">
          <button type="button" className="btn btn-primary" autoFocus onClick={onRetry}>
            다시 도전
          </button>
          <button type="button" className="btn btn-ghost" onClick={onMenu}>
            메뉴로
          </button>
        </div>
      </div>
    </div>
  );
}
