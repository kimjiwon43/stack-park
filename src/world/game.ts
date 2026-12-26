// 게임 상태와 한 프레임 갱신. DOM·렌더를 모른다(순수) — 렌더·UI·사운드는 상태와 events 만 읽는다.
import { queueSlot, rideSeats } from '../systems/queue';
import { BALANCE, FOOD_SPOTS, LAYOUT,
  RIDE_SEAT_LAYOUT,
  ZOO,
  MATH,
  RIDE_MOTION,
  type DriveRide,
  type DropRide,
  type FoodItemDef,
  type FoodSpotDef,
  type InteractKind,
  type ParadeTheme,
  type PendulumRide,
  type RideDef,
  type RideKind,
  type RideMotion,
  type ThreatLevel,
  type WheelRide,
} from '../config/balance';
import { PALETTE } from '../config/palette';
import { tr } from '../i18n';
import { MODELS, type ModelId } from '../models';
import { createCamera, updateCamera, type Camera } from '../systems/camera';
import { clampBounds, resolveCircles } from '../systems/collision';
import { NEXT_PHASE, createDayCycle, skipPhase, tickDayCycle, type DayCycle, type Phase } from '../systems/dayCycle';
import type { Intent } from '../systems/intent';
import type { Look } from '../systems/stamps';
import { nearestInteractable, type Interactable } from '../systems/interact';
import { createLight, stepLight, targetLight, type Light } from '../systems/lighting';
import { approachAngle, clamp, facingYaw, lerp, screenToWorld, wrapAngle } from '../systems/mathx';
import { createParade, paradeLabel, paradeMembers, paradeShowing, tickParade, type Parade, type ParadeMember } from '../systems/parade';
import { tickRemotes, type RemotePlayer } from '../systems/online';
import { altIndex, createTrail, planBoarding, recordTrail, resetTrail, ringSlot, rowCell, trailPoint, waitSpot, type Pt2, type Trail } from '../systems/party';
import { createParticles, pop, spawn, tickParticles, type ParticlePool, type PopId } from '../systems/particles';
import { createFireworks, queueFinale, tickFireworks, type FireworkShow } from '../systems/fireworks';
import { createRng, type Rng } from '../systems/rng';
import { board, eatingMode, gatedMove, queueMode, requestAlight, tickMode, walking, type PlayerMode } from '../systems/ride';
import { nearestS, sampleTrack, type TrackSample } from '../systems/track';
import { createVisitors, tickVisitors, type Visitor, type WatchTarget } from '../systems/visitors';
import { createZombieGame } from '../systems/zombie';
import { paradeEnded } from '../systems/zombieMode';
import type { ZombieGame, ZombieEvent } from '../systems/zombieState';
import { PARK } from './layout';
import { ULT_VEHICLE, ULT_VEHICLE_DEFAULT, blockSkip, lampSpots, updateZombieWorld, zombieInteract, zombieOn, zombieWalkers } from './zombieWorld';

export type StandKind = 'balloon' | 'cottonCandy' | 'iceCream';
/** 손에 든 것: 풍선·솜사탕 또는 푸드트럭 음식 모델 */
export type Held = 'balloon' | 'cottonCandy' | ModelId | null;
/** 손에 들 수 있는 것(빈 손이 아닌 값) */
export type HeldId = Exclude<Held, null>;

/** 연출 훅: art-director·sound-designer 가 여기에 붙는다(feedback-for-every-action) */
export type GameEvent =
  | { readonly type: 'phase'; readonly phase: Phase }
  | { readonly type: 'paradeStart'; readonly theme: ParadeTheme; readonly label: string }
  | { readonly type: 'paradeEnd' }
  | { readonly type: 'paradeShow' }
  | { readonly type: 'fireworkLaunch' | 'fireworkBurst' }
  | { readonly type: 'board' | 'seated' | 'alight' | 'landed'; readonly ride: RideKind; readonly x: number; readonly y: number }
  | { readonly type: 'stand'; readonly stand: StandKind; readonly x: number; readonly y: number }
  | { readonly type: 'order'; readonly food: string; readonly x: number; readonly y: number }
  /** food = 화면에 쓰는 이름, plate = 식당 접시 요리인가(트럭 간식이면 false) */
  | { readonly type: 'eat'; readonly food: string; readonly plate: boolean; readonly x: number; readonly y: number }
  /** species = 동물 모델 id, animal = 화면에 쓰는 이름 */
  | { readonly type: 'pet'; readonly species: string; readonly animal: string; readonly x: number; readonly y: number }
  | { readonly type: 'feed'; readonly species: string; readonly animal: string; readonly left: number }
  | { readonly type: 'bump'; readonly mine: boolean; readonly x: number; readonly y: number }
  | { readonly type: 'netInvite'; readonly to: string; readonly rideId: string; readonly rideName: string }
  | { readonly type: 'netAccept'; readonly to: string; readonly rideId: string }
  | { readonly type: 'netDecline'; readonly to: string }
  /** 같이 타기 모집: 동행이 늘었다(count=현재 동행 수) / 탑승 결과(boarded=탄 동행 수, waiting=자리가 없어 남은 동행 수) */
  | { readonly type: 'partyJoin'; readonly count: number }
  | { readonly type: 'partyBoard'; readonly boarded: number; readonly waiting: number }
  | { readonly type: 'notice'; readonly text: string }
  /** 한밤의 소동(ZOMBIE.md) — 이벤트만 내보낸다. 오디오는 audioLink 가 연결 */
  | ZombieEvent;

export interface PlayerState {
  x: number;
  y: number;
  yaw: number;
  /** 바닥에서의 높이(층) */
  lift: number;
  vz: number;
  /** 남은 연속 점프 횟수(방방 뛰기) */
  jumpsLeft: number;
  bob: number;
  moving: boolean;
  squashT: number;
  /** 손에 든 것들(풍선·솜사탕·음식 각각 하나씩 동시에 가능) */
  held: HeldId[];
  /** 찻잔 자전 각도 */
  spin: number;
  /** 탑승 시작 위치·ride 기준 좌석 각도 */
  fromX: number;
  fromY: number;
  seatRel: number;
}

export interface RideState {
  readonly id: string;
  readonly kind: RideKind;
  readonly motion: RideMotion;
  readonly x: number;
  readonly y: number;
  readonly r: number;
  yaw: number;
  spin: number;
  occupied: boolean;
  /** 트랙 정류장의 경로 거리 */
  readonly s0: number;
  /** 트랙 차량이 지난 거리 */
  tPassed: number;
}

/** 렌더가 그리는 움직이는 부분(차량·좌석 링·배) */
export interface Vehicle {
  readonly model: ModelId;
  readonly x: number;
  readonly y: number;
  readonly yaw: number;
  readonly lift: number;
  /** 포즈 프레임(모델 프레임 직접 지정). -1 이면 시간 애니메이션 */
  readonly frame: number;
  /** 크기 배율(없으면 1). 롤러코스터 차량을 크게 그릴 때 */
  readonly sxy?: number;
  readonly sz?: number;
}

export interface Prompt {
  readonly kind: InteractKind | 'alight';
}

/** 다른 사람이 보낸 같이타기 요청 */
export interface RideInvite {
  readonly fromId: string;
  readonly fromName: string;
  readonly rideId: string;
  readonly rideName: string;
  /** 남은 시간(초) */
  t: number;
}

/** 내가 보낸 같이타기 요청 */
export interface InviteOut {
  readonly toId: string;
  readonly toName: string;
  readonly rideId: string;
  readonly rideName: string;
  t: number;
}

/** 범퍼카 경기장의 NPC 차 한 대(위치·속도·넉백) */
export interface BumperCar {
  x: number;
  y: number;
  yaw: number;
  vx: number;
  vy: number;
  /** 이번에 향하는 방향 */
  aim: number;
  /** 플레이어를 쫓는 남은 시간 */
  chaseT: number;
  /** 새 목표를 고르기까지 남은 시간 */
  thinkT: number;
  /** 부딪힘 쿨다운 */
  cd: number;
  /** 부딪힌 뒤 튀어오르는 높이 */
  hop: number;
}

/** 범퍼카 미니게임 상태: 서로 밀치고 피하면서 점수를 겨룬다 */
export interface BumperGame {
  readonly npc: BumperCar[];
  /** 내가 들이받은 횟수 */
  hits: number;
  /** 내가 맞은 횟수 */
  taken: number;
  /** 내 넉백 속도 */
  vx: number;
  vy: number;
  /** 지금 경기가 도는 중인지(타고 있는 동안) */
  live: boolean;
}

/** 테이블에 앉아 먹는 중인 한 그릇 */
export interface Meal {
  readonly item: FoodItemDef;
  /** 앉는 자리 */
  readonly x: number;
  readonly y: number;
  readonly yaw: number;
  readonly fromX: number;
  readonly fromY: number;
  /** 접시 요리인가 */
  readonly plate: boolean;
  /** 테이블 위 음식 높이 */
  readonly lift: number;
}

/** 동행의 상태: 대열로 따라온다 · 놀이기구 좌석에 앉아 있다 · 정원이 차서 놀이기구 옆에서 기다린다 */
export type BuddyStatus = 'follow' | 'seated' | 'waiting';

/** NPC 동행(같이 놀이기구 타자고 물어봐서 데리고 다니는 방문객). 모집 순서대로 party 에 쌓인다 */
export interface BuddyState {
  visitorId: number;
  say: string;
  sayT: number;
  /** 마지막으로 말한 시각(게임 시간). HUD 는 가장 최근에 말한 사람의 말풍선만 보여 준다 */
  saidAt: number;
  status: BuddyStatus;
  /** 앉은 좌석 번호(0 = 나, 동행은 1부터 서로 다르게). 앉아 있지 않으면 -1 */
  seat: number;
  /** 앉아 있는 동안의 높이(렌더가 읽는다) */
  lift: number;
  /** 승차 보간 시작점 */
  fromX: number;
  fromY: number;
  /** 못 탔을 때 대기 순번 */
  waitSlot: number;
}

export interface Game {
  timeSec: number;
  cycle: DayCycle;
  light: Light;
  camera: Camera;
  player: PlayerState;
  mode: PlayerMode;
  rides: RideState[];
  vehicles: Vehicle[];
  visitors: Visitor[];
  parade: Parade;
  paradeMembers: ParadeMember[];
  particles: ParticlePool;
  rng: Rng;
  events: GameEvent[];
  prompt: Prompt | null;
  /** 가장 가까운 상호작용 대상 */
  nearest: Interactable | null;
  paradeSeen: Set<number>;
  /** F: 공원 전체 보기(퍼레이드 관람) */
  overview: boolean;
  /** 시작 화면 연출: 0이면 꺼짐, 양수면 저녁 퍼레이드를 이 배율로 비춘다 */
  titleZoom: number;
  confettiT: number;
  noteT: number;
  /** 공연 중 별 입자 타이머 */
  showPopT: number;
  fireflyT: number;
  /** 마지막으로 탄 놀이기구(하차 이벤트용) */
  lastRide: RideKind;
  fireworks: FireworkShow;
  /** 범퍼카 미니게임 상태 */
  bumper: BumperGame;
  /** 지금 먹고 있는 한 그릇(없으면 null) */
  meal: Meal | null;
  /** 오늘 먹은 것(HUD 아이콘 줄) */
  eatenToday: FoodItemDef[];
  /** 식당별 다음 메뉴 순서 */
  menuIndex: Record<string, number>;
  /** 먹는 동안 하트 팝 타이머 */
  eatPopT: number;
  /** 온라인으로 같이 놀고 있는 다른 사람들 */
  remotes: RemotePlayer[];
  /** 온라인 서버에 붙어 있는지 */
  netOn: boolean;
  /** 받은 같이타기 요청(수락 대기) */
  invite: RideInvite | null;
  /** 보낸 같이타기 요청 */
  inviteOut: InviteOut | null;
  /** 내 머리 위 말풍선(채팅·안내) */
  say: { text: string; t: number } | null;
  /** NPC 방문객이 내 대화에 대답하는 말풍선 */
  npcSay: { visitorId: number; text: string; t: number } | null;
  /** NPC 동행 파티(모집 순서). 모집 인원 상한은 없다 */
  party: BuddyState[];
  /** 동행이 따라오는 내가 지나온 길 */
  trail: Trail;
  /** 못 탄 동행이 번갈아 말하는 타이머·순번 */
  partyWait: { t: number; i: number };
  /** 들고 있는 동물 먹이 수 */
  feed: number;
  /** 화면(안쪽 캔버스) 크기. 불꽃이 화면 공간이라 렌더가 알려 준다 */
  view: { w: number; h: number };
  /** 한밤의 소동 상태(모드·하트·좀비·가로등·필살기·방문객) */
  zombie: ZombieGame;
  /** audio 가 읽는 위협 단계: 0 평화 · 1 한밤의 소동 · 2 보스 */
  threat: ThreatLevel;
  /** 스탬프북 선물로 착용한 꾸미기 */
  look: Look;
  /** 반짝이 발자국 타이머 */
  trailT: number;
}

