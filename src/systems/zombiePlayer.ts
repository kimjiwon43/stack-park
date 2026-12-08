// 플레이어 전투 상태: 하트·피격·넉백·무적(깜빡임)·기절·부활.
import { BALANCE } from '../config/balance';
import { clampBounds, resolveCircles } from './collision';
import type { ZCtx, ZombieGame } from './zombieState';

const P = BALANCE.zombie.player;

export interface PlayerRef {
  x: number;
  y: number;
}

/** 플레이어 충돌 반지름 */
export const PLAYER_R: number = BALANCE.player.radius;

export function createFighter(): ZombieGame['fighter'] {
  return {
    hearts: P.hearts,
    invulT: 0,
    faintT: 0,
    fireT: 0,
    buffT: 0,
    kx: 0,
    ky: 0,
    hurtFlashT: 0,
    dashT: 0,
    dashCd: 0,
    dashDx: 0,
    dashDy: 0,
    dashTrailT: 0,
    spreadT: 0,
    speedT: 0,
    feverT: 0,
    shotCount: 0,
    riding: false,
    airborne: false,
  };
}

/** 맞을 수 있는 상태인가(무적·기절·대시·놀이기구 탑승·공중 점프·필살 중이 아니다) */
export const hittable = (z: ZombieGame): boolean =>
  z.fighter.invulT <= 0 && z.fighter.faintT <= 0 && z.fighter.dashT <= 0 && !z.fighter.riding && !z.fighter.airborne && !z.ult.active;

/** 별사탕 대시 발동(Shift). 쿨다운 중이거나 기절·필살 중이면 false */
export function triggerDash(z: ZombieGame, ctx: ZCtx, p: PlayerRef, dx: number, dy: number): boolean {
  const f = z.fighter;
  if (f.faintT > 0 || f.dashT > 0 || f.dashCd > 0 || z.ult.active) return false;
  const len = Math.hypot(dx, dy);
  const nx = len > 0 ? dx / len : 0;
  const ny = len > 0 ? dy / len : 1;
  const D = BALANCE.zombie.dash;
  f.dashT = D.sec;
  f.dashCd = D.cdSec;
  f.dashDx = nx;
  f.dashDy = ny;
  f.dashTrailT = 0;
  ctx.fx.star(p.x, p.y, 0);
  ctx.emit({ type: 'dash', x: p.x, y: p.y });
  return true;
}

/** 좀비가 닿았다. 맞았으면 true. 하트 −1 + 넉백 + 1초 무적, 0 이면 기절 */
export function hurtPlayer(z: ZombieGame, ctx: ZCtx, p: PlayerRef, fromX: number, fromY: number, knock: number): boolean {
  if (!hittable(z)) return false;
  const f = z.fighter;
  f.hearts = Math.max(0, f.hearts - 1);
  f.invulT = P.invulSec;
  f.hurtFlashT = P.hurtFlashSec;
  const d = Math.hypot(p.x - fromX, p.y - fromY) || 1;
  f.kx = ((p.x - fromX) / d) * knock;
  f.ky = ((p.y - fromY) / d) * knock;
  z.stats.hurts += 1;
  ctx.emit({ type: 'playerHurt' });
  ctx.fx.shake(BALANCE.zombie.fx.hurtShake);
  if (f.hearts <= 0) {
    f.faintT = P.faintSec;
    f.kx = 0;
    f.ky = 0;
    z.stats.faints += 1;
    ctx.emit({ type: 'faint' });
  }
  return true;
}

/** 하트 회복(음식). 이미 가득이면 false */
export function healPlayer(z: ZombieGame, amount: number = P.eatHearts): boolean {
  const f = z.fighter;
  if (f.hearts >= P.hearts || f.faintT > 0) return false;
  f.hearts = Math.min(P.hearts, f.hearts + amount);
  return true;
}

/** 시간 경과: 무적·넉백 감쇠·기절 → 부활(정문 앞, 하트 가득). 기절 중이면 true */
export function tickPlayer(z: ZombieGame, ctx: ZCtx, dtSec: number, p: PlayerRef): boolean {
  const f = z.fighter;
  f.invulT = Math.max(0, f.invulT - dtSec);
  f.hurtFlashT = Math.max(0, f.hurtFlashT - dtSec);
  f.buffT = Math.max(0, f.buffT - dtSec);
  f.dashCd = Math.max(0, f.dashCd - dtSec);
  f.spreadT = Math.max(0, f.spreadT - dtSec);
  f.speedT = Math.max(0, f.speedT - dtSec);
  f.feverT = Math.max(0, f.feverT - dtSec);
  if (f.dashT > 0 && f.faintT <= 0) {
    const D = BALANCE.zombie.dash;
    const step = Math.min(f.dashT, dtSec);
    f.dashT = Math.max(0, f.dashT - dtSec);
    const sp = BALANCE.player.speed * D.speedMul;
    p.x += f.dashDx * sp * step;
    p.y += f.dashDy * sp * step;
    resolveCircles(p, PLAYER_R, ctx.colliders);
    clampBounds(p, PLAYER_R, ctx.bounds);
    f.dashTrailT -= dtSec;
    if (f.dashTrailT <= 0) {
      f.dashTrailT = D.trailEverySec;
      ctx.fx.star(p.x, p.y, 0);
    }
    // 대시로 스쳐 지나간 좀비는 밀려나고 잠깐 기절한다
    for (const e of z.enemies) {
      if (!e.alive || e.phase !== 'chase') continue;
      const d = Math.hypot(e.x - p.x, e.y - p.y);
      if (d > e.r + D.pushR) continue;
      const u = d || 1;
      e.vx += ((e.x - p.x) / u) * D.pushSpeed;
      e.vy += ((e.y - p.y) / u) * D.pushSpeed;
      if (e.stunT < D.stunSec) {
        e.stunT = D.stunSec;
        ctx.fx.star(e.x, e.y, e.lift);
      }
    }
  }
  if (f.kx !== 0 || f.ky !== 0) {
    p.x += f.kx * dtSec;
    p.y += f.ky * dtSec;
    const drag = Math.max(0, 1 - P.knockDrag * dtSec);
    f.kx *= drag;
    f.ky *= drag;
    resolveCircles(p, PLAYER_R, ctx.colliders);
    clampBounds(p, PLAYER_R, ctx.bounds);
  }
  if (f.faintT > 0) {
    f.faintT -= dtSec;
    if (f.faintT <= 0) {
      f.faintT = 0;
      f.hearts = P.hearts;
      f.invulT = P.reviveInvulSec;
      f.kx = 0;
      f.ky = 0;
      p.x = ctx.revive.x;
      p.y = ctx.revive.y;
      // 일어난 자리 둘레 좀비는 밀려나 잠깐 멈춘다
      for (const e of z.enemies) {
        if (!e.alive || e.phase === 'cheer') continue;
        const d = Math.hypot(e.x - p.x, e.y - p.y);
        if (d > P.reviveClearR) continue;
        const u = d || 1;
        e.vx += ((e.x - p.x) / u) * P.reviveClearR * BALANCE.zombie.enemy.knockDrag;
        e.vy += ((e.y - p.y) / u) * P.reviveClearR * BALANCE.zombie.enemy.knockDrag;
        e.stunT = P.reviveStunSec;
      }
      ctx.fx.puff(p.x, p.y);
      ctx.fx.star(p.x, p.y, 0);
      ctx.emit({ type: 'revive' });
      return false;
    }
    return true;
  }
  return false;
}
