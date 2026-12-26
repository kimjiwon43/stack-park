// 한밤의 소동을 월드(Game)에 잇는 접착제: 순수 로직(systems/zombie*)에 월드 정보를 건네고, 입자·불꽃·이벤트로 연결한다.
// Game 타입만 가져온다(순환 import 방지) — game.ts 의 함수는 부르지 않는다.
import { BALANCE, FOOD_SPOTS, LAYOUT, MATH, type RideKind } from '../config/balance';
import { PALETTE } from '../config/palette';
import { tr } from '../i18n';
import type { ModelId } from '../models';
import { queueFinale } from '../systems/fireworks';
import { pop, spawn } from '../systems/particles';
import { tickZombie, zombieToggle, dismissCard, endRun, type ZombieTick } from '../systems/zombie';
import { boardRideBurst, relightLamp } from '../systems/zombieEnemies';
import { nearestDarkLamp } from '../systems/zombieLamps';
import { healPlayer } from '../systems/zombiePlayer';
import { chargeReady } from '../systems/zombieUlt';
import { boardEscortsToRide, escortCount } from '../systems/zombieVisitors';
import { isActive } from '../systems/zombieMode';
import type { Visitor } from '../systems/visitors';
import type { ZCtx, ZFx, ZombieGame } from '../systems/zombieState';
import type { Intent } from '../systems/intent';
import { skipPhase } from '../systems/dayCycle';
import type { Game } from './game';
import { PARK } from './layout';

const Z = BALANCE.zombie;

export const SHELTERS = FOOD_SPOTS.filter((s) => s.kind === 'cafe' || s.kind === 'truck').map((s) => ({ x: s.x, y: s.y }));

/** 필살 탑승 중 플레이어 밑에 깔리는 탈것(ram 효과) */
export const ULT_VEHICLE: Readonly<Partial<Record<RideKind, ModelId>>> = {
  bumperCars: 'bumperCarYellow',
  coaster: 'coasterCar',
  kiddieCoaster: 'coasterCar',
  parkTrain: 'trainEngine',
  boatRide: 'boatSwan',
};
export const ULT_VEHICLE_DEFAULT: ModelId = 'bumperCarYellow';

/** 가로등 위치(layout 이 세운 가로등 오브젝트) */
export const lampSpots = (): { id: string; x: number; y: number }[] => PARK.objects.filter((o) => o.model === 'lamp').map((o) => ({ id: o.id, x: o.x, y: o.y }));

const isFood = (h: string): boolean => h !== 'balloon' && h !== 'cottonCandy';

/** 순수 로직에 넘길 컨텍스트(프레임마다 가볍게 만든다) */
export function makeCtx(g: Game): ZCtx {
  const z = g.zombie;
  const view = g.view;
  const fx: ZFx = {
    heart(x, y, lift, big) {
      pop(g.particles, g.rng, 'heart', PALETTE.zombie.purifyHeart, x, y, lift);
      if (big) {
        for (let i = 0; i < Z.fx.bossHearts; i++) pop(g.particles, g.rng, 'heart', PALETTE.zombie.purifyHeart, x, y, lift);
        pop(g.particles, g.rng, 'confetti', PALETTE.fxConfetti, x, y, lift);
      }
    },
    star(x, y, lift) {
      pop(g.particles, g.rng, 'sparkle', PALETTE.fxStar, x, y, lift);
    },
    puff(x, y) {
      pop(g.particles, g.rng, 'sparkle', PALETTE.zombie.mist, x, y, 0);
    },
    shake(amp) {
      z.shake = Math.max(z.shake, amp);
    },
  };
  return {
    rng: g.rng,
    fx,
    emit: (e) => {
      g.events.push(e);
      if (e.type === 'dawn') queueFinale(g.fireworks, BALANCE.fireworks.finaleShells);
    },
    colliders: PARK.colliders,
    bounds: LAYOUT.bounds,
    screenR: Math.hypot(view.w, view.h) * MATH.half / BALANCE.camera.playerZoom + Z.spawn.offscreenPad,
    revive: LAYOUT.spawn,
    shelters: SHELTERS,
    loop: PARK.loop,
    visitors: g.visitors,
  };
}

/** 소동이 켜져 있는 동안(경고·밤·새벽) */
export const zombieOn = (g: Game): boolean => g.zombie.flow.mode !== 'off';

