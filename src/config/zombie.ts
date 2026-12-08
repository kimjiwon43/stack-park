// 한밤의 소동(ZOMBIE.md) 수치 표. BALANCE.zombie 로 합쳐진다(G-06). 파·적·필살기는 전부 여기 데이터 표다.
// 이 파일은 값 import 를 하지 않는다(balance.ts 가 이 파일을 import 하므로 순환 방지). 타입만 가져온다.
import type { ModelId } from '../models';
import type { RideKind, RideMotion } from './balance';

export type ZombieKind = 'sleepy' | 'cat' | 'bear' | 'ghost' | 'bomber' | 'splitter' | 'boss';
export type UltEffect = 'spinAura' | 'fireworkRain' | 'shockwave' | 'ram';
export type DropKind = 'spread' | 'heal' | 'speed';
export type ThreatLevel = 0 | 1 | 2;

export interface LeapDef {
  readonly everySec: number;
  readonly triggerDist: number;
  readonly speedMul: number;
  readonly sec: number;
  readonly hop: number;
}

export interface StompDef {
  readonly everySec: number;
  readonly warnSec: number;
  readonly radius: number;
  readonly knock: number;
  readonly shake: number;
}

export interface EnemyDef {
  /** 모델 변형(잠꾸러기는 A·B) */
  readonly models: readonly ModelId[];
  readonly hp: number;
  readonly speed: number;
  /** 닿았을 때 플레이어가 밀려나는 속도 */
  readonly touchKnock: number;
  /** 별사탕에 맞았을 때 밀리는 속도 */
  readonly hitPush: number;
  /** 모델 폭 대비 충돌 반지름 */
  readonly radiusFrac: number;
  /** 가로등 불빛 안에서 HP 가 닳는지(보스는 감속만) */
  readonly lampBurn: boolean;
  readonly leap?: LeapDef;
  readonly stomp?: StompDef;
  /** 유령 좀비 순간이동(변칙) */
  readonly blink?: { readonly everySec: number; readonly dist: number };
  /** 폭탄 좀비 정화 시 연쇄 폭발 */
  readonly explode?: { readonly radius: number; readonly dmg: number; readonly stun: number };
  /** 분열 좀비 정화 시 새끼 좀비 소환 수 */
  readonly splitCount?: number;
}

export interface WaveDef {
  readonly id: number;
  /** 밤 시작 기준 구간(초) */
  readonly from: number;
  readonly to: number;
  readonly spawnEverySec: number;
  /** 파가 시작될 때 한꺼번에 나오는 수 */
  readonly burst: number;
  /** 이 파에서 동시에 살아 있는 상한 */
  readonly cap: number;
  /** 종류 비중 */
  readonly mix: Readonly<Partial<Record<Exclude<ZombieKind, 'boss'>, number>>>;
}

export interface UltParams {
  readonly sec: number;
  /** 오라·충격파·폭격 범위 / 들이받기는 몸 밖 여유 */
  readonly radius: number;
  /** 초당 피해(오라) 또는 한 번의 피해 */
  readonly power: number;
  readonly bossPower: number;
  /** 이동 속도 배율(0 이면 제자리) */
  readonly moveMul: number;
  /** 필살 중 플레이어가 떠 있는 높이 */
  readonly lift: number;
  /** 상승·정지·낙하가 끝나는 진행 비율(충격파·폭격) */
  readonly riseEnd: number;
  readonly holdEnd: number;
  readonly fallEnd: number;
  readonly waveSec: number;
  /** 폭격 간격 / 오라 입자 간격 / 보스 연속 타격 쿨다운 */
  readonly everySec: number;
  readonly blastR: number;
  /** 카메라 줌 배율(1 = 그대로) */
  readonly zoom: number;
  readonly stun: number;
  readonly push: number;
  readonly spinRate: number;
}

export interface UltTune {
  readonly effect?: UltEffect;
  readonly chargeSec?: number;
  readonly secMul?: number;
  readonly powerMul?: number;
  readonly radiusMul?: number;
}

