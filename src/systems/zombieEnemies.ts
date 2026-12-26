// 좀비 4종 + 보스: 스폰(가장자리·화면 밖·상한), 추격, 충돌, 가로등 감속·정화, 자동 사격 투사체, 정화.
import { tr } from '../i18n';
import { BALANCE, LAYOUT, MATH, type DropKind, type EnemyDef, type WaveDef } from '../config/balance';
import { MODELS } from '../models';
import { clampBounds, resolveCircles, type Bounds } from './collision';
import { facingYaw } from './mathx';
import type { Rng } from './rng';
import { lampCovering } from './zombieLamps';
import type { Charge, Drop, Enemy, Lamp, Shot, ZCtx, ZombieGame, ZombieKind } from './zombieState';
import { healPlayer, hurtPlayer, PLAYER_R, type PlayerRef } from './zombiePlayer';

const Z = BALANCE.zombie;
const E = Z.enemy;

export const defOf = (k: ZombieKind): EnemyDef => Z.enemies[k];

export function createEnemyPool(): Enemy[] {
  const n = Z.maxAlive + Z.poolExtra;
  return Array.from({ length: n }, (): Enemy => ({
    alive: false, kind: 'sleepy', variant: 0, phase: 'rising', x: 0, y: 0, vx: 0, vy: 0, yaw: 0, hp: 1, maxHp: 1, r: 1,
    stunT: 0, hitT: 0, age: 0, moving: false, lit: false, actT: 0, actLeft: 0, lift: 0, cheerModel: 'visitorA', cheerT: 0,
    fromVisitor: -1, purifyIn: 0, stompWarn: 0,
  }));
}

export function createShotPool(): Shot[] {
  return Array.from({ length: Z.maxShots }, (): Shot => ({ alive: false, x: 0, y: 0, vx: 0, vy: 0, life: 0, target: -1, dmg: 1, spin: 0, crit: false }));
}

export function createDropPool(): Drop[] {
  return Array.from({ length: Z.drops.max }, (): Drop => ({ alive: false, kind: 'spread', x: 0, y: 0, life: 0, age: 0 }));
}

const DROP_KINDS: readonly DropKind[] = ['spread', 'heal', 'speed'];

export function spawnDrop(z: ZombieGame, rng: Rng, x: number, y: number, kind?: DropKind): Drop | null {
  const slot = z.drops.find((d) => !d.alive);
  if (!slot) return null;
  slot.alive = true;
  slot.kind = kind ?? rng.pick(DROP_KINDS);
  slot.x = x;
  slot.y = y;
  slot.life = Z.drops.lifeSec;
  slot.age = 0;
  return slot;
}

/** 꺼진 가로등을 다시 켠다: 20초 동안 불빛 복구 + 반경 안 좀비 기절·피해 */
export function relightLamp(z: ZombieGame, ctx: ZCtx, lamp: Lamp): boolean {
  const L = Z.lamps;
  if (lamp.level >= L.minLevel || lamp.relightT > 0) return false;
  lamp.relightT = L.relightSec;
  lamp.level = 1;
  ctx.fx.star(lamp.x, lamp.y, 0);
  ctx.fx.puff(lamp.x, lamp.y);
  ctx.fx.shake(Z.fx.hurtShake);
  for (const e of z.enemies) {
    if (!isHostile(e)) continue;
    const d = Math.hypot(e.x - lamp.x, e.y - lamp.y);
    if (d > L.relightShockR) continue;
    const u = d || 1;
    e.vx += ((e.x - lamp.x) / u) * L.relightPush;
    e.vy += ((e.y - lamp.y) / u) * L.relightPush;
    e.stunT = Math.max(e.stunT, L.relightStun);
    hurtEnemy(z, ctx, e, L.relightDmg, 'lamp');
  }
  z.stats.score += Z.score.relight;
  ctx.emit({ type: 'relight', x: lamp.x, y: lamp.y });
  ctx.emit({ type: 'notice', text: tr().notice.relit(L.relightSec) });
  return true;
}

