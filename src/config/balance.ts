// 수치 단일 정보원 (G-06). 게임플레이 프로그래머 소유.
// 규칙: src/ 의 다른 파일에는 0·1 외의 숫자 리터럴을 쓰지 않는다. 여기서 이름을 붙여 읽는다.
import type { ModelId } from '../models';
import { ZOMBIE } from './zombie';

export type { DropKind, EnemyDef, ThreatLevel, UltEffect, UltParams, UltTune, WaveDef, ZombieKind } from './zombie';

/** 수학 상수(숫자 리터럴 대신 이름으로) */
export const MATH = {
  half: 0.5,
  two: 2,
  three: 3,
  four: 4,
  tau: Math.PI * 2,
  pi: Math.PI,
  halfPi: Math.PI / 2,
} as const;

export type Pt = readonly [number, number];

// ── 놀이기구 종류 ─────────────────────────────────────────
/** 동작 종류. 놀이기구는 모두 walking → riding 상태 머신을 공유하고 동작만 다르다 */
export type RideMotion = 'spin' | 'wheel' | 'pendulum' | 'drop' | 'track' | 'drive';

export type RideKind =
  | 'carousel'
  | 'teacups'
  | 'chairSwing'
  | 'starFlyer'
  | 'rocketSpinner'
  | 'airplaneSpinner'
  | 'ferris'
  | 'swingShip'
  | 'dropTower'
  | 'coaster'
  | 'kiddieCoaster'
  | 'parkTrain'
  | 'boatRide'
  | 'bumperCars'
  | 'waterSlide';

export type StandKind = 'balloon' | 'cottonCandy' | 'iceCream';
/** 음식 상호작용: 식당 카운터 / 푸드트럭 창구 / 피크닉 테이블 */
export type FoodSpotKind = 'cafe' | 'truck' | 'picnic';
/** 동물 울타리에서 동물과 놀기 */
export type ZooKind = 'animal' | 'feed';
export type InteractKind = RideKind | StandKind | FoodSpotKind | ZooKind;

export const RIDE_MOTION: Readonly<Record<RideKind, RideMotion>> = {
  carousel: 'spin',
  teacups: 'spin',
  chairSwing: 'spin',
  starFlyer: 'spin',
  rocketSpinner: 'spin',
  airplaneSpinner: 'spin',
  ferris: 'wheel',
  swingShip: 'pendulum',
  dropTower: 'drop',
  coaster: 'track',
  kiddieCoaster: 'track',
  parkTrain: 'track',
  boatRide: 'track',
  bumperCars: 'drive',
  waterSlide: 'track',
};

export type TrackId = 'coaster' | 'kiddieCoaster' | 'train' | 'boat' | 'waterslide';

/** 놀이기구별 정원·대기 줄 설정 */
export interface RideQueueCfg {
  /** 한 번에 탈 수 있는 인원 */
  readonly seats: number;
  /** 줄 설 수 있는 칸 수 */
  readonly queue: number;
  /** 줄이 뻗는 방향(라디안, 0=동쪽, halfPi=남쪽) */
  readonly dir: number;
  /** 첫 칸까지의 거리(기본값은 BALANCE.queue.startPad) */
  readonly pad?: number;
}

export const RIDE_SEATS: Readonly<Record<RideKind, RideQueueCfg>> = {
  carousel: { seats: 12, queue: 4, dir: MATH.halfPi, pad: 20 },
  ferris: { seats: 8, queue: 4, dir: MATH.halfPi, pad: 36 },
  teacups: { seats: 8, queue: 4, dir: MATH.halfPi, pad: 18 },
  chairSwing: { seats: 12, queue: 4, dir: 0, pad: 18 },
  kiddieCoaster: { seats: 6, queue: 4, dir: MATH.halfPi, pad: 18 },
  starFlyer: { seats: 12, queue: 4, dir: -MATH.halfPi, pad: 24 },
  rocketSpinner: { seats: 8, queue: 4, dir: -MATH.halfPi, pad: 18 },
  airplaneSpinner: { seats: 8, queue: 4, dir: MATH.halfPi, pad: 18 },
  bumperCars: { seats: 8, queue: 4, dir: 0, pad: 44 },
  coaster: { seats: 20, queue: 4, dir: MATH.halfPi, pad: 20 },
  swingShip: { seats: 16, queue: 4, dir: MATH.halfPi, pad: 20 },
  boatRide: { seats: 8, queue: 4, dir: Math.PI * 0.75, pad: 26 },
  waterSlide: { seats: 4, queue: 4, dir: MATH.halfPi, pad: 18 },
  dropTower: { seats: 10, queue: 4, dir: MATH.halfPi, pad: 20 },
  parkTrain: { seats: 12, queue: 4, dir: MATH.halfPi, pad: 18 },
};

/**
 * 같이 타는 동행의 좌석 배치(좌석 번호 0 = 나). 놀이기구 종류에 맞춰 고른다.
 * - ring: 중심을 도는 좌석 링(안쪽 링이 차면 바깥 링). 나를 가운데로 양옆에 번갈아 앉는다
 * - cabins: 관람차. 칸마다 한 명씩, 바퀴 둘레에 각도로 떨어져 앉는다
 * - rows: 진자 배·궤도 차량. 열(cols) x 줄(rowGap) 로 앉는다(궤도는 차량 한 대에 나눠 앉는다)
 * - convoy: 범퍼카. 내 차 둘레에 각자 차를 타고 모여 달린다
 */
export type SeatLayout =
  | { readonly kind: 'ring'; readonly spacing: number; readonly layerGap: number }
  | { readonly kind: 'cabins'; readonly exitGap: number }
  | { readonly kind: 'rows'; readonly cols: number; readonly colGap: number; readonly rowGap: number }
  | { readonly kind: 'convoy'; readonly radius: number; readonly spacing: number; readonly layerGap: number };

export const RIDE_SEAT_LAYOUT: Readonly<Record<RideKind, SeatLayout>> = {
  carousel: { kind: 'ring', spacing: 8, layerGap: 8 },
  teacups: { kind: 'ring', spacing: 10, layerGap: 9 },
  chairSwing: { kind: 'ring', spacing: 9, layerGap: 9 },
  starFlyer: { kind: 'ring', spacing: 9, layerGap: 9 },
  rocketSpinner: { kind: 'ring', spacing: 10, layerGap: 9 },
  airplaneSpinner: { kind: 'ring', spacing: 10, layerGap: 9 },
  dropTower: { kind: 'ring', spacing: 7, layerGap: 7 },
  ferris: { kind: 'cabins', exitGap: 9 },
  swingShip: { kind: 'rows', cols: 4, colGap: 6, rowGap: 7 },
  coaster: { kind: 'rows', cols: 3, colGap: 6.5, rowGap: 6 },
  kiddieCoaster: { kind: 'rows', cols: 2, colGap: 7, rowGap: 5 },
  parkTrain: { kind: 'rows', cols: 3, colGap: 6.5, rowGap: 6 },
  boatRide: { kind: 'rows', cols: 2, colGap: 7, rowGap: 7 },
  waterSlide: { kind: 'rows', cols: 2, colGap: 7, rowGap: 6 },
  bumperCars: { kind: 'convoy', radius: 14, spacing: 12, layerGap: 12 },
};

/** 놀이기구 한국어 이름(안내·채팅 공용) */
export const RIDE_LABEL: Readonly<Record<RideKind, string>> = {
  carousel: '회전목마',
  teacups: '찻잔',
  chairSwing: '의자 그네',
  starFlyer: '스타 플라이어',
  rocketSpinner: '로켓 스피너',
  airplaneSpinner: '회전 비행기',
  ferris: '관람차',
  swingShip: '바이킹 배',
  dropTower: '드롭 타워',
  coaster: '롤러코스터',
  kiddieCoaster: '꼬마 코스터',
  parkTrain: '꼬마 기차',
  boatRide: '백조 보트',
  bumperCars: '범퍼카',
  waterSlide: '워터 슬라이드',
};

interface RideBase {
  readonly boardSec: number;
  readonly rideSec: number;
  readonly alightSec: number;
  readonly zoom: number;
  readonly cameraSpin: number;
  readonly exitPad: number;
}

/** 중심을 돌며 좌석이 원을 그린다(찻잔은 좌석 자전, 로켓·비행기는 상승 펄스) */
export interface SpinRide extends RideBase {
  readonly motion: 'spin';
  readonly seatRadius: number;
  readonly seatLift: number;
  readonly bobAmp: number;
  readonly bobRate: number;
  readonly idleSpin: number;
  readonly rideSpin: number;
  readonly spinEase: number;
  readonly selfSpin: number;
  readonly liftPulse: number;
}

/** 큰 바퀴. 모델 프레임 애니메이션 + 좌석은 원 궤도 */
export interface WheelRide extends RideBase {
  readonly motion: 'wheel';
  readonly hubFrac: number;
  readonly radiusFrac: number;
  readonly cabinDrop: number;
  readonly startAngle: number;
  readonly revolutions: number;
}

