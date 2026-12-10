import type { HandLandmarker as HandLandmarkerType } from '@mediapipe/tasks-vision';
import { useEffect, type RefObject } from 'react';
import type { Handedness } from '../domain/gestures';
import type { CameraPhase, SimEngine } from '../sim/engine';

let landmarkerPromise: Promise<HandLandmarkerType> | null = null;

function loadLandmarker(): Promise<HandLandmarkerType> {
  if (!landmarkerPromise) {
    landmarkerPromise = createLandmarker().catch((error: unknown) => {
      landmarkerPromise = null;
      throw error;
    });
  }
  return landmarkerPromise;
}

async function createLandmarker(): Promise<HandLandmarkerType> {
  const { FilesetResolver, HandLandmarker } = await import('@mediapipe/tasks-vision');
  const base = import.meta.env.BASE_URL;
  const vision = await FilesetResolver.forVisionTasks(`${base}mediapipe`);
  const modelAssetPath = `${base}models/hand_landmarker.task`;
  const shared = {
    runningMode: 'VIDEO' as const,
    numHands: 1,
    minHandDetectionConfidence: 0.62,
    minHandPresenceConfidence: 0.5,
    minTrackingConfidence: 0.5,
  };
  try {
    const canvas = document.createElement('canvas');
    canvas.width = 640;
    canvas.height = 480;
    return await HandLandmarker.createFromOptions(vision, {
      baseOptions: { modelAssetPath, delegate: 'GPU' },
      canvas,
      ...shared,
    });
  } catch {
    return HandLandmarker.createFromOptions(vision, {
      baseOptions: { modelAssetPath, delegate: 'CPU' },
      ...shared,
    });
  }
}

function cameraFailure(error: unknown): { phase: CameraPhase; detail: string } {
  if (error instanceof DOMException && (error.name === 'NotAllowedError' || error.name === 'SecurityError')) {
    return { phase: 'denied', detail: '카메라 권한이 없습니다. 키보드로 조종할 수 있습니다.' };
  }
  if (error instanceof DOMException && (error.name === 'NotFoundError' || error.name === 'OverconstrainedError')) {
    return { phase: 'missing', detail: '카메라를 찾지 못했습니다. 키보드로 이어서 날 수 있습니다.' };
  }
  return { phase: 'error', detail: '카메라를 열지 못했습니다. 키보드로 이어서 날 수 있습니다.' };
}

export function useHandTracker(
  engine: SimEngine,
  videoRef: RefObject<HTMLVideoElement | null>,
  enabled: boolean,
  nonce: number,
): void {
  useEffect(() => {
    if (!enabled) return;
    const video = videoRef.current;
    if (!video) return;

    let stopped = false;
    let raf = 0;
    let landmarker: HandLandmarkerType | null = null;
    let stream: MediaStream | null = null;
    let busy = false;
    let last = 0;

    const stopLoop = () => {
      if (raf) cancelAnimationFrame(raf);
      raf = 0;
    };

    const loop = () => {
      raf = requestAnimationFrame(loop);
      if (!landmarker || video.readyState < 2 || busy) return;
      const now = performance.now();
      if (now - last < 32) return;
      last = now;
      busy = true;
      try {
        const result = landmarker.detectForVideo(video, now);
        const landmarks = result.landmarks[0] ?? null;
        const name = result.handedness[0]?.[0]?.categoryName;
        const handedness: Handedness = name === 'Left' ? 'Left' : 'Right';
        engine.ingestHand(landmarks, handedness);
      } catch {
        engine.ingestHand(null, 'Right');
      } finally {
        busy = false;
      }
    };

    const start = async () => {
      engine.setCamera('starting');
      if (!navigator.mediaDevices?.getUserMedia) {
        engine.setCamera('missing', '이 브라우저에서는 카메라를 쓸 수 없습니다. 키보드로 조종하세요.');
        return;
      }
      try {
        landmarker = await loadLandmarker();
        if (stopped) return;
        stream = await navigator.mediaDevices.getUserMedia({
          audio: false,
          video: {
            facingMode: 'user',
            width: { ideal: 640 },
            height: { ideal: 480 },
            frameRate: { ideal: 30, max: 30 },
          },
        });
        if (stopped) {
          stream.getTracks().forEach((track) => track.stop());
          return;
        }
        video.srcObject = stream;
        await video.play();
        if (stopped) return;
        engine.setCamera('live');
        loop();
      } catch (error) {
        if (stopped) return;
        const failure = cameraFailure(error);
        engine.setCamera(failure.phase, failure.detail);
      }
    };

    void start();

    return () => {
      stopped = true;
      stopLoop();
      stream?.getTracks().forEach((track) => track.stop());
      video.srcObject = null;
      engine.ingestHand(null, 'Right');
      engine.setCamera('off');
    };
  }, [enabled, engine, nonce, videoRef]);
}