/** 충전된 놀이기구 탑승 시 필살 정화 파동 발동(플레이어는 그대로 안전하게 기구에 탑승한다) */
export function boardRideBurst(z: ZombieGame, ctx: ZCtx, charge: Charge): void {
  const T = Z.twists;
  charge.charge = 0;
  z.stats.ultimates += 1;
  z.fighter.buffT = Math.max(z.fighter.buffT, Z.buff.ultSec);
  ctx.fx.heart(charge.x, charge.y, 0, true);
  ctx.fx.star(charge.x, charge.y, 0);
  ctx.fx.shake(Z.fx.shockShake);
  for (const e of z.enemies) {
    if (!isHostile(e)) continue;
    const d = Math.hypot(e.x - charge.x, e.y - charge.y);
    if (d > T.boardBurstR) continue;
    const u = d || 1;
    e.vx += ((e.x - charge.x) / u) * Z.lamps.relightPush;
    e.vy += ((e.y - charge.y) / u) * Z.lamps.relightPush;
    e.stunT = Math.max(e.stunT, T.boardBurstStun);
    hurtEnemy(z, ctx, e, T.boardBurstDmg, 'ult');
  }
  ctx.emit({ type: 'ultimate', ride: charge.kind });
}

/** 드롭 아이템 이동(풍선 버프 시 자석 흡수) · 줍기 처리 */
export function tickDrops(z: ZombieGame, ctx: ZCtx, dtSec: number, p: PlayerRef): void {
  const D = Z.drops;
  const f = z.fighter;
  const magnet = f.speedT > 0 || f.feverT > 0;
  for (const d of z.drops) {
    if (!d.alive) continue;
    d.age += dtSec;
    d.life -= dtSec;
    if (d.life <= 0) {
      d.alive = false;
      continue;
    }
    const dx = p.x - d.x;
    const dy = p.y - d.y;
    const dist = Math.hypot(dx, dy);
    if (magnet && dist > 0 && dist <= D.magnetR) {
      const step = Math.min(dist, D.magnetSpeed * dtSec);
      d.x += (dx / dist) * step;
      d.y += (dy / dist) * step;
    }
    if (dist <= D.pickupR && f.faintT <= 0) {
      d.alive = false;
      ctx.fx.star(d.x, d.y, D.lift);
      if (d.kind === 'spread') {
        f.spreadT = Math.max(f.spreadT, D.spreadSec);
        ctx.emit({ type: 'notice', text: tr().notice.spread });
      } else if (d.kind === 'speed') {
        f.speedT = Math.max(f.speedT, D.speedSec);
        ctx.emit({ type: 'notice', text: tr().notice.speed });
      } else {
        if (healPlayer(z)) {
          ctx.fx.heart(p.x, p.y, 0, false);
          ctx.emit({ type: 'notice', text: tr().notice.heal });
        } else {
          // 풀피면 가장 가까운 미충전 놀이기구 필살기 충전!
          let best = z.charges[0];
          let bd = Infinity;
          for (const c of z.charges) {
            if (c.charge >= c.chargeSec) continue;
            const cd = Math.hypot(c.x - p.x, c.y - p.y);
            if (cd < bd) {
              bd = cd;
              best = c;
            }
          }
          if (best) best.charge = Math.min(best.chargeSec, best.charge + best.chargeSec * D.healChargeFrac);
          ctx.emit({ type: 'notice', text: tr().notice.fullHeal });
        }
      }
      z.stats.score += Z.score.pickup;
      ctx.emit({ type: 'pickup', kind: d.kind, x: d.x, y: d.y });
    }
  }
}

/** 모델 폭에서 충돌 반지름을 읽는다(하드코딩 없음) */
export function bodyRadius(kind: ZombieKind, variant: number): number {
  const def = defOf(kind);
  const id = def.models[variant % def.models.length] ?? def.models[0];
  const f = id ? MODELS[id].frames[0] : undefined;
  return (f ? Math.max(f.w, f.d) : 1) * def.radiusFrac;
}

