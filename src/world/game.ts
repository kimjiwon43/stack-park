// 게임 상태와 한 프레임 갱신. DOM·렌더를 모른다(순수) — 렌더·UI·사운드는 상태와 events 만 읽는다.
import { queueSlot, rideSeats } from '../systems/queue';
import { BALANCE, FOOD_SPOTS, LAYOUT,
  RIDE_LABEL,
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
  type WheelRide,
} from '../config/balance';
import { PALETTE } from '../config/palette';
import { MODELS, type ModelId } from '../models';
import { createCamera, updateCamera, type Camera } from '../systems/camera';
import { clampBounds, resolveCircles } from '../systems/collision';
import { createDayCycle, skipPhase, tickDayCycle, type DayCycle, type Phase } from '../systems/dayCycle';
import type { Intent } from '../systems/intent';
import { nearestInteractable, type Interactable } from '../systems/interact';
import { createLight, stepLight, targetLight, type Light } from '../systems/lighting';
import { approachAngle, clamp, facingYaw, lerp, screenToWorld, wrapAngle } from '../systems/mathx';
import { createParade, paradeLabel, paradeMembers, paradeShowing, tickParade, type Parade, type ParadeMember } from '../systems/parade';
import { tickRemotes, type RemotePlayer } from '../systems/online';
import { createParticles, pop, spawn, tickParticles, type ParticlePool, type PopId } from '../systems/particles';
import { createFireworks, queueFinale, tickFireworks, type FireworkShow } from '../systems/fireworks';
import { createRng, type Rng } from '../systems/rng';
import { board, eatingMode, gatedMove, queueMode, requestAlight, tickMode, walking, type PlayerMode } from '../systems/ride';
import { nearestS, sampleTrack, type TrackSample } from '../systems/track';
import { createVisitors, tickVisitors, type Visitor, type WatchTarget } from '../systems/visitors';
import { PARK } from './layout';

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
  | { readonly type: 'order' | 'eat'; readonly food: string; readonly x: number; readonly y: number }
  | { readonly type: 'pet'; readonly animal: string; readonly x: number; readonly y: number }
  | { readonly type: 'feed'; readonly animal: string; readonly left: number }
  | { readonly type: 'bump'; readonly mine: boolean; readonly x: number; readonly y: number }
  | { readonly type: 'netInvite'; readonly to: string; readonly rideId: string; readonly rideName: string }
  | { readonly type: 'netAccept'; readonly to: string; readonly rideId: string }
  | { readonly type: 'netDecline'; readonly to: string }
  | { readonly type: 'notice'; readonly text: string };

export interface PlayerState {
  x: number;
  y: number;
  yaw: number;
  /** 바닥에서의 높이(층) */
  lift: number;
  vz: number;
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
  /** 시작할 때 공원 전체를 보여 주는 연출 경과(초) */
  introT: number;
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
  /** 들고 있는 동물 먹이 수 */
  feed: number;
  /** 화면(안쪽 캔버스) 크기. 불꽃이 화면 공간이라 렌더가 알려 준다 */
  view: { w: number; h: number };
}

const RIDE_KINDS: ReadonlySet<InteractKind> = new Set<InteractKind>(Object.keys(RIDE_MOTION) as RideKind[]);
const STAND_KINDS: ReadonlySet<InteractKind> = new Set<InteractKind>(['balloon', 'cottonCandy', 'iceCream']);
const FOOD_KINDS: ReadonlySet<InteractKind> = new Set<InteractKind>(['cafe', 'truck', 'picnic']);

const FOOD_BY_ID = new Map<string, FoodSpotDef>(FOOD_SPOTS.map((s) => [s.id, s]));
const ZOO_BY_ID = new Map<string, { label: string }>([
  ...ZOO.spots.map((s) => [s.id, { label: s.label }] as const),
  ...ZOO.animals.map((a) => [a.id, { label: a.label }] as const),
]);
/** 푸드트럭 음식 모델 → 메뉴 정보(피크닉 테이블에서 손에 든 음식을 먹을 때) */
const HAND_FOOD = new Map<ModelId, FoodItemDef>();
for (const s of FOOD_SPOTS) if (s.kind === 'truck') for (const m of s.menu ?? []) HAND_FOOD.set(m.model, m);