const RIDE_KINDS: ReadonlySet<InteractKind> = new Set<InteractKind>(Object.keys(RIDE_MOTION) as RideKind[]);
const STAND_KINDS: ReadonlySet<InteractKind> = new Set<InteractKind>(['balloon', 'cottonCandy', 'iceCream']);
const FOOD_KINDS: ReadonlySet<InteractKind> = new Set<InteractKind>(['cafe', 'truck', 'picnic']);

const FOOD_BY_ID = new Map<string, FoodSpotDef>(FOOD_SPOTS.map((s) => [s.id, s]));
/** 상호작용 지점 id(zooDeer·animalDeer) → 그 동물. 울타리 밖 지점은 같은 이름의 동물로 잇는다 */
const animalOf = (spotId: string) => ZOO.animals.find((a) => a.id === spotId || a.id === spotId.replace(/^zoo/, 'animal'));
/** 푸드트럭 음식 모델 → 메뉴 정보(피크닉 테이블에서 손에 든 음식을 먹을 때) */
const HAND_FOOD = new Map<ModelId, FoodItemDef>();
for (const s of FOOD_SPOTS) if (s.kind === 'truck') for (const m of s.menu ?? []) HAND_FOOD.set(m.model, m);

const cfgOf = (ride: RideState): RideDef => BALANCE.rides[ride.kind];

/** 손에 푸드트럭 음식을 들고 있는가 */
export const holdsSnack = (g: Game): boolean => g.player.held.some((h) => HAND_FOOD.has(h as ModelId));

export function createGame(): Game {
  const rng = createRng();
  const sp = LAYOUT.spawn;
  const rides: RideState[] = [];
  for (const it of PARK.interactables) {
    if (!RIDE_KINDS.has(it.kind)) continue;
    const o = PARK.objects.find((x) => x.id === it.id);
    if (!o) continue;
    const kind = it.kind as RideKind;
    const cfg = BALANCE.rides[kind];
    const track = cfg.motion === 'track' ? PARK.tracks[cfg.track] : null;
    rides.push({
      id: o.id,
      kind,
      motion: cfg.motion,
      x: o.x,
      y: o.y,
      r: o.r,
      yaw: o.yaw,
      spin: 0,
      occupied: false,
      s0: track ? nearestS(track.path, o.x, o.y) : 0,
      tPassed: 0,
    });
  }
  const g: Game = {
    timeSec: 0,
    cycle: createDayCycle(),
    light: createLight('day'),
    camera: { ...createCamera(sp.x, sp.y), zoom: BALANCE.camera.startZoom },
    player: { x: sp.x, y: sp.y, yaw: sp.yaw, lift: 0, vz: 0, jumpsLeft: BALANCE.player.maxJumps, bob: 0, moving: false, squashT: 0, held: [], spin: 0, fromX: sp.x, fromY: sp.y, seatRel: 0 },
    mode: walking(),
    rides,
    vehicles: [],
    visitors: createVisitors(LAYOUT.visitors, PARK.loop, rng),
    parade: createParade(PARK.paradePath),
    paradeMembers: [],
    particles: createParticles(),
    rng,
    events: [],
    prompt: null,
    nearest: null,
    paradeSeen: new Set<number>(),
    overview: false,
    titleZoom: 0,
    confettiT: 0,
    noteT: 0,
    showPopT: 0,
    fireflyT: 0,
    lastRide: 'carousel',
    fireworks: createFireworks(),
    bumper: { npc: [], hits: 0, taken: 0, vx: 0, vy: 0, live: false },
    remotes: [],
    netOn: false,
    invite: null,
    inviteOut: null,
    say: null,
    npcSay: null,
    party: [],
    trail: createTrail(),
    partyWait: { t: 0, i: 0 },
    feed: 0,
    meal: null,
    eatenToday: [],
    menuIndex: {},
    eatPopT: 0,
    view: { w: BALANCE.view.targetW, h: BALANCE.view.targetH },
    zombie: createZombieGame({
      rng,
      rides: rides.map((r) => ({ id: r.id, kind: r.kind, x: r.x, y: r.y })),
      lamps: lampSpots(),
      visitorCount: LAYOUT.visitors.length,
      revive: sp,
    }),
    threat: 0,
    look: { hat: null, balloon: false, trail: false, gold: false },
    trailT: 0,
  };
  // 범퍼카 NPC 차량을 처음 위치에 세워 둔다(타기 전에는 경기장을 빙글빙글 돈다)
  const drive = rides.find((r) => r.kind === 'bumperCars');
  if (drive) seedBumper(g.bumper, drive, BALANCE.rides.bumperCars as DriveRide);
  return g;
}

const rideById = (g: Game, id: string): RideState | undefined => g.rides.find((r) => r.id === id);

// ── 놀이기구 동작별 계산 ──────────────────────────────
/** 드롭 타워 좌석 높이: 상승 → 정지 → 낙하 → 튕김 */
function dropLift(cfg: DropRide, t: number): number {
  if (t < cfg.riseSec) {
    const u = t / cfg.riseSec;
    return cfg.topLift * u * u * (MATH.three - MATH.two * u);
  }
  const fallAt = cfg.riseSec + cfg.holdSec;
  if (t < fallAt) return cfg.topLift;
  if (t < fallAt + cfg.fallSec) {
    const u = (t - fallAt) / cfg.fallSec;
    return cfg.topLift * (1 - u * u);
  }
  const bt = t - fallAt - cfg.fallSec;
  return Math.abs(Math.sin(bt * MATH.three)) * cfg.bounceAmp * Math.exp(-bt * MATH.two);
}

/** 바이킹 진자 각도(rad) */
const pendulumAngle = (cfg: PendulumRide, t: number): number =>
  cfg.maxAngle * Math.sin((MATH.tau * t) / cfg.periodSec);

interface Seat {
  x: number;
  y: number;
  lift: number;
  yaw: number;
  ex: number;
  ey: number;
}

/** 좌석 번호 → 놀이기구 위 자세(위치·높이·방향)와 하차 지점. 0 번은 나, 동행은 1 번부터 */
function seatAt(g: Game, ride: RideState, slot: number, riding: boolean, rideT: number): Seat {
  const p = g.player;
  const cfg = cfgOf(ride);
  const lay = RIDE_SEAT_LAYOUT[ride.kind];
  const exitR = ride.r + cfg.exitPad;

  if (cfg.motion === 'spin') {
    const rs = ringSlot(slot, cfg.seatRadius, lay.kind === 'ring' ? lay.spacing : cfg.seatRadius, lay.kind === 'ring' ? lay.layerGap : 0);
    const a = ride.yaw + p.seatRel + rs.angle;
    // 이웃 좌석은 위아래가 엇갈려 출렁인다
    const phase = Math.abs(rs.step) % MATH.two === 1 ? MATH.pi : 0;
    const bob = riding ? Math.sin(rideT * cfg.bobRate + phase) * cfg.bobAmp : 0;
    const pulse = riding ? Math.max(0, Math.sin(rideT * cfg.bobRate * MATH.half + phase)) * cfg.liftPulse : 0;
    const yaw = ride.kind === 'teacups' ? a + p.spin : a;
    return {
      x: ride.x + Math.cos(a) * rs.radius,
      y: ride.y + Math.sin(a) * rs.radius,
      lift: cfg.seatLift + bob + pulse,
      yaw,
      ex: ride.x + Math.cos(a) * exitR,
      ey: ride.y + Math.sin(a) * exitR,
    };
  }

  if (cfg.motion === 'wheel') {
    const def = MODELS.ferrisWheel.frames[0];
    const hub = (def?.h ?? 0) * cfg.hubFrac;
    const rad = (def?.w ?? 0) * cfg.radiusFrac;
    const prog = Math.min(1, rideT / cfg.rideSec);
    // 칸마다 한 명씩: 바퀴 둘레에 균등하게 떨어져 앉는다
    const theta = cfg.startAngle + MATH.tau * cfg.revolutions * prog + (altIndex(slot) * MATH.tau) / rideSeats(ride.kind);
    const off = Math.cos(theta) * rad;
    const cs = Math.cos(ride.yaw);
    const sn = Math.sin(ride.yaw);
    const lift = Math.max(0, hub + Math.sin(theta) * rad - cfg.cabinDrop);
    const exitD = (def?.d ?? 0) * MATH.half + cfg.exitPad;
    const spread = altIndex(slot) * (lay.kind === 'cabins' ? lay.exitGap : 0);
    return { x: ride.x + cs * off, y: ride.y + sn * off, lift, yaw: ride.yaw, ex: ride.x - sn * exitD + cs * spread, ey: ride.y + cs * exitD + sn * spread };
  }

  if (cfg.motion === 'pendulum') {
    const rows = lay.kind === 'rows' ? lay : null;
    const cell = rowCell(slot, rideSeats(ride.kind), 1, rows?.cols ?? 1, rows?.colGap ?? 0);
    const along = altIndex(cell.row) * (rows?.rowGap ?? 0);
    const th = pendulumAngle(cfg, rideT);
    const sway = Math.sin(th) * cfg.hangLen + Math.cos(th) * along;
    const dirX = Math.cos(ride.yaw);
    const dirY = Math.sin(ride.yaw);
    const side = ride.yaw + MATH.halfPi;
    const sx = Math.cos(side);
    const sy = Math.sin(side);
    return {
      x: ride.x + dirX * sway + sx * cell.lateral,
      y: ride.y + dirY * sway + sy * cell.lateral,
      lift: Math.max(0, cfg.pivotLift - Math.cos(th) * cfg.hangLen + cfg.seatLift + Math.sin(th) * along),
      yaw: ride.yaw,
      ex: ride.x + sx * exitR + dirX * along,
      ey: ride.y + sy * exitR + dirY * along,
    };
  }

  if (cfg.motion === 'drop') {
    const rs = ringSlot(slot, cfg.seatRadius, lay.kind === 'ring' ? lay.spacing : cfg.seatRadius, lay.kind === 'ring' ? lay.layerGap : 0);
    const lift = riding ? dropLift(cfg, rideT) : 0;
    const a = ride.yaw + p.seatRel + rs.angle;
    return {
      x: ride.x + Math.cos(a) * rs.radius,
      y: ride.y + Math.sin(a) * rs.radius,
      lift: lift + cfg.seatLift,
      yaw: a,
      ex: ride.x + Math.cos(a) * exitR,
      ey: ride.y + Math.sin(a) * exitR,
    };
  }

  if (cfg.motion === 'track') {
    const rows = lay.kind === 'rows' ? lay : null;
    const cell = rowCell(slot, rideSeats(ride.kind), cfg.cars, rows?.cols ?? 1, rows?.colGap ?? 0);
    const tmp: TrackSample = { x: 0, y: 0, dx: 0, dy: 1, lift: 0 };
    // 차량은 car 번째(updateVehicles 와 같은 s). 차량은 딱딱한 몸체라 안에서는 차량의 방향 기준으로 앞줄부터 뒤로·옆으로 앉는다
    const sCar = ride.s0 + ride.tPassed - cell.car * cfg.carGap;
    const back = cell.row * (rows?.rowGap ?? 0);
    sampleTrack(PARK.tracks[cfg.track], sCar, true, tmp);
    const x = tmp.x - tmp.dx * back - tmp.dy * cell.lateral;
    const y = tmp.y - tmp.dy * back + tmp.dx * cell.lateral;
    // 높이·진행 방향만 그 줄 위치의 레일을 따라간다
    sampleTrack(PARK.tracks[cfg.track], sCar - back, true, tmp);
    return {
      x,
      y,
      lift: tmp.lift + cfg.seatLift,
      yaw: facingYaw(tmp.dx, tmp.dy),
      // 탔던 자리가 아니라 지금 차량 옆자리로 내린다
      ex: x - tmp.dy * cfg.exitPad,
      ey: y + tmp.dx * cfg.exitPad,
    };
  }

  // 범퍼카: 나는 직접 몰고, 동행은 각자 차를 타고 내 차 둘레를 함께 달린다
  let x = p.x;
  let y = p.y;
  if (slot > 0) {
    const cv = lay.kind === 'convoy' ? lay : null;
    const rs = ringSlot(slot - 1, cv?.radius ?? cfg.bumpDist, cv?.spacing ?? cfg.bumpDist, cv?.layerGap ?? cfg.bumpDist);
    // 벽 쪽에 있으면 아레나 안쪽으로, 가운데 근처면 내 뒤쪽으로 모인다
    const wall = Math.hypot(p.x - ride.x, p.y - ride.y) > cfg.arenaR * MATH.half;
    const base = wall ? Math.atan2(ride.y - p.y, ride.x - p.x) : p.yaw + MATH.pi;
    x += Math.cos(base + rs.angle) * rs.radius;
    y += Math.sin(base + rs.angle) * rs.radius;
    const od = Math.hypot(x - ride.x, y - ride.y);
    if (od > cfg.arenaR) {
      x = ride.x + ((x - ride.x) / od) * cfg.arenaR;
      y = ride.y + ((y - ride.y) / od) * cfg.arenaR;
    }
  }
  const dx = x - ride.x;
  const dy = y - ride.y;
  const d = Math.hypot(dx, dy) || 1;
  return {
    x,
    y,
    lift: 0,
    yaw: p.yaw,
    ex: ride.x + (dx / d) * (cfg.arenaR + cfg.exitPad),
    ey: ride.y + (dy / d) * (cfg.arenaR + cfg.exitPad),
  };
}