/** 바이킹: 진자 각도만큼 배가 호를 그린다. 모델 포즈 프레임으로 기울기를 표현 */
export interface PendulumRide extends RideBase {
  readonly motion: 'pendulum';
  readonly pivotLift: number;
  readonly hangLen: number;
  readonly maxAngle: number;
  readonly periodSec: number;
  readonly seatLift: number;
  readonly boatHalf: number;
  /** 모델 포즈 프레임 수(프레임 0 = -maxAngle, 마지막 = +maxAngle) */
  readonly poseFrames: number;
}

/** 드롭 타워: 천천히 올라가 멈췄다가 뚝 떨어지고 통통 튄다 */
export interface DropRide extends RideBase {
  readonly motion: 'drop';
  readonly topLift: number;
  readonly riseSec: number;
  readonly holdSec: number;
  readonly fallSec: number;
  readonly bounceAmp: number;
  readonly seatRadius: number;
  readonly seatLift: number;
}

/** 레일·물길을 따라 차량이 움직인다 */
export interface TrackRide extends RideBase {
  readonly motion: 'track';
  readonly track: TrackId;
  readonly speed: number;
  /** 아무도 안 탈 때 차량이 도는 속도 배율 */
  readonly idleSpeed: number;
  readonly cars: number;
  readonly carGap: number;
  readonly seatLift: number;
  /** 차량이 레일 위로 뜨는 높이 */
  readonly carLift: number;
  /** 차량 크기 배율(없으면 1) */
  readonly carScale?: number;
}

/** 범퍼카: 경기장 안에서 플레이어가 직접 몬다 */
export interface DriveRide extends RideBase {
  readonly motion: 'drive';
  readonly arenaR: number;
  readonly driveSpeed: number;
  readonly npcCars: number;
  readonly npcSpeed: number;
  readonly npcRadius: number;
  readonly bumpDist: number;
  readonly bumpCdSec: number;
  /** NPC 차량 속도(플레이어 속도 대비) */
  readonly npcSpeedMul: number;
  /** NPC 방향 전환 속도(rad/s) */
  readonly npcTurnRate: number;
  /** 배회할 때 속도 배율 */
  readonly npcWanderMul: number;
  /** 새 목표를 고를 때 플레이어를 쫓을 확률 */
  readonly chaseChance: number;
  readonly chaseMinSec: number;
  readonly chaseMaxSec: number;
  readonly thinkMinSec: number;
  readonly thinkMaxSec: number;
  /** 맞았을 때 내가 튕기는 힘 */
  readonly knockback: number;
  /** 내가 들이받았을 때 상대가 튕기는 힘 */
  readonly npcKnockback: number;
  /** 넉백 감쇠 */
  readonly knockDrag: number;
  readonly npcR: number;
  /** 부딪힌 차가 튀어오르는 높이 */
  readonly npcHop: number;
  readonly hopDecay: number;
}

export type RideDef = SpinRide | WheelRide | PendulumRide | DropRide | TrackRide | DriveRide;

const RIDE_CFG: Record<RideKind, RideDef> = {
  carousel: {
    motion: 'spin', boardSec: 0.38, rideSec: 17, alightSec: 0.34, zoom: 1, cameraSpin: 0.36, exitPad: 8,
    seatRadius: 13, seatLift: 6, bobAmp: 2.6, bobRate: 4.4, idleSpin: 0.32, rideSpin: 1.05, spinEase: 1.6, selfSpin: 0, liftPulse: 0,
  },
  teacups: {
    motion: 'spin', boardSec: 0.38, rideSec: 15, alightSec: 0.34, zoom: 1, cameraSpin: 0.22, exitPad: 8,
    seatRadius: 11, seatLift: 4, bobAmp: 0.9, bobRate: 3, idleSpin: 0.22, rideSpin: 0.85, spinEase: 1.6, selfSpin: 5.6, liftPulse: 0,
  },
  chairSwing: {
    motion: 'spin', boardSec: 0.45, rideSec: 20, alightSec: 0.4, zoom: 1, cameraSpin: 0.3, exitPad: 10,
    seatRadius: 18, seatLift: 11, bobAmp: 3, bobRate: 1.6, idleSpin: 0.18, rideSpin: 1.35, spinEase: 1.2, selfSpin: 0, liftPulse: 0,
  },
  starFlyer: {
    motion: 'spin', boardSec: 0.45, rideSec: 22, alightSec: 0.4, zoom: 1, cameraSpin: 0.34, exitPad: 10,
    seatRadius: 18, seatLift: 13, bobAmp: 2.4, bobRate: 1.2, idleSpin: 0.2, rideSpin: 1.6, spinEase: 1, selfSpin: 0, liftPulse: 0,
  },
  rocketSpinner: {
    motion: 'spin', boardSec: 0.42, rideSec: 16, alightSec: 0.38, zoom: 1, cameraSpin: 0.26, exitPad: 10,
    seatRadius: 17, seatLift: 5, bobAmp: 0, bobRate: 1.1, idleSpin: 0.25, rideSpin: 1.1, spinEase: 1.3, selfSpin: 0, liftPulse: 7,
  },
  airplaneSpinner: {
    motion: 'spin', boardSec: 0.42, rideSec: 15, alightSec: 0.38, zoom: 1, cameraSpin: 0.28, exitPad: 10,
    seatRadius: 17, seatLift: 6, bobAmp: 0, bobRate: 1.4, idleSpin: 0.22, rideSpin: 0.95, spinEase: 1.3, selfSpin: 0, liftPulse: 8,
  },
  ferris: {
    motion: 'wheel', boardSec: 0.45, rideSec: 28, alightSec: 0.45, zoom: 0.62, cameraSpin: 0, exitPad: 10,
    hubFrac: 0.53, radiusFrac: 0.45, cabinDrop: 5, startAngle: -MATH.halfPi, revolutions: 1,
  },
  swingShip: {
    motion: 'pendulum', boardSec: 0.5, rideSec: 18, alightSec: 0.4, zoom: 0.9, cameraSpin: 0, exitPad: 12,
    pivotLift: 30, hangLen: 22, maxAngle: 0.7, periodSec: 3.6, seatLift: 2, boatHalf: 9, poseFrames: 8,
  },
  dropTower: {
    motion: 'drop', boardSec: 0.45, rideSec: 15, alightSec: 0.42, zoom: 0.78, cameraSpin: 0, exitPad: 12,
    topLift: 46, riseSec: 7, holdSec: 2, fallSec: 1.2, bounceAmp: 4, seatRadius: 9.5, seatLift: 2,
  },
  coaster: {
    motion: 'track', boardSec: 0.4, rideSec: 20, alightSec: 0.4, zoom: 0.92, cameraSpin: 0, exitPad: 12,
    track: 'coaster', speed: 60, idleSpeed: 0.35, cars: 3, carGap: 18, seatLift: 3, carLift: 2, carScale: 1.25,
  },
  kiddieCoaster: {
    motion: 'track', boardSec: 0.4, rideSec: 15, alightSec: 0.4, zoom: 1, cameraSpin: 0, exitPad: 10,
    track: 'kiddieCoaster', speed: 45, idleSpeed: 0.35, cars: 2, carGap: 16, seatLift: 2, carLift: 2,
  },
  parkTrain: {
    motion: 'track', boardSec: 0.45, rideSec: 38, alightSec: 0.45, zoom: 1, cameraSpin: 0, exitPad: 14,
    track: 'train', speed: 70, idleSpeed: 0.5, cars: 2, carGap: 22, seatLift: 4, carLift: 0,
  },
  boatRide: {
    motion: 'track', boardSec: 0.45, rideSec: 20, alightSec: 0.42, zoom: 1, cameraSpin: 0, exitPad: 12,
    track: 'boat', speed: 35, idleSpeed: 0.4, cars: 2, carGap: 26, seatLift: 3, carLift: 0,
  },
  bumperCars: {
    motion: 'drive', boardSec: 0.4, rideSec: 30, alightSec: 0.4, zoom: 1, cameraSpin: 0, exitPad: 10,
    arenaR: 26, driveSpeed: 58, npcCars: 3, npcSpeed: 0.55, npcRadius: 15, bumpDist: 13, bumpCdSec: 0.45,
    npcSpeedMul: 0.85, npcTurnRate: 2.6, npcWanderMul: 0.55, chaseChance: 0.6,
    chaseMinSec: 2.2, chaseMaxSec: 4.5, thinkMinSec: 1.8, thinkMaxSec: 3.6,
    knockback: 130, npcKnockback: 170, knockDrag: 3.4, npcR: 5, npcHop: 3, hopDecay: 9,
  },
  waterSlide: {
    motion: 'track', boardSec: 0.45, rideSec: 15, alightSec: 0.42, zoom: 0.9, cameraSpin: 0, exitPad: 12,
    track: 'waterslide', speed: 50, idleSpeed: 0.3, cars: 2, carGap: 22, seatLift: 2, carLift: 0,
  },
};

// ── 퍼레이드 ─────────────────────────────────────────────
export type ParadeTheme = 'candy' | 'ocean' | 'electric';

