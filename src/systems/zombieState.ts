// 한밤의 소동 상태 타입과 생성. 로직은 zombie*.ts 가 이 상태를 갱신한다(DOM·캔버스 없음).
import type { DropKind, RideKind, ThreatLevel, UltEffect, ZombieKind } from '../config/balance';
import type { ModelId } from '../models';
import type { Bounds, Circle } from './collision';
import type { ZombieFlow } from './zombieMode';
import type { PathLine } from './path';
import type { Rng } from './rng';
import type { Visitor } from './visitors';

export type { DropKind, ThreatLevel, UltEffect, ZombieKind };

export interface ZombieResult {
  /** 새벽에 안전했던 겁먹은 방문객 / 전체 */
  readonly saved: number;
  readonly total: number;
  readonly purified: number;
  readonly faints: number;
  readonly bossDown: boolean;
  readonly score: number;
  readonly stars: number;
}

/** gameplay → audioLink 로 나가는 이벤트(운영자가 오디오에 연결) */
export type ZombieEvent =
  | { readonly type: 'zombieStart' }
  | { readonly type: 'waveStart'; readonly wave: number }
  | { readonly type: 'zombieHit' }
  | { readonly type: 'purify'; readonly x: number; readonly y: number; readonly pts?: number }
  | { readonly type: 'playerHurt' }
  | { readonly type: 'faint' }
  | { readonly type: 'revive' }
  | { readonly type: 'ultimate'; readonly ride: RideKind }
  | { readonly type: 'bossSpawn' }
  | { readonly type: 'bossStomp' }
  | { readonly type: 'dawn'; readonly result: ZombieResult }
  | { readonly type: 'notice'; readonly text: string }
  | { readonly type: 'dash'; readonly x?: number; readonly y?: number }
  | { readonly type: 'pickup'; readonly kind: DropKind; readonly x?: number; readonly y?: number }
  | { readonly type: 'fever'; readonly x?: number; readonly y?: number }
  | { readonly type: 'relight'; readonly x?: number; readonly y?: number }
  | { readonly type: 'crit'; readonly x: number; readonly y: number }
  | { readonly type: 'rescue'; readonly x: number; readonly y: number }
  | { readonly type: 'rideSave'; readonly x: number; readonly y: number; readonly count: number; readonly pts: number }
  | { readonly type: 'twist'; readonly kind: 'rush' | 'shower' | 'blackout' };

/** 시각 효과 훅(파티클·화면 흔들림). 순수 로직은 이것만 호출한다 */
export interface ZFx {
  heart(x: number, y: number, lift: number, big: boolean): void;
  star(x: number, y: number, lift: number): void;
  /** 솟아오르는 먼지·반짝이 */
  puff(x: number, y: number): void;
  shake(amp: number): void;
}

export interface ZCtx {
  readonly rng: Rng;
  readonly fx: ZFx;
  emit(e: ZombieEvent): void;
  readonly colliders: readonly Circle[];
  readonly bounds: Bounds;
  /** 화면 밖으로 치는 거리(스폰 최소 거리) */
  readonly screenR: number;
  /** 부활 지점(정문 앞) */
  readonly revive: { readonly x: number; readonly y: number };
  /** 대피소(식당·푸드트럭) 위치 */
  readonly shelters: readonly { readonly x: number; readonly y: number }[];
  readonly loop: PathLine;
  readonly visitors: readonly Visitor[];
}

export type EnemyPhase = 'rising' | 'chase' | 'cheer';

export interface Enemy {
  alive: boolean;
  kind: ZombieKind;
  variant: number;
  phase: EnemyPhase;
  x: number;
  y: number;
  /** 넉백 속도 */
  vx: number;
  vy: number;
  yaw: number;
  hp: number;
  maxHp: number;
  /** 모델 폭 기반 충돌 반지름 */
  r: number;
  stunT: number;
  hitT: number;
  /** 나이(초) — 애니메이션 위상 */
  age: number;
  moving: boolean;
  /** 이번 프레임 가로등 불빛 안인지 */
  lit: boolean;
  /** 점프·발구르기 쿨다운과 진행 */
  actT: number;
  actLeft: number;
  lift: number;
  /** 정화된 뒤 보여 줄 방문객 모델과 남은 시간 */
  cheerModel: ModelId;
  cheerT: number;
  /** 잡힌 방문객이면 그 번호(없으면 -1) */
  fromVisitor: number;
  /** 새벽에 순서대로 정화되기까지(초, 0 이하면 해당 없음) */
  purifyIn: number;
  /** 보스 충격파 예고 진행(0 이면 아님) */
  stompWarn: number;
}

export interface Shot {
  alive: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  /** 쫓는 좀비 번호(없으면 -1) */
  target: number;
  dmg: number;
  spin: number;
  crit: boolean;
}

export interface Lamp {
  readonly id: string;
  readonly x: number;
  readonly y: number;
  /** 꺼지는 순서(0~1). 낮을수록 먼저 꺼진다 */
  rank: number;
  /** 밤 경과 초 중 꺼지는 시각(Infinity = 안 꺼짐) */
  offAt: number;
  /** 정문 둘레라 항상 켜져 있다 */
  keep: boolean;
  /** 지금 밝기(0~1, 렌더가 읽는다) */
  level: number;
  /** 플레이어가 수동으로 다시 켠 남은 시간(초) */
  relightT: number;
}

