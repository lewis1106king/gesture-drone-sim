import { formatTime } from '../../domain/course';
import type { InputPreference } from '../../domain/input';
import { KEY_LEGEND } from '../../content/labels';
import type { SimEngine } from '../../sim/engine';

const PREFERENCES: { id: InputPreference; label: string }[] = [
  { id: 'auto', label: '자동' },
  { id: 'hand', label: '손' },
  { id: 'keyboard', label: '키보드' },
];

export function MainMenu({
  engine,
  onFree,
  onCourse,
  onTutorial,
}: {
  engine: SimEngine;
  onFree: () => void;
  onCourse: () => void;
  onTutorial: () => void;
}) {
  const best = engine.course.bestMs;
  return (
    <div className="menu">
      <div className="menu-scrim" />
      <div className="menu-wrap">
        <header className="menu-bar">
          <span>제스처 드론</span>
          <span>영상은 이 기기를 떠나지 않습니다</span>
        </header>
        <div className="menu-grid">
          <div className="menu-copy">
            <p className="eyebrow">손동작 조종</p>
            <h1>
              손끝으로
              <br />
              날리는 드론
            </h1>
            <p className="lede">
              웹캠이 손의 모양만 읽습니다. 손바닥은 호버, 주먹은 착륙, 손목 기울기와 엄지·검지 간격이
              스틱입니다. 카메라가 없어도 키보드와 게임패드로 날 수 있습니다.
            </p>
            <div className="menu-actions">
              <button type="button" className="btn btn-primary" onClick={onFree}>
                자유 비행
              </button>
              <button type="button" className="btn btn-secondary" onClick={onCourse}>
                링 코스
              </button>
              <button type="button" className="btn btn-ghost" onClick={onTutorial}>
                조종 연습
              </button>
            </div>
            <div className="pref" role="group" aria-label="조종 우선순위">
              {PREFERENCES.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  className={engine.preference === item.id ? 'is-on' : ''}
                  onClick={() => engine.setPreference(item.id)}
                >
                  {item.label}
                </button>
              ))}
            </div>
            <p className="fine">{KEY_LEGEND}</p>
          </div>
          <aside className="spec-card">
            <p>이 시뮬레이터</p>
            <ul>
              <li>
                <strong>기기 안 추론</strong>
                <span>손 영상은 서버로 올라가지 않습니다.</span>
              </li>
              <li>
                <strong>자세 모드</strong>
                <span>스틱을 놓으면 기체가 수평을 잡고 고도를 유지합니다.</span>
              </li>
              <li>
                <strong>8개 링</strong>
                <span>순서대로 통과한 기록이 이 브라우저에 남습니다.</span>
              </li>
            </ul>
            <p className="best">{best != null ? `최고 기록 ${formatTime(best)}` : '아직 기록이 없습니다'}</p>
          </aside>
        </div>
      </div>
    </div>
  );
}
