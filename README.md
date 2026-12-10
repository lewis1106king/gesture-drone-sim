# 제스처 드론 시뮬레이터

웹캠 앞의 손동작으로 3D 쿼드콥터를 날리는 브라우저 시뮬레이터입니다. 손 영상은 기기를 벗어나지 않고, 키보드와 게임패드로도 같은 기체를 조종할 수 있습니다.

**English.** A browser flight sim for a gesture-controlled quadcopter. MediaPipe Hands runs locally in the page, a small attitude controller keeps the aircraft stable, and a ring course stores your best time on this device. Live demo: <https://lewis1106king.github.io/gesture-drone-sim/>

[![라이브 데모](https://img.shields.io/badge/live-gesture--drone--sim-111111)](https://lewis1106king.github.io/gesture-drone-sim/)

![제스처 드론 비행 화면. 전방에 링이 있고 속도, 고도, 자세 지시기, 배터리, 코스 지도가 보인다.](docs/hero.png)

![메뉴에서 이륙해 첫 링을 향해 날아가는 데모](docs/demo.gif)

시작 화면은 패드를 비추며 천천히 돕니다.

![시작 화면. 손끝으로 날리는 드론이라는 제목과 착륙 패드 위의 기체.](docs/menu.png)

## 제스처

한 손으로, 모드 2 송신기를 쥐는 느낌에 가깝게 맞춰 두었습니다. 화면 속 손은 거울처럼 좌우가 바뀌고, 조종 부호는 그 거울에 맞춰 다시 뒤집습니다. 그래서 내 오른쪽이 기체의 오른쪽입니다.

처음 손바닥을 잠시 펴 두면 그 자세를 중립으로 기억합니다. 중립을 잡기 전에는 스로틀을 크게 열지 않습니다.

| 손 | 읽는 것 | 기체 |
| --- | --- | --- |
| 손바닥을 펴고 카메라를 향함 | 네 손가락이 펴지고, 기울기와 집기가 중립 근처 | 호버. 바닥에 있으면 이륙하고, 떠 있으면 그 높이와 수평을 유지 |
| 손을 좌우로 기울임 | 검지와 소지 마디를 잇는 선의 기울기 | 롤. 오른쪽을 내리면 기체가 오른쪽으로 미끄러짐 |
| 손가락 끝을 카메라 쪽으로 숙임 | 손목과 중지 끝의 깊이 | 피치. 숙이면 기수가 내려가며 전진 |
| 검지를 좌우로 가리킴 | 검지가 수직에서 벗어난 각 | 요. 기수가 그쪽으로 돌아봄 |
| 엄지와 검지 사이 | 간격을 손바닥 크기로 나눈 값. 편히 편 간격이 중립 | 스로틀. 붙이면 내려가고, 더 벌리면 올라감 |
| 주먹 | 네 손가락이 접히고 엄지가 손바닥 쪽으로 감김 | 착륙. 수평을 유지한 채 내려앉고 모터가 멈춤 |

손이 비행 중에 사라지면 마지막 스틱을 유지하지 않고 호버로 돌아갑니다. 링크가 끊긴 기체가 마지막 입력을 물고 날아가지 않게 하기 위해서입니다.

카메라는 자유 비행과 링 코스를 시작할 때 묻습니다. 권한을 거절해도 키보드로 이어서 날 수 있습니다. 연습 모드에서는 각 동작을 인식하면 다음 단계로 넘어갑니다.

### 키보드와 게임패드

데스크 배열은 모드 2입니다. 오른손이 기수를, 왼손이 고도와 기수 회전을 맡습니다.

| 입력 | 키보드 | 게임패드 |
| --- | --- | --- |
| 피치 | W / S | 오른쪽 스틱 위 / 아래 |
| 롤 | A / D | 오른쪽 스틱 좌 / 우 |
| 요 | Q / E | 왼쪽 스틱 좌 / 우 |
| 스로틀 | ↑ / ↓ | 왼쪽 스틱 위 / 아래 |
| 호버 | H 또는 Space | B / Circle |
| 착륙 | G | A / Cross |
| 다시 시작 | R | |
| 일시정지 | Esc | |
| 소리 | M | |

스틱을 놓으면 자세 모드처럼 스스로 수평을 잡고 고도를 유지합니다. 게임패드를 움직이면 그 입력이 손보다 우선하고, 놓으면 다시 손이나 키보드로 돌아옵니다.

## 아키텍처

```mermaid
flowchart LR
  cam[웹캠] --> mp[MediaPipe Hands]
  keys[키보드 / 게임패드] --> mix[입력 혼합]
  mp --> cls[제스처 분류기]
  cls --> mix
  mix --> pid[비행 물리와 자세 안정화]
  pid --> scene[R3F 씬]
  pid --> hud[계기]
  pid --> course[링 통과와 기록]
  course --> store[(localStorage)]
```

손 랜드마크는 순수 함수로 스틱 값이 되고, 그 값은 키보드와 같은 `ControlInput`으로 비행 단계에 들어갑니다. 화면은 그 결과를 그릴 뿐입니다. 분류기와 물리는 DOM 없이 단위 테스트를 탑니다.

## 비행 물리

기체는 질량 1.15kg의 점질량입니다. 한 스텝은 반암시적 오일러이고, 프레임이 길어져도 20ms를 넘기지 않습니다.

- 중력은 아래로 9.81m/s², 저항은 속도에 비례합니다.
- 스틱의 롤과 피치는 목표 기울기이고, 요는 목표 각속도입니다. PD 루프가 그 자세를 따라갑니다. 역할은 비행 컨트롤러의 자세 PID와 같습니다.
- 기울기가 0이고 추력이 무게와 같으면 제자리 비행입니다. 스로틀 중립은 고도 유지, 스로틀을 밀면 수직 속도를 따라갑니다.
- 양수 피치는 기수를 내려 -Z, 즉 앞으로 밀고, 양수 롤은 오른쪽 날개를 내려 +X로 밀며, 양수 요는 그 기수를 오른쪽으로 돌립니다.
- 주먹이나 착륙 명령은 목표 하강률로 내려앉히고, 땅에 닿아 느려지면 모터를 끊습니다.
- 손바닥 호버는 바닥에서 약 1.7m까지 띄운 뒤 그 높이를 잡습니다.
- 배터리는 모터가 도는 동안 줄어들고, 바닥나면 착륙으로 넘어갑니다. 코스 밖 110m에서는 부드럽게 되밀립니다.

## 제스처 분류기

미디어파이프 손 랜드마크 21개를 그대로 씁니다. 손가락이 펴졌는지는 끝이 둘째 마디보다 손목에서 먼지로 보고, 주먹은 네 손가락이 접힌 뒤 엄지가 손바닥 쪽으로 감긴 경우만 인정합니다. 그래서 집기와 주먹이 섞이지 않습니다.

집기 비율은 엄지 끝과 검지 끝의 거리를 손목–중지 마디 길이로 나눈 값입니다. 중립을 뺀 뒤 데드존을 두고 -1에서 1로 바꿉니다. 롤은 마디선의 `atan2`, 피치는 손가락 깊이의 `atan2`, 요는 검지가 위를 향할 때 0이 되는 각입니다.

호버로 들어간 뒤에는 약간의 흔들림으로 바로 풀리지 않도록 빠져나오는 문턱을 더 크게 두었습니다. 축 값은 한 프레임에 42%만 따라가 스틱이 튀지 않습니다.

## 기술 선택

- Vite, React 19, TypeScript strict. 배포 경로가 `/gesture-drone-sim/`이라 `base`를 그 값으로 고정했습니다.
- Tailwind CSS v4. 글자는 Pretendard, 움직임은 180ms 안팎이고 `prefers-reduced-motion`이면 트랜지션과 카메라 유영을 줄입니다.
- React Three Fiber와 drei. 기체와 지형은 절차적으로 만들어 외부 모델을 받지 않습니다. 픽셀 비율은 1.5에서 멈추고, 그림자 맵은 1024입니다.
- `@mediapipe/tasks-vision`. WASM은 빌드 때 패키지에서 `public/mediapipe`로 복사하고, 모델 `hand_landmarker.task`는 저장소에 두어 페이지와 같은 출처에서 받습니다. GPU 델리게이트가 실패하면 CPU로 넘어가고, 추론은 약 30fps로 제한합니다. 영상은 업로드하지 않습니다.
- 링 기록과 음소거 상태는 `localStorage`에만 있습니다. 모터 소리는 Web Audio로 만들고, 기본은 작게 열려 있습니다.
- Vitest로 물리, 분류기, 링 통과, 입력 혼합을 검사하고, Playwright가 메뉴에서 자유 비행과 링 코스까지 들어가는지 확인합니다.

## 실행

Node.js 20 이상이 필요합니다.

```bash
npm install
npm run dev
```

개발 주소는 <http://127.0.0.1:5173/gesture-drone-sim/> 입니다.

```bash
npm run typecheck
npm test
npm run test:e2e
npm run build
npm run capture
```

`capture`는 헤드리스 브라우저로 `docs/hero.png`, `docs/menu.png`, `docs/demo.gif`를 다시 만듭니다. 녹화 환경에는 웹캠이 없어 `?shot=1`로 카메라 권한 창을 건너뛰고 키보드로 날립니다.

## 배포

`main`에 푸시되면 GitHub Actions가 검사를 통과한 뒤 `dist`를 GitHub Pages로 올립니다. 저장소 설정에서 Pages의 Source가 **GitHub Actions**가 아니면 배포 작업은 실패합니다. 한 번만 그 값으로 바꾸면 이후 푸시마다 <https://lewis1106king.github.io/gesture-drone-sim/> 가 갱신됩니다.

## 크레딧

제작 [lewis1106king](https://github.com/lewis1106king).

- 손 추적: [MediaPipe Hands](https://developers.google.com/mediapipe/solutions/vision/hand_landmarker) (Apache-2.0). 동봉한 `hand_landmarker.task`도 같은 라이선스입니다.
- 3D: Three.js, React Three Fiber, drei
- 글꼴: [Pretendard](https://github.com/orioncactus/pretendard) (SIL Open Font License)
- 계기 배치는 DJI Fly의 속도·고도 테이프와 항공 자세 지시기를 참고했고, 송신기 습관은 모드 2를 따릅니다. 어느 회사의 제품도 아닙니다.
