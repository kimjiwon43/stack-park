// 놀이기구 필살기: 충전(기구마다 35초 기본) → Space 로 필살 탑승 → 4효과(spinAura / fireworkRain / shockwave / ram).
// 모든 RideKind 는 RIDE_MOTION 기준 기본 매핑 + 기구별 조정 표(config/zombie.ts)로 4효과 중 하나가 된다.
import { BALANCE, MATH, RIDE_MOTION, type RideKind, type UltEffect, type UltParams } from '../config/balance';
import type { Rng } from './rng';
import { hurtEnemy, isHostile } from './zombieEnemies';
import { PLAYER_R, type PlayerRef } from './zombiePlayer';
import { emptyUlt, type Charge, type ZCtx, type ZombieGame } from './zombieState';

const Z = BALANCE.zombie;

export interface UltSpec {
  readonly effect: UltEffect;
  readonly chargeSec: number;
  readonly sec: number;
  readonly radius: number;
  readonly power: number;
  readonly bossPower: number;
  readonly params: UltParams;
}

export function ultimateOf(kind: RideKind): UltSpec {
  const tune = Z.ult.tune[kind];
  const effect = tune?.effect ?? Z.ult.byMotion[RIDE_MOTION[kind]];
  const P = Z.ult.effects[effect];
  const pm = tune?.powerMul ?? 1;
  return {
    effect,
    chargeSec: tune?.chargeSec ?? Z.charge.sec,
    sec: P.sec * (tune?.secMul ?? 1),
    radius: P.radius * (tune?.radiusMul ?? 1),
    power: P.power * pm,
    bossPower: P.bossPower * pm,
    params: P,
  };
}

export function createCharges(rides: readonly { id: string; kind: RideKind; x: number; y: number }[]): Charge[] {
  return rides.map((r) => ({ id: r.id, kind: r.kind, x: r.x, y: r.y, charge: 0, chargeSec: ultimateOf(r.kind).chargeSec }));
}

/** 판 시작: 기구마다 조금씩 다른 충전량에서 출발한다 */
export function resetCharges(charges: readonly Charge[], rng: Rng): void {
  for (const c of charges) c.charge = c.chargeSec * rng.range(Z.charge.startMin, Z.charge.startMax);
}

export const chargeReady = (c: Charge): boolean => c.charge >= c.chargeSec;
export const chargeFrac = (c: Charge): number => Math.min(1, c.charge / c.chargeSec);
export const readyCount = (z: ZombieGame): number => z.charges.reduce((n, c) => n + (chargeReady(c) ? 1 : 0), 0);

export function tickCharges(z: ZombieGame, dtSec: number): void {
  for (const c of z.charges) {
    if (z.ult.active && z.ult.rideId === c.id) continue;
    c.charge = Math.min(c.chargeSec, c.charge + dtSec);
  }
}

/** 필살 탑승 시작. 충전이 안 됐거나 이미 필살 중이면 false */
export function startUltimate(z: ZombieGame, ctx: ZCtx, rideId: string, p: PlayerRef): boolean {
  const c = z.charges.find((q) => q.id === rideId);
  if (!c || !chargeReady(c) || z.ult.active || z.fighter.faintT > 0 || z.flow.mode !== 'night') return false;
  const spec = ultimateOf(c.kind);
  c.charge = 0;
  const u = z.ult;
  Object.assign(u, emptyUlt());
  u.blasts = [];
  u.active = true;
  u.rideId = c.id;
  u.kind = c.kind;
  u.effect = spec.effect;
  u.dur = spec.sec;
  u.x = p.x;
  u.y = p.y;
  u.radius = spec.radius;
  u.power = spec.power;
  u.bossPower = spec.bossPower;
  z.stats.ultimates += 1;
  ctx.emit({ type: 'ultimate', ride: c.kind });
  ctx.fx.star(p.x, p.y, 0);
  return true;
}

const smooth = (u: number): number => {
  const k = Math.min(1, Math.max(0, u));
  return k * k * (MATH.three - MATH.two * k);
};

export interface UltControl {
  /** 이동 속도 배율(0 이면 제자리) */
  moveMul: number;
  /** 플레이어가 도는 속도(rad/s) */
  spin: number;
}

const NO_CONTROL: UltControl = { moveMul: 1, spin: 0 };