export interface ParadeLineupEntry {
  readonly model: ModelId;
  readonly gap: number;
  readonly kind: 'float' | 'mascot';
}

export interface ParadeThemeDef {
  readonly label: string;
  readonly lineup: readonly ParadeLineupEntry[];
  /** 저녁이 시작되고 퍼레이드가 출발하기까지(초) */
  readonly delaySec: number;
  /** 한 바퀴 끝나고 다시 시작하기까지(초). 반복하지 않으면 null */
  readonly repeatSec: number | null;
}

/** 가장자리 기울기까지 0 으로 닫히는 방사형 알파 감쇠(smoothstep). [반지름 비율 0~1, 알파 0~1] 정지점 — 번짐·그림자의 테두리를 없앤다 */
const softFalloff = (steps: number, power: number): readonly (readonly [number, number])[] =>
  Array.from({ length: steps + 1 }, (_, i) => {
    const t = i / steps;
    const s = t * t * (3 - 2 * t);
    return [t, Math.pow(1 - s, power)] as const;
  });

export const BALANCE = {
  clock: { maxDeltaMs: 50 }, // G-04: 탭 복귀 시 delta 폭증 방지
  /** 한밤의 소동(ZOMBIE.md) — 표는 config/zombie.ts */
  zombie: ZOMBIE,
  time: { msToSec: 0.001 },
  collision: { passes: 3 },
  rng: { seed: 20261204, mul: 1664525, add: 1013904223, mod: 4294967296 },

  // ── 화면 ─────────────────────────────────────────────
  view: { softUpscale: true, targetW: 440, targetH: 248, centerY: 0.54, minScale: 1 },
  hud: { petBannerMs: 1800 },

  // ── 모바일 터치 조작 ─────────────────────────────
  /** 시작 화면: 저녁 퍼레이드를 비추는 배율 */
  /** 광고(원스토어 전용): 한밤의 소동 N번마다, 최소 간격 */
  ads: { everyNights: 2, minGapMs: 240_000 },
  title: {
    zoom: 1.05,
  },

  /** 튜토리얼(ui/tutorial.ts, 단계 표는 config/tutorial.ts) */
  tutorial: {
    /** 저장 키·버전(G-16) */
    storageKey: 'stack-park.tutorial',
    storageVersion: 1,
    /** 1단계 완료: 이만큼(월드 거리) 걸으면 */
    moveDistance: 60,
    /** 한 프레임에 이보다 멀리 움직이면 순간이동으로 보고 거리에 넣지 않는다 */
    moveJumpMax: 30,
    /** 마지막 「튜토리얼 끝!」 축하를 보여 주는 시간(초) */
    celebrateSec: 2.4,
  },

  touch: {
    /** 조이스틱 데드존(0..1) */
    deadZone: 0.22,
    /** 노브가 움직일 수 있는 비율(반지름 대비) */
    knobFrac: 0.62,
    /** 버튼 연타 잠금(ms) */
    tapLockMs: 140,
    /** 버튼을 누를 때 진동(ms) */
    hapticMs: 12,
  },

  // ── 온라인(같은 방에 모인 다른 플레이어) ──────────────
  net: {
    /** 내 위치를 보내는 간섭(초) */
    sendEverySec: 0.08,
    /** 다른 사람 위치를 따라가는 보간 속도 */
    lerpRate: 12,
    maxRemotes: 16,
    reconnectSec: 3,
    /** 릴레이 서버가 없는 정적 배포에서 재접속을 포기하는 횟수 */
    retryMax: 3,
    nameMax: 10,
    /** 머리 위 이름표 높이 */
    tagLiftPad: 18,
    /** 화면에 보여 줄 수 있는 최대 이름표 */
    tagMax: 16,
    /** 같이타기 요청 유효 시간(초) */
    inviteSec: 12,
    /** 같이 타기로 순간이동할 때 놀이기구에서 떨어지는 거리 */
    boardPad: 10,
    /** 채팅 말풍선이 머리 위에 머무는 시간(초) */
    saySec: 6,
    /** 이름표 위 말풍선 간격 */
    sayLift: 20,
    /** 채팅 기록 줄 수 */
    chatMax: 6,
    /** 채팅 한 줄 글자 수 */
    chatTextMax: 80,
  },

  // ── 대기 줄(정원이 찼을 때 줄 서는 공간) ───────────────
  queue: {
    /** 놀이기구 가장자리에서 첫 칸까지 */
    startPad: 14,
    /** 칸 사이 거리 */
    gap: 13,
    /** 칸 표시 반지름 */
    slotR: 5,
    /** 칸에 도착했다고 보는 거리 */
    arriveDist: 5,
    /** 줄 자리로 이동하는 보간 속도(1/초) */
    walkLerp: 9,
    /** 줄 자리 둘레에 꽃·나무를 심지 않는 여유 */
    zonePad: 7,
  },

  /** r 이 0 인 소품의 충돌 반지름(스프라이트 크기 × 비율) */
  props: { solidFactor: 0.42, minSolidR: 2, maxSolidR: 9 },
  render: {
    layerStep: 1,
    outlinePad: 1,
    darkenMax: 0.34,
    // 그림자: 딱딱한 2겹 타원 대신 부드러운 방사형 한 장. 가장자리가 옅게 번지므로 반지름을 조금 키웠다
    shadowRadius: 0.78,
    shadowRy: 0.62,
    shadow: { radius: 16, peak: 0.5, falloff: softFalloff(14, 1.2) },
    cullMargin: 18,
    floorBleed: 1,
    bloom: {
      radius: 17, peak: 0.65, falloff: softFalloff(18, 1.5), alpha: 0.36, groundRadius: 28, groundAlpha: 0.24, groundRy: 0.7,
      haloRadius: 36, haloAlpha: 0.11, shimmerHz: 1.4, shimmerAmp: 0.08,
      /** 모델별 빛 번짐 배율(없으면 1). 워터 슬라이드는 밤에 너무 밝아 줄인다 */
      modelScale: { slideChute: 0.16, slideRaft: 0.3, waterSlideTower: 0.3 } as Partial<Record<ModelId, number>>,
    },
    sky: { dusk: 0.3, night: 0.14, edgeGlow: 0.08 },
    held: { liftExtra: -2, sway: 0.18, swayHz: 3.2, handSide: 0.55, foodScale: 2.3, foodLiftFrac: 0.42, foodForward: 5, foodSide: 4.5 },
    starAlphaMin: 0.25,
    ghostAlpha: 0.55,
  },
  squash: {
    breathRate: 2.2, breathAmp: 0.04, breathXY: 0.5,
    walkAmp: 0.1, walkXY: 0.5, lean: 0.06,
    cheerHop: 2.4, cheerRate: 9, cheerAmp: 0.08,
    idleOffset: 1.7,
  },
  fireworks: {
    maxSparks: 900, maxShells: 6,
    launchPerSec: 1.1, climaxPerSec: 3, finaleShells: 7, finaleEverySec: 0.28,
    riseSpeed: 170, gravity: 38, drag: 0.85, tailEverySec: 0.025, tailLife: 0.4, tailDrift: 8,
    launchY: 0.9, burstYMin: 0.1, burstYMax: 0.38, xMin: 0.12, xMax: 0.88,
    ringMin: 48, ringMax: 80, burstSpeed: 96, speedJitter: 0.35, lifeMin: 1, lifeMax: 1.8,
    heartChance: 0.15, starChance: 0.15, starPoints: 5, starInner: 0.45,
    heart: [16, 13, 5, 2, 1] as const,
    size: 2, freshSize: 3, freshSec: 0.25, twinkleHz: 13, alpha: 1, haloPad: 1, haloAlpha: 0.32, twinkleAfter: 0.55,
  },
  stars: { minLevel: 0.02, count: 34, twinkleHz: 2.1, size: 1, bigSize: 3 },

  // ── 시간 ─────────────────────────────────────────────
  dayCycle: { daySec: 120, duskSec: 24 },
  lighting: {
    easeRate: 1.8,
    lamp: { day: 0, dusk: 0.45, night: 1 },
    starsLevel: { day: 0, dusk: 0.15, night: 1 },
    skyWeight: { day: { dusk: 0, night: 0 }, dusk: { dusk: 1, night: 0 }, night: { dusk: 0, night: 1 } },
  },

  // ── 카메라 ───────────────────────────────────────────
  camera: {
    yawSpeed: 2.1,
    yawEase: 9,
    followEase: 7,
    edgePad: 90,
    zoomEase: 2.4,
    wrapAt: MATH.tau * 2,
    /** 플레이어를 따라갈 때 배율 */
    playerZoom: 1.18,
    /** F 전체 보기 때(퍼레이드 관람) 줌 */
    overviewZoom: 0.34,
    overviewX: 500,
    overviewY: 470,
    /** 시작할 때 공원 전체를 보여 주는 배율·중심·시간 */
    introZoom: 0.24,
    introX: 500,
    introY: 530,
    introSec: 5,
    /** 시작 화면 퍼레이드 연출: 비출 앞쪽 멤버 수, 멤버가 없을 때 중심, 출발 대기(초) */
    titleMembers: 3,
    titleX: 500,
    titleY: 880,
    titleWaitSec: 0.3,
    /** 놀이기구에 탔을 때 더 가까이 당기는 배율 */
    rideZoomGain: 1.35,
  },

  // ── 플레이어 ─────────────────────────────────────────
  player: {
    radius: 4.2,
    speed: 86,
    /** 동시에 들 수 있는 것(풍선·솜사탕 등) */
    heldMax: 2,
    turnRate: 16,
    bobHeight: 1.6,
    bobPerUnit: 0.42,
    bobSquash: 0.06,
    interactReach: 15,
    jumpGravity: 330,
    hopVelocity: 74,
    stepHopVelocity: 52,
    bounceVelocity: 92,
    airBounceVelocity: 84,
    maxJumps: 2,
    jumpClearLift: 6,
    squashSec: 0.34,
    squashAmp: 0.28,
    squashCycles: 2,
    hopArc: 7,
  },

  // ── 놀이기구 ─────────────────────────────────────────
  rides: { ...RIDE_CFG, alightArc: 6 } as Readonly<Record<RideKind, RideDef>> & { readonly alightArc: number },

  // ── 트랙 조립(레일 한 칸 길이·기둥 간격) ───────────────
  track: {
    railLen: 8,
    pillarStep: 28,
    pillarSeg: 6,
  },

  // ── 가판대 ───────────────────────────────────────────
  stands: { heldLiftPad: 1, heldSide: 0 },

  // ── 음식(주문 → 착석 → 식사) ─────────────────────────→
  food: {
    /** 앉는 데 걸리는 시간 */
    sitSec: 0.75,
    /** 먹는 시간 */
    eatSec: 3.2,
    /** 일어나는 시간 */
    standSec: 0.5,
    /** 테이블 위 접시·음식 높이 */
    cafeTableLift: 12,
    picnicTableLift: 4,
    /** 앉은 자리에서 테이블 쪽으로 접시를 놓는 거리 */
    plateOffset: 6,
    /** 먹는 동안 하트 팝 간격 */
    eatPopEverySec: 0.5,
    /** HUD 에 보여 주는 오늘 먹은 것 개수 */
    eatenShowMax: 8,
    /** 상호작용 거리 */
    reachCafe: 26,
    reachTruck: 20,
    reachPicnic: 18,
  },

  // ── 퍼레이드 ─────────────────────────────────────────
  parade: {
    speed: 30,
    /** 저녁에 퍼레이드를 다시 여는 간격(초) — 15분 */
    everySec: 900,
    /** 퍼레이드 시작·끝 불꽃 피날레 발사 수 */
    startShells: 12,
    endShells: 18,
    /** 길 한가운데에서 멈춰 인사·서커스 공연을 하는 지점(경로 비율)과 시간 */
    showAt: 0.58,
    showSec: 18,
    showShells: 10,
    /** 공연 중 꿈틀임 배율 */
    showBounceGain: 2.4,
    /** 공연 중 터뜨리는 별 입자 간격(초) */
    showPopEverySec: 0.22,
    /** 퍼레이드가 지나갈 길을 비워 두는 반경(안쪽 소품은 만들지 않는다) */
    clearPad: 20,
    popSec: 0.5,
    bounceRate: 7.5,
    mascotBounce: 2.4,
    floatBounce: 0.7,
    floatSway: 0.09,
    swayRate: 2.6,
    turnRate: 9,
    confettiEverySec: 0.1,
    noteEverySec: 0.45,
    watchRadius: 70,
    themes: {
      candy: {
        label: '스위트 캔디 퍼레이드',
        delaySec: 6,
        repeatSec: null,
        lineup: [
          { model: 'floatCake', gap: 0, kind: 'float' },
          { model: 'mascotBunny', gap: 36, kind: 'mascot' },
          { model: 'mascotBunny', gap: 20, kind: 'mascot' },
          { model: 'floatPrincess', gap: 30, kind: 'float' },
          { model: 'floatCircus', gap: 40, kind: 'float' },
          { model: 'mascotBear', gap: 38, kind: 'mascot' },
          { model: 'mascotCat', gap: 22, kind: 'mascot' },
          { model: 'floatCandyCastle', gap: 40, kind: 'float' },
          { model: 'mascotCat', gap: 36, kind: 'mascot' },
          { model: 'mascotBunny', gap: 20, kind: 'mascot' },
        ],
      },
      ocean: {
        label: '오션 드림 퍼레이드',
        delaySec: 6,
        repeatSec: null,
        lineup: [
          { model: 'floatWhale', gap: 0, kind: 'float' },
          { model: 'mascotPenguin', gap: 36, kind: 'mascot' },
          { model: 'mascotPenguin', gap: 20, kind: 'mascot' },
          { model: 'floatCircus', gap: 40, kind: 'float' },
          { model: 'floatPrincess', gap: 38, kind: 'float' },
          { model: 'floatShell', gap: 40, kind: 'float' },
          { model: 'mascotBear', gap: 36, kind: 'mascot' },
          { model: 'mascotCat', gap: 22, kind: 'mascot' },
          { model: 'mascotBear', gap: 20, kind: 'mascot' },
        ],
      },
      electric: {
        label: '별빛 일렉트릭 퍼레이드',
        delaySec: 6,
        repeatSec: null,
        lineup: [
          { model: 'floatStar', gap: 0, kind: 'float' },
          { model: 'mascotAlien', gap: 36, kind: 'mascot' },
          { model: 'mascotAlien', gap: 20, kind: 'mascot' },
          { model: 'floatCircus', gap: 40, kind: 'float' },
          { model: 'floatPrincess', gap: 38, kind: 'float' },
          { model: 'mascotCat', gap: 20, kind: 'mascot' },
          { model: 'floatRocket', gap: 40, kind: 'float' },
          { model: 'mascotBunny', gap: 34, kind: 'mascot' },
          { model: 'mascotBear', gap: 22, kind: 'mascot' },
          { model: 'mascotPenguin', gap: 20, kind: 'mascot' },
        ],
      },
    } as Readonly<Record<ParadeTheme, ParadeThemeDef>>,
  },

  // ── 방문객 NPC ───────────────────────────────────────
  visitors: {
    walkMin: 5, walkMax: 12, pauseMin: 1.5, pauseMax: 4,
    watchOffset: 15, offsetEase: 3, turnRate: 10, bobPerUnit: 0.5, bobHeight: 1.1,
    startSpread: 1,
    askReach: 44, rideInviteReach: 150, followSpeed: 76, followGap: 14, saySec: 4.5,
    /** 동행 대열: 내가 지나온 길(trail)을 따라 한 줄로 걷는다. 모집 인원 상한은 없다 */
    party: {
      /** 길 기록 한 점의 최소 간격 */
      trailStep: 3,
      /** 대열에서 사람 사이 간격(길 위 거리) */
      lineGap: 11,
      /** 이 거리보다 뒤처지면 빨리 따라온다(배율) */
      catchUpDist: 60,
      catchUpMul: 1.9,
      /** 이 거리보다 뒤처지면 대열 자리로 곧바로 따라붙는다 */
      leashDist: 260,
      /** 놀이기구에 탈 때 이 거리 밖이면 먼저 내 옆으로 달려온 것으로 친다 */
      boardSnapDist: 70,
      /** 정원이 차서 못 탄 동행이 서 있는 자리: 한 줄 칸 수·칸 간격·줄 간격 */
      waitCols: 4,
      waitColGap: 10,
      waitRowGap: 10,
      /** 놀이기구 가장자리에서 대기 자리까지 더 떨어지는 거리 */
      waitPad: 6,
      /** 범퍼카: 동행 차가 내 차 둘레 자리를 따라붙는 속도(1/초) */
      driveFollow: 7,
      /** 범퍼카 동행 차 겹침 정리 반복 횟수 */
      relaxPasses: 8,
      /** 못 탄 동행이 번갈아 말하는 주기(초) */
      waitSayEverySec: 2.6,
    },
  },

  // ── 입자 ─────────────────────────────────────────────
  particles: {
    cap: 520,
    fadeFrac: 0.3,
    fireflyTarget: 26,
    fireflyRadius: 140,
    fireflySpawnEverySec: 0.16,
    kinds: {
      heart: { gravity: -16, drag: 1.4, lifeMin: 0.9, lifeMax: 1.35 },
      star: { gravity: 40, drag: 1.2, lifeMin: 0.55, lifeMax: 0.9 },
      confetti: { gravity: 26, drag: 0.9, lifeMin: 1.4, lifeMax: 2.4 },
      note: { gravity: -9, drag: 0.7, lifeMin: 1.4, lifeMax: 2 },
      firefly: { gravity: 0, drag: 0.8, lifeMin: 5, lifeMax: 9 },
      mist: { gravity: 0, drag: 0.4, lifeMin: 5, lifeMax: 7 },
    },
    fireflyWander: 7, fireflyBlinkHz: 2.2, fireflyLift: 8, fireflyLiftSpread: 10,
    pops: {
      star: { kind: 'star', count: 9, speed: 34, up: 30, lift: 8 },
      heart: { kind: 'heart', count: 7, speed: 16, up: 20, lift: 14 },
      confetti: { kind: 'confetti', count: 14, speed: 30, up: 36, lift: 6 },
      sparkle: { kind: 'star', count: 4, speed: 18, up: 18, lift: 8 },
    },
    confettiAbove: 26, confettiSpread: 12, noteAbove: 22, noteSpread: 6,
    confettiW: 1, confettiH: 2,
  },

  // ── 도형 스프라이트(문자열 = 픽셀 패턴, 1 = 칠함) ──────
  sprites: {
    heart: ['101', '111', '010'],
    star: ['010', '111', '010'],
    note: ['011', '010', '110'],
  } as const,

  // ── 바닥 ─────────────────────────────────────────────
  floor: {
    tuftCount: 5200, tuftW: 2, tuftH: 1,
    flowerCount: 1500, flowerCluster: 220, speckPerRoad: 0.05, tile: 8, tileAlpha: 0.45,
    shoreExtra: 3, edge: 2.2, pondRipples: 3, rippleStep: 7,
    stripe: 18,
    /** 랜드 바닥 무늬 칸 크기 */
    landTile: 16,
    /** 랜드 바닥 장식: 널판 높이 · 격자 간격 배수 · 이끼 점 밀도 · 테두리 두께 */
    landPlank: 3,
    landGrid: 2,
    mossDivisor: 40,
    landEdge: 3,
    /** 레일 바닥 양쪽 띠 두께 */
    railPad: 2,
  },
} as const;

