import { Component, useEffect, useRef, useSyncExternalStore, type ReactNode } from 'react';
import { FlightWorld } from './components/scene/FlightWorld';
import { HandPip } from './components/hand/HandPip';
import { Hud } from './components/hud/Hud';
import { MainMenu } from './components/menu/MainMenu';
import { PauseOverlay, ResultOverlay } from './components/overlays/Overlays';
import { Tutorial } from './components/tutorial/Tutorial';
import { useHandTracker } from './hooks/useHandTracker';
import { SimEngine } from './sim/engine';

class Boundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError(): { failed: boolean } {
    return { failed: true };
  }

  render() {
    if (this.state.failed) {
      return (
        <div className="fatal">
          <p>화면을 그리지 못했습니다.</p>
          <button type="button" onClick={() => window.location.reload()}>
            새로고침
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}

function Simulator() {
  const engineRef = useRef<SimEngine | null>(null);
  if (!engineRef.current) engineRef.current = new SimEngine();
  const engine = engineRef.current;
  const videoRef = useRef<HTMLVideoElement>(null);
  const ui = useSyncExternalStore(engine.subscribeUi, engine.getUi, engine.getUi);
  const flying = ui.mode !== 'menu';
  const trackHands =
    flying && (!engine.shot || ui.mode === 'tutorial' || ui.preference === 'hand' || ui.cameraRequested);
  useHandTracker(engine, videoRef, trackHands, ui.cameraNonce);

  useEffect(() => engine.attach(), [engine]);

  const launch = (mode: 'free' | 'course' | 'tutorial') => {
    engine.audio.unlock();
    engine.setMode(mode);
  };

  return (
    <div className="app" data-ready={ui.ready ? 'yes' : 'no'}>
      <FlightWorld engine={engine} />
      <div className="vignette" />
      {ui.mode === 'menu' ? (
        <MainMenu
          engine={engine}
          onFree={() => launch('free')}
          onCourse={() => launch('course')}
          onTutorial={() => launch('tutorial')}
        />
      ) : (
        <>
          <Hud engine={engine} />
          <HandPip engine={engine} videoRef={videoRef} prominent={ui.mode === 'tutorial'} />
          {ui.mode === 'tutorial' ? (
            <Tutorial
              engine={engine}
              onFree={() => launch('free')}
              onCourse={() => launch('course')}
              onClose={() => engine.setMode('menu')}
            />
          ) : null}
          {ui.paused ? (
            <PauseOverlay
              engine={engine}
              onResume={() => engine.setPaused(false)}
              onRestart={() => engine.restart()}
              onMenu={() => engine.setMode('menu')}
            />
          ) : null}
          {ui.result ? (
            <ResultOverlay
              engine={engine}
              beatRecord={ui.beatRecord}
              onRetry={() => engine.restart()}
              onMenu={() => engine.setMode('menu')}
            />
          ) : null}
        </>
      )}
    </div>
  );
}

export function App() {
  return (
    <Boundary>
      <Simulator />
    </Boundary>
  );
}