/** 살아 있는(아직 좀비인) 수 — 정화 연출 중인 것은 세지 않는다 */
export const hostileCount = (z: ZombieGame): number => z.enemies.reduce((n, e) => n + (e.alive && e.phase !== 'cheer' ? 1 : 0), 0);
export const isHostile = (e: Enemy): boolean => e.alive && e.phase !== 'cheer';

// ── 스폰 지점 ───────────────────────────────────────────
export interface SpawnPoint {
  readonly x: number;
  readonly y: number;
}

/** 울타리 둘레(정문 앞 제외) + 묘비 자리. 모두 경계 안쪽이다 */
export function spawnPoints(b: Bounds = LAYOUT.bounds): SpawnPoint[] {
  const S = Z.spawn;
  const out: SpawnPoint[] = [];
  const gateX = LAYOUT.fence.gateX;
  const x0 = b.x0 + S.inset;
  const x1 = b.x1 - S.inset;
  const y0 = b.y0 + S.inset;
  const y1 = b.y1 - S.inset;
  for (let x = x0; x <= x1; x += S.step) {
    out.push({ x, y: y0 });
    if (Math.abs(x - gateX) > S.gateGap) out.push({ x, y: y1 });
  }
  for (let y = y0 + S.step; y < y1; y += S.step) {
    out.push({ x: x0, y }, { x: x1, y });
  }
  for (const g of S.graves) out.push({ x: g[0], y: g[1] });
  return out;
}

const POINTS = spawnPoints();

/** 플레이어에게서 minDist 이상 떨어진 스폰 지점 하나(없으면 가장 먼 곳) */
export function pickSpawnPoint(rng: Rng, px: number, py: number, minDist: number): SpawnPoint {
  for (let i = 0; i < Z.spawn.tries; i++) {
    const p = rng.pick(POINTS);
    if (Math.hypot(p.x - px, p.y - py) >= minDist) return p;
  }
  let best = POINTS[0] as SpawnPoint;
  let bd = -1;
  for (const p of POINTS) {
    const d = Math.hypot(p.x - px, p.y - py);
    if (d > bd) {
      bd = d;
      best = p;
    }
  }
  return best;
}

export function pickKind(rng: Rng, mix: WaveDef['mix']): Exclude<ZombieKind, 'boss'> {
  const keys = Object.keys(mix) as Exclude<ZombieKind, 'boss'>[];
  let total = 0;
  for (const k of keys) total += mix[k] ?? 0;
  let r = rng.next() * total;
  for (const k of keys) {
    r -= mix[k] ?? 0;
    if (r <= 0) return k;
  }
  return keys[keys.length - 1] ?? 'sleepy';
}

export interface SpawnOpts {
  readonly force?: boolean;
  readonly fromVisitor?: number;
  readonly cheer?: Enemy['cheerModel'];
  readonly variant?: number;
  readonly rising?: boolean;
}

/** 빈 칸에 좀비를 세운다. 상한이 차 있으면 null(force 면 풀 여유분을 쓴다) */
export function spawnEnemy(z: ZombieGame, ctx: ZCtx, kind: ZombieKind, x: number, y: number, opts: SpawnOpts = {}): Enemy | null {
  if (!opts.force && hostileCount(z) >= Z.maxAlive) return null;
  const e = z.enemies.find((q) => !q.alive);
  if (!e) return null;
  const def = defOf(kind);
  e.alive = true;
  e.kind = kind;
  e.variant = opts.variant ?? Math.floor(ctx.rng.next() * def.models.length);
  e.phase = opts.rising === false ? 'chase' : 'rising';
  e.x = x;
  e.y = y;
  e.vx = 0;
  e.vy = 0;
  e.yaw = 0;
  e.hp = def.hp;
  e.maxHp = def.hp;
  e.r = bodyRadius(kind, e.variant);
  e.stunT = 0;
  e.hitT = 0;
  e.age = 0;
  e.moving = false;
  e.lit = false;
  e.actT = def.leap ? ctx.rng.range(0, def.leap.everySec) : def.stomp ? def.stomp.everySec : 0;
  e.actLeft = 0;
  e.lift = 0;
  e.cheerModel = opts.cheer ?? ctx.rng.pick(Z.cheerModels);
  e.cheerT = 0;
  e.fromVisitor = opts.fromVisitor ?? -1;
  e.purifyIn = 0;
  e.stompWarn = 0;
  ctx.fx.puff(x, y);
  return e;
}