/** 내(0 번 좌석)의 자세 */
function rideSeat(g: Game, ride: RideState): Seat {
  const m = g.mode;
  const p = g.player;
  if (m.kind !== 'riding') return { x: p.x, y: p.y, lift: p.lift, yaw: p.yaw, ex: p.x, ey: p.y };
  return seatAt(g, ride, 0, m.phase === 'riding', m.rideT);
}

/** 경기장 안 NPC 차량을 배치한다 */
function seedBumper(B: BumperGame, ride: RideState, cfg: DriveRide): void {
  B.npc.length = 0;
  for (let i = 0; i < cfg.npcCars; i++) {
    const a = (i / cfg.npcCars) * MATH.tau + MATH.half;
    B.npc.push({
      x: ride.x + Math.cos(a) * cfg.npcRadius,
      y: ride.y + Math.sin(a) * cfg.npcRadius,
      yaw: a + MATH.halfPi,
      vx: 0,
      vy: 0,
      aim: a,
      chaseT: 0,
      thinkT: 0,
      cd: 0,
      hop: 0,
    });
  }
}

/** 새 경기 시작: 점수·넉백·차량 위치를 초기화 */
function resetBumper(g: Game, ride: RideState, cfg: DriveRide): void {
  seedBumper(g.bumper, ride, cfg);
  g.bumper.hits = 0;
  g.bumper.taken = 0;
  g.bumper.vx = 0;
  g.bumper.vy = 0;
  g.bumper.live = true;
}

/** NPC 차량 AI: 배회하다가 가끔 플레이어를 쫓아오고, 서로·플레이어와 튕긴다 */
function updateBumper(g: Game, ride: RideState, cfg: DriveRide, dt: number): void {
  const B = g.bumper;
  const p = g.player;
  const lim = cfg.arenaR - cfg.npcR;
  for (const c of B.npc) {
    c.cd = Math.max(0, c.cd - dt);
    c.hop = Math.max(0, c.hop - dt * cfg.hopDecay);
    c.thinkT -= dt;
    if (c.thinkT <= 0) {
      c.thinkT = g.rng.range(cfg.thinkMinSec, cfg.thinkMaxSec);
      if (g.rng.next() < cfg.chaseChance) c.chaseT = g.rng.range(cfg.chaseMinSec, cfg.chaseMaxSec);
      else c.aim = g.rng.range(0, MATH.tau);
    }
    // 쫓는 중이면 플레이어 쪽으로, 아니면 제 갈 길로
    let aim = c.aim;
    let speed = cfg.driveSpeed * cfg.npcSpeedMul * cfg.npcWanderMul;
    if (c.chaseT > 0) {
      c.chaseT -= dt;
      aim = Math.atan2(p.y - c.y, p.x - c.x);
      speed = cfg.driveSpeed * cfg.npcSpeedMul;
    }
    // 경기장 가장자리에 가까우면 안쪽으로 꺾는다
    const bx = c.x - ride.x;
    const by = c.y - ride.y;
    if (Math.hypot(bx, by) > lim - cfg.bumpDist) aim = Math.atan2(-by, -bx);
    c.aim = aim;
    c.yaw = approachAngle(c.yaw, aim, cfg.npcTurnRate, dt);
    c.x += (Math.cos(c.yaw) * speed + c.vx) * dt;
    c.y += (Math.sin(c.yaw) * speed + c.vy) * dt;
    const drag = Math.max(0, 1 - cfg.knockDrag * dt);
    c.vx *= drag;
    c.vy *= drag;
    const out = Math.hypot(c.x - ride.x, c.y - ride.y);
    if (out > lim) {
      c.x = ride.x + ((c.x - ride.x) / (out || 1)) * lim;
      c.y = ride.y + ((c.y - ride.y) / (out || 1)) * lim;
    }
  }
  // NPC 끼리 부딪히면 서로 튕겨 나간다
  for (let i = 0; i < B.npc.length; i++)
    for (let j = i + 1; j < B.npc.length; j++) {
      const a = B.npc[i] as BumperCar;
      const b = B.npc[j] as BumperCar;
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const d = Math.hypot(dx, dy) || 1;
      if (d >= cfg.bumpDist) continue;
      const ux = dx / d;
      const uy = dy / d;
      const push = (cfg.bumpDist - d) * MATH.half;
      a.x -= ux * push;
      a.y -= uy * push;
      b.x += ux * push;
      b.y += uy * push;
      a.vx -= ux * cfg.npcKnockback * MATH.half;
      a.vy -= uy * cfg.npcKnockback * MATH.half;
      b.vx += ux * cfg.npcKnockback * MATH.half;
      b.vy += uy * cfg.npcKnockback * MATH.half;
      a.hop = cfg.npcHop;
      b.hop = cfg.npcHop;
      emitPop(g, 'sparkle', PALETTE.fxStar, (a.x + b.x) * MATH.half, (a.y + b.y) * MATH.half, 0);
    }
}

const NPC_MODELS: readonly ModelId[] = ['bumperCarPink', 'bumperCarMint', 'bumperCarYellow'];

function emitPop(g: Game, id: PopId, colors: readonly string[], x: number, y: number, lift = 0): void {
  pop(g.particles, g.rng, id, colors, x, y, lift);
}

const hop = (p: PlayerState, vel: number): void => {
  p.vz = vel;
  p.squashT = BALANCE.player.squashSec;
};

function doStand(g: Game, it: Interactable): void {
  const p = g.player;
  const stand = it.kind as StandKind;
  if (stand === 'balloon' || stand === 'cottonCandy') {
    if (p.held.includes(stand)) {
      g.events.push({ type: 'notice', text: stand === 'balloon' ? tr().notice.balloonHeld : tr().notice.candyHeld });
      return;
    }
    if (p.held.length >= BALANCE.player.heldMax) {
      g.events.push({ type: 'notice', text: tr().notice.handsFull });
      return;
    }
    p.held.push(stand);
    emitPop(g, 'star', PALETTE.fxStar, p.x, p.y, p.lift);
  } else {
    emitPop(g, 'heart', PALETTE.fxHeart, p.x, p.y, p.lift + (MODELS.player.frames[0]?.h ?? 0) * MATH.half);
  }
  hop(p, BALANCE.player.hopVelocity);
  g.events.push({ type: 'stand', stand, x: p.x, y: p.y });
}

function startMeal(g: Game, spot: FoodSpotDef, item: FoodItemDef, plateDish: boolean): void {
  const seat = spot.seat;
  if (!seat) return;
  const p = g.player;
  g.meal = {
    item,
    x: seat.x,
    y: seat.y,
    yaw: seat.yaw,
    fromX: p.x,
    fromY: p.y,
    plate: plateDish,
    lift: plateDish ? BALANCE.food.cafeTableLift : BALANCE.food.picnicTableLift,
  };
  g.eatPopT = 0;
  g.mode = eatingMode();
  g.events.push({ type: 'order', food: tr().foods[item.model] ?? item.model, x: p.x, y: p.y });
  emitPop(g, 'heart', PALETTE.fxHeart, seat.x, seat.y, 0);
  hop(p, BALANCE.player.stepHopVelocity);
}

/** 울타리 너머로 동물과 놀기: 하트·반짝이와 함께 이름 배너 */
function handleAnimal(g: Game, spotId: string): void {
  const animal = animalOf(spotId);
  if (!animal) return;
  const p = g.player;
  // 울타리 밖 지점에서는 하트를 내 곁에, 우리 안 동물 앞에서는 동물에게 띄운다
  const close = animal.id === spotId;
  const ax = close ? animal.x : p.x;
  const ay = close ? animal.y : p.y;
  const species = animal.model;
  const name = tr().animals[species] ?? species;
  if (g.feed > 0) {
    // 먹이 주기: 동물 쪽에 하트가 피어오른다
    g.feed--;
    emitPop(g, 'heart', PALETTE.fxHeart, ax, ay, p.lift);
    emitPop(g, 'heart', PALETTE.fxHeart, p.x, p.y, p.lift);
    emitPop(g, 'sparkle', PALETTE.fxStar, ax, ay, p.lift);
    hop(p, BALANCE.player.stepHopVelocity);
    g.events.push({ type: 'feed', species, animal: name, left: g.feed });
    return;
  }
  emitPop(g, 'heart', PALETTE.fxHeart, p.x, p.y, p.lift);
  emitPop(g, 'sparkle', PALETTE.fxStar, p.x, p.y, p.lift);
  hop(p, BALANCE.player.stepHopVelocity);
  g.events.push({ type: 'pet', species, animal: name, x: p.x, y: p.y });
  g.events.push({ type: 'notice', text: tr().notice.needFeed });
}

