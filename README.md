# 🎡 스택 파크 (stack-park)

**힐링 게임인 줄 알았는데…** 낮엔 산책, 한밤엔 좀비 인형이 나오는 놀이공원이에요.

![놀이공원](promo/github-1280x640.png)
![플레이 장면](promo/play.gif)

[바로 플레이](https://kimjiwon43.github.io/stack-park-desktop/) · [휴대폰](https://kimjiwon43.github.io/stack-park-mobile/) · [itch.io](https://kimjiwon43.itch.io/stack-park) · [홍보 영상과 이미지](https://github.com/kimjiwon43/stack-park/releases/tag/promo-20261224)

복셀 픽셀 아트로 만든 **놀이공원 탐험 게임**. 하루가 흐르는 공원을 걸어 다니며 놀이기구를 타고, 먹고, 동물에게 먹이를 주고, 저녁마다 열리는 퍼레이드와 불꽃을 구경합니다. 친구와 같은 공원에 접속해 채팅하고 같이 탈 수도 있습니다.

- 엔진 없이 **Canvas 2D**에 직접 구현한 스프라이트 스태킹(voxel → z층 분해) 렌더러
- Vite + TypeScript(strict) · 테스트 593개 · 외부 런타임 의존성 0

## 🎮 바로 플레이 (설치 없이)

| 주소 | 설명 |
| --- | --- |
| **https://stackpark-8epvyw.freebuff.site** | 공개 정적 배포본. 링크만 열면 바로 플레이(혼자 하기) |
| **https://kimjiwon43.github.io/stack-park/** | GitHub Pages 배포본(같은 빌드, 혼자 하기) |
| 사설 터널 주소 | 친구와 **같이** 하려면 이 PC에서 `npm run online` + 터널을 열고 나온 주소를 공유 (아래 참고) |

> 정적 호스팅(GitHub Pages·Freebuff Sites)에는 WebSocket 릴레이 서버가 없어서 **멀티플레이는 꺼진 상태**로 실행됩니다. 같이 하려면 아래 “친구와 같이 하기”를 참고하세요.

## 🕹 조작

| 키 | 동작 |
| --- | --- |
| `W A S D` / 방향키 | 이동 |
| `Q` / `E` | 카메라 회전 |
| `Space` | 타기 · 줄서기 · 내리기 · 대화(상호작용) |
| `C` | 앞의 놀이기구 같이 타자고 요청 |
| `Y` / `N` | 같이타기 요청 수락 / 거절 |
| `Enter` | 채팅(머리 위 말풍선) |
| `T` | 다음 시간대(낮 → 노을 → 저녁) |
| `F` | 공원 전체 보기(퍼레이드 관람 시점) 토글 |
| `Z` | 좀비 모드 — 저녁(밤)에 누르면 "한밤의 소동" 바로 시작, 낮·노을에 누르면 켜기/끄기, 판 도중에 누르면 중단 |

### 🧟 한밤의 소동(좀비 모드)

저녁에 `Z`(또는 퍼레이드 피날레 뒤 자동)로 열리는 약 2분 30초짜리 귀엽고 으스스한 생존전. 새벽까지 버티면 별 1~3개 결과 카드.

- 흐름: 경고 3초 → 1·2·3파 + 보스(120초~) → 새벽 → 결과 카드(`Space` 로 낮 복귀)
- 플레이어: 하트 5 · 피격 시 넉백 + 1초 무적 · 기절 3초 후 정문에서 부활 · 별사탕은 직접 발사해야만 나감(클릭/`X`/`K`, 가만히 있으면 안 나감) · `Shift` 대시
- 좀비 4종 + 보스: 졸린 좀비, 고양이 좀비(도약), 곰 좀비(느리고 튼튼), 보스 거대 곰 인형(발구르기). 맞으면 정화되어 방문객으로 돌아옵니다
- 가로등: 안에 있으면 좀비가 느려지고 불타며, 밤이 깊을수록 하나둘 꺼집니다. 꺼진 가로등 앞에서 `Space` 로 재점화
- 필살 탑승: 충전된 놀이기구(기본 35초)에서 `Space` 로 정화 파동. 쓰면 다시 충전
- 겁먹은 방문객 6명은 보호소로 도망 — 좀비가 되기 전에 구출하세요
- `T`(시간 건너뛰기)는 좀비 모드 중 막혀 있습니다. 모드를 끄면 평화로운 저녁 그대로입니다

## ✨ 지금 있는 것

- **스탬프북**: 타기·먹기·만나기·한밤의 소동으로 도장 31개를 모으면 꾸미기 선물 5가지(`B` 키 또는 오른쪽 위 버튼)
- **한국어·영어**: 브라우저 언어를 따르고 설정에서 바꿀 수 있음(`?lang=en`, `?lang=ko`)
- **공원 6개 랜드**: 허브 광장, 캔디 타운, 네온 갤럭시, 별빛 숲, 노을 항구, 푸드트럭 거리
- **놀이기구**: 롤러코스터, 꼬마 코스터, 관람차, 회전목마, 찻잔, 바이킹, 드롭타워, 범퍼카, 로켓/비행기 스피너, 백조보트, 기차, 워터슬라이드 …
- **정원·대기 줄**: 기구마다 좌석 수가 있고, 가득 차면 `Space`로 줄을 서서 차례를 기다립니다
- **먹거리**: 식당 4곳(케이크 카페·네온 다이너·조개 그릴·버섯 찻집), 푸드트럭 5대(버거·츄러스·버블티·핫도그·크레페·타코야키), 피크닉 테이블
- **솜사탕·풍선**: 양손에 하나씩 동시에 들 수 있습니다
- **동물 목장**: 울타리 안 동물에게 먹이 주기 체험
- **퍼레이드**: 저녁마다 15분 간격으로 공원을 순회(정문 → 캔디 타운 → 허브 광장 → 성 앞 광장). 길 중간 허브 광장에서 멈춰 **서커스·공주님 인사** 공연, 불꽃 피날레
- **온라인**: 같은 방에 접속한 사람의 이름표·이동이 보이고, 채팅과 같이타기 요청이 됩니다

## 🚀 로컬에서 실행

```bash
git clone https://github.com/kimjiwon43/stack-park.git
cd stack-park
npm install
npm run dev        # http://localhost:5180
```

빌드 결과를 그대로 확인하려면:

```bash
npm run build
npm run preview
```

## 🌐 친구와 같이 하기 (멀티플레이)

같이 하려면 게임과 WebSocket 릴레이를 **같은 오리진**에서 서빙해야 합니다. Bun이 필요합니다.

```bash
# 1) 빌드 + 릴레이 서버(5190) 실행
npm run online        # http://localhost:5190 , /ws , /api/status

# 2) 다른 터미널에서 공개 터널 열기(예: localhost.run, SSH만 있으면 됨)
ssh -R 80:127.0.0.1:5190 nokey@localhost.run
#   → 출력된 https://xxxx.app.lhr.life 주소를 친구에게 공유
```

- `?name=이름`으로 이름표를 정할 수 있고, `?room=방이름`으로 방을 나눌 수 있습니다
- 무료 터널은 세션이 끊기면 주소가 바뀌고, 이 PC가 켜져 있어야 접속됩니다
- 고정 주소로 운영하려면 릴레이 서버(`server/online.mjs`)를 VPS·Render·Fly 같은 곳에 올리면 됩니다

## 🧪 검증

```bash
npm run verify     # typecheck → eslint → vitest → build
```

개별 실행: `npm run typecheck`, `npm run lint`, `npm test`, `npm run build`

## 🗂 구조

```
src/
  config/      balance.ts(모든 수치·레이아웃·대사 없는 설정), palette.ts(색), lands.ts
  models/      복셀 모델 정의(defs/*)와 레지스트리(index.ts) — 게임은 MODELS[id]로만 읽는다
  systems/     순수 로직: clock, dayCycle, lighting, ride, parade, visitors, particles,
               fireworks, camera, collision, interact, path, queue, eventBus …
  world/       layout.ts(배치 조립), game.ts(상태 + updateGame), anim.ts
  render/      bake.ts(층 굽기), floor.ts, scene.ts(상태→그릴 목록), renderer.ts
  ui/          input.ts(키보드→Intent), hud.ts(DOM), chat.ts, Button.ts
  net/         online.ts(릴레이 클라이언트)
server/
  online.mjs   Bun WebSocket 릴레이 + dist 정적 서빙
deploy/        정적 배포용 Worker(Sites)
tests/unit/    게임 로직·레이아웃·퍼레이드 계약 테스트
```

자세한 기술 설명은 [TECH.md](TECH.md), 기획/랜드 문서는 [PITCH.md](PITCH.md) · [LANDS.md](LANDS.md) 참고.

## 📦 배포

- **Freebuff Sites**: `deploy.json` + `deploy/worker.js`로 `dist`를 서빙
- **GitHub Pages**: https://kimjiwon43.github.io/stack-park/ — `.github/workflows/deploy.yml`이 `master` 푸시마다 빌드해 자동 배포
  (저장소 Settings → Pages → Source = “GitHub Actions”)
- **온라인(같이 놀기)**: 릴레이 서버가 필요하다. `Dockerfile` + `render.yaml`을 넣어 두었으니 Render에서
  저장소를 연결하면 `https://<이름>.onrender.com` 하나로 게임과 채팅·같이타기까지 동작한다.
  이미 열려 있는 정적 페이지에서 외부 릴레이에 붙고 싶으면 `?relay=wss://<릴레이주소>`를 붙이면 된다.

## 📱 모바일

- 폰에서 열면 터치 기기로 판단해 왼쪽 아래 조이스틱(▲▼◀▶)과 오른쪽 아래 엄지 자리 버튼이 뜬다: 큰 「타기/받기」(Space 대신 — 타기·솜사탕 받기·음식·내리기·점프), 한밤의 소동 중에는 「쏘기」(누르는 동안 발사)·「대시」, 「점프」. 소동 시작은 위쪽 "🧟 한밤의 소동" 버튼.
- 데스크톱에서 모바일 화면을 확인하려면 `?touch=1`, 끄려면 `?touch=0`.
- 배너·힌트는 safe-area를 피해 배치되고, 모든 버튼은 44px 이상이라 손가락으로 눌린다.
  자세한 동작은 `src/ui/touch.ts`(입력), `src/ui/Button.ts`(탭 처리), `src/style.css`(`body.touch` 블록).

## 📜 코드 규칙(요약)

- 숫자 리터럴·색은 `src/config/`에만 (0·1 제외), 타이머는 `clock`, 클릭은 `ui/Button`
- `systems/`는 순수 로직(DOM·window 금지), 렌더는 `MODELS`만 읽는다
- 자세한 가드 목록은 `eslint.config.js` 주석 참고

### 모바일 더보기(⋯) · 말풍선
- 시간대는 화면 왼쪽 위 `☀ 오전 · 🌇 노을 · 🌙 저녁(좀비 없음)` 버튼(키보드 1·2·3)으로 고른다. `같이 탈래요?` 는 점프 위의 항상 보이는 버튼. `⋯` 메뉴: ✅ 수락 / ❌ 거절, 🗺 전체 보기, 💬 대화.
- 트럭 말풍선을 누르면 메뉴를 번갈아 받는다(버거·타코, 버블티·아이스크림, 크레페·도넛, 츄러스·팝콘). 앉으면 먹고 손에서 사라진다. 화면 확대(더블탭·핀치)는 막혀 있다. `?soft=0` 이면 또렷한 도트.
- 놀이기구·음식 말풍선(👆 사 먹기 등)을 직접 눌러도 「타기/받기」와 같다.
- 푸드트럭 음식은 트럭마다 다른 모양(버거·버블티·크레페·츄러스·핫도그·타코야키)이 손에 들리고, 피크닉 테이블에서 앉아서 먹으면 사라진다.