// ── 공원 배치(데이터 테이블) ─────────────────────────
export interface PlacedObject {
  readonly id: string;
  readonly model: ModelId;
  readonly x: number;
  readonly y: number;
  readonly yaw: number;
  /** 충돌 반지름(0 이면 통과) */
  readonly r: number;
  /** 바닥에서 띄우는 높이(층). 레일·기둥·공중 차량용 */
  readonly lift?: number;
  readonly interact?: InteractKind;
}

export interface RidePlacement {
  readonly id: string;
  readonly kind: RideKind;
  readonly model: ModelId;
  readonly x: number;
  readonly y: number;
  readonly yaw: number;
  readonly r: number;
}

/** 공원의 모든 놀이기구(탑승 지점). LANDS.md v2 */
export const RIDES: readonly RidePlacement[] = [
  // 중앙 허브
  { id: 'carousel', kind: 'carousel', model: 'carousel', x: 620, y: 520, yaw: 0, r: 26 },
  { id: 'ferris', kind: 'ferris', model: 'ferrisWheel', x: 380, y: 520, yaw: 0, r: 14 },
  // 캔디 타운(서)
  { id: 'teacups', kind: 'teacups', model: 'teacups', x: 240, y: 560, yaw: 0, r: 26 },
  { id: 'chairSwing', kind: 'chairSwing', model: 'chairSwing', x: 240, y: 680, yaw: 0, r: 26 },
  { id: 'kiddieCoaster', kind: 'kiddieCoaster', model: 'coasterCar', x: 245, y: 755, yaw: 0, r: 14 },
  // 네온 갤럭시(동)
  { id: 'starFlyer', kind: 'starFlyer', model: 'chairSwing', x: 740, y: 560, yaw: 0, r: 24 },
  { id: 'rocketSpinner', kind: 'rocketSpinner', model: 'rocketSpinner', x: 690, y: 470, yaw: 0, r: 26 },
  { id: 'airplaneSpinner', kind: 'airplaneSpinner', model: 'airplaneSpinner', x: 790, y: 470, yaw: 0, r: 26 },
  { id: 'bumperCars', kind: 'bumperCars', model: 'bumperArena', x: 700, y: 660, yaw: 0, r: 0 },
  { id: 'coaster', kind: 'coaster', model: 'coasterCar', x: 632, y: 320, yaw: 0, r: 14 },
  // 노을 항구(북)
  { id: 'swingShip', kind: 'swingShip', model: 'swingShipBase', x: 430, y: 240, yaw: 0, r: 26 },
  { id: 'boatRide', kind: 'boatRide', model: 'boatSwan', x: 507, y: 255, yaw: 0, r: 12 },
  // 워터 슬라이드(동남) — 정류장이 탑승 지점
  { id: 'waterSlide', kind: 'waterSlide', model: 'slideRaft', x: 62, y: 632, yaw: 0, r: 12 },
  // 별빛 숲(북서)
  { id: 'dropTower', kind: 'dropTower', model: 'dropTowerBase', x: 230, y: 290, yaw: 0, r: 24 },
  // 꼬마 기차(공원 순환) — 역 2곳
  { id: 'trainWest', kind: 'parkTrain', model: 'trainStation', x: 182, y: 300, yaw: -MATH.halfPi, r: 14 },
  { id: 'trainEast', kind: 'parkTrain', model: 'trainStation', x: 858, y: 586, yaw: MATH.halfPi, r: 14 },
];