/** 입구 먹이통: 먹이를 한 번에 받는다 */
function handleFeedStand(g: Game): void {
  const p = g.player;
  if (g.feed >= ZOO.feedPerVisit) {
    g.events.push({ type: 'notice', text: tr().notice.feedFull(g.feed) });
    return;
  }
  g.feed = ZOO.feedPerVisit;
  emitPop(g, 'sparkle', PALETTE.fxStar, p.x, p.y, p.lift);
  hop(p, BALANCE.player.stepHopVelocity);
  g.events.push({ type: 'notice', text: tr().notice.feedGot(g.feed) });
}

/** 놀이기구 탑승 시작(요청으로 멀리서 같이 탈 때도 쓴다) */
export function startRideById(g: Game, ride: RideState): void {
  if (g.mode.kind !== 'walking') return;
  const p = g.player;
  p.x = ride.x;
  p.y = ride.y + ride.r + BALANCE.net.boardPad;
  p.fromX = p.x;
  p.fromY = p.y;
  if (ridersOf(g, ride.id) >= rideSeats(ride.kind)) {
    joinQueue(g, ride);
    return;
  }
  boardRide(g, ride);
}

/** 가장 가까운 동행의 방문객 */
function nearestBuddy(g: Game): Visitor | null {
  let best: Visitor | null = null;
  let bd = Infinity;
  for (const b of g.party) {
    const v = g.visitors[b.visitorId];
    if (!v) continue;
    const d = Math.hypot(v.x - g.player.x, v.y - g.player.y);
    if (d < bd) {
      bd = d;
      best = v;
    }
  }
  return best;
}

/** 플레이어가 채팅(Enter)으로 말을 걸면 가까운 NPC 캐릭터가 상황에 맞춰 랜덤 대답한다 */
export function replyFromNearbyNpc(g: Game, userText: string): void {
  const npc = nearestBuddy(g) ?? nearestVisitor(g, BALANCE.visitors.rideInviteReach);
  if (!npc) return;
  const t = userText.trim();
  const said = t.toLowerCase();
  const has = (words: readonly string[]): boolean => words.some((w) => said.includes(w));
  const lines = tr().say;
  const pool =
    g.zombie.flow.mode !== 'off'
      ? lines.zombie
      : g.mode.kind === 'riding'
        ? lines.riding
        : has(lines.words.greet)
          ? lines.greet
          : has(lines.words.food)
            ? lines.food
            : has(lines.words.ride)
              ? lines.ride
              : has(lines.words.praise)
                ? lines.praise
                : g.cycle.phase !== 'day'
                  ? lines.night
                  : lines.day;
  const reply = g.rng.pick(pool);
  g.npcSay = { visitorId: npc.id, text: reply, t: BALANCE.visitors.saySec };
  emitPop(g, 'sparkle', PALETTE.fxStar, npc.x, npc.y, 0);
}

/** 파티 안의 이 방문객(없으면 undefined) */
export const buddyOf = (g: Game, visitorId: number): BuddyState | undefined => g.party.find((b) => b.visitorId === visitorId);

/** 플레이어 근처에서 가장 가까운 NPC 방문객 찾기(이미 동행인 사람은 뺀다) */
export function nearestVisitor(g: Game, maxDist: number): Visitor | null {
  let best: Visitor | null = null;
  let bd = maxDist;
  for (const v of g.visitors) {
    if (buddyOf(g, v.id)) continue;
    const d = Math.hypot(v.x - g.player.x, v.y - g.player.y);
    if (d <= bd) {
      bd = d;
      best = v;
    }
  }
  return best;
}


/** 방문객 한 명을 파티 끝에 모집한다(상한 없음). 이미 동행이면 아무것도 하지 않는다 */
export function recruitBuddy(g: Game, npc: Visitor, say: string): void {
  if (buddyOf(g, npc.id)) return;
  if (g.party.length === 0) resetTrail(g.trail, g.player.x, g.player.y);
  g.party.push({ visitorId: npc.id, say, sayT: BALANCE.visitors.saySec, saidAt: g.timeSec, status: 'follow', seat: -1, lift: 0, fromX: npc.x, fromY: npc.y, waitSlot: 0 });
  emitPop(g, 'heart', PALETTE.fxHeart, npc.x, npc.y, 0);
  g.events.push({ type: 'partyJoin', count: g.party.length });
}

/** 전원 해산: 방문객은 가까운 길 위에서 다시 제 갈 길을 간다 */
function dismissParty(g: Game): void {
  for (const b of g.party) {
    const v = g.visitors[b.visitorId];
    if (!v) continue;
    v.s = nearestS(PARK.loop, v.x, v.y);
    v.offset = 0;
    v.state = 'walk';
  }
  g.party.length = 0;
}

/** C: 근처 방문객에게 같이 타자고 물어보기(한 명씩 모집) / 놀이기구 앞에서는 파티와 함께 타기 */
function requestTogether(g: Game): void {
  if (g.mode.kind !== 'walking') return;
  const it = g.nearest;
  const ride = it ? rideById(g, it.id) : null;
  // 온라인 친구가 있고 놀이기구 앞이면 기존 온라인 초대
  if (it && ride && g.remotes.length > 0) {
    let best = g.remotes[0] as RemotePlayer;
    let bd = Infinity;
    for (const r of g.remotes) {
      const d = Math.hypot(r.x - g.player.x, r.y - g.player.y);
      if (d < bd) {
        bd = d;
        best = r;
      }
    }
    const rideName = tr().rides[ride.kind];
    g.inviteOut = { toId: best.id, toName: best.name, rideId: ride.id, rideName, t: BALANCE.net.inviteSec };
    g.events.push({ type: 'netInvite', to: best.id, rideId: ride.id, rideName });
    g.events.push({ type: 'notice', text: tr().notice.inviteSent(best.name, rideName) });
    return;
  }
  if (g.zombie.flow.mode !== 'off') {
    g.events.push({ type: 'notice', text: tr().notice.zombieAuto });
    return;
  }
  const V = BALANCE.visitors;
  // 1) 놀이기구 앞: 근처에 새 방문객이 있으면 한 명 더 모집하고, 파티와 함께 바로 탑승
  if (it && ride) {
    const npc = nearestVisitor(g, V.rideInviteReach);
    if (npc) recruitBuddy(g, npc, g.rng.pick(tr().say.buddy));
    if (g.party.length === 0) {
      g.events.push({ type: 'notice', text: tr().notice.nobodyNear });
      return;
    }
    const lead = g.party[g.party.length - 1] as BuddyState;
    lead.say = tr().say.together;
    lead.sayT = V.saySec;
    lead.saidAt = g.timeSec;
    g.say = { text: tr().say.meRide(tr().rides[ride.kind]), t: V.saySec };
    emitPop(g, 'heart', PALETTE.fxHeart, g.player.x, g.player.y, g.player.lift);
    if (ridersOf(g, ride.id) >= rideSeats(ride.kind)) joinQueue(g, ride);
    else boardRide(g, ride);
    return;
  }
  // 2) 빈 공간·길 위: 근처 방문객을 한 명 더 모집. 모집할 사람이 없고 파티가 있으면 인사하고 전원 해산
  const npc = nearestVisitor(g, V.askReach);
  if (!npc) {
    if (g.party.length > 0) {
      g.events.push({ type: 'notice', text: tr().notice.partyBye(g.party.length) });
      g.say = { text: tr().say.meBye, t: V.saySec };
      dismissParty(g);
      return;
    }
    g.events.push({ type: 'notice', text: tr().notice.askHint });
    return;
  }
  recruitBuddy(g, npc, g.rng.pick(tr().say.buddy));
  g.say = { text: tr().say.meAsk, t: V.saySec };
  g.events.push({ type: 'notice', text: tr().notice.partyNow(g.party.length) });
}

type RidingMode = Extract<PlayerMode, { kind: 'riding' }>;

/** 범퍼카 동행: 내 차 둘레 자리로 부드럽게 따라붙는다(겹침 정리는 relaxConvoy) */
function driveBuddy(g: Game, b: BuddyState, v: Visitor, ride: RideState, cfg: DriveRide, m: RidingMode, seat: Seat, dt: number): void {
  const p = g.player;
  if (m.phase === 'alighting') {
    const u = clamp(m.t / cfg.alightSec, 0, 1);
    const dx = b.fromX - ride.x;
    const dy = b.fromY - ride.y;
    const d = Math.hypot(dx, dy) || 1;
    v.x = lerp(b.fromX, ride.x + (dx / d) * (cfg.arenaR + cfg.exitPad), u);
    v.y = lerp(b.fromY, ride.y + (dy / d) * (cfg.arenaR + cfg.exitPad), u);
    b.lift = Math.sin(u * MATH.pi) * BALANCE.rides.alightArc;
    return;
  }
  const k = Math.min(1, BALANCE.visitors.party.driveFollow * dt);
  v.x += (seat.x - v.x) * k;
  v.y += (seat.y - v.y) * k;
  b.fromX = v.x;
  b.fromY = v.y;
  b.lift = 0;
  v.yaw = approachAngle(v.yaw, p.yaw, BALANCE.player.turnRate, dt);
  v.moving = false;
  v.state = 'pause';
}

/** 좌석에 앉은 동행: 승차(땅에서 자기 좌석으로 폴짝) → 놀이기구 모션 그대로 → 하차(내리는 지점으로 폴짝) */
function seatBuddy(g: Game, b: BuddyState, v: Visitor, ride: RideState, m: RidingMode, dt: number): void {
  const cfg = cfgOf(ride);
  const seat = seatAt(g, ride, b.seat, m.phase === 'riding', m.rideT);
  if (cfg.motion === 'drive' && m.phase !== 'boarding') {
    driveBuddy(g, b, v, ride, cfg, m, seat, dt);
    return;
  }
  if (m.phase === 'boarding') {
    const u = clamp(m.t / cfg.boardSec, 0, 1);
    v.x = lerp(b.fromX, seat.x, u);
    v.y = lerp(b.fromY, seat.y, u);
    b.lift = lerp(0, seat.lift, u) + Math.sin(u * MATH.pi) * BALANCE.player.hopArc;
  } else if (m.phase === 'riding') {
    v.x = seat.x;
    v.y = seat.y;
    b.lift = seat.lift;
  } else {
    const u = clamp(m.t / cfg.alightSec, 0, 1);
    v.x = lerp(seat.x, seat.ex, u);
    v.y = lerp(seat.y, seat.ey, u);
    b.lift = lerp(seat.lift, 0, u) + Math.sin(u * MATH.pi) * BALANCE.rides.alightArc;
  }
  v.yaw = m.phase === 'riding' ? seat.yaw : approachAngle(v.yaw, seat.yaw, BALANCE.player.turnRate, dt);
  v.moving = false;
  v.state = 'pause';
}