/** 새벽 뒤 낮으로: 기존 T 와 같은 경로(skipPhase)를 타서 phase 이벤트도 같이 나간다 */
function returnToDay(g: Game): void {
  endRun(g.zombie);
  if (g.cycle.phase === 'night') g.events.push({ type: 'phase', phase: skipPhase(g.cycle) });
}

/** 시간대를 직접 고르기 전에 진행 중인 소동을 접는다 */
export function endZombieRun(g: Game): void {
  endRun(g.zombie);
  g.zombie.flow.mode = 'off';
  g.zombie.flow.openIn = -1;
}

/** T(시간 건너뛰기): 소동 중에는 막는다. 막았으면 true */
export function blockSkip(g: Game): boolean {
  if (!zombieOn(g)) return false;
  g.events.push({ type: 'notice', text: tr().notice.noSkip });
  return true;
}

/** Space 를 소동이 가로챘으면 true (필살 탑승 · 음식 먹기 · 결과 카드 닫기) */
export function zombieInteract(g: Game): boolean {
  const z = g.zombie;
  const mode = z.flow.mode;
  if (mode === 'off') return false;
  if (mode === 'dawn') {
    leaveDawn(g);
    return true;
  }
  if (z.ult.active || z.fighter.faintT > 0) return true;
  // 놀이기구 일반 탑승 중에는 Space 로 자유롭게 내릴 수 있다
  if (g.mode.kind === 'riding') return false;
  const p = g.player;
  const near = g.nearest;
  const ctx = makeCtx(g);
  const charge = near ? z.charges.find((c) => c.id === near.id) : undefined;
  if (charge) {
    // 놀이기구 탑승은 낮·노을·밤 모두 똑같다: 그 기구에 그대로 앉아 탄다(따로 튀어나와 돌아다니지 않는다).
    // 밤에는 구출한 방문객을 함께 태워 대피시키고, 충전된 기구라면 타는 순간 주변 좀비를 정화하는 파동이 퍼진다
    if (mode === 'night') {
      if (escortCount(z) > 0) boardEscortsToRide(z, ctx, charge.id, charge.x, charge.y);
      if (chargeReady(charge)) boardRideBurst(z, ctx, charge);
    }
    return false;
  }
  // 꺼진 가로등 앞에서 Space → 재점화(20초 안전지대 + 주변 충격)
  if (mode === 'night') {
    const dark = nearestDarkLamp(z.lamps, p.x, p.y);
    if (dark && relightLamp(z, ctx, dark)) return true;
  }
  // 음식을 들고 있으면 바로 먹어 하트 +1
  const i = p.held.findIndex(isFood);
  if (i >= 0 && healPlayer(z)) {
    const food = p.held[i] as string;
    p.held.splice(i, 1);
    pop(g.particles, g.rng, 'heart', PALETTE.fxHeart, p.x, p.y, p.lift);
    g.events.push({ type: 'eat', food: tr().foods[food] ?? food, plate: false, x: p.x, y: p.y });
    return true;
  }
  if (near && (near.kind === 'cafe' || near.kind === 'picnic')) {
    g.events.push({ type: 'notice', text: tr().notice.noSitAtNight });
    return true;
  }
  return false;
}