// ── 트랙(레일·물길) ───────────────────────────────────
export interface TrackDef {
  readonly pts: readonly Pt[];
  /** 각 점에서의 높이(층). 없으면 지면 */
  readonly lifts?: readonly number[];
  readonly floor: 'water' | 'rail' | null;
  readonly width: number;
  /** 조각을 이어 붙일 레일 모델(없으면 바닥만 그린다) */
  readonly rail?: ModelId;
  /** 레일 아래 지지 기둥을 세울지 */
  readonly pillars?: boolean;
}

/** 원형 트랙. 첫 점(정류장)은 서쪽(−x) 끝 */
const circlePts = (cx: number, cy: number, r: number, n: number): readonly Pt[] =>
  Array.from({ length: n + 1 }, (_, i) => {
    const a = Math.PI + (i / n) * MATH.tau;
    return [Math.round(cx + Math.cos(a) * r), Math.round(cy + Math.sin(a) * r)] as const;
  });

/** 워터 슬라이드: 정류장 → 승강로 → 타워 꼭대기 → 나선 하강 */
const SLIDE = { x0: 62, y0: 632, cx: 96, cy: 600, r: 34, top: 46, turns: 1.25, steps: 14 } as const;

const waterslideTrack = (): { pts: readonly Pt[]; lifts: readonly number[] } => {
  const { x0, y0, cx, cy, r, top, turns, steps } = SLIDE;
  const pts: Pt[] = [[x0, y0]];
  const lifts: number[] = [0];
  // 승강로: 정류장 앞에서 타워 옆을 돌아 꼭대기까지
  const ramp: readonly (readonly [number, number, number])[] = [
    [58, 612, 9], [58, 590, 19], [62, 572, 29], [72, 562, 37], [84, 560, 43], [cx, cy - r, top],
  ];
  for (const [x, y, z] of ramp) {
    pts.push([Math.round(x), Math.round(y)]);
    lifts.push(z);
  }
  // 나선 하강: 꼭대기에서 물놀이장까지
  for (let i = 1; i <= steps; i++) {
    const a = -MATH.halfPi + (i / steps) * MATH.tau * turns;
    pts.push([Math.round(cx + Math.cos(a) * r), Math.round(cy + Math.sin(a) * r)]);
    lifts.push(Math.round(top * (1 - i / steps)));
  }
  return { pts, lifts };
};

const SLIDE_TRACK = waterslideTrack();

export const TRACKS: Readonly<Record<TrackId, TrackDef>> = {
  // 롤러코스터: 오르내림이 있는 큰 고리(은하수 능선)
  coaster: {
    pts: circlePts(735, 320, 105, 10),
    lifts: [2, 14, 28, 38, 34, 22, 13, 5, 2, 2, 2],
    floor: null,
    width: 0,
    rail: 'coasterRail',
    pillars: true,
  },
  // 꼬마 코스터: 작고 낮은 고리
  kiddieCoaster: {
    pts: circlePts(300, 755, 55, 8),
    lifts: [1, 4, 7, 9, 7, 4, 2, 1, 1],
    floor: null,
    width: 0,
    rail: 'coasterRail',
    pillars: true,
  },
  // 꼬마 기차: 공원을 한 바퀴 도는 둥근 사각 순환로
  train: {
    pts: [[150, 820], [150, 210], [190, 170], [830, 170], [870, 210], [870, 820], [830, 860], [190, 860], [150, 820]],
    floor: 'rail',
    width: 9,
  },
  // 백조 보트: 항구 호수를 크게 한 바퀴 도는 물길
  boat: {
    pts: circlePts(565, 255, 58, 12),
    floor: 'water',
    width: 18,
  },
  // 워터 슬라이드: 승강로로 올라가 나선 미끄럼틀을 내려온다
  waterslide: {
    pts: SLIDE_TRACK.pts,
    lifts: SLIDE_TRACK.lifts,
    floor: null,
    width: 0,
    rail: 'slideChute',
    pillars: false,
  },
};