export const modelOf = (e: Enemy) => {
  const def = defOf(e.kind);
  return def.models[e.variant % def.models.length] ?? (def.models[0] as NonNullable<(typeof def.models)[number]>);
};

// ── 정화 ────────────────────────────────────────────────
export function purifyEnemy(z: ZombieGame, ctx: ZCtx, e: Enemy, byUlt = false): void {
  if (!isHostile(e)) return;
  e.phase = 'cheer';
  e.cheerT = E.cheerSec;
  e.hp = 0;
  e.moving = false;
  e.stompWarn = 0;
  e.actLeft = 0;
  if (e.fromVisitor >= 0) {
    const vz = z.vis[e.fromVisitor];
    if (vz) vz.caught = false;
  }
  z.stats.purified += 1;
  const S = z.stats;
  if (z.flow.mode === 'dawn') {
    // 새벽 햇살이 치운 것은 점수·콤보에 넣지 않는다(좀비를 많이 남길수록 최고 기록이 오르지 않게)
    ctx.fx.heart(e.x, e.y, e.lift, false);
    ctx.emit({ type: 'purify', x: e.x, y: e.y, pts: 0 });
    return;
  }
  S.combo = S.comboT > 0 ? S.combo + 1 : 1;
  S.comboT = Math.max(Z.fever.comboDecaySec, byUlt ? Z.ult.comboSec : 0);
  S.bestCombo = Math.max(S.bestCombo, S.combo);
  // 8콤보 달성 시 시티팝 피버 발동!
  if (z.flow.mode === 'night' && S.combo >= Z.fever.comboAt && z.fighter.feverT <= 0 && S.combo % Z.fever.comboAt === 0) {
    z.fighter.feverT = Z.fever.sec;
    ctx.fx.heart(e.x, e.y, e.lift, true);
    ctx.emit({ type: 'fever', x: e.x, y: e.y });
  }
  const basePts = e.kind === 'boss' ? Z.score.boss : Z.score.purify;
  const pts = Math.round(basePts * (1 + Math.max(0, S.combo - 1) * Z.score.comboStep));
  S.score += pts;
  const big = e.kind === 'boss' || (byUlt && S.combo >= Z.ult.comboBig);
  ctx.fx.heart(e.x, e.y, e.lift, big);
  ctx.emit({ type: 'purify', x: e.x, y: e.y, pts });
  const def = defOf(e.kind);
  // 폭탄 좀비 변칙: 정화 시 주변 좀비에게 연쇄 폭발 피해!
  if (z.flow.mode === 'night' && def.explode) {
    ctx.fx.star(e.x, e.y, e.lift);
    ctx.fx.shake(Z.fx.hurtShake);
    for (const o of z.enemies) {
      if (o === e || !isHostile(o)) continue;
      if (Math.hypot(o.x - e.x, o.y - e.y) <= def.explode.radius) {
        o.stunT = Math.max(o.stunT, def.explode.stun);
        hurtEnemy(z, ctx, o, def.explode.dmg, 'ult');
      }
    }
  }
  // 분열 좀비 변칙: 정화 시 빠른 고양이 좀비로 분열!
  if (z.flow.mode === 'night' && def.splitCount && def.splitCount > 0) {
    for (let k = 0; k < def.splitCount; k++) {
      const ang = ctx.rng.next() * MATH.tau;
      const sx = e.x + Math.cos(ang) * E.hitFlashSec * Z.shot.speed * MATH.half;
      const sy = e.y + Math.sin(ang) * E.hitFlashSec * Z.shot.speed * MATH.half;
      spawnEnemy(z, ctx, 'cat', sx, sy, { rising: false });
    }
    ctx.fx.puff(e.x, e.y);
  }
  // 밤 진행 중 정화 시 일정 확률로 반짝이는 드롭 아이템 생성
  if (z.flow.mode === 'night' && e.kind !== 'boss') {
    const chance = e.kind === 'bear' ? Z.drops.bearChance : Z.drops.chance;
    if (ctx.rng.next() < chance) {
      const preferHeal = z.fighter.hearts <= MATH.two && ctx.rng.next() < MATH.half;
      spawnDrop(z, ctx.rng, e.x, e.y, preferHeal ? 'heal' : undefined);
    }
  }
  if (e.kind === 'boss') {
    S.bossDown = true;
    z.bossIdx = -1;
    ctx.fx.shake(Z.fx.bossSpawnShake);
  }
}