export interface Drop {
  alive: boolean;
  kind: DropKind;
  x: number;
  y: number;
  life: number;
  age: number;
}

export interface Charge {
  readonly id: string;
  readonly kind: RideKind;
  readonly x: number;
  readonly y: number;
  charge: number;
  chargeSec: number;
}

export interface Ultimate {
  active: boolean;
  rideId: string;
  kind: RideKind;
  effect: UltEffect;
  t: number;
  dur: number;
  /** 시작 위치(기구 앞) */
  x: number;
  y: number;
  /** 필살 중 플레이어가 떠 있는 높이(렌더·충돌이 읽는다) */
  lift: number;
  radius: number;
  power: number;
  bossPower: number;
  /** 충격파가 지금까지 퍼진 반지름 */
  waveR: number;
  /** 충격이 일어났는지 */
  impacted: boolean;
  tick: number;
  rainT: number;
  bossCd: number;
  /** 폭격이 마지막으로 터진 곳(렌더 링용) */
  blasts: { x: number; y: number; age: number }[];
  /** 폭격 불꽃(화면 공간)을 쏠 차례가 된 수 — 월드가 fireworks 에 넘긴다 */
  pendingFireworks: number;
}

export type VisitorZState = 'walk' | 'flee' | 'hidden' | 'zombie' | 'return' | 'escort' | 'safeRide';

export interface VisitorZ {
  readonly id: number;
  /** 겁먹은 방문객인가(아니면 그냥 걷는다) */
  scared: boolean;
  state: VisitorZState;
  /** 좀비에게 잡힌 적이 있는지 — 구한 수에서 빠진다 */
  caught: boolean;
  fleeT: number;
  /** 좀비에게 잡히지 않고 버티는 남은 시간(초) — 사람마다 다르다 */
  graceT: number;
  shelter: number;
  /** 안전하게 태워 준 놀이기구 id(없으면 '') */
  rideId: string;
  /** 위기가 끝나 길로 돌아가는 중 — 도착하면 위기 목록에서 빠지고 새 위기 방문객이 뽑힌다 */
  done: boolean;
}

export interface Fighter {
  hearts: number;
  invulT: number;
  /** 기절 남은 시간(0 이면 아님) */
  faintT: number;
  fireT: number;
  buffT: number;
  /** 넉백 속도 */
  kx: number;
  ky: number;
  hurtFlashT: number;
  /** 별사탕 대시 남은 시간 / 쿨다운 / 방향 / 트레일 타이머 */
  dashT: number;
  dashCd: number;
  dashDx: number;
  dashDy: number;
  dashTrailT: number;
  /** 드롭 버프: 3방향 솜사탕 / 풍선 스피드+자석 / 시티팝 피버 */
  spreadT: number;
  speedT: number;
  feverT: number;
  /** 발사 횟수(5발마다 황금 크리티컬 별사탕) */
  shotCount: number;
  /** 놀이기구 일반 탑승 중인가(좀비가 건드릴 수 없음) */
  riding: boolean;
  /** 높이 점프 중인가(좀비 위로 뛰어넘기) */
  airborne: boolean;
}

export interface ZombieStats {
  purified: number;
  faints: number;
  hurts: number;
  ultimates: number;
  bossDown: boolean;
  combo: number;
  comboT: number;
  bestCombo: number;
  score: number;
  /** 위기에서 벗어나 길로 돌아간 방문객 누계(대피소 · 놀이기구 · 정화) — 위기 방문객은 계속 새로 생긴다 */
  recycled: number;
  /** 다음 위기 방문객이 생길 때까지(초) */
  crisisT: number;
}

export interface ZombieGame {
  flow: ZombieFlow;
  fighter: Fighter;
  enemies: Enemy[];
  shots: Shot[];
  drops: Drop[];
  lamps: Lamp[];
  lampById: Map<string, Lamp>;
  walkers: Visitor[];
  charges: Charge[];
  ult: Ultimate;
  vis: VisitorZ[];
  stats: ZombieStats;
  /** 다음 스폰까지 */
  spawnT: number;
  /** 지금 파(1~3, 4 = 보스) — 밤이 아니면 0 */
  wave: number;
  bossSpawned: boolean;
  /** 보스 슬롯(없으면 -1) */
  bossIdx: number;
  result: ZombieResult | null;
  /** 화면 흔들림 세기(px) */
  shake: number;
  threat: ThreatLevel;
  mistT: number;
  /** 새벽 연출 시작 후 정화 예약이 끝났는지 */
  dawnPurged: boolean;
  /** 부활 연출 알림용 타이머 */
  noticeT: number;
  /** 이미 발동한 변칙 이벤트 단계 수 */
  twistIdx: number;
}

export type ZombieModel = ModelId;

export const emptyUlt = (): Ultimate => ({
  active: false,
  rideId: '',
  kind: 'carousel',
  effect: 'spinAura',
  t: 0,
  dur: 0,
  x: 0,
  y: 0,
  lift: 0,
  radius: 0,
  power: 0,
  bossPower: 0,
  waveR: 0,
  impacted: false,
  tick: 0,
  rainT: 0,
  bossCd: 0,
  blasts: [],
  pendingFireworks: 0,
});