const ULT_EFFECTS: Readonly<Record<UltEffect, UltParams>> = {
  spinAura: { sec: 4, radius: 36, power: 5, bossPower: 2.5, moveMul: 0.75, lift: 5, riseEnd: 0, holdEnd: 0, fallEnd: 0, waveSec: 0, everySec: 0.22, blastR: 0, zoom: 1, stun: 0, push: 55, spinRate: 14 },
  fireworkRain: { sec: 5, radius: 150, power: 3, bossPower: 3, moveMul: 0, lift: 56, riseEnd: 0.25, holdEnd: 0.85, fallEnd: 1, waveSec: 0, everySec: 0.17, blastR: 30, zoom: 0.62, stun: 0, push: 40, spinRate: 0 },
  shockwave: { sec: 3.8, radius: 100, power: 6, bossPower: 8, moveMul: 0, lift: 44, riseEnd: 0.38, holdEnd: 0.5, fallEnd: 0.62, waveSec: 0.55, everySec: 0, blastR: 0, zoom: 0.8, stun: 2.6, push: 150, spinRate: 0 },
  ram: { sec: 5, radius: 10, power: 99, bossPower: 5, moveMul: 1.9, lift: 0, riseEnd: 0, holdEnd: 0, fallEnd: 0, waveSec: 0, everySec: 0.5, blastR: 0, zoom: 0.9, stun: 0, push: 160, spinRate: 0 },
};

/** RIDE_MOTION 기준 기본 매핑 */
const ULT_BY_MOTION: Readonly<Record<RideMotion, UltEffect>> = {
  spin: 'spinAura',
  pendulum: 'spinAura',
  wheel: 'fireworkRain',
  drop: 'shockwave',
  track: 'ram',
  drive: 'ram',
};

/** 기구별 조정(없으면 기본값) */
const ULT_TUNE: Readonly<Partial<Record<RideKind, UltTune>>> = {
  carousel: { radiusMul: 1.15 },
  teacups: { secMul: 1.1, powerMul: 1.3, radiusMul: 0.85, chargeSec: 28 },
  chairSwing: { radiusMul: 1.25, powerMul: 0.85 },
  starFlyer: { effect: 'fireworkRain', secMul: 0.9, chargeSec: 40 },
  rocketSpinner: { secMul: 1.2, powerMul: 1.2, chargeSec: 32 },
  airplaneSpinner: { radiusMul: 1.2 },
  swingShip: { secMul: 1.3, radiusMul: 1.1 },
  ferris: { secMul: 1.2, chargeSec: 45 },
  dropTower: { chargeSec: 40 },
  coaster: { secMul: 1.2, chargeSec: 42 },
  kiddieCoaster: { secMul: 0.8, chargeSec: 28 },
  parkTrain: { secMul: 1.1 },
  boatRide: { radiusMul: 1.3 },
  waterSlide: { effect: 'shockwave', radiusMul: 0.8, powerMul: 0.8, chargeSec: 30 },
  bumperCars: { chargeSec: 30 },
};