const cfgOf = (ride: RideState): RideDef => BALANCE.rides[ride.kind];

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
    camera: { ...createCamera(BALANCE.camera.introX, BALANCE.camera.introY), zoom: BALANCE.camera.introZoom },
    player: { x: sp.x, y: sp.y, yaw: sp.yaw, lift: 0, vz: 0, bob: 0, moving: false, squashT: 0, held: [], spin: 0, fromX: sp.x, fromY: sp.y, seatRel: 0 },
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
    confettiT: 0,
    noteT: 0,
    showPopT: 0,
    fireflyT: 0,
    lastRide: 'carousel',
    fireworks: createFireworks(),
    bumper: { npc: [], hits: 0, taken: 0, vx: 0, vy: 0, live: false },
    introT: 0,
    remotes: [],
    netOn: false,
    invite: null,
    inviteOut: null,
    say: null,
    feed: 0,
    meal: null,
    eatenToday: [],
    menuIndex: {},
    eatPopT: 0,
    view: { w: BALANCE.view.targetW, h: BALANCE.view.targetH },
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

/** 놀이기구 탑승자의 자세(위치·높이·방향)와 하차 지점 */
function rideSeat(g: Game, ride: RideState): Seat {
  const m = g.mode;
  const p = g.player;
  if (m.kind !== 'riding') return { x: p.x, y: p.y, lift: p.lift, yaw: p.yaw, ex: p.x, ey: p.y };
  const cfg = cfgOf(ride);
  const riding = m.phase === 'riding';
  const exitR = ride.r + cfg.exitPad;

  if (cfg.motion === 'spin') {
    const a = ride.yaw + p.seatRel;
    const bob = riding ? Math.sin(m.rideT * cfg.bobRate) * cfg.bobAmp : 0;
    const pulse = riding ? Math.max(0, Math.sin(m.rideT * cfg.bobRate * MATH.half)) * cfg.liftPulse : 0;
    const yaw = ride.kind === 'teacups' ? a + p.spin : a;
    return {
      x: ride.x + Math.cos(a) * cfg.seatRadius,
      y: ride.y + Math.sin(a) * cfg.seatRadius,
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
    const prog = Math.min(1, m.rideT / cfg.rideSec);
    const theta = cfg.startAngle + MATH.tau * cfg.revolutions * prog;
    const off = Math.cos(theta) * rad;
    const cs = Math.cos(ride.yaw);
    const sn = Math.sin(ride.yaw);
    const lift = Math.max(0, hub + Math.sin(theta) * rad - cfg.cabinDrop);
    const exitD = (def?.d ?? 0) * MATH.half + cfg.exitPad;
    return { x: ride.x + cs * off, y: ride.y + sn * off, lift, yaw: ride.yaw, ex: ride.x - sn * exitD, ey: ride.y + cs * exitD };
  }

  if (cfg.motion === 'pendulum') {
    const th = pendulumAngle(cfg, m.rideT);
    const sway = Math.sin(th) * cfg.hangLen;
    const dirX = Math.cos(ride.yaw);
    const dirY = Math.sin(ride.yaw);
    const side = ride.yaw + MATH.halfPi;
    return {
      x: ride.x + dirX * sway,
      y: ride.y + dirY * sway,
      lift: cfg.pivotLift - Math.cos(th) * cfg.hangLen + cfg.seatLift,
      yaw: ride.yaw,
      ex: ride.x + Math.cos(side) * exitR,
      ey: ride.y + Math.sin(side) * exitR,
    };
  }

  if (cfg.motion === 'drop') {
    const lift = riding ? dropLift(cfg, m.rideT) : 0;
    const a = ride.yaw + p.seatRel;
    return {
      x: ride.x + Math.cos(a) * cfg.seatRadius,
      y: ride.y + Math.sin(a) * cfg.seatRadius,
      lift: lift + cfg.seatLift,
      yaw: a,
      ex: ride.x + Math.cos(a) * exitR,
      ey: ride.y + Math.sin(a) * exitR,
    };
  }

  if (cfg.motion === 'track') {
    const tmp: TrackSample = { x: 0, y: 0, dx: 0, dy: 1, lift: 0 };
    sampleTrack(PARK.tracks[cfg.track], ride.s0 + ride.tPassed, true, tmp);
    return {
      x: tmp.x,
      y: tmp.y,
      lift: tmp.lift + cfg.seatLift,
      yaw: facingYaw(tmp.dx, tmp.dy),
      // 탔던 자리가 아니라 지금 차량 옆자리로 내린다
      ex: tmp.x - tmp.dy * cfg.exitPad,
      ey: tmp.y + tmp.dx * cfg.exitPad,
    };
  }

  // 범퍼카: 플레이어가 직접 몬다
  const dx = p.x - ride.x;
  const dy = p.y - ride.y;
  const d = Math.hypot(dx, dy) || 1;
  return {
    x: p.x,
    y: p.y,
    lift: 0,
    yaw: p.yaw,
    ex: ride.x + (dx / d) * (cfg.arenaR + cfg.exitPad),
    ey: ride.y + (dy / d) * (cfg.arenaR + cfg.exitPad),
  };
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
      g.events.push({ type: 'notice', text: stand === 'balloon' ? '풍선은 이미 들고 있어요' : '솜사탕은 이미 들고 있어요' });
      return;
    }
    if (p.held.length >= BALANCE.player.heldMax) {
      g.events.push({ type: 'notice', text: '손이 가득 찼어요 · 다른 것은 내려놓을 수 없어요' });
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
  g.events.push({ type: 'order', food: item.name, x: p.x, y: p.y });
  emitPop(g, 'heart', PALETTE.fxHeart, seat.x, seat.y, 0);
  hop(p, BALANCE.player.stepHopVelocity);
}

/** 울타리 너머로 동물과 놀기: 하트·반짝이와 함께 이름 배너 */
function handleAnimal(g: Game, spotId: string): void {
  const spot = ZOO_BY_ID.get(spotId);
  if (!spot) return;
  const p = g.player;
  const animal = ZOO.animals.find((a) => a.id === spotId);
  const ax = animal ? animal.x : p.x;
  const ay = animal ? animal.y : p.y;
  if (g.feed > 0) {
    // 먹이 주기: 동물 쪽에 하트가 피어오른다
    g.feed--;
    emitPop(g, 'heart', PALETTE.fxHeart, ax, ay, p.lift);
    emitPop(g, 'heart', PALETTE.fxHeart, p.x, p.y, p.lift);
    emitPop(g, 'sparkle', PALETTE.fxStar, ax, ay, p.lift);
    hop(p, BALANCE.player.stepHopVelocity);
    g.events.push({ type: 'feed', animal: spot.label, left: g.feed });
    return;
  }
  emitPop(g, 'heart', PALETTE.fxHeart, p.x, p.y, p.lift);
  emitPop(g, 'sparkle', PALETTE.fxStar, p.x, p.y, p.lift);
  hop(p, BALANCE.player.stepHopVelocity);
  g.events.push({ type: 'pet', animal: spot.label, x: p.x, y: p.y });
  g.events.push({ type: 'notice', text: '입구 먹이통에서 먹이를 받으면 직접 먹여 줄 수 있어요' });
}

/** 입구 먹이통: 먹이를 한 번에 받는다 */
function handleFeedStand(g: Game): void {
  const p = g.player;
  if (g.feed >= ZOO.feedPerVisit) {
    g.events.push({ type: 'notice', text: `먹이가 이미 ${g.feed}개 있어요 · 동물에게 Space` });
    return;
  }
  g.feed = ZOO.feedPerVisit;
  emitPop(g, 'sparkle', PALETTE.fxStar, p.x, p.y, p.lift);
  hop(p, BALANCE.player.stepHopVelocity);
  g.events.push({ type: 'notice', text: `먹이 ${g.feed}개를 받았어요 · 동물에게 다가가 Space` });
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

/** C: 앞의 놀이기구를 가장 가까운 온라인 친구에게 같이 타자고 요청(혼자면 안내만) */
function requestTogether(g: Game): void {
  if (g.mode.kind !== 'walking') return;
  const it = g.nearest;
  const ride = it ? rideById(g, it.id) : null;
  if (!it || !ride) {
    g.events.push({ type: 'notice', text: '놀이기구 앞에서 C 를 누르면 같이 타자고 할 수 있어요' });
    return;
  }
  if (g.remotes.length === 0) {
    g.events.push({ type: 'notice', text: '지금 같이 탈 사람이 없어요 · 혼자 타기는 Space' });
    return;
  }
  let best = g.remotes[0] as RemotePlayer;
  let bd = Infinity;
  for (const r of g.remotes) {
    const d = Math.hypot(r.x - g.player.x, r.y - g.player.y);
    if (d < bd) {
      bd = d;
      best = r;
    }
  }
  const rideName = RIDE_LABEL[ride.kind];
  g.inviteOut = { toId: best.id, toName: best.name, rideId: ride.id, rideName, t: BALANCE.net.inviteSec };
  g.events.push({ type: 'netInvite', to: best.id, rideId: ride.id, rideName });
  g.events.push({ type: 'notice', text: `${best.name}님에게 「${rideName} 같이 타기」를 보냈어요` });
}

/** Y: 받은 요청을 수락하면 둘 다 그 놀이기구에 탄다 */
function acceptInvite(g: Game): void {
  const inv = g.invite;
  if (!inv) return;
  g.invite = null;
  g.events.push({ type: 'netAccept', to: inv.fromId, rideId: inv.rideId });
  const ride = rideById(g, inv.rideId);
  if (ride) startRideById(g, ride);
  g.events.push({ type: 'notice', text: `${inv.fromName}님과 ${inv.rideName} 같이 타기!` });
}

/** N: 받은 요청을 거절 */
function declineInvite(g: Game): void {
  const inv = g.invite;
  if (!inv) return;
  g.invite = null;
  g.events.push({ type: 'netDecline', to: inv.fromId });
  g.events.push({ type: 'notice', text: `${inv.fromName}님의 요청을 거절했어요` });
}

/** 요청·응답 유효 시간 관리 */
function tickInvite(g: Game, dt: number): void {
  if (g.say) {
    g.say.t -= dt;
    if (g.say.t <= 0) g.say = null;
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
    const item = (spot.menu ?? [])[0];
    if (!item || p.held.length >= BALANCE.player.heldMax) return;
    p.held.push(item.model);
    hop(p, BALANCE.player.hopVelocity);
    emitPop(g, 'star', PALETTE.fxStar, p.x, p.y, p.lift);
    g.events.push({ type: 'order', food: item.name, x: p.x, y: p.y });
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
  g.events.push({ type: 'eat', food: m.item.name, x: p.x, y: p.y });
}

function handleInteract(g: Game): void {
  if (g.mode.kind === 'eating') return;
  if (g.mode.kind === 'queuing') {
    // 줄에서 빠져나온다
    g.events.push({ type: 'notice', text: `${RIDE_LABEL[g.mode.ride]} 줄에서 빠졌어요` });
    g.mode = walking();
    return;
  }
  if (g.mode.kind === 'riding') {
    g.mode = requestAlight(g.mode);
    return;
  }
  const it = g.nearest;
  if (!it) return;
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
}

/** 정원이 찼을 때 줄을 선다(앞에서부터) */
function joinQueue(g: Game, ride: RideState): void {
  if (g.mode.kind !== 'walking') return;
  g.mode = queueMode(ride.id, ride.kind, 0);
  g.events.push({
    type: 'notice',
    text: `${RIDE_LABEL[ride.kind]} 정원이 찼어요 (${ridersOf(g, ride.id)}/${rideSeats(ride.kind)}) · 줄을 섰어요`,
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

function updateWalking(g: Game, dt: number, intent: Intent): void {
  const p = g.player;
  const mv = gatedMove(g.mode, intent.moveX, intent.moveY);
  const len = Math.hypot(mv.x, mv.y);
  p.moving = len > 0;
  if (p.moving) {
    const w = screenToWorld(mv.x / Math.max(1, len), mv.y / Math.max(1, len), g.camera.yaw);
    p.x += w.x * BALANCE.player.speed * dt;
    p.y += w.y * BALANCE.player.speed * dt;
    p.yaw = approachAngle(p.yaw, facingYaw(w.x, w.y), BALANCE.player.turnRate, dt);
    p.bob += BALANCE.player.speed * dt * BALANCE.player.bobPerUnit;
    resolveCircles(p, BALANCE.player.radius, PARK.colliders);
    clampBounds(p, BALANCE.player.radius, LAYOUT.bounds);
  }
  // 점프(상호작용 반응) — 걷는 중에도 겹쳐 적용
  if (p.lift > 0 || p.vz > 0) {
    p.vz -= BALANCE.player.jumpGravity * dt;
    p.lift += p.vz * dt;
    if (p.lift <= 0) {
      p.lift = 0;
      p.vz = 0;
    }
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
      out.push({ model: 'dropTowerSeats', x: r.x, y: r.y, yaw: r.yaw, lift: dropLift(cfg, ridingT), frame: -1 });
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
    }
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
  spawn(g.particles, g.rng, 'firefly', PALETTE.fireflies[Math.floor(g.rng.next() * PALETTE.fireflies.length)] ?? PALETTE.firefly, g.camera.x + Math.cos(a) * d, g.camera.y + Math.sin(a) * d, z, 0, 0, 0);
}

/** 관람차 칸의 가장 낮은 높이와 오르내림 폭(불꽃 세기 계산) */
function ferrisGeom(): { hub: number; rad: number } {
  const cfg = BALANCE.rides.ferris as WheelRide;
  const def = MODELS.ferrisWheel.frames[0];
  return { hub: (def?.h ?? 0) * cfg.hubFrac, rad: (def?.w ?? 0) * cfg.radiusFrac };
}
const ferrisBottomLift = (): number => Math.max(0, ferrisGeom().hub - ferrisGeom().rad - (BALANCE.rides.ferris as WheelRide).cabinDrop);
const ferrisSpan = (): number => Math.max(1, ferrisGeom().rad * MATH.two);

export function updateGame(g: Game, dt: number, intent: Intent): void {
  g.timeSec += dt;

  // 시간
  const changed = intent.skipTime ? skipPhase(g.cycle) : tickDayCycle(g.cycle, dt);
  if (changed) g.events.push({ type: 'phase', phase: changed });
  // 관람차에 타는 동안은 조명만 저녁(밤하늘)으로 덮어쓴다. 하루 사이클은 계속 흐른다.
  const onFerris = g.mode.kind === 'riding' && g.mode.ride === 'ferris' && g.mode.phase !== 'alighting';
  stepLight(g.light, targetLight(onFerris ? 'night' : g.cycle.phase), dt);

  // 상호작용
  g.nearest = g.mode.kind === 'walking' ? nearestInteractable(g.player.x, g.player.y, PARK.interactables) : null;
  if (intent.invite) requestTogether(g);
  if (intent.accept) acceptInvite(g);
  if (intent.decline) declineInvite(g);
  tickInvite(g, dt);
  if (intent.interact) handleInteract(g);

  // 플레이어
  if (g.mode.kind === 'walking') updateWalking(g, dt, intent);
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
  tickVisitors(g.visitors, dt, PARK.loop, LAYOUT.loopCenter, watch, g.rng);
  updateFireflies(g, dt);
  // 불꽃: 관람차 탑승 중(꼭대기에 가까울수록 많이), 퍼레이드 끝 피날레
  let fwRate = 0;
  if (onFerris && g.mode.kind === 'riding') {
    const top = clamp((g.player.lift - ferrisBottomLift()) / ferrisSpan(), 0, 1);
    fwRate = lerp(BALANCE.fireworks.launchPerSec, BALANCE.fireworks.climaxPerSec, top);
  }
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

  // 시작 연출: 공원 전체를 보여 주다가, 움직이거나 뭔가 타면 끝난다
  if (g.introT < BALANCE.camera.introSec) {
    if (g.mode.kind !== 'walking' || intent.moveX !== 0 || intent.moveY !== 0 || intent.rotate !== 0 || intent.interact) {
      g.introT = BALANCE.camera.introSec;
    } else {
      g.introT += dt;
    }
  }

  // 전체 보기 토글(F)
  if (intent.overview) g.overview = !g.overview;

  // 카메라
  let fx = g.player.x;
  let fy = g.player.y;
  const b = LAYOUT.bounds;
  const pad = BALANCE.camera.edgePad;
  let spin = 0;
  let zoom: number = BALANCE.camera.playerZoom;
  if (g.introT < BALANCE.camera.introSec) {
    fx = BALANCE.camera.introX;
    fy = BALANCE.camera.introY;
    zoom = BALANCE.camera.introZoom;
  }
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
      zoom = cfg.zoom * BALANCE.camera.rideZoomGain;
      if (g.mode.phase === 'riding') spin = cfg.cameraSpin;
    }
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