// ── 동물 목장(울타리 안 동물 구경) ─────────────────────
export interface ZooAnimalDef {
  readonly id: string;
  readonly label: string;
  readonly model: ModelId;
  readonly x: number;
  readonly y: number;
  readonly yaw: number;
}

/** 울타리 밖 관람 지점(동물과 놀기) */
export interface ZooSpotDef {
  readonly id: string;
  readonly label: string;
  readonly x: number;
  readonly y: number;
  readonly reach: number;
}

export const ZOO = {
  /** 울타리 사각형 · 칸 크기 · 기둥 충돌 반지름 */
  fence: { x0: 648, y0: 716, x1: 818, y1: 826, step: 12, r: 4, gateX: 733, gateHalf: 16 },
  /** 동물이 서 있는 자리(우리 안) */
  animals: [
    { id: 'animalDeer', label: '사슴', model: 'deer', x: 678, y: 760, yaw: 0 },
    { id: 'animalSheep', label: '양', model: 'sheep', x: 734, y: 786, yaw: -0.4 },
    { id: 'animalGoat', label: '염소', model: 'goat', x: 788, y: 754, yaw: 0.5 },
  ] as readonly ZooAnimalDef[],
  /** 우리 안 동물과 먹이를 주는 거리 */
  animalReach: 30,
  /** 입구 먹이통 위치와 한 번에 받는 먹이 수 */
  feed: { x: 686, y: 806, reach: 22, r: 4 },
  feedPerVisit: 5,
  /** 울타리 바로 밖 관람 지점 */
  spots: [
    { id: 'zooDeer', label: '사슴', x: 678, y: 840, reach: 26 },
    { id: 'zooSheep', label: '양', x: 734, y: 840, reach: 26 },
    { id: 'zooGoat', label: '염소', x: 788, y: 840, reach: 26 },
  ] as readonly ZooSpotDef[],
} as const;

/** 메뉴 한 그릇(접시 요리 또는 손에 드는 음식) */
export interface FoodItemDef {
  /** 모델 id — 접시·음식 모델을 그대로 쓴다 */
  readonly model: ModelId;
  readonly name: string;
  readonly icon: string;
  /** 접시 요리인가(식당) / 손에 드는 음식인가(푸드트럭) */
  readonly plate: boolean;
}

export interface FoodSpotDef {
  readonly id: string;
  readonly kind: FoodSpotKind;
  readonly label: string;
  /** 상호작용 지점(카운터 앞·창구 앞·테이블 옆) */
  readonly x: number;
  readonly y: number;
  readonly reach: number;
  /** 주문하면 앉을 자리(식사 스팟) */
  readonly seat?: { readonly x: number; readonly y: number; readonly yaw: number };
  /** 식당은 메뉴를 순서대로, 푸드트럭은 한 가지를 낸다 */
  readonly menu?: readonly FoodItemDef[];
}

const F = BALANCE.food;
const plate = (model: ModelId, name: string, icon: string): FoodItemDef => ({ model, name, icon, plate: true });
const hand = (model: ModelId, name: string, icon: string): FoodItemDef => ({ model, name, icon, plate: false });

/** 음식 상호작용 지점 전체(LANDS.md: 식당 4 · 푸드트럭 6 · 피크닉 테이블) */
export const FOOD_SPOTS: readonly FoodSpotDef[] = [
  // ── 식당 4곳: 카운터에서 주문하면 가까운 테라스 테이블에 앉는다 ──
  {
    id: 'cakeCafeCounter', kind: 'cafe', label: '케이크 카페', x: 342, y: 640, reach: F.reachCafe,
    seat: { x: 360, y: 667, yaw: Math.PI },
    menu: [plate('plateCake', '딸기 케이크', '🍰'), plate('plateParfait', '과일 파르페', '🍨')],
  },
  {
    id: 'neonDinerCounter', kind: 'cafe', label: '레트로 다이너', x: 820, y: 598, reach: F.reachCafe,
    seat: { x: 790, y: 607, yaw: Math.PI },
    menu: [plate('plateBurgerSet', '버거 세트', '🍔'), plate('plateMilkshake', '밀크셰이크', '🥤')],
  },
  {
    id: 'shellGrillCounter', kind: 'cafe', label: '조개 그릴', x: 390, y: 344, reach: F.reachCafe,
    seat: { x: 430, y: 347, yaw: Math.PI },
    menu: [plate('plateShrimp', '새우 구이', '🍤'), plate('plateClam', '조개 구이', '🦪')],
  },
  {
    id: 'mushroomTeaCounter', kind: 'cafe', label: '버섯 찻집', x: 278, y: 380, reach: F.reachCafe,
    seat: { x: 270, y: 397, yaw: Math.PI },
    menu: [plate('plateTea', '버섯 차', '🍵'), plate('plateMushroomPie', '버섯 파이', '🥧')],
  },
  // ── 푸드트럭 6대: 창구에서 사서 손에 들고 다닌다 ──
  { id: 'burgerTruckWindow', kind: 'truck', label: '버거 트럭', x: 418, y: 690, reach: F.reachTruck, menu: [hand('burger', '버거', '🍔'), hand('taco', '타코', '🌮')] },
  { id: 'bobaTruckWindow', kind: 'truck', label: '버블티 트럭', x: 418, y: 760, reach: F.reachTruck, menu: [hand('bobaTea', '버블티', '🧋'), hand('iceCreamCone', '아이스크림', '🍦')] },
  { id: 'crepeTruckWindow', kind: 'truck', label: '크레페 트럭', x: 418, y: 830, reach: F.reachTruck, menu: [hand('crepe', '크레페', '🥞'), hand('donut', '도넛', '🍩')] },
  { id: 'churroTruckWindow', kind: 'truck', label: '츄러스 트럭', x: 582, y: 690, reach: F.reachTruck, menu: [hand('churro', '츄러스', '🥖'), hand('popcorn', '팝콘', '🍿')] },
  { id: 'hotdogTruckWindow', kind: 'truck', label: '핫도그 트럭', x: 582, y: 760, reach: F.reachTruck, menu: [hand('hotdog', '핫도그', '🌭')] },
  { id: 'takoyakiTruckWindow', kind: 'truck', label: '타코야키 트럭', x: 582, y: 830, reach: F.reachTruck, menu: [hand('takoyaki', '타코야키', '🐙')] },
  // ── 피크닉 테이블 6곳: 손에 든 음식을 여기서 먹는다 ──
  { id: 'picnic1Seat', kind: 'picnic', label: '피크닉 테이블', x: 470, y: 710, reach: F.reachPicnic, seat: { x: 470, y: 707, yaw: Math.PI } },
  { id: 'picnic2Seat', kind: 'picnic', label: '피크닉 테이블', x: 530, y: 710, reach: F.reachPicnic, seat: { x: 530, y: 707, yaw: Math.PI } },
  { id: 'picnic3Seat', kind: 'picnic', label: '피크닉 테이블', x: 470, y: 782, reach: F.reachPicnic, seat: { x: 470, y: 779, yaw: Math.PI } },
  { id: 'picnic4Seat', kind: 'picnic', label: '피크닉 테이블', x: 530, y: 782, reach: F.reachPicnic, seat: { x: 530, y: 779, yaw: Math.PI } },
  { id: 'picnic5Seat', kind: 'picnic', label: '피크닉 테이블', x: 470, y: 854, reach: F.reachPicnic, seat: { x: 470, y: 851, yaw: Math.PI } },
  { id: 'picnic6Seat', kind: 'picnic', label: '피크닉 테이블', x: 530, y: 854, reach: F.reachPicnic, seat: { x: 530, y: 851, yaw: Math.PI } },
];

export type ToneId = 'hub' | 'candy' | 'neon' | 'deck' | 'moss' | 'street';

export interface Layout {
  readonly world: { readonly w: number; readonly h: number; readonly margin: number };
  readonly bounds: { readonly x0: number; readonly y0: number; readonly x1: number; readonly y1: number };
  readonly spawn: { readonly x: number; readonly y: number; readonly yaw: number };
  readonly roads: readonly { readonly pts: readonly Pt[]; readonly width: number }[];
  /** 랜드 바닥(색 테마) */
  readonly lands: readonly { readonly x: number; readonly y: number; readonly r: number; readonly tone: ToneId }[];
  readonly discs: readonly { readonly x: number; readonly y: number; readonly r: number; readonly kind: 'path' | 'water' }[];
  readonly ponds: readonly { readonly x: number; readonly y: number; readonly r: number }[];
  readonly objects: readonly PlacedObject[];
  readonly blockers: readonly { readonly x: number; readonly y: number; readonly r: number }[];
  readonly fence: { readonly x0: number; readonly y0: number; readonly x1: number; readonly y1: number; readonly step: number; readonly gateX: number; readonly gateHalf: number; readonly r: number };
  readonly lamps: { readonly rect: readonly [number, number, number, number]; readonly step: number; readonly offset: number; readonly clear: number; readonly extra: readonly Pt[] };
  readonly edging: { readonly step: number; readonly offset: number; readonly minGap: number; readonly clear: number; readonly benchTree: number; readonly benchBush: number };
  readonly clusters: { readonly count: number; readonly spread: number; readonly flowers: number; readonly bushes: number };
  readonly scatter: {
    readonly seed: number; readonly tries: number;
    /** 레일·물길에서 소품을 떨어뜨리는 거리 */
    readonly trackClear: number;
    readonly trees: number; readonly bushes: number; readonly flowers: number;
    readonly roadClear: number; readonly objClear: number; readonly treeR: number; readonly bushR: number;
    readonly outerStep: number; readonly outerDist: number; readonly outerJitter: number;
    readonly region: readonly [number, number, number, number];
  };
  /** 방문객이 도는 길(닫힌 고리) */
  readonly loop: readonly Pt[];
  readonly loopCenter: Pt;
  readonly paradePath: readonly Pt[];
  readonly visitors: readonly { readonly model: ModelId; readonly s: number; readonly dir: 1 | -1; readonly speed: number; readonly lane: number }[];
}