/** 피해. 체력이 0 이하면 정화. shot 이면 zombieHit 이벤트·별 */
export function hurtEnemy(z: ZombieGame, ctx: ZCtx, e: Enemy, dmg: number, how: 'shot' | 'ult' | 'lamp', pushX = 0, pushY = 0): void {
  if (!isHostile(e)) return;
  e.hp -= dmg;
  if (how === 'shot') {
    e.hitT = E.hitFlashSec;
    ctx.emit({ type: 'zombieHit' });
    ctx.fx.star(e.x, e.y, e.lift);
    const def = defOf(e.kind);
    e.vx += pushX * def.hitPush;
    e.vy += pushY * def.hitPush;
  } else if (how === 'ult') {
    e.hitT = E.hitFlashSec;
  }
  if (e.hp <= 0) purifyEnemy(z, ctx, e, how === 'ult');
}

// ── 자동 사격 ───────────────────────────────────────────
export function fireMods(z: ZombieGame, candy: boolean): { rate: number; range: number } {
  const B = Z.buff;
  let rate = 1;
  let range = 1;
  if (z.fighter.buffT > 0) {
    rate *= B.ultRateMul;
    range *= B.ultRangeMul;
  }
  if (candy) {
    rate *= B.candyRateMul;
    range *= B.candyRangeMul;
  }
  if (z.fighter.spreadT > 0) rate *= Z.drops.spreadRateMul;
  if (z.fighter.feverT > 0) rate *= Z.fever.rateMul;
  return { rate, range };
}

/** 사거리 안 가장 가까운 좀비 번호(없으면 -1) */
export function nearestTarget(z: ZombieGame, x: number, y: number, range: number): number {
  let best = -1;
  let bd = range;
  z.enemies.forEach((e, i) => {
    if (!e.alive || e.phase !== 'chase') return;
    const d = Math.hypot(e.x - x, e.y - y);
    if (d <= bd) {
      bd = d;
      best = i;
    }
  });
  return best;
}