/** 목표 지점으로 걸어간다. 멀리 뒤처지면 빨리, 너무 멀면 곧바로 따라붙는다. 도착했으면 false */
function walkBuddy(v: Visitor, tx: number, ty: number, dt: number): boolean {
  const V = BALANCE.visitors;
  let dx = tx - v.x;
  let dy = ty - v.y;
  let d = Math.hypot(dx, dy);
  if (d > V.party.leashDist) {
    v.x = tx;
    v.y = ty;
    dx = 0;
    dy = 0;
    d = 0;
  }
  if (d > 1) {
    const step = Math.min(d, V.followSpeed * (d > V.party.catchUpDist ? V.party.catchUpMul : 1) * dt);
    v.x += (dx / d) * step;
    v.y += (dy / d) * step;
    v.yaw = approachAngle(v.yaw, facingYaw(dx, dy), V.turnRate, dt);
    v.bob += step * V.bobPerUnit;
    v.moving = true;
    v.state = 'walk';
    return true;
  }
  v.moving = false;
  v.state = 'pause';
  return false;
}

const trailTmp: Pt2 = { x: 0, y: 0 };
/** 못 탄 동행이 설 때 가까운 쪽으로 고르는 광장 가운데 */
const PARK_OPEN: Pt2 = { x: LAYOUT.loopCenter[0], y: LAYOUT.loopCenter[1] };

/** 범퍼카 동행 차들이 서로·내 차와 겹치지 않게 밀어내고 경기장 안에 가둔다(내 차는 그대로) */
function relaxConvoy(g: Game, ride: RideState, cfg: DriveRide): void {
  const lay = RIDE_SEAT_LAYOUT.bumperCars;
  const gap = lay.kind === 'convoy' ? lay.spacing : cfg.bumpDist;
  const cars: Visitor[] = [];
  for (const b of g.party) {
    const v = b.status === 'seated' ? g.visitors[b.visitorId] : undefined;
    if (v) cars.push(v);
  }
  const p = g.player;
  for (let pass = 0; pass < BALANCE.visitors.party.relaxPasses; pass++) {
    for (let i = 0; i < cars.length; i++) {
      const a = cars[i] as Visitor;
      // 내 차는 움직이지 않는 벽처럼
      const pdx = a.x - p.x;
      const pdy = a.y - p.y;
      const pd = Math.hypot(pdx, pdy);
      if (pd < gap) {
        const ux = pd > 0 ? pdx / pd : Math.cos(p.yaw);
        const uy = pd > 0 ? pdy / pd : Math.sin(p.yaw);
        a.x = p.x + ux * gap;
        a.y = p.y + uy * gap;
      }
      for (let j = i + 1; j < cars.length; j++) {
        const c = cars[j] as Visitor;
        const dx = c.x - a.x;
        const dy = c.y - a.y;
        const d = Math.hypot(dx, dy);
        if (d >= gap) continue;
        const ux = d > 0 ? dx / d : Math.cos(MATH.tau * (j / cars.length));
        const uy = d > 0 ? dy / d : Math.sin(MATH.tau * (j / cars.length));
        const half = (gap - d) * MATH.half;
        a.x -= ux * half;
        a.y -= uy * half;
        c.x += ux * half;
        c.y += uy * half;
      }
    }
    for (const v of cars) {
      const od = Math.hypot(v.x - ride.x, v.y - ride.y);
      if (od > cfg.arenaR) {
        v.x = ride.x + ((v.x - ride.x) / od) * cfg.arenaR;
        v.y = ride.y + ((v.y - ride.y) / od) * cfg.arenaR;
      }
    }
  }
  for (const b of g.party) {
    const v = b.status === 'seated' ? g.visitors[b.visitorId] : undefined;
    if (v) {
      b.fromX = v.x;
      b.fromY = v.y;
    }
  }
}

/** 동행 파티 이동·탑승 동기화 */
function updateBuddy(g: Game, dt: number): void {
  if (g.party.length === 0) return;
  if (g.zombie.flow.mode !== 'off') {
    dismissParty(g);
    return;
  }
  const V = BALANCE.visitors;
  const W = V.party;
  const p = g.player;
  const m = g.mode;
  const ride = m.kind === 'riding' ? rideById(g, m.rideId) : undefined;
  const riding = m.kind === 'riding' && ride !== undefined;
  for (const b of g.party) {
    b.sayT = Math.max(0, b.sayT - dt);
    if (b.sayT <= 0) b.say = '';
    // 내가 놀이기구에서 내렸으면(어떤 이유로든) 앉아 있던 동행도 다시 따라온다
    if (!riding && b.status !== 'follow') {
      b.status = 'follow';
      b.seat = -1;
      b.lift = 0;
    }
  }
  if (!riding) recordTrail(g.trail, p.x, p.y, V.followGap + (g.party.length + 1) * W.lineGap);

  let line = 0;
  let waiting = 0;
  for (const b of g.party) {
    const v = g.visitors[b.visitorId];
    if (!v) continue;
    if (riding && b.status === 'seated') {
      seatBuddy(g, b, v, ride, m as RidingMode, dt);
    } else if (riding && b.status === 'waiting') {
      const spot = waitSpot(ride, ride.kind, b.waitSlot, PARK_OPEN);
      if (!walkBuddy(v, spot.x, spot.y, dt)) v.yaw = approachAngle(v.yaw, facingYaw(ride.x - v.x, ride.y - v.y), V.turnRate, dt);
      waiting++;
    } else {
      const t = trailPoint(g.trail, p.x, p.y, p.yaw, V.followGap + line * W.lineGap, trailTmp);
      line++;
      if (!walkBuddy(v, t.x, t.y, dt)) v.yaw = approachAngle(v.yaw, facingYaw(p.x - v.x, p.y - v.y), V.turnRate, dt);
    }
  }

  if (ride && m.kind === 'riding' && m.phase !== 'boarding' && m.phase !== 'alighting') {
    const cfg = cfgOf(ride);
    if (cfg.motion === 'drive') relaxConvoy(g, ride, cfg);
  }

  // 못 탄 동행은 번갈아 한 명씩 「자리가 없어요」 말풍선을 띄운다
  if (waiting > 0) {
    g.partyWait.t -= dt;
    if (g.partyWait.t <= 0) {
      g.partyWait.t = W.waitSayEverySec;
      const pick = g.partyWait.i % waiting;
      g.partyWait.i++;
      let n = 0;
      for (const b of g.party) {
        if (b.status !== 'waiting') continue;
        if (n++ !== pick) continue;
        b.say = tr().say.noSeat;
        b.sayT = W.waitSayEverySec;
        b.saidAt = g.timeSec;
      }
    }
  }
}

/** 내가 탈 때 동행도 정원에 맞춰 탄다: 모집 순서대로 남은 자리를 채우고, 나머지는 놀이기구 옆에서 기다린다 */
function boardParty(g: Game, ride: RideState): void {
  if (g.party.length === 0) return;
  const p = g.player;
  const seats = rideSeats(ride.kind);
  // ridersOf 에는 방금 탄 내가 이미 들어 있다: 내가 앉기 전의 빈자리(나 포함)를 넘긴다
  const plan = planBoarding(g.party.length, seats - ridersOf(g, ride.id) + 1);
  let seat = 1;
  let wait = 0;
  g.party.forEach((b, i) => {
    const v = g.visitors[b.visitorId];
    if (!v) return;
    if (i < plan.boarded) {
      // 멀리 뒤처져 있었으면 먼저 내 곁으로 달려온 것으로 친다
      if (Math.hypot(v.x - p.x, v.y - p.y) > BALANCE.visitors.party.boardSnapDist) {
        v.x = p.x;
        v.y = p.y;
      }
      b.status = 'seated';
      b.seat = seat++;
      b.fromX = v.x;
      b.fromY = v.y;
      b.lift = 0;
      v.moving = false;
    } else {
      b.status = 'waiting';
      b.seat = -1;
      b.waitSlot = wait++;
    }
  });
  g.partyWait.t = 0;
  g.partyWait.i = 0;
  const label = tr().rides[ride.kind];
  g.events.push({ type: 'partyBoard', boarded: plan.boarded, waiting: plan.waiting });
  g.events.push({
    type: 'notice',
    text:
      plan.waiting > 0
        ? tr().notice.boardedSome(label, seats, plan.boarded, plan.waiting)
        : tr().notice.boardedAll(label, seats, plan.boarded),
  });
}

/** Y: 받은 요청을 수락하면 둘 다 그 놀이기구에 탄다 */
function acceptInvite(g: Game): void {
  const inv = g.invite;
  if (!inv) return;
  g.invite = null;
  g.events.push({ type: 'netAccept', to: inv.fromId, rideId: inv.rideId });
  const ride = rideById(g, inv.rideId);
  if (ride) startRideById(g, ride);
  g.events.push({ type: 'notice', text: tr().notice.accepted(inv.fromName, inv.rideName) });
}

/** N: 받은 요청을 거절 */
function declineInvite(g: Game): void {
  const inv = g.invite;
  if (!inv) return;
  g.invite = null;
  g.events.push({ type: 'netDecline', to: inv.fromId });
  g.events.push({ type: 'notice', text: tr().notice.declined(inv.fromName) });
}

/** 요청·응답 유효 시간 관리 */
function tickInvite(g: Game, dt: number): void {
  if (g.say) {
    g.say.t -= dt;
    if (g.say.t <= 0) g.say = null;
  }
  if (g.npcSay) {
    g.npcSay.t -= dt;
    if (g.npcSay.t <= 0) g.npcSay = null;
  }
  if (g.invite) {
    g.invite.t -= dt;
    if (g.invite.t <= 0) g.invite = null;
  }
  if (g.inviteOut) {
    g.inviteOut.t -= dt;
    if (g.inviteOut.t <= 0) g.inviteOut = null;
  }
}

/** 카운터 주문 · 푸드트럭 구매 · 피크닉 테이블 식사 */
function handleFood(g: Game, spotId: string): void {
  const spot = FOOD_BY_ID.get(spotId);
  const p = g.player;
  if (!spot) return;

  if (spot.kind === 'truck') {
    const menu = spot.menu ?? [];
    const mi = g.menuIndex[spot.id] ?? 0;
    const item = menu[mi % Math.max(1, menu.length)];
    if (!item) return;
    if (p.held.length >= BALANCE.player.heldMax) {
      // 풍선·솜사탕만 들고 있으면 먹어서 비울 방법이 없다. 하나를 놓아 주고 산다
      const toy = p.held.findIndex((h) => !HAND_FOOD.has(h as ModelId));
      if (toy < 0) {
        g.events.push({ type: 'notice', text: tr().notice.handsFullFood });
        return;
      }
      p.held.splice(toy, 1);
    }
    g.menuIndex[spot.id] = (mi + 1) % menu.length;
    p.held.push(item.model);
    hop(p, BALANCE.player.hopVelocity);
    emitPop(g, 'star', PALETTE.fxStar, p.x, p.y, p.lift);
    g.events.push({ type: 'order', food: tr().foods[item.model] ?? item.model, x: p.x, y: p.y });
    return;
  }

  if (spot.kind === 'picnic') {
    const idx = p.held.findIndex((h) => HAND_FOOD.has(h));
    const held = idx >= 0 ? HAND_FOOD.get(p.held[idx] as ModelId) : undefined;
    if (!held) return;
    p.held.splice(idx, 1);
    startMeal(g, spot, held, false);
    return;
  }

  // 식당: 메뉴를 순서대로 낸다
  const menu = spot.menu ?? [];
  if (menu.length === 0) return;
  const idx = g.menuIndex[spot.id] ?? 0;
  const item = menu[idx % menu.length];
  if (!item) return;
  g.menuIndex[spot.id] = (idx + 1) % menu.length;
  startMeal(g, spot, item, true);
}