export function tickUltimate(z: ZombieGame, ctx: ZCtx, dtSec: number, p: PlayerRef): UltControl {
  const u = z.ult;
  if (!u.active) return NO_CONTROL;
  const P = Z.ult.effects[u.effect];
  u.t += dtSec;
  u.bossCd = Math.max(0, u.bossCd - dtSec);
  for (const b of u.blasts) b.age += dtSec;
  while (u.blasts.length > 0 && (u.blasts[0] as { age: number }).age > Z.ult.comboSec) u.blasts.shift();
  const frac = u.t / u.dur;
  const ctl: UltControl = { moveMul: P.moveMul, spin: P.spinRate };

  if (u.effect === 'spinAura') {
    u.lift = P.lift * (MATH.half + MATH.half * Math.sin(u.t * MATH.tau));
    for (const e of z.enemies) {
      if (!isHostile(e)) continue;
      const dx = e.x - p.x;
      const dy = e.y - p.y;
      const d = Math.hypot(dx, dy);
      if (d > u.radius + e.r) continue;
      hurtEnemy(z, ctx, e, (e.kind === 'boss' ? u.bossPower : u.power) * dtSec, 'ult');
      const k = d || 1;
      if (e.kind !== 'boss') {
        e.x += (dx / k) * P.push * dtSec;
        e.y += (dy / k) * P.push * dtSec;
      }
    }
    u.tick -= dtSec;
    if (u.tick <= 0) {
      u.tick = P.everySec;
      const a = ctx.rng.next() * MATH.tau;
      ctx.fx.star(p.x + Math.cos(a) * u.radius, p.y + Math.sin(a) * u.radius, 0);
    }
  } else if (u.effect === 'fireworkRain') {
    u.lift = P.lift * (frac < P.riseEnd ? smooth(frac / P.riseEnd) : frac < P.holdEnd ? 1 : 1 - smooth((frac - P.holdEnd) / (P.fallEnd - P.holdEnd)));
    u.rainT -= dtSec;
    while (u.rainT <= 0 && frac < P.holdEnd) {
      u.rainT += P.everySec;
      const a = ctx.rng.next() * MATH.tau;
      const d = Math.sqrt(ctx.rng.next()) * u.radius;
      const bx = u.x + Math.cos(a) * d;
      const by = u.y + Math.sin(a) * d;
      u.blasts.push({ x: bx, y: by, age: 0 });
      u.pendingFireworks += 1;
      ctx.fx.star(bx, by, 0);
      for (const e of z.enemies) {
        if (!isHostile(e) || Math.hypot(e.x - bx, e.y - by) > P.blastR + e.r) continue;
        hurtEnemy(z, ctx, e, e.kind === 'boss' ? u.bossPower : u.power, 'ult');
      }
    }
  } else if (u.effect === 'shockwave') {
    if (frac < P.riseEnd) u.lift = P.lift * smooth(frac / P.riseEnd);
    else if (frac < P.holdEnd) u.lift = P.lift;
    else if (frac < P.fallEnd) {
      const k = (frac - P.holdEnd) / (P.fallEnd - P.holdEnd);
      u.lift = P.lift * (1 - k * k);
    } else u.lift = 0;
    if (!u.impacted && frac >= P.fallEnd) {
      u.impacted = true;
      u.lift = 0;
      ctx.fx.shake(Z.fx.shockShake);
      ctx.fx.puff(p.x, p.y);
    }
    if (u.impacted && u.waveR < u.radius) {
      const prev = u.waveR;
      u.waveR = Math.min(u.radius, u.waveR + (u.radius / P.waveSec) * dtSec);
      for (const e of z.enemies) {
        if (!isHostile(e)) continue;
        const dx = e.x - p.x;
        const dy = e.y - p.y;
        const d = Math.hypot(dx, dy) - e.r;
        if ((prev > 0 && d <= prev) || d > u.waveR) continue;
        const k = Math.hypot(dx, dy) || 1;
        if (e.kind !== 'boss') {
          e.vx += (dx / k) * P.push;
          e.vy += (dy / k) * P.push;
        }
        e.stunT = Math.max(e.stunT, P.stun);
        hurtEnemy(z, ctx, e, e.kind === 'boss' ? u.bossPower : u.power, 'ult');
      }
    }
  } else {
    u.lift = 0;
    for (const e of z.enemies) {
      if (!isHostile(e)) continue;
      const dx = e.x - p.x;
      const dy = e.y - p.y;
      const d = Math.hypot(dx, dy);
      if (d > PLAYER_R + e.r + u.radius) continue;
      if (e.kind === 'boss') {
        if (u.bossCd > 0) continue;
        u.bossCd = P.everySec;
        const k = d || 1;
        e.vx += (dx / k) * P.push;
        e.vy += (dy / k) * P.push;
        ctx.fx.star(e.x, e.y, 0);
      }
      hurtEnemy(z, ctx, e, e.kind === 'boss' ? u.bossPower : u.power, 'ult');
    }
  }

  if (u.t >= u.dur) {
    u.active = false;
    u.lift = 0;
    z.fighter.buffT = Z.buff.ultSec;
  }
  return ctl;
}