export function tickFire(z: ZombieGame, dtSec: number, p: PlayerRef, candy: boolean, trigger = true, aimYaw?: number): boolean {
  const f = z.fighter;
  f.fireT = Math.max(0, f.fireT - dtSec);
  if (!trigger || f.fireT > 0 || f.faintT > 0) return false;
  const m = fireMods(z, candy);
  const ti = nearestTarget(z, p.x, p.y, Z.shot.range * m.range);
  const t = z.enemies[ti];
  if (!t && aimYaw === undefined) return false;
  const baseAng = t ? Math.atan2(t.y - p.y, t.x - p.x) : Math.atan2(Math.cos(aimYaw ?? 0), -Math.sin(aimYaw ?? 0));
  const spread = f.spreadT > 0;
  const fever = f.feverT > 0;
  const angles: readonly number[] =
    spread && fever
      ? [-Z.drops.spreadAngle * MATH.two, -Z.drops.spreadAngle, 0, Z.drops.spreadAngle, Z.drops.spreadAngle * MATH.two]
      : spread
        ? [-Z.drops.spreadAngle, 0, Z.drops.spreadAngle]
        : fever
          ? [-Z.fever.twinAngle, Z.fever.twinAngle]
          : [0];
  f.shotCount += 1;
  const isCrit = f.shotCount % Z.crit.every === 0;
  let fired = false;
  for (const off of angles) {
    const s = z.shots.find((q) => !q.alive);
    if (!s) break;
    const ang = baseAng + off;
    s.alive = true;
    s.x = p.x;
    s.y = p.y;
    s.vx = Math.cos(ang) * Z.shot.speed;
    s.vy = Math.sin(ang) * Z.shot.speed;
    s.life = Z.shot.lifeSec;
    s.target = off === 0 ? ti : -1;
    s.dmg = isCrit ? Z.shot.dmg * Z.crit.dmgMul : Z.shot.dmg;
    s.spin = 0;
    s.crit = isCrit;
    fired = true;
  }
  if (!fired) return false;
  f.fireT = Z.shot.everySec * m.rate;
  return true;
}

/** 투사체 이동(살짝 휘어 쫓는다)·명중 판정(선분 대 원이라 빠르게 지나가도 놓치지 않는다) */
export function tickShots(z: ZombieGame, ctx: ZCtx, dtSec: number): void {
  const S = Z.shot;
  for (const s of z.shots) {
    if (!s.alive) continue;
    s.life -= dtSec;
    s.spin += dtSec;
    if (s.life <= 0) {
      s.alive = false;
      continue;
    }
    const t = z.enemies[s.target];
    if (t && t.alive && t.phase === 'chase') {
      const sp = Math.hypot(s.vx, s.vy) || S.speed;
      const want = Math.atan2(t.y - s.y, t.x - s.x);
      const cur = Math.atan2(s.vy, s.vx);
      let diff = want - cur;
      diff = Math.atan2(Math.sin(diff), Math.cos(diff));
      const turn = Math.max(-S.homing * dtSec, Math.min(S.homing * dtSec, diff));
      s.vx = Math.cos(cur + turn) * sp;
      s.vy = Math.sin(cur + turn) * sp;
    }
    const nx = s.x + s.vx * dtSec;
    const ny = s.y + s.vy * dtSec;
    let hit: Enemy | null = null;
    let hd = Infinity;
    const sx = nx - s.x;
    const sy = ny - s.y;
    const len2 = sx * sx + sy * sy;
    for (const e of z.enemies) {
      if (!e.alive || e.phase !== 'chase') continue;
      const u = len2 > 0 ? Math.max(0, Math.min(1, ((e.x - s.x) * sx + (e.y - s.y) * sy) / len2)) : 0;
      const d = Math.hypot(e.x - (s.x + sx * u), e.y - (s.y + sy * u));
      if (d <= e.r + S.radius && u < hd) {
        hit = e;
        hd = u;
      }
    }
    if (hit) {
      s.alive = false;
      const sp = Math.hypot(s.vx, s.vy) || 1;
      hurtEnemy(z, ctx, hit, s.dmg, 'shot', s.vx / sp, s.vy / sp);
      if (s.crit) {
        z.stats.score += Z.score.critBonus;
        ctx.fx.star(hit.x, hit.y, hit.lift);
        ctx.fx.heart(hit.x, hit.y, hit.lift, false);
        ctx.emit({ type: 'crit', x: hit.x, y: hit.y });
        for (const o of z.enemies) {
          if (o === hit || !isHostile(o)) continue;
          if (Math.hypot(o.x - hit.x, o.y - hit.y) <= Z.crit.splashR) hurtEnemy(z, ctx, o, Z.crit.splashDmg, 'shot');
        }
      }
      continue;
    }
    s.x = nx;
    s.y = ny;
  }
}