export const ZOMBIE = {
  /** 처음에는 켜져 있다(Z 로 끄면 평화로운 저녁) */
  enabledDefault: true,
  warningSec: 3,
  /** audio 가 읽는 위협 단계(0 평화 · 1 한밤의 소동 · 2 보스) */
  threat: { calm: 0, fight: 1, boss: 2 } as const,
  /** 밤이 시작된 뒤 이 시간이 되면 새벽 */
  nightSec: 150,
  /** 보스가 나오는 시각 */
  bossAtSec: 120,
  /** 퍼레이드 끝(피날레) 뒤 자동으로 열기까지 */
  autoOpenDelaySec: 3,
  /** 퍼레이드가 끝나지 않아도 저녁이 시작된 뒤 이 시간이면 연다 */
  autoOpenFallbackSec: 240,
  dawn: { sec: 6, cardAfterSec: 2.2, cardMinSec: 2.5, cardMaxSec: 16, purifyStaggerSec: 0.07 },
  /** 동시에 살아 있는 좀비 상한(성능). 정화 연출 중인 것은 풀 여유로 따로 센다 */
  maxAlive: 36,
  poolExtra: 20,
  maxShots: 24,

  player: {
    hearts: 5,
    invulSec: 1,
    reviveInvulSec: 2,
    faintSec: 3,
    knockDrag: 7,
    blinkHz: 11,
    hurtFlashSec: 0.45,
    reviveClearR: 70,
    reviveStunSec: 1.4,
    /** 먹으면 하트가 차는 양 */
    eatHearts: 1,
  },

  shot: {
    everySec: 0.7,
    range: 95,
    speed: 240,
    lifeSec: 1.1,
    dmg: 1,
    radius: 2.2,
    homing: 7,
    lift: 7,
  },
  buff: {
    ultSec: 6,
    ultRateMul: 0.6,
    ultRangeMul: 1.25,
    candyRateMul: 0.75,
    candyRangeMul: 1.15,
  },

  enemies: {
    sleepy: { models: ['zombieVisitorA', 'zombieVisitorB'], hp: 2, speed: 15, touchKnock: 110, hitPush: 2, radiusFrac: 0.4, lampBurn: true },
    cat: {
      models: ['zombieCat'], hp: 1, speed: 56, touchKnock: 120, hitPush: 2, radiusFrac: 0.4, lampBurn: true,
      leap: { everySec: 3.4, triggerDist: 80, speedMul: 2.6, sec: 0.4, hop: 7 },
    },
    bear: { models: ['zombieBear'], hp: 6, speed: 9, touchKnock: 190, hitPush: 7, radiusFrac: 0.42, lampBurn: true },
    ghost: {
      models: ['mascotPenguin'], hp: 2, speed: 30, touchKnock: 100, hitPush: 4, radiusFrac: 0.4, lampBurn: true,
      blink: { everySec: 3.6, dist: 36 },
    },
    bomber: {
      models: ['mascotAlien'], hp: 2, speed: 26, touchKnock: 150, hitPush: 5, radiusFrac: 0.42, lampBurn: true,
      explode: { radius: 46, dmg: 3, stun: 1.5 },
    },
    splitter: {
      models: ['mascotBunny'], hp: 4, speed: 20, touchKnock: 125, hitPush: 3, radiusFrac: 0.42, lampBurn: true,
      splitCount: 2,
    },
    boss: {
      models: ['zombieBoss'], hp: 40, speed: 12, touchKnock: 210, hitPush: 0, radiusFrac: 0.42, lampBurn: false,
      stomp: { everySec: 5, warnSec: 1.2, radius: 46, knock: 190, shake: 2.4 },
    },
  } as Readonly<Record<ZombieKind, EnemyDef>>,
  /** 정화된 좀비가 돌아오는 방문객 모델 */
  cheerModels: ['visitorA', 'visitorB'] as readonly ModelId[],
  enemy: {
    separation: 0.9,
    slideMul: 0.9,
    pushDrag: 1,
    riseSec: 0.6,
    cheerSec: 1.3,
    hitFlashSec: 0.14,
    /** 플레이어에게 닿은 뒤 잠깐 멈칫하는 시간 */
    touchStunSec: 0.5,
    knockDrag: 6,
    /** 정면 팔 뻗기 흔들림 */
    wobbleAmp: 0.1,
    wobbleHz: 5,
  },

  waves: [
    { id: 1, from: 0, to: 40, spawnEverySec: 2.0, burst: 5, cap: 16, mix: { sleepy: 1 } },
    { id: 2, from: 40, to: 80, spawnEverySec: 1.55, burst: 5, cap: 24, mix: { sleepy: 0.42, cat: 0.24, ghost: 0.18, bomber: 0.16 } },
    { id: 3, from: 80, to: 120, spawnEverySec: 1.2, burst: 6, cap: 30, mix: { sleepy: 0.28, cat: 0.2, bear: 0.16, ghost: 0.14, bomber: 0.12, splitter: 0.1 } },
    { id: 4, from: 120, to: 150, spawnEverySec: 2.1, burst: 4, cap: 24, mix: { sleepy: 0.35, cat: 0.2, bear: 0.12, ghost: 0.13, bomber: 0.1, splitter: 0.1 } },
  ] as readonly WaveDef[],

  /** 밤 도중 터지는 돌발 변칙 이벤트 시각(초)과 수치 */
  twists: {
    atSec: [45, 75, 105] as readonly number[],
    rushCount: 4,
    showerCount: 3,
    showerRadius: 48,
    showerChargeFrac: 0.4,
    boardBurstR: 72,
    boardBurstDmg: 4,
    boardBurstStun: 1.8,
  },

  spawn: {
    /** 울타리 쪽 경계에서 안쪽으로 들어온 거리 */
    inset: 6,
    step: 64,
    /** 정문 앞(아래쪽 가운데)은 비운다 */
    gateGap: 150,
    /** 화면 밖으로 치는 여유 */
    offscreenPad: 28,
    tries: 14,
    jitterMin: 0.7,
    jitterMax: 1.3,
    /** 묘비 자리 — 가장자리 수풀 쪽 스폰 지점(장식으로 배치) */
    graves: [
      [120, 56], [330, 52], [670, 52], [880, 56], [52, 230], [52, 420],
      [948, 240], [948, 430], [948, 760], [52, 800], [140, 928], [860, 928],
    ] as readonly (readonly [number, number])[],
  },

  lamps: {
    radius: 30,
    /** 불빛 안 이동 속도 배율 */
    slowMul: 0.4,
    /** 불빛 안 초당 HP 감소 */
    dps: 0.5,
    /** 이 밝기 이상이어야 안전지대 */
    minLevel: 0.5,
    /** 꺼지기 전 깜빡이는 시간 */
    flickerSec: 2.5,
    flickerHz: 9,
    flickerDuty: 0.5,
    flickerLow: 0.1,
    flickerPhase: 0.41,
    /** 켜짐/꺼짐으로 변하는 속도(1/초) */
    fadeRate: 5,
    /** 정문(부활 지점) 둘레의 가로등은 꺼지지 않는다 */
    keepLitR: 160,
    /** [밤 경과 초, 꺼진 가로등 비율] — 이 표대로 점점 꺼진다 */
    schedule: [[0, 0], [30, 0], [50, 0.18], [80, 0.5], [110, 0.8], [150, 0.85]] as readonly (readonly [number, number])[],
    /** 경고 중 깜빡임 */
    warnFlickerHz: 7,
    warnDuty: 0.55,
    warnLow: 0.12,
    warnPhase: 0.37,
    /** 안전지대 표시 링의 선 밝기 */
    ringAlpha: 0.32,
    /** 꺼진 가로등 재점화(Space) */
    relightReach: 32,
    relightSec: 20,
    relightShockR: 68,
    relightDmg: 2,
    relightStun: 1.4,
    relightPush: 115,
  },

  dash: {
    sec: 0.22,
    cdSec: 2.6,
    speedMul: 2.6,
    pushR: 18,
    pushSpeed: 135,
    stunSec: 0.65,
    trailEverySec: 0.04,
  },

  drops: {
    max: 12,
    lifeSec: 14,
    chance: 0.28,
    bearChance: 1,
    pickupR: 15,
    magnetR: 88,
    magnetSpeed: 115,
    bobHz: 3.5,
    bobAmp: 3,
    lift: 6,
    ringR: 11,
    spreadSec: 7.5,
    spreadRateMul: 0.72,
    spreadAngle: 0.26,
    speedSec: 8,
    speedMul: 1.35,
    healChargeFrac: 0.35,
  },

  fever: {
    comboAt: 8,
    sec: 8,
    rateMul: 0.72,
    speedMul: 1.16,
    twinAngle: 0.14,
    comboDecaySec: 4.5,
  },

  crit: {
    every: 5,
    dmgMul: 2,
    splashR: 34,
    splashDmg: 1,
  },

  score: {
    purify: 100,
    boss: 1500,
    pickup: 150,
    relight: 200,
    critBonus: 50,
    comboStep: 0.15,
    popupSec: 0.95,
    popupRisePx: 36,
    popupMax: 16,
  },

  charge: {
    sec: 35,
    startMin: 0.3,
    startMax: 0.9,
    /** 필살 탑승이 가능한 거리는 기구 상호작용 거리(interact reach)를 쓴다 */
    ringR: 22,
    ringPulseHz: 1.6,
  },
  ult: {
    effects: ULT_EFFECTS,
    byMotion: ULT_BY_MOTION,
    tune: ULT_TUNE,
    /** 필살기로 잡은 콤보가 이어지는 시간 */
    comboSec: 2,
    comboBig: 3,
    comboPts: 2,
    rainQueueMax: 10,
    /** 폭격 불꽃 발사 속도(초당) */
    rainFireworks: 6,
  },

  visitors: {
    scaredCount: 9,
    /** 대피소에 숨은 방문객이 이 시간 뒤 안전하게 나와 길로 돌아간다(초) */
    hideSec: 10,
    /** 놀이기구에 태운 방문객이 내려 길로 돌아가기까지(초) */
    safeRideSec: 5,
    /** 위기 방문객이 모자라면 이 간격으로 새로 생긴다(초) */
    crisisEverySec: 7,
    /** 새 위기 방문객이 생기는 간격은 이 범위에서 무작위(초) */
    crisisGapMin: 2.5,
    crisisGapMax: 6,
    crisisFirstSec: 6,
    /** 위기 방문객마다 좀비에게 잡히지 않고 버티는 시간(초): 일부는 금방, 일부는 한참 */
    spreadStep: 0.6180339887,
    spreadSeedGap: 7,
    graceQuickFrac: 0.35,
    graceQuickMin: 0,
    graceQuickMax: 3,
    graceLongMin: 12,
    graceLongMax: 40,
    fearR: 75,
    fleeSpeed: 38,
    arriveDist: 5,
    lureR: 38,
    catchR: 5,
    fleeTimeoutSec: 14,
    returnSpeed: 24,
    returnArrive: 3,
    /** 대피소로 숨은 방문객 말풍선 높이 */
    bubbleLift: 26,
    /** 위기에 처한 방문객 구출 → 놀이기구 탑승 대피 */
    rescueR: 22,
    escortMax: 3,
    escortSpeed: 64,
    escortGap: 14,
    rideSavePts: 300,
    rideChargeFrac: 0.25,
    safeRideLift: 10,
    safeRideOrbitR: 12,
    rescueRingR: 13,
    emergeRingR: 12,
  },

  result: {
    savedPts: 30,
    purifyPts: 3,
    bossPts: 60,
    faintPts: -45,
    /** 별 2개·3개가 되는 점수(1개는 새벽까지 버틴 기본) */
    starAt: [190, 320] as readonly number[],
  },

  hud: { percent: 100 },
  hint: { firstSec: 25 },

  fx: {
    flashMax: 0.95,
    mistMax: 16,
    mistEverySec: 0.5,
    mistLife: 6,
    mistDrift: 6,
    mistScale: 3.8,
    mistAlpha: 0.16,
    mistLift: 3,
    mistRadius: 140,
    zombieGlowScale: 2.5,
    zombieGlowAlpha: 0.55,
    shakeDecay: 7,
    shakeHz: 53,
    hurtShake: 1.2,
    shockShake: 3.2,
    bossSpawnShake: 3,
    /** 정화 때 터지는 하트 개수 배율(보스는 큰 폭죽) */
    bossHearts: 5,
    ringStroke: 1.4,
    ringMinLevel: 0.05,
    ringPulse: 3,
    readyAlpha: 0.7,
    chargingAlpha: 0.28,
    warnAlpha: 0.8,
    warnFill: 0.35,
    auraHz: 12,
    auraAlpha: 0.75,
    blastGrow: 3,
    ramSeat: 2,
    stompSquash: 0.12,
    hitPop: 0.18,
    stunWobble: 0.5,
    stunWobbleHz: 30,
    shotSpin: 8,
    shotShadow: 0.4,
    leapShadow: 0.6,
    ringFillAlpha: 0.12,
    /** 필살 오라 링 반지름 흔들림 */
    auraWobble: 0.06,
  },
} as const;

export type ZombieConfig = typeof ZOMBIE;