/** 허브를 두르는 8각 순환로(퍼레이드·방문객이 도는 길) */
const HUB_RING: readonly Pt[] = [
  [500, 330], [606, 374], [650, 480], [606, 586], [500, 630], [394, 586], [350, 480], [394, 374], [500, 330],
];

export const LAYOUT: Layout = {
  world: { w: 1000, h: 980, margin: 260 },
  bounds: { x0: 32, y0: 32, x1: 968, y1: 948 },
  spawn: { x: 500, y: 900, yaw: Math.PI },
  roads: [
    { pts: [[500, 934], [500, 700], [500, 640]], width: 34 }, // 정문 → 중앙 길
    { pts: HUB_RING, width: 26 }, // 허브 순환로
    { pts: [[350, 480], [280, 480], [205, 480]], width: 22 }, // → 캔디 타운
    { pts: [[650, 480], [720, 480], [795, 480]], width: 22 }, // → 네온 갤럭시
    { pts: [[394, 374], [345, 300], [300, 268]], width: 20 }, // → 별빛 숲
    { pts: [[606, 374], [655, 300], [700, 268]], width: 20 }, // → 노을 항구
    { pts: [[500, 330], [500, 300]], width: 22 }, // 성 앞
    { pts: [[205, 480], [205, 340], [240, 300]], width: 18 }, // 캔디 ↔ 숲
    { pts: [[795, 480], [795, 620], [760, 640]], width: 18 }, // 갤럭시 안길
  ],
  lands: [
    { x: 500, y: 470, r: 215, tone: 'hub' },
    { x: 240, y: 620, r: 175, tone: 'candy' },
    { x: 745, y: 470, r: 145, tone: 'neon' },
    { x: 500, y: 225, r: 140, tone: 'deck' },
    { x: 245, y: 305, r: 140, tone: 'moss' },
    { x: 500, y: 810, r: 130, tone: 'street' },
  ],
  discs: [
    { x: 500, y: 480, r: 150, kind: 'path' }, // 허브 광장
    { x: 500, y: 400, r: 64, kind: 'path' }, // 성 앞 광장
    { x: 500, y: 540, r: 24, kind: 'water' }, // 분수 물
    { x: 240, y: 600, r: 120, kind: 'path' }, // 캔디 광장
    { x: 240, y: 690, r: 62, kind: 'path' }, // 의자 그네 앞
    { x: 745, y: 480, r: 112, kind: 'path' }, // 갤럭시 광장
    { x: 700, y: 660, r: 52, kind: 'path' }, // 범퍼카 광장
    { x: 470, y: 304, r: 44, kind: 'path' }, // 항구 데크(호수 남서쪽)
    { x: 733, y: 812, r: 20, kind: 'path' }, // 동물 농장 입구
    { x: 565, y: 255, r: 74, kind: 'water' }, // 항구 호수
    { x: 245, y: 300, r: 62, kind: 'path' }, // 숲 광장
    { x: 500, y: 800, r: 82, kind: 'path' }, // 푸드트럭 거리
    { x: 420, y: 690, r: 46, kind: 'path' }, // 퍼레이드 차선(캔디 타운 남쪽)
    { x: 733, y: 771, r: 80, kind: 'path' }, // 동물 목장
    { x: 96, y: 600, r: 42, kind: 'path' }, // 워터 슬라이드 광장
    { x: 62, y: 632, r: 22, kind: 'path' }, // 워터 슬라이드 정류장
    { x: 120, y: 606, r: 26, kind: 'water' }, // 슬라이드 물놀이장
  ],
  ponds: [{ x: 565, y: 255, r: 74 }, { x: 120, y: 606, r: 26 }],
  objects: [
    ...RIDES.map((r) => ({ id: r.id, model: r.model, x: r.x, y: r.y, yaw: r.yaw, r: r.r, lift: r.kind === 'coaster' || r.kind === 'kiddieCoaster' ? 2 : 0, interact: r.kind })),
    // 랜드마크
    { id: 'gate', model: 'gate', x: 500, y: 934, yaw: 0, r: 0 },
    { id: 'castle', model: 'castle', x: 500, y: 400, yaw: 0, r: 42 },
    { id: 'fountain', model: 'fountain', x: 500, y: 540, yaw: 0, r: 16 },
    // 랜드 입구 아치
    { id: 'archCandy', model: 'landArchCandy', x: 300, y: 480, yaw: MATH.halfPi, r: 0 },
    { id: 'archGalaxy', model: 'landArchGalaxy', x: 700, y: 528, yaw: -MATH.halfPi, r: 0 },
    { id: 'archHarbor', model: 'landArchHarbor', x: 500, y: 300, yaw: 0, r: 0 },
    { id: 'archForest', model: 'landArchForest', x: 330, y: 300, yaw: 0.8, r: 0 },
    // 식당 4곳
    { id: 'cakeCafe', model: 'cakeCafe', x: 320, y: 640, yaw: -MATH.halfPi, r: 22 },
    { id: 'neonDiner', model: 'neonDiner', x: 820, y: 620, yaw: MATH.pi, r: 20 },
    { id: 'shellGrill', model: 'shellGrill', x: 390, y: 322, yaw: 0, r: 20 },
    { id: 'mushroomTea', model: 'mushroomTea', x: 300, y: 380, yaw: MATH.halfPi, r: 20 },
    // 테라스 테이블
    { id: 'cafeT1', model: 'cafeTable', x: 360, y: 660, yaw: 0, r: 0 },
    { id: 'cafeT2', model: 'cafeTable', x: 358, y: 690, yaw: 0, r: 0 },
    { id: 'cafeT3', model: 'cafeTable', x: 790, y: 600, yaw: 0, r: 0 },
    { id: 'cafeT4', model: 'cafeTable', x: 792, y: 650, yaw: 0, r: 0 },
    { id: 'cafeT5', model: 'cafeTable', x: 430, y: 340, yaw: 0, r: 0 },
    { id: 'cafeT6', model: 'cafeTable', x: 392, y: 292, yaw: 0, r: 0 },
    { id: 'cafeT7', model: 'cafeTable', x: 330, y: 400, yaw: 0, r: 0 },
    { id: 'cafeT8', model: 'cafeTable', x: 270, y: 390, yaw: 0, r: 0 },
    // 가판대
    { id: 'balloonStand', model: 'balloonStand', x: 440, y: 905, yaw: 0, r: 7, interact: 'balloon' },
    { id: 'cottonCart', model: 'cottonCandyCart', x: 560, y: 905, yaw: 0, r: 7, interact: 'cottonCandy' },
    { id: 'iceCart', model: 'iceCreamCart', x: 470, y: 640, yaw: 0, r: 7, interact: 'iceCream' },
    // 푸드트럭 6대(푸드트럭 거리)
    { id: 'burgerTruck', model: 'burgerTruck', x: 400, y: 690, yaw: -MATH.halfPi, r: 12 },
    { id: 'churroTruck', model: 'churroTruck', x: 600, y: 690, yaw: MATH.halfPi, r: 12 },
    { id: 'bobaTruck', model: 'bobaTruck', x: 400, y: 760, yaw: -MATH.halfPi, r: 12 },
    { id: 'hotdogTruck', model: 'hotdogTruck', x: 600, y: 760, yaw: MATH.halfPi, r: 12 },
    { id: 'crepeTruck', model: 'crepeTruck', x: 400, y: 830, yaw: -MATH.halfPi, r: 12 },
    { id: 'takoyakiTruck', model: 'takoyakiTruck', x: 600, y: 830, yaw: MATH.halfPi, r: 12 },
    // 피크닉 테이블
    { id: 'picnic1', model: 'picnicTable', x: 470, y: 700, yaw: 0, r: 0 },
    { id: 'picnic2', model: 'picnicTable', x: 530, y: 700, yaw: 0, r: 0 },
    { id: 'picnic3', model: 'picnicTable', x: 470, y: 772, yaw: 0, r: 0 },
    { id: 'picnic4', model: 'picnicTable', x: 530, y: 772, yaw: 0, r: 0 },
    { id: 'picnic5', model: 'picnicTable', x: 470, y: 844, yaw: 0, r: 0 },
    { id: 'picnic6', model: 'picnicTable', x: 530, y: 844, yaw: 0, r: 0 },
    // 줄 전구 기둥(푸드트럭 거리)
    { id: 'slide1', model: 'stringLightPole', x: 445, y: 660, yaw: 0, r: 0 },
    { id: 'slide2', model: 'stringLightPole', x: 555, y: 660, yaw: 0, r: 0 },
    { id: 'slide3', model: 'stringLightPole', x: 445, y: 870, yaw: 0, r: 0 },
    { id: 'slide4', model: 'stringLightPole', x: 555, y: 870, yaw: 0, r: 0 },
    // 테마 소품 — 캔디 타운
    { id: 'lolli1', model: 'lollipopTree', x: 150, y: 520, yaw: 0, r: 5 },
    { id: 'lolli2', model: 'lollipopTree', x: 160, y: 700, yaw: 0, r: 5 },
    { id: 'lolli3', model: 'lollipopTree', x: 320, y: 560, yaw: 0, r: 5 },
    { id: 'cane1', model: 'candyCaneLamp', x: 205, y: 600, yaw: 0, r: 0 },
    { id: 'cane2', model: 'candyCaneLamp', x: 290, y: 700, yaw: 0, r: 0 },
    { id: 'cane3', model: 'candyCaneLamp', x: 190, y: 640, yaw: 0, r: 0 },
    // 네온 갤럭시
    { id: 'npalm1', model: 'neonPalm', x: 640, y: 640, yaw: 0, r: 6 },
    { id: 'npalm2', model: 'neonPalm', x: 850, y: 520, yaw: 0, r: 6 },
    { id: 'npalm3', model: 'neonPalm', x: 660, y: 420, yaw: 0, r: 6 },
    { id: 'nsign1', model: 'neonSign', x: 660, y: 520, yaw: 0, r: 0 },
    { id: 'nsign2', model: 'neonSign', x: 800, y: 700, yaw: 0, r: 0 },
    { id: 'planet1', model: 'planetLamp', x: 700, y: 370, yaw: 0, r: 0 },
    { id: 'planet2', model: 'planetLamp', x: 820, y: 560, yaw: 0, r: 0 },
    // 노을 항구
    { id: 'palm1', model: 'palmTree', x: 640, y: 220, yaw: 0, r: 6 },
    { id: 'palm2', model: 'palmTree', x: 360, y: 200, yaw: 0, r: 6 },
    { id: 'palm3', model: 'palmTree', x: 655, y: 332, yaw: 0, r: 6 },
    { id: 'shellF1', model: 'shellFountain', x: 470, y: 200, yaw: 0, r: 8 },
    { id: 'buoy1', model: 'buoy', x: 540, y: 300, yaw: 0, r: 0 },
    { id: 'buoy2', model: 'buoy', x: 600, y: 210, yaw: 0, r: 0 },
    // 별빛 숲
    { id: 'mush1', model: 'giantMushroom', x: 150, y: 250, yaw: 0, r: 6 },
    { id: 'mush2', model: 'giantMushroom', x: 330, y: 240, yaw: 0, r: 6 },
    { id: 'mush3', model: 'giantMushroom', x: 340, y: 340, yaw: 0, r: 6 },
    { id: 'lan1', model: 'lanternPost', x: 190, y: 380, yaw: 0, r: 0 },
    { id: 'lan2', model: 'lanternPost', x: 270, y: 200, yaw: 0, r: 0 },
    { id: 'lan3', model: 'lanternPost', x: 320, y: 280, yaw: 0, r: 0 },
    // 벤치
    { id: 'bench1', model: 'bench', x: 430, y: 600, yaw: MATH.pi, r: 6 },
    { id: 'bench2', model: 'bench', x: 570, y: 600, yaw: MATH.pi, r: 6 },
    { id: 'bench3', model: 'bench', x: 430, y: 360, yaw: 0, r: 6 },
    { id: 'bench4', model: 'bench', x: 570, y: 360, yaw: 0, r: 6 },
    { id: 'bench5', model: 'bench', x: 350, y: 540, yaw: MATH.halfPi, r: 6 },
    { id: 'bench6', model: 'bench', x: 650, y: 540, yaw: -MATH.halfPi, r: 6 },
    { id: 'bench7', model: 'bench', x: 450, y: 470, yaw: MATH.pi, r: 6 },
    { id: 'bench8', model: 'bench', x: 550, y: 470, yaw: MATH.pi, r: 6 },
    // 워터 슬라이드 타워
    { id: 'waterSlideTower', model: 'waterSlideTower', x: 96, y: 600, yaw: 0, r: 20 },
    // 동물 목장 우리 안의 동물들
    ...ZOO.animals.map((a) => ({ id: a.id, model: a.model, x: a.x, y: a.y, yaw: a.yaw, r: 5 })),
  ],
  blockers: [{ x: 565, y: 255, r: 74 }],
  fence: { x0: 40, y0: 40, x1: 960, y1: 940, step: 16, gateX: 500, gateHalf: 46, r: 0 },
  lamps: {
    rect: [340, 320, 660, 640],
    step: 64,
    offset: 0,
    clear: 7,
    extra: [
      [440, 660], [560, 660], [440, 760], [560, 760], [440, 870], [560, 870],
      [440, 600], [560, 600], [280, 560], [280, 690], [360, 600], [360, 690],
      [680, 560], [800, 560], [680, 700], [800, 700], [380, 250], [480, 210], [600, 210], [660, 260],
      [200, 240], [300, 260], [200, 360], [330, 350], [180, 560], [190, 720],
    ],
  },
  edging: { step: 16, offset: 14, minGap: 9, clear: 2, benchTree: 17, benchBush: 14 },
  clusters: { count: 42, spread: 10, flowers: 3, bushes: 2 },
  scatter: {
    seed: 7, tries: 40,
    trees: 90, bushes: 120, flowers: 80,
    roadClear: 15, objClear: 12, treeR: 5, bushR: 3,
    trackClear: 9,
    outerStep: 30, outerDist: 22, outerJitter: 8,
    region: [56, 56, 944, 924],
  },
  loop: HUB_RING,
  loopCenter: [500, 480],
  // 정문 → 중앙 길 → 허브를 크게 한 바퀴 → 다시 중앙 길(퍼레이드)
  // 정문 → 허브 → 캔디 타운 → 별빛 숲 → 성 → 노을 항구 → 네온 갤럭시 → 정문 (공원 전체 순회)
    // 정문 → 중앙 길 → 허브 광장(분수 동쪽 차선) → 성 앞 광장(공연) → 캔디 타운 → 정문
  // 관람차·회전목마가 있는 허브 테두리(반지름 150)를 돌지 않고, 놀이기구 사이로 난 넓은 차선만 쓴다
  paradePath: [
    [500, 930], [500, 820], [500, 700], [500, 660],
    // 캔디 타운: 관람차 남쪽으로 크게 돌아 서쪽 길에 붙는다
    [420, 690], [330, 640], [300, 505], [280, 480], [205, 480],
    [280, 480], [300, 505], [330, 640], [420, 690], [500, 660],
    // 허브 광장 동쪽 차선(분수와 회전목마 사이) — 길 중간에 여기서 멈춰 공연한다
    [520, 618], [558, 590], [558, 420], [545, 350], [500, 330], [500, 300],
    [500, 330], [545, 350], [558, 420], [558, 590], [520, 618],
    [500, 640], [500, 700], [500, 820], [500, 930],
  ],
  visitors: [
    { model: 'visitorA', s: 40, dir: 1, speed: 14, lane: 3 },
    { model: 'visitorB', s: 150, dir: -1, speed: 12, lane: -3 },
    { model: 'visitorA', s: 260, dir: 1, speed: 11, lane: 0 },
    { model: 'visitorB', s: 380, dir: 1, speed: 13, lane: 3 },
    { model: 'visitorA', s: 500, dir: -1, speed: 15, lane: -3 },
    { model: 'visitorB', s: 610, dir: 1, speed: 12, lane: 3 },
    { model: 'visitorA', s: 720, dir: -1, speed: 13, lane: -3 },
    { model: 'visitorB', s: 840, dir: 1, speed: 11, lane: 0 },
    { model: 'visitorB', s: 95, dir: -1, speed: 13, lane: 0 },
    { model: 'visitorA', s: 205, dir: 1, speed: 12, lane: -3 },
    { model: 'visitorB', s: 320, dir: -1, speed: 14, lane: 3 },
    { model: 'visitorA', s: 440, dir: 1, speed: 11, lane: -3 },
    { model: 'visitorB', s: 555, dir: -1, speed: 12, lane: 0 },
    { model: 'visitorA', s: 665, dir: 1, speed: 15, lane: 3 },
    { model: 'visitorB', s: 780, dir: -1, speed: 11, lane: 3 },
    { model: 'visitorA', s: 900, dir: -1, speed: 13, lane: -3 },
  ],
};