// ── 추격 AI ─────────────────────────────────────────────
/** 한 프레임 좀비 갱신. 닿으면 플레이어를 다치게 한다 */
export function tickEnemies(z: ZombieGame, ctx: ZCtx, dtSec: number, p: PlayerRef, hooks: { onCatch: (e: Enemy) => void; onCheerEnd: (e: Enemy) => void }): void {
  const list = z.enemies;
  for (let i = 0; i < list.length; i++) {
    const e = list[i] as Enemy;
    if (!e.alive) continue;
    e.age += dtSec;
    e.hitT = Math.max(0, e.hitT - dtSec);
    if (e.phase === 'cheer') {
      e.cheerT -= dtSec;
      e.lift = Math.abs(Math.sin(e.age * Z.enemy.wobbleHz * Math.PI)) * BALANCE.squash.cheerHop;
      if (e.cheerT <= 0) {
        e.alive = false;
        hooks.onCheerEnd(e);
      }
      continue;
    }
    if (e.purifyIn > 0) {
      e.purifyIn -= dtSec;
      if (e.purifyIn <= 0) purifyEnemy(z, ctx, e);
      continue;
    }
    if (e.phase === 'rising') {
      if (e.age >= E.riseSec) e.phase = 'chase';
      continue;
    }
    const def = defOf(e.kind);
    // 넉백
    e.x += e.vx * dtSec;
    e.y += e.vy * dtSec;
    const drag = Math.max(0, 1 - E.knockDrag * dtSec);
    e.vx *= drag;
    e.vy *= drag;
    e.stunT = Math.max(0, e.stunT - dtSec);

    // 가로등 불빛: 감속 + 천천히 정화(보스는 감속만)
    const lamp = lampCovering(z.lamps, e.x, e.y);
    e.lit = lamp !== null;
    if (lamp && def.lampBurn) {
      e.hp -= Z.lamps.dps * dtSec;
      if (e.hp <= 0) {
        purifyEnemy(z, ctx, e);
        continue;
      }
    }

    e.moving = false;
    let dx = p.x - e.x;
    let dy = p.y - e.y;
    let dist = Math.hypot(dx, dy);
    // 가까운 방문객이 있으면 그쪽으로 끌린다
    const lure = nearestScared(z, ctx, e);
    if (lure && lure.d < dist) {
      dx = lure.x - e.x;
      dy = lure.y - e.y;
      dist = lure.d;
    }
    const stomping = e.stompWarn > 0;
    if (e.stunT <= 0 && !stomping) {
      let speed = def.speed * (e.lit ? Z.lamps.slowMul : 1);
      // 고양이 폴짝: 가까워지면 짧게 훌쩍 뛴다
      if (def.leap) {
        e.actT -= dtSec;
        if (e.actLeft > 0) {
          e.actLeft -= dtSec;
          speed = def.speed * def.leap.speedMul;
          e.lift = Math.sin((1 - e.actLeft / def.leap.sec) * Math.PI) * def.leap.hop;
        } else {
          e.lift = 0;
          if (e.actT <= 0 && dist <= def.leap.triggerDist) {
            e.actLeft = def.leap.sec;
            e.actT = def.leap.everySec;
          }
        }
      }
      // 유령 좀비 변칙: 일정 주기로 플레이어 옆으로 순간이동!
      if (def.blink && dist > 1) {
        e.actT -= dtSec;
        if (e.actT <= 0) {
          e.actT = def.blink.everySec;
          const side = ctx.rng.next() < MATH.half ? 1 : -1;
          const ang = Math.atan2(dy, dx) + side * MATH.halfPi * MATH.half;
          ctx.fx.puff(e.x, e.y);
          e.x += Math.cos(ang) * def.blink.dist;
          e.y += Math.sin(ang) * def.blink.dist;
          clampBounds(e, e.r, ctx.bounds);
          resolveCircles(e, e.r, ctx.colliders);
          ctx.fx.puff(e.x, e.y);
        }
      }
      if (dist > 1) {
        const wob = Math.sin(e.age * E.wobbleHz + i) * E.wobbleAmp;
        const c = Math.cos(wob);
        const s = Math.sin(wob);
        const ux = dx / dist;
        const uy = dy / dist;
        const mx = ux * c - uy * s;
        const my = ux * s + uy * c;
        const ix = e.x + mx * speed * dtSec;
        const iy = e.y + my * speed * dtSec;
        e.x = ix;
        e.y = iy;
        resolveCircles(e, e.r, ctx.colliders);
        // 막혔으면 벽을 따라 미끄러진다
        const rx = e.x - ix;
        const ry = e.y - iy;
        const rl = Math.hypot(rx, ry);
        if (rl > 0) {
          const nx = rx / rl;
          const ny = ry / rl;
          const sign = -ny * ux + nx * uy >= 0 ? 1 : -1;
          e.x += -ny * sign * speed * dtSec * E.slideMul;
          e.y += nx * sign * speed * dtSec * E.slideMul;
          resolveCircles(e, e.r, ctx.colliders);
        }
        e.yaw = facingYaw(mx, my);
        e.moving = true;
      }
    }
    // 보스 발구르기: 원형 경고 → 충격파
    if (def.stomp) {
      if (e.stompWarn > 0) {
        e.stompWarn -= dtSec;
        if (e.stompWarn <= 0) {
          e.stompWarn = 0;
          e.actT = def.stomp.everySec;
          ctx.emit({ type: 'bossStomp' });
          ctx.fx.shake(def.stomp.shake);
          ctx.fx.puff(e.x, e.y);
          if (Math.hypot(p.x - e.x, p.y - e.y) <= def.stomp.radius) hurtPlayer(z, ctx, p, e.x, e.y, def.stomp.knock);
        }
      } else if (e.stunT <= 0) {
        e.actT -= dtSec;
        if (e.actT <= 0) e.stompWarn = def.stomp.warnSec;
      }
    }
    clampBounds(e, e.r, ctx.bounds);

    // 서로 겹치지 않게
    for (let j = i + 1; j < list.length; j++) {
      const o = list[j] as Enemy;
      if (!o.alive || o.phase === 'cheer') continue;
      const ox = o.x - e.x;
      const oy = o.y - e.y;
      const od = Math.hypot(ox, oy);
      const min = (e.r + o.r) * E.separation;
      if (od >= min || od === 0) continue;
      const half = (min - od) * MATH.half;
      e.x -= (ox / od) * half;
      e.y -= (oy / od) * half;
      o.x += (ox / od) * half;
      o.y += (oy / od) * half;
    }

    // 방문객을 붙잡는다
    hooks.onCatch(e);

    // 플레이어에게 닿음
    const pd = Math.hypot(p.x - e.x, p.y - e.y);
    if (pd <= e.r + PLAYER_R) {
      if (hurtPlayer(z, ctx, p, e.x, e.y, def.touchKnock)) e.stunT = E.touchStunSec;
    }
  }
}

/** 이 좀비에서 가장 가까운, 아직 잡히지 않은 겁먹은 방문객 */
function nearestScared(z: ZombieGame, ctx: ZCtx, e: Enemy): { x: number; y: number; d: number } | null {
  let best: { x: number; y: number; d: number } | null = null;
  let bd: number = Z.visitors.lureR;
  z.vis.forEach((vz, i) => {
    if (!vz.scared || (vz.state !== 'walk' && vz.state !== 'flee')) return;
    const v = ctx.visitors[i];
    if (!v) return;
    const d = Math.hypot(v.x - e.x, v.y - e.y);
    if (d < bd) {
      bd = d;
      best = { x: v.x, y: v.y, d };
    }
  });
  return best;
}