/** 앉는 동안 자리로 이동하고, 먹는 동안 하트 팝이 터진다 */
function updateEating(g: Game, dt: number): void {
  const m = g.meal;
  if (!m || g.mode.kind !== 'eating') return;
  const p = g.player;
  const F = BALANCE.food;
  const u = clamp(g.mode.t / F.sitSec, 0, 1);
  p.x = lerp(m.fromX, m.x, u);
  p.y = lerp(m.fromY, m.y, u);
  p.yaw = approachAngle(p.yaw, m.yaw, BALANCE.player.turnRate, dt);
  p.lift = Math.sin(u * MATH.pi) * BALANCE.player.hopArc * MATH.half;
  p.moving = false;
  p.vz = 0;
  g.eatPopT -= dt;
  if (g.mode.t >= F.sitSec && g.eatPopT <= 0) {
    g.eatPopT = F.eatPopEverySec;
    emitPop(g, 'heart', PALETTE.fxHeart, m.x, m.y, m.lift);
  }
}

/** 다 먹고 일어나면 오늘 먹은 것에 기록 */
function finishMeal(g: Game): void {
  const m = g.meal;
  if (!m) return;
  g.meal = null;
  g.eatenToday.push(m.item);
  const p = g.player;
  emitPop(g, 'heart', PALETTE.fxHeart, p.x, p.y, 0);
  emitPop(g, 'sparkle', PALETTE.fxStar, p.x, p.y, 0);
  hop(p, BALANCE.player.stepHopVelocity);
  g.events.push({ type: 'eat', food: tr().foods[m.item.model] ?? m.item.model, plate: m.plate, x: p.x, y: p.y });
}

/** 방방 뛰기(빈 공간에서 Space 또는 J 키): 최대 2단 연속 점프 + 착지 스쿼시 */
function bouncePlayer(g: Game): void {
  if (g.mode.kind !== 'walking' || g.zombie.ult.active || g.zombie.fighter.faintT > 0) return;
  const p = g.player;
  if (p.jumpsLeft <= 0) return;
  const first = p.jumpsLeft >= BALANCE.player.maxJumps;
  p.jumpsLeft -= 1;
  hop(p, first ? BALANCE.player.bounceVelocity : BALANCE.player.airBounceVelocity);
  emitPop(g, 'sparkle', PALETTE.fxStar, p.x, p.y, p.lift);
}

function handleInteract(g: Game, bounce = true): void {
  if (g.mode.kind === 'eating') return;
  if (g.mode.kind === 'queuing') {
    // 줄에서 빠져나온다
    g.events.push({ type: 'notice', text: tr().notice.leftQueue(tr().rides[g.mode.ride]) });
    g.mode = walking();
    return;
  }
  if (g.mode.kind === 'riding') {
    g.mode = requestAlight(g.mode);
    return;
  }
  const it = g.nearest;
  if (!it) {
    if (bounce) bouncePlayer(g);
    return;
  }
  if (it.kind === 'feed') {
    handleFeedStand(g);
    return;
  }
  if (it.kind === 'animal') {
    handleAnimal(g, it.id);
    return;
  }
  if (FOOD_KINDS.has(it.kind)) {
    handleFood(g, it.id);
    return;
  }
  if (STAND_KINDS.has(it.kind)) {
    doStand(g, it);
    return;
  }
  const ride = rideById(g, it.id);
  if (!ride) return;
  if (ridersOf(g, ride.id) >= rideSeats(ride.kind)) {
    joinQueue(g, ride);
    return;
  }
  boardRide(g, ride);
}

/** 정원 확인용: 이 놀이기구에 지금 타고 있는 인원(나 + 온라인 친구들) */
function ridersOf(g: Game, rideId: string): number {
  let n = g.mode.kind === 'riding' && g.mode.rideId === rideId ? 1 : 0;
  for (const r of g.remotes) if (r.ride === rideId) n++;
  return n;
}

/** 놀이기구에 오른다(앉는 연출 시작) */
function boardRide(g: Game, ride: RideState): void {
  const p = g.player;
  ride.occupied = true;
  p.fromX = p.x;
  p.fromY = p.y;
  p.seatRel = wrapAngle(Math.atan2(p.y - ride.y, p.x - ride.x) - ride.yaw);
  p.spin = 0;
  g.mode = board(g.mode, ride.id, ride.kind);
  hop(p, BALANCE.player.stepHopVelocity);
  emitPop(g, 'star', PALETTE.fxStar, p.x, p.y, p.lift);
  g.events.push({ type: 'board', ride: ride.kind, x: p.x, y: p.y });
  boardParty(g, ride);
}

/** 정원이 찼을 때 줄을 선다(앞에서부터) */
function joinQueue(g: Game, ride: RideState): void {
  if (g.mode.kind !== 'walking') return;
  g.mode = queueMode(ride.id, ride.kind, 0);
  g.events.push({
    type: 'notice',
    text: tr().notice.queued(tr().rides[ride.kind], ridersOf(g, ride.id), rideSeats(ride.kind)),
  });
}

/** 줄 서는 중: 자기 칸으로 걸어가고, 자리가 나면 바로 탄다 */
function updateQueue(g: Game, dt: number): void {
  const m = g.mode;
  if (m.kind !== 'queuing') return;
  const ride = rideById(g, m.rideId);
  if (!ride) {
    g.mode = walking();
    return;
  }
  const spot = queueSlot(ride, ride.kind, m.slot);
  const p = g.player;
  const k = Math.min(1, BALANCE.queue.walkLerp * dt);
  p.x += (spot.x - p.x) * k;
  p.y += (spot.y - p.y) * k;
  p.moving = false;
  p.yaw = approachAngle(p.yaw, Math.atan2(ride.y - p.y, ride.x - p.x), BALANCE.player.turnRate, dt);
  const near = Math.hypot(spot.x - p.x, spot.y - p.y) <= BALANCE.queue.arriveDist;
  if (near && ridersOf(g, ride.id) < rideSeats(ride.kind)) boardRide(g, ride);
}

function updateWalking(g: Game, dt: number, intent: Intent, mul = 1): void {
  const p = g.player;
  const mv = gatedMove(g.mode, intent.moveX, intent.moveY);
  const len = Math.hypot(mv.x, mv.y);
  p.moving = len > 0 && mul > 0;
  if (p.moving) {
    const w = screenToWorld(mv.x / Math.max(1, len), mv.y / Math.max(1, len), g.camera.yaw);
    const speed = BALANCE.player.speed * mul;
    p.x += w.x * speed * dt;
    p.y += w.y * speed * dt;
    p.yaw = approachAngle(p.yaw, facingYaw(w.x, w.y), BALANCE.player.turnRate, dt);
    p.bob += speed * dt * BALANCE.player.bobPerUnit;
    resolveCircles(p, BALANCE.player.radius, PARK.colliders);
    clampBounds(p, BALANCE.player.radius, LAYOUT.bounds);
    g.trailT -= dt;
    if (g.look.trail && g.trailT <= 0) {
      g.trailT = BALANCE.stamps.trailEverySec;
      emitPop(g, 'sparkle', PALETTE.fxStar, p.x, p.y, p.lift);
    }
  }
  // 점프(방방 뛰기·상호작용 반응) — 걷는 중에도 겹쳐 적용
  if (p.lift > 0 || p.vz > 0) {
    p.vz -= BALANCE.player.jumpGravity * dt;
    p.lift += p.vz * dt;
    if (p.lift <= 0) {
      p.lift = 0;
      p.vz = 0;
      p.jumpsLeft = BALANCE.player.maxJumps;
      p.squashT = Math.max(p.squashT, BALANCE.player.squashSec * MATH.half);
    }
  } else {
    p.jumpsLeft = BALANCE.player.maxJumps;
  }
}

/** 범퍼카 조종: NPC 차량과 서로 밀치고 피하면서 점수를 겨룬다 */
function driveMotion(g: Game, ride: RideState, cfg: DriveRide, dt: number, intent: Intent): void {
  const p = g.player;
  const B = g.bumper;
  const len = Math.hypot(intent.moveX, intent.moveY);
  p.moving = len > 0;
  updateBumper(g, ride, cfg, dt);
  let wx = 0;
  let wy = 0;
  if (p.moving) {
    const w = screenToWorld(intent.moveX / len, intent.moveY / len, g.camera.yaw);
    wx = w.x;
    wy = w.y;
    p.yaw = approachAngle(p.yaw, facingYaw(w.x, w.y), BALANCE.player.turnRate, dt);
  }
  // 맞았을 때의 넉백도 같이 밀린다
  p.x += (wx * cfg.driveSpeed + B.vx) * dt;
  p.y += (wy * cfg.driveSpeed + B.vy) * dt;
  const drag = Math.max(0, 1 - cfg.knockDrag * dt);
  B.vx *= drag;
  B.vy *= drag;
  const dx = p.x - ride.x;
  const dy = p.y - ride.y;
  const d = Math.hypot(dx, dy) || 1;
  if (d > cfg.arenaR) {
    p.x = ride.x + (dx / d) * cfg.arenaR;
    p.y = ride.y + (dy / d) * cfg.arenaR;
  }
  // 플레이어 ↔ NPC: 서로 튕기고, 앞쪽으로 들이받았으면 내 점수
  for (const c of B.npc) {
    const nx = p.x - c.x;
    const ny = p.y - c.y;
    const raw = Math.hypot(nx, ny);
    if (raw >= cfg.bumpDist) continue;
    // 정확히 겹쳤을 때는 플레이어가 보는 쪽으로 밀어낸다
    const ux = raw > 0 ? nx / raw : -Math.sin(p.yaw);
    const uy = raw > 0 ? ny / raw : Math.cos(p.yaw);
    p.x = c.x + ux * cfg.bumpDist;
    p.y = c.y + uy * cfg.bumpDist;
    if (c.cd > 0) continue;
    c.cd = cfg.bumpCdSec;
    const mine = p.moving && Math.sin(p.yaw) * ux - Math.cos(p.yaw) * uy > 0;
    if (mine) {
      B.hits += 1;
      c.vx -= ux * cfg.npcKnockback;
      c.vy -= uy * cfg.npcKnockback;
      c.hop = cfg.npcHop;
      emitPop(g, 'star', PALETTE.fxStar, c.x, c.y, 0);
    } else {
      B.taken += 1;
      B.vx += ux * cfg.knockback;
      B.vy += uy * cfg.knockback;
      emitPop(g, 'sparkle', PALETTE.fxStar, p.x, p.y, 0);
    }
    g.events.push({ type: 'bump', mine, x: p.x, y: p.y });
  }
  p.lift = 0;
  p.vz = 0;
}