/** 한 프레임 — 순수 로직을 돌리고 월드 효과(불꽃·안개·기절 별·가로등 안전지대 입자)를 얹는다 */
export function updateZombieWorld(g: Game, dt: number, intent: Intent): ZombieTick {
  const z = g.zombie;
  const ctx = makeCtx(g);
  if (intent.zombie) zombieToggle(z, ctx, g.cycle.phase, g.netOn);
  // 판이 시작되면 타고 있던 놀이기구·줄·식사에서 나온다(안전하게 걷는 상태로)
  if (isActive(z.flow)) {
    if (g.mode.kind === 'queuing' || g.mode.kind === 'eating') {
      g.mode = { kind: 'walking' };
      g.meal = null;
    }
  }
  const candy = g.player.held.includes('cottonCandy');
  z.fighter.riding = g.mode.kind === 'riding';
  z.fighter.airborne = g.player.lift >= BALANCE.player.jumpClearLift;
  const cam = g.camera.yaw;
  const hasMove = intent.moveX !== 0 || intent.moveY !== 0;
  const dashDx = hasMove ? intent.moveX * Math.cos(cam) - intent.moveY * Math.sin(cam) : -Math.sin(g.player.yaw);
  const dashDy = hasMove ? intent.moveX * Math.sin(cam) + intent.moveY * Math.cos(cam) : Math.cos(g.player.yaw);
  const t = tickZombie(
    z,
    ctx,
    dt,
    g.player,
    g.cycle.phase,
    g.netOn,
    candy,
    { pressed: Boolean(intent.dash), dx: dashDx, dy: dashDy },
    // 직접 눌러야만 쏜다(클릭·X·K). 가만히 있으면 사격하지 않는다. 사거리 안 좀비가 있으면 가장 가까운 쪽, 없으면 바라보는 방향
    { pressed: Boolean(intent.fire), aimYaw: g.player.yaw },
  );
  if (t.step === 'end') returnToDay(g);

  // 놀이기구 회전: 필살 중이거나 일반 탑승 중이면 돈다
  if (zombieOn(g) || t.step === 'abort') {
    const ridingId = g.mode.kind === 'riding' ? g.mode.rideId : '';
    for (const r of g.rides) if (r.motion === 'spin') r.occupied = (z.ult.active && z.ult.rideId === r.id) || ridingId === r.id;
  }

  // 폭격 불꽃(화면 공간)
  if (z.ult.pendingFireworks > 0) {
    if (g.fireworks.queued < Z.ult.rainQueueMax) queueFinale(g.fireworks, 1);
    z.ult.pendingFireworks = 0;
  }

  const mode = z.flow.mode;
  // 기절 중에는 별이 빙글빙글
  if (z.fighter.faintT > 0) {
    z.noticeT -= dt;
    if (z.noticeT <= 0) {
      z.noticeT = Z.fx.mistEverySec * MATH.half;
      pop(g.particles, g.rng, 'sparkle', PALETTE.fxStar, g.player.x, g.player.y, BALANCE.player.hopArc * MATH.two);
    }
  }
  // 으스스한 초록·보라 안개(상한 있음)
  if (mode !== 'off') {
    z.mistT -= dt;
    if (z.mistT <= 0) {
      z.mistT = Z.fx.mistEverySec;
      let n = 0;
      for (const p of g.particles.list) if (p.alive && p.kind === 'mist') n++;
      if (n < Z.fx.mistMax) {
        const a = g.rng.next() * MATH.tau;
        const d = Math.sqrt(g.rng.next()) * Z.fx.mistRadius;
        spawn(g.particles, g.rng, 'mist', g.rng.pick(PALETTE.zombie.mist), g.camera.x + Math.cos(a) * d, g.camera.y + Math.sin(a) * d, Z.fx.mistLift, g.rng.range(-Z.fx.mistDrift, Z.fx.mistDrift), g.rng.range(-Z.fx.mistDrift, Z.fx.mistDrift), 0);
      }
    }
  }
  g.threat = z.threat;
  return t;
}

/** HUD 버튼용 원클릭 시작: 낮·노을이면 저녁으로 넘긴 뒤 곧바로 한밤의 소동을 시작한다 */
export function startZombieNow(g: Game): void {
  if (g.netOn || g.zombie.flow.mode !== 'off') return;
  while (g.cycle.phase !== 'night') g.events.push({ type: 'phase', phase: skipPhase(g.cycle) });
  g.zombie.flow.enabled = true;
  zombieToggle(g.zombie, makeCtx(g), g.cycle.phase, g.netOn);
}

/** 결과 카드의 「낮으로」: 카드가 다 뜬 뒤에만 */
export function leaveDawn(g: Game): void {
  if (dismissCard(g.zombie.flow)) returnToDay(g);
}

/** 결과 카드의 「한 번 더」: 낮을 거치지 않고 바로 새 판 */
export function retryZombie(g: Game): boolean {
  if (g.netOn || !dismissCard(g.zombie.flow)) return false;
  endRun(g.zombie);
  startZombieNow(g);
  return true;
}

/** 소동 중에도 평소처럼 걸어 다닐 방문객 목록(겁먹은 방문객은 따로 움직인다) */
export function zombieWalkers(g: Game): Visitor[] {
  return g.zombie.walkers;
}

export type { ZombieGame };
