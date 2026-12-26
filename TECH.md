# TECH — stack-park

Vite + TypeScript(strict) + **Canvas 2D 직접**(엔진 없음). 명령: `npm run dev`(개발), `npm run verify`(타입·린트·vitest·빌드).

## 구조
- `src/models/` 복셀 모델·동작 애니(아트 디렉터 소유). 게임은 `MODELS[id]`, `ANIMS[id]?.[state]` 로만 읽는다.
- `src/systems/` 순수 로직(DOM 금지): clock, dayCycle(낮→노을→저녁), lighting, ride(상태 머신), parade, visitors, particles, fireworks, camera, collision, interact, path, eventBus.
- `src/world/` `layout.ts`(config 의 LAYOUT 표 + 규칙 생성: 울타리·가로등·길가 꽃밭·군집), `game.ts`(상태 + `updateGame`), `anim.ts`(ANIMS 대체).
- `src/render/` `bake.ts`(층 조각 굽기, 지연 생성), `floor.ts`, `scene.ts`(상태→그릴 물체), `renderer.ts`.
- `src/ui/` input(키보드 → Intent), hud(DOM). `src/boot.ts` 루프·일시정지·창 크기·이벤트 버스 연결.

## sprite-stacking 렌더
1. 모델 로드 시 프레임·z 층마다 (w+2)×(d+2) 조각을 굽는다. 외곽선 = 채워진 칸에 인접한 빈 칸, 아래층일수록 어둡게(맨 위 노출면 원색). Glow 색은 별도 층에도 그려 둔다.
2. 물체마다 `yaw - cameraYaw` 로 회전해 z=0 부터 층당 1px 위로 `drawImage`. 기울기(걷기)는 층마다 이동 방향으로 밀기. 화면 y 로 깊이 정렬, 화면 밖 컬링.
3. 순서: 바닥(회전) → 그림자 → 물체 → multiply 그레이딩 → 하늘 색안개(screen) → Glow 층 + 가산 번짐 → 입자 → 별 → 불꽃(가산).
4. 저해상도 캔버스(목표 480×270 근처, 창에 맞춘 정수 배율, CSS pixelated).
5. 플레이어는 큰 물체에 가려져도 반투명으로 한 번 더 그린다(탑다운 스태킹은 물체 "뒤"가 가려진다).

## 결정
- 하루: 낮 90초 → 노을 20초 → 저녁(지속). T = 다음 시간대, 저녁에서 T = 낮. 관람차 탑승 중에는 조명만 저녁으로 덮어쓴다(사이클은 계속 흐름).
- 퍼레이드: 저녁이 되고 2.5초 뒤 시작, 한 바퀴(약 770 + 행렬 길이) 후 끝나면 24초 뒤 재시작(저녁인 동안). 끝나면 피날레 불꽃.
- 이벤트(`GameEvent`)는 `updateGame` 이 쌓고 boot 가 `bus.emit` — 오디오·추가 연출은 `bus.on(type|'*')` 으로 붙인다.
- 개발 중 `window.__stackPark = { game, renderer, clock, bus }` (DEV 전용).

## 언어·스탬프북·설정
- 화면 글은 `src/i18n/ko.ts`·`en.ts` 에만 둔다. `tests/unit/i18n.test.ts` 가 영어 표와 `src` 문자열의 한글을 막는다.
- 스탬프: 표 `config/stamps.ts`, 규칙 `systems/stamps.ts`(게임 이벤트 → 도장), 화면 `ui/stampBook.ts`. 저장 키 `stack-park.stamps`(v1). 퍼레이드만 거리 검사로 찍는다.
- 다음 할 일은 `systems/goal.ts`(고르기)와 `ui/goal.ts`(띠·화살표), 날마다 바뀌는 할 일은 `systems/daily.ts`, 소동 최고 기록은 `systems/zombieRecord.ts`. 수치는 `config/goal.ts`.
- 설정(소리·언어·튜토리얼)은 `ui/settings.ts`. 창이 열리면 게임이 멈춘다(온라인 제외).
- 주소: `?lang=ko|en`.
- 익명 플레이 지표: `metrics.js`(studio/metrics 의 복사본, 고치지 않음), 연결은 `metricsLink.ts`. 놀이기구 한 번과 한밤의 소동 한 번이 각각 한 판이다. `boot.ts` 의 `key` 가 비면 보내지 않는다. `npm run metrics` 는 스튜디오 폴더 안에서만 돈다.