function updateRiding(g: Game, dt: number, intent: Intent): void {
  const p = g.player;
  const m = g.mode;
  if (m.kind !== 'riding') return;
  const ride = rideById(g, m.rideId);
  if (!ride) return;
  const cfg = cfgOf(ride);
  p.moving = false;
  if (cfg.motion === 'spin' && ride.kind === 'teacups' && m.phase !== 'boarding') p.spin += cfg.selfSpin * dt;

  if (cfg.motion === 'drive') {
    if (m.phase === 'boarding') {
      if (!g.bumper.live) resetBumper(g, ride, cfg);
      const u = clamp(m.t / cfg.boardSec, 0, 1);
      p.x = lerp(p.fromX, ride.x, u);
      p.y = lerp(p.fromY, ride.y, u);
      p.lift = Math.sin(u * MATH.pi) * BALANCE.player.hopArc;
    } else if (m.phase === 'riding') {
      driveMotion(g, ride, cfg, dt, intent);
      return;
    } else {
      g.bumper.live = false;
      const u = clamp(m.t / cfg.alightSec, 0, 1);
      const seat = rideSeat(g, ride);
      p.x = lerp(ride.x, seat.ex, u);
      p.y = lerp(ride.y, seat.ey, u);
      p.lift = Math.sin(u * MATH.pi) * BALANCE.rides.alightArc;
    }
    p.vz = 0;
    return;
  }

  const seat = rideSeat(g, ride);
  if (m.phase === 'boarding') {
    const u = clamp(m.t / cfg.boardSec, 0, 1);
    p.x = lerp(p.fromX, seat.x, u);
    p.y = lerp(p.fromY, seat.y, u);
    p.lift = lerp(0, seat.lift, u) + Math.sin(u * MATH.pi) * BALANCE.player.hopArc;
    p.yaw = approachAngle(p.yaw, seat.yaw, BALANCE.player.turnRate, dt);
  } else if (m.phase === 'riding') {
    p.x = seat.x;
    p.y = seat.y;
    p.lift = seat.lift;
    p.yaw = seat.yaw;
  } else {
    const u = clamp(m.t / cfg.alightSec, 0, 1);
    p.x = lerp(seat.x, seat.ex, u);
    p.y = lerp(seat.y, seat.ey, u);
    p.lift = lerp(seat.lift, 0, u) + Math.sin(u * MATH.pi) * BALANCE.rides.alightArc;
    p.yaw = approachAngle(p.yaw, seat.yaw, BALANCE.player.turnRate, dt);
  }
  p.vz = 0;
}

/** 회전 놀이기구는 yaw 를 돌리고, 트랙 놀이기구는 차량을 진행시킨다 */
function updateRides(g: Game, dt: number): void {
  for (const r of g.rides) {
    const cfg = cfgOf(r);
    if (cfg.motion === 'spin') {
      const target = r.occupied ? cfg.rideSpin : cfg.idleSpin;
      r.spin += (target - r.spin) * Math.min(1, cfg.spinEase * dt);
      r.yaw = wrapAngle(r.yaw + r.spin * dt);
    } else if (cfg.motion === 'track') {
      const onIt = g.mode.kind === 'riding' && g.mode.rideId === r.id && g.mode.phase === 'riding';
      r.tPassed += cfg.speed * (onIt ? 1 : cfg.idleSpeed) * dt;
    } else if (cfg.motion === 'drive' && !(g.mode.kind === 'riding' && g.mode.rideId === r.id)) {
      // 아무도 안 타고 있을 때는 차들이 경기장을 빙글빙글 돈다
      g.bumper.npc.forEach((c, i) => {
        const a = g.timeSec * cfg.npcSpeed + (i / cfg.npcCars) * MATH.tau + MATH.half;
        c.x = r.x + Math.cos(a) * cfg.npcRadius;
        c.y = r.y + Math.sin(a) * cfg.npcRadius;
        c.yaw = a + MATH.halfPi;
        c.hop = 0;
      });
    }
  }
}

/** 움직이는 부분(차량·좌석 링·배·범퍼카)을 매 프레임 다시 만든다 */
function updateVehicles(g: Game): void {
  const out = g.vehicles;
  out.length = 0;
  const tmp: TrackSample = { x: 0, y: 0, dx: 0, dy: 1, lift: 0 };
  for (const r of g.rides) {
    const cfg = cfgOf(r);
    const ridingT = g.mode.kind === 'riding' && g.mode.rideId === r.id ? g.mode.rideT : 0;
    if (cfg.motion === 'track') {
      const track = PARK.tracks[cfg.track];
      for (let i = 0; i < cfg.cars; i++) {
        sampleTrack(track, r.s0 + r.tPassed - i * cfg.carGap, true, tmp);
        const model: ModelId =
          cfg.track === 'train' ? (i === 0 ? 'trainEngine' : 'trainCar')
            : cfg.track === 'boat' ? 'boatSwan'
              : cfg.track === 'waterslide' ? 'slideRaft'
                : i === 0 ? 'coasterCar' : 'coasterCarBack';
        const scale = cfg.carScale ?? 1;
        out.push({
          model,
          x: tmp.x,
          y: tmp.y,
          yaw: facingYaw(tmp.dx, tmp.dy),
          lift: tmp.lift + cfg.carLift,
          frame: -1,
          sxy: scale,
          sz: scale,
        });
      }
    } else if (cfg.motion === 'drop') {
      const ultOn = g.zombie.ult.active && g.zombie.ult.rideId === r.id;
      out.push({ model: 'dropTowerSeats', x: r.x, y: r.y, yaw: r.yaw, lift: ultOn ? g.zombie.ult.lift : dropLift(cfg, ridingT), frame: -1 });
    } else if (cfg.motion === 'pendulum') {
      const th = pendulumAngle(cfg, ridingT);
      const frame = clamp(Math.round(((th / cfg.maxAngle) * MATH.half + MATH.half) * cfg.poseFrames), 0, cfg.poseFrames);
      out.push({
        model: 'swingShipBoat',
        x: r.x,
        y: r.y,
        yaw: r.yaw,
        lift: cfg.pivotLift - Math.cos(th) * cfg.hangLen - cfg.boatHalf,
        frame,
      });
    } else if (cfg.motion === 'drive') {
      g.bumper.npc.forEach((c, i) => {
        out.push({ model: NPC_MODELS[i % NPC_MODELS.length] as ModelId, x: c.x, y: c.y, yaw: c.yaw, lift: c.hop, frame: -1 });
      });
      if (g.mode.kind === 'riding' && g.mode.rideId === r.id && g.mode.phase !== 'alighting') {
        out.push({ model: 'bumperCarYellow', x: g.player.x, y: g.player.y, yaw: g.player.yaw, lift: 0, frame: -1 });
      }
      // 동행도 각자 범퍼카를 타고 함께 달린다
      if (g.mode.kind === 'riding' && g.mode.rideId === r.id && g.mode.phase !== 'alighting') {
        for (const b of g.party) {
          const v = b.status === 'seated' ? g.visitors[b.visitorId] : undefined;
          if (v) out.push({ model: NPC_MODELS[b.seat % NPC_MODELS.length] as ModelId, x: v.x, y: v.y, yaw: v.yaw, lift: 0, frame: -1 });
        }
      }
    }
  }
  // 필살 들이받기: 플레이어가 탈것을 타고 달린다
  const ult = g.zombie.ult;
  if (ult.active && ult.effect === 'ram') {
    out.push({ model: ULT_VEHICLE[ult.kind] ?? ULT_VEHICLE_DEFAULT, x: g.player.x, y: g.player.y, yaw: g.player.yaw, lift: 0, frame: -1 });
  }
  // 테이블 위에 놓인 접시·음식
  const m = g.meal;
  if (m) {
    out.push({
      model: m.item.model,
      x: m.x - Math.sin(m.yaw) * BALANCE.food.plateOffset,
      y: m.y + Math.cos(m.yaw) * BALANCE.food.plateOffset,
      yaw: 0,
      lift: m.lift,
      frame: -1,
    });
  }
}

function updateParade(g: Game, dt: number): void {
  const ev = tickParade(g.parade, dt, g.cycle.phase);
  const theme = g.parade.theme;
  const showing = paradeShowing(g.parade);
  if (ev === 'start' && theme) {
    g.paradeSeen.clear();
    g.events.push({ type: 'paradeStart', theme, label: paradeLabel(theme) });
    // 불꽃 축제: 퍼레이드 출발과 피날레에 불꽃을 쏜다
    queueFinale(g.fireworks, BALANCE.parade.startShells);
  }
  if (ev === 'show') {
    // 길 한가운데에서 멈춰 인사·서커스 공연: 알림 + 불곷 + 색종이
    g.events.push({ type: 'paradeShow' });
    queueFinale(g.fireworks, BALANCE.parade.showShells);
    for (const m of g.paradeMembers) emitPop(g, 'confetti', PALETTE.parade[theme ?? 'candy'], m.x, m.y, 0);
  }
  if (ev === 'end') {
    g.events.push({ type: 'paradeEnd' });
    queueFinale(g.fireworks, BALANCE.parade.endShells);
    queueFinale(g.fireworks);
    // 불꽃 피날레가 끝나면 한밤의 소동이 열린다(저녁마다 자동 1회)
    paradeEnded(g.zombie.flow);
  }
  g.paradeMembers = paradeMembers(g.parade);

  const colors = PALETTE.parade[theme ?? 'candy'];
  g.confettiT -= dt;
  g.noteT -= dt;
  const pc = BALANCE.particles;
  const doConfetti = g.confettiT <= 0;
  const doNote = g.noteT <= 0;
  if (doConfetti) g.confettiT = BALANCE.parade.confettiEverySec;
  if (doNote) g.noteT = BALANCE.parade.noteEverySec;
  // 공연 중에는 멈춰 선 채로 별·하트를 터뜨리며 인사한다
  if (showing) {
    g.showPopT -= dt;
    if (g.showPopT <= 0) {
      g.showPopT = BALANCE.parade.showPopEverySec;
      const m = g.rng.pick(g.paradeMembers);
      if (m) emitPop(g, m.kind === 'mascot' ? 'heart' : 'star', m.kind === 'mascot' ? PALETTE.fxHeart : PALETTE.fxStar, m.x, m.y, 0);
    }
  }
  for (const m of g.paradeMembers) {
    if (!g.paradeSeen.has(m.index)) {
      g.paradeSeen.add(m.index);
      emitPop(g, 'confetti', colors, m.x, m.y, 0);
    }
    if (doConfetti && m.kind === 'float') {
      const jx = g.rng.range(-pc.confettiSpread, pc.confettiSpread);
      const jy = g.rng.range(-pc.confettiSpread, pc.confettiSpread);
      spawn(g.particles, g.rng, 'confetti', g.rng.pick(colors), m.x + jx, m.y + jy, pc.confettiAbove, jx, jy, 0);
    }
    if (doNote && m.kind === 'mascot') {
      spawn(g.particles, g.rng, 'note', g.rng.pick(PALETTE.fxNote), m.x + g.rng.range(-pc.noteSpread, pc.noteSpread), m.y, pc.noteAbove, 0, 0, pc.fireflyWander);
    }
  }
}

function updateFireflies(g: Game, dt: number): void {
  g.fireflyT -= dt;
  if (g.fireflyT > 0 || g.light.lamp < BALANCE.lighting.lamp.dusk) return;
  g.fireflyT = BALANCE.particles.fireflySpawnEverySec;
  let n = 0;
  for (const p of g.particles.list) if (p.alive && p.kind === 'firefly') n++;
  if (n >= BALANCE.particles.fireflyTarget) return;
  const a = g.rng.next() * MATH.tau;
  const d = g.rng.next() * BALANCE.particles.fireflyRadius;
  const z = BALANCE.particles.fireflyLift + g.rng.next() * BALANCE.particles.fireflyLiftSpread;
  const flyColors = g.zombie.flow.mode === 'off' ? PALETTE.fireflies : PALETTE.zombie.fireflies;
  spawn(g.particles, g.rng, 'firefly', flyColors[Math.floor(g.rng.next() * flyColors.length)] ?? PALETTE.firefly, g.camera.x + Math.cos(a) * d, g.camera.y + Math.sin(a) * d, z, 0, 0, 0);
}

/** 관람차 칸의 가장 낮은 높이와 오르내림 폭(불꽃 세기 계산) */
function ferrisGeom(): { hub: number; rad: number } {
  const cfg = BALANCE.rides.ferris as WheelRide;
  const def = MODELS.ferrisWheel.frames[0];
  return { hub: (def?.h ?? 0) * cfg.hubFrac, rad: (def?.w ?? 0) * cfg.radiusFrac };
}
const ferrisBottomLift = (): number => Math.max(0, ferrisGeom().hub - ferrisGeom().rad - (BALANCE.rides.ferris as WheelRide).cabinDrop);
const ferrisSpan = (): number => Math.max(1, ferrisGeom().rad * MATH.two);

/** 시작 화면 연출을 켠다(저녁으로 바꾸고 퍼레이드를 바로 출발시킨다) / 끈다(낮으로 되돌리고 퍼레이드·불꽃을 치운다) */
export function beginTitleScene(g: Game, zoom: number): void {
  g.titleZoom = zoom;
  pickPhase(g, 'night');
}
/** 세로로 긴 화면에서 더 당기는 배율(보통 화면은 1) */
function tallGain(g: Game, max: number): number {
  const C = BALANCE.camera;
  return clamp(g.view.h / (BALANCE.view.targetH * C.tallFrom), 1, max);
}

export function endTitleScene(g: Game): void {
  g.titleZoom = 0;
  // 시작하자마자 내 캐릭터가 화면 한가운데 있어야 한다. 느린 기기에서도 같도록 시간에 기대지 않고 바로 옮긴다
  g.camera = { ...createCamera(g.player.x, g.player.y), zoom: BALANCE.camera.startZoom * tallGain(g, BALANCE.camera.tallGain) };
  pickPhase(g, 'day');
  g.parade = createParade(PARK.paradePath);
  g.paradeMembers = [];
  g.fireworks = createFireworks();
  g.zombie.flow.enabled = true;
}

/** 시간대를 직접 고른다(소동이 없을 때만). 저녁은 좀비 없이, 낮·노을은 평소대로 */
function pickPhase(g: Game, target: Phase): void {
  for (let i = 0; i < Object.keys(NEXT_PHASE).length && g.cycle.phase !== target; i++) g.events.push({ type: 'phase', phase: skipPhase(g.cycle) });
  g.zombie.flow.enabled = target !== 'night';
}

export function updateGame(g: Game, dt: number, intent: Intent): void {
  g.timeSec += dt;

  // 시간
  // 한밤의 소동 중에는 시간대를 못 바꾼다(판이 끝나야 가능)
  if (intent.phase && intent.phase !== g.cycle.phase && !zombieOn(g)) pickPhase(g, intent.phase);
  const skip = intent.skipTime && !blockSkip(g);
  const changed = skip ? skipPhase(g.cycle) : tickDayCycle(g.cycle, dt);
  if (changed) g.events.push({ type: 'phase', phase: changed });
  // 관람차에 타는 동안은 조명만 저녁(밤하늘)으로 덮어쓴다. 하루 사이클은 계속 흐른다.
  const onFerris = g.mode.kind === 'riding' && g.mode.ride === 'ferris' && g.mode.phase !== 'alighting';
  // 새벽 연출: 하늘이 핑크→주황(노을 팔레트)으로 밝아진다
  stepLight(g.light, targetLight(onFerris ? 'night' : g.zombie.flow.mode === 'dawn' ? 'dusk' : g.cycle.phase), dt);

  // 상호작용
  g.nearest = g.mode.kind === 'walking' ? nearestInteractable(g.player.x, g.player.y, PARK.interactables) : null;
  if (intent.invite) requestTogether(g);
  if (intent.accept) acceptInvite(g);
  if (intent.decline) declineInvite(g);
  tickInvite(g, dt);
  if (intent.interact && !zombieInteract(g)) handleInteract(g, !intent.noBounce);
  if (intent.jump) bouncePlayer(g);

  // 한밤의 소동(좀비·가로등·필살기) — 플레이어 이동 전에 돌려 넉백·부활 위치를 반영한다
  const zt = updateZombieWorld(g, dt, intent);

  // 플레이어
  if (g.mode.kind === 'walking') updateWalking(g, dt, intent, zt.moveMul);
  if (g.zombie.ult.active) {
    // 필살 탑승 중: 떠 있고(기구에 따라) 빙글 돈다
    g.player.lift = g.zombie.ult.lift;
    g.player.vz = 0;
    g.player.yaw += zt.spin * dt;
  }
  if (g.mode.kind === 'queuing') updateQueue(g, dt);
  const wasEating = g.mode.kind === 'eating';
  const t = tickMode(g.mode, dt);
  g.mode = t.mode;
  if (g.mode.kind === 'riding') updateRiding(g, dt, intent);
  else if (g.mode.kind === 'eating') updateEating(g, dt);
  else if (wasEating) finishMeal(g);
  if (t.event) {
    const p = g.player;
    const m = g.mode;
    if (t.event === 'seated') {
      if (m.kind === 'riding') g.events.push({ type: 'seated', ride: m.ride, x: p.x, y: p.y });
      p.squashT = BALANCE.player.squashSec;
    } else if (t.event === 'alightStart') {
      if (m.kind === 'riding') g.events.push({ type: 'alight', ride: m.ride, x: p.x, y: p.y });
    } else {
      // 착지
      for (const r of g.rides) if (r.occupied) r.occupied = false;
      resolveCircles(p, BALANCE.player.radius, PARK.colliders);
      clampBounds(p, BALANCE.player.radius, LAYOUT.bounds);
      p.lift = 0;
      hop(p, BALANCE.player.stepHopVelocity);
      emitPop(g, 'sparkle', PALETTE.fxStar, p.x, p.y, 0);
      resetTrail(g.trail, p.x, p.y);
      const cheer = g.party.find((b) => b.status === 'seated');
      if (cheer) {
        cheer.say = tr().say.again;
        cheer.sayT = BALANCE.visitors.saySec;
        cheer.saidAt = g.timeSec;
        emitPop(g, 'heart', PALETTE.fxHeart, p.x, p.y, 0);
      }
      g.events.push({ type: 'landed', ride: g.lastRide, x: p.x, y: p.y });
    }
  }
  if (g.mode.kind === 'riding') g.lastRide = g.mode.ride;
  g.player.squashT = Math.max(0, g.player.squashT - dt);

  // 월드
  updateRides(g, dt);
  updateVehicles(g);
  tickRemotes(g.remotes, dt);
  updateParade(g, dt);
  const members = g.paradeMembers;
  const watch = (x: number, y: number): WatchTarget | null => {
    let best: ParadeMember | null = null;
    let bd: number = BALANCE.parade.watchRadius;
    for (const m of members) {
      const d = Math.hypot(m.x - x, m.y - y);
      if (d < bd) {
        bd = d;
        best = m;
      }
    }
    return best;
  };
  updateBuddy(g, dt);
  const walkers = g.party.length > 0 ? zombieWalkers(g).filter((v) => !buddyOf(g, v.id)) : zombieWalkers(g);
  tickVisitors(walkers, dt, PARK.loop, LAYOUT.loopCenter, watch, g.rng);
  updateFireflies(g, dt);
  // 불꽃: 관람차 탑승 중(꼭대기에 가까울수록 많이), 퍼레이드 끝 피날레
  let fwRate = 0;
  if (onFerris && g.mode.kind === 'riding') {
    const top = clamp((g.player.lift - ferrisBottomLift()) / ferrisSpan(), 0, 1);
    fwRate = lerp(BALANCE.fireworks.launchPerSec, BALANCE.fireworks.climaxPerSec, top);
  }
  g.fireworks.gold = g.look.gold;
  const fw = tickFireworks(g.fireworks, dt, g.rng, g.view, fwRate);
  for (let i = 0; i < fw.launches; i++) g.events.push({ type: 'fireworkLaunch' });
  for (let i = 0; i < fw.bursts; i++) g.events.push({ type: 'fireworkBurst' });
  tickParticles(g.particles, dt);

  // 프롬프트
  g.prompt =
    g.mode.kind === 'riding'
      ? g.mode.phase === 'riding'
        ? { kind: 'alight' }
        : null
      : g.mode.kind === 'eating'
        ? null
        : g.nearest
          ? { kind: g.nearest.kind }
          : null;

  // 전체 보기 토글(F)
  if (intent.overview) g.overview = !g.overview;

  // 카메라
  let fx = g.player.x;
  let fy = g.player.y;
  const b = LAYOUT.bounds;
  const pad = BALANCE.camera.edgePad;
  let spin = 0;
  const calm = g.mode.kind !== 'riding' && !zombieOn(g);
  let zoom: number = BALANCE.camera.playerZoom * tallGain(g, calm ? BALANCE.camera.tallGain : BALANCE.camera.tallGainWide);
  if (g.mode.kind === 'riding') {
    const ride = rideById(g, g.mode.rideId);
    const cfg = ride ? cfgOf(ride) : null;
    if (ride && cfg) {
      // 트랙·범퍼카는 플레이어를 따라가고, 회전·바퀴·진자·드롭은 놀이기구 중심을 본다
      if (cfg.motion !== 'track' && cfg.motion !== 'drive') {
        fx = ride.x;
        fy = ride.y;
      }
      // 탈 때는 더 가까이 당겨서 본다
      zoom = cfg.zoom * BALANCE.camera.rideZoomGain * tallGain(g, BALANCE.camera.tallGainWide);
      if (g.mode.phase === 'riding') spin = cfg.cameraSpin;
    }
  }
  // 필살 탑승(폭격·충격파): 줌아웃해서 넓게 보여 준다
  if (g.zombie.ult.active) zoom *= BALANCE.zombie.ult.effects[g.zombie.ult.effect].zoom;
  if (g.titleZoom > 0) {
    // 시작 화면: 퍼레이드 앞쪽 멤버들의 가운데를 가까이서 비춘다
    const front = g.paradeMembers.slice(0, BALANCE.camera.titleMembers);
    const n = Math.max(1, front.length);
    fx = front.length ? front.reduce((s, m) => s + m.x, 0) / n : BALANCE.camera.titleX;
    fy = front.length ? front.reduce((s, m) => s + m.y, 0) / n : BALANCE.camera.titleY;
    zoom = g.titleZoom;
    spin = 0;
    if (g.parade.state === 'idle' && g.parade.waitSec > BALANCE.camera.titleWaitSec) g.parade.waitSec = BALANCE.camera.titleWaitSec;
  }
  if (g.overview) {
    // 퍼레이드가 돌고 있으면 선두를, 아니면 공원 한가운데를 내려다본다
    const lead = g.paradeMembers[0];
    fx = lead ? lead.x : BALANCE.camera.overviewX;
    fy = lead ? lead.y : BALANCE.camera.overviewY;
    zoom = BALANCE.camera.overviewZoom;
    spin = 0;
  }
  fx = clamp(fx, b.x0 - pad, b.x1 + pad);
  fy = clamp(fy, b.y0 - pad, b.y1 + pad);
  updateCamera(g.camera, dt, { rotate: intent.rotate, followX: fx, followY: fy, autoSpin: spin, zoom });
}

/** 렌더가 읽는 플레이어 스쿼시(가로 배율, 세로 배율) */
export function playerScale(g: Game): { sxy: number; sz: number } {
  const p = g.player;
  if (p.squashT > 0) {
    const s = p.squashT / BALANCE.player.squashSec;
    const w = Math.sin(MATH.tau * BALANCE.player.squashCycles * (1 - s)) * BALANCE.player.squashAmp * s;
    return { sxy: 1 + w, sz: 1 - w };
  }
  if (p.moving) {
    const w = BALANCE.player.bobSquash * (1 - Math.abs(Math.sin(p.bob)));
    return { sxy: 1 + w, sz: 1 - w };
  }
  return { sxy: 1, sz: 1 };
}

export function drainEvents(g: Game): GameEvent[] {
  const out = g.events;
  g.events = [];
  return out;
}
