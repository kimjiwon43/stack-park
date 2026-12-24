// 겁먹은 방문객: 좀비가 다가오면 가까운 대피소(식당·푸드트럭)로 달려가 숨는다. 잡히면 좀비가 하나 늘고, 정화되면 돌아온다.
import { tr } from '../i18n';
import { BALANCE } from '../config/balance';
import { approachAngle, facingYaw } from './mathx';
import { resolveCircles } from './collision';
import { samplePath, type PathSample } from './path';
import type { Rng } from './rng';
import { nearestS } from './track';
import type { Visitor } from './visitors';
import { isHostile, spawnEnemy } from './zombieEnemies';
import { healPlayer, type PlayerRef } from './zombiePlayer';
import type { Enemy, VisitorZ, ZCtx, ZombieGame } from './zombieState';

const V = BALANCE.zombie.visitors;
/** 방문객 충돌 반지름은 플레이어보다 작게 */
const scratch: PathSample = { x: 0, y: 0, dx: 0, dy: 1 };
const BODY = BALANCE.player.radius * BALANCE.zombie.enemy.separation;

export function createVisitorZ(count: number, rng: Rng): VisitorZ[] {
  const vs: VisitorZ[] = Array.from({ length: count }, (_, id) => ({ id, scared: false, state: 'walk', caught: false, fleeT: 0, graceT: 0, shelter: -1, rideId: '', done: false }));
  const ids = vs.map((_, i) => i);
  for (let i = ids.length - 1; i > 0; i--) {
    const j = Math.min(i, Math.floor(rng.next() * (i + 1)));
    const t = ids[i] as number;
    ids[i] = ids[j] as number;
    ids[j] = t;
  }
  for (const id of ids.slice(0, V.scaredCount)) {
    const vz = vs[id] as VisitorZ;
    vz.scared = true;
    vz.graceT = rollGrace(spread(id + 1), spread(id + V.spreadSeedGap));
  }
  return vs;
}

/** 위기 방문객이 좀비에게 잡히지 않고 버티는 시간: 일부는 금방, 일부는 한참 */
function rollGrace(a: number, b: number): number {
  const quick = a < V.graceQuickFrac;
  const [lo, hi] = quick ? [V.graceQuickMin, V.graceQuickMax] : [V.graceLongMin, V.graceLongMax];
  return lo + b * (hi - lo);
}

/** 판 시작 때는 방문객 번호로 고르게 흩뿌린다(무작위 흐름을 건드리지 않는다) */
const spread = (n: number): number => (n * V.spreadStep) % 1;

/** 판 시작: 모두 길로 돌아가 있고, 겁먹은 방문객을 다시 뽑는다 */
export function resetVisitors(z: ZombieGame, rng: Rng): void {
  z.vis = createVisitorZ(z.vis.length, rng);
}

export const savedCount = (z: ZombieGame): number => z.stats.recycled + z.vis.reduce((n, v) => n + (v.scared && !v.caught ? 1 : 0), 0);
export const scaredTotal = (z: ZombieGame): number => z.stats.recycled + z.vis.reduce((n, v) => n + (v.scared ? 1 : 0), 0);
export const escortCount = (z: ZombieGame): number => z.vis.reduce((n, v) => n + (v.state === 'escort' ? 1 : 0), 0);
export const safeRideCount = (z: ZombieGame): number => z.vis.reduce((n, v) => n + (v.state === 'safeRide' ? 1 : 0), 0);
/** 렌더가 숨길 방문객인가 */
export const visitorHidden = (vz: VisitorZ | undefined): boolean => !!vz && (vz.state === 'hidden' || vz.state === 'zombie');

/** 플레이어가 데리고 온 방문객을 놀이기구에 안전하게 태운다. 태운 인원 수 반환 */
export function boardEscortsToRide(z: ZombieGame, ctx: ZCtx, rideId: string, rx: number, ry: number): number {
  let count = 0;
  z.vis.forEach((vz, i) => {
    if (vz.state !== 'escort') return;
    vz.state = 'safeRide';
    vz.fleeT = 0;
    vz.rideId = rideId;
    vz.caught = false;
    const v = ctx.visitors[i];
    if (v) {
      const ang = count * BALANCE.zombie.visitors.escortGap;
      v.x = rx + Math.cos(ang) * V.safeRideOrbitR;
      v.y = ry + Math.sin(ang) * V.safeRideOrbitR;
      v.moving = false;
      v.state = 'watch';
    }
    count += 1;
  });
  if (count <= 0) return 0;
  const pts = count * V.rideSavePts;
  z.stats.score += pts;
  const ch = z.charges.find((c) => c.id === rideId);
  if (ch) ch.charge = Math.min(ch.chargeSec, ch.charge + ch.chargeSec * V.rideChargeFrac * count);
  healPlayer(z, 1);
  ctx.fx.heart(rx, ry, V.safeRideLift, true);
  ctx.emit({ type: 'rideSave', x: rx, y: ry, count, pts });
  ctx.emit({ type: 'notice', text: tr().notice.escorted(count, pts) });
  return count;
}

function nearestShelter(ctx: ZCtx, x: number, y: number): number {
  let best = -1;
  let bd = Infinity;
  ctx.shelters.forEach((s, i) => {
    const d = Math.hypot(s.x - x, s.y - y);
    if (d < bd) {
      bd = d;
      best = i;
    }
  });
  return best;
}

function walkToward(v: Visitor, tx: number, ty: number, speed: number, dtSec: number, ctx: ZCtx): number {
  const dx = tx - v.x;
  const dy = ty - v.y;
  const d = Math.hypot(dx, dy);
  if (d > 0) {
    const step = Math.min(d, speed * dtSec);
    v.x += (dx / d) * step;
    v.y += (dy / d) * step;
    v.yaw = approachAngle(v.yaw, facingYaw(dx, dy), BALANCE.visitors.turnRate, dtSec);
    v.bob += speed * dtSec * BALANCE.visitors.bobPerUnit;
    resolveCircles(v, BODY, ctx.colliders);
  }
  v.moving = true;
  v.state = 'walk';
  return Math.hypot(tx - v.x, ty - v.y);
}

/** 좀비가 닿으면 방문객이 좀비가 된다 */
export function catchVisitors(z: ZombieGame, ctx: ZCtx, e: Enemy): void {
  z.vis.forEach((vz, i) => {
    if (!vz.scared || vz.graceT > 0 || (vz.state !== 'walk' && vz.state !== 'flee')) return;
    const v = ctx.visitors[i];
    if (!v) return;
    if (Math.hypot(v.x - e.x, v.y - e.y) > e.r + V.catchR) return;
    vz.state = 'zombie';
    vz.caught = true;
    spawnEnemy(z, ctx, 'sleepy', v.x, v.y, { force: true, fromVisitor: i, cheer: v.model, variant: v.model === 'visitorA' ? 0 : 1, rising: false });
    ctx.fx.puff(v.x, v.y);
  });
}

/** 정화가 끝나 만세를 마치면 원래 방문객으로 돌아온다 */
export function releaseVisitor(z: ZombieGame, ctx: ZCtx, e: Enemy): void {
  const vz = z.vis[e.fromVisitor];
  const v = ctx.visitors[e.fromVisitor];
  if (!vz || !v || vz.state !== 'zombie') return;
  v.x = e.x;
  v.y = e.y;
  vz.state = 'return';
  vz.done = true;
  vz.caught = false;
  e.fromVisitor = -1;
}

/** 방문객 한 프레임. 평소처럼 걸을 방문객 목록(tickVisitors 에 넘긴다)을 z.walkers 에 채워 돌려준다 */
export function tickZombieVisitors(z: ZombieGame, ctx: ZCtx, dtSec: number, p?: PlayerRef): Visitor[] {
  const out = z.walkers;
  out.length = 0;
  const hostile = z.enemies.filter(isHostile);
  const active = z.flow.mode === 'night' || z.flow.mode === 'warning';
  const canRescue = z.flow.mode === 'night' && !!p && !z.fighter.riding && z.fighter.faintT <= 0;
  let escortSlot = 0;
  ctx.visitors.forEach((v, i) => {
    const vz = z.vis[i];
    if (!vz || !vz.scared) {
      out.push(v);
      return;
    }
    if (vz.graceT > 0 && active) vz.graceT -= dtSec;
    // 판이 끝나면 숨어 있거나 놀이기구·동행 중이던 방문객이 나와 길로 돌아간다
    if (!active && (vz.state === 'hidden' || vz.state === 'flee' || vz.state === 'escort' || vz.state === 'safeRide')) {
      const sh = ctx.shelters[vz.shelter];
      if (sh && vz.state === 'hidden') {
        v.x = sh.x;
        v.y = sh.y;
      }
      vz.rideId = '';
      vz.state = 'return';
    }
    if (vz.state === 'safeRide') {
      v.moving = false;
      v.state = 'watch';
      vz.fleeT += dtSec;
      if (vz.fleeT >= V.safeRideSec) {
        vz.rideId = '';
        vz.state = 'return';
        vz.done = true;
      }
      return;
    }
    if (vz.state === 'hidden') {
      vz.fleeT += dtSec;
      if (vz.fleeT >= V.hideSec && active) {
        const sh = ctx.shelters[vz.shelter];
        if (sh) {
          v.x = sh.x;
          v.y = sh.y;
        }
        vz.state = 'return';
        vz.done = true;
      }
      if (vz.state === 'hidden') return;
    }
    if (vz.state === 'escort' && p) {
      escortSlot += 1;
      const dist = Math.hypot(p.x - v.x, p.y - v.y);
      const want = V.escortGap * escortSlot;
      if (dist > want) walkToward(v, p.x, p.y, V.escortSpeed, dtSec, ctx);
      else v.moving = false;
      return;
    }
    if (vz.state === 'walk' || vz.state === 'return') {
      if (canRescue && !vz.done && p && escortCount(z) < V.escortMax && Math.hypot(p.x - v.x, p.y - v.y) <= V.rescueR) {
        vz.state = 'escort';
        ctx.fx.heart(v.x, v.y, 0, false);
        ctx.emit({ type: 'rescue', x: v.x, y: v.y });
        return;
      }
      if (active) {
        for (const e of hostile) {
          if (Math.hypot(e.x - v.x, e.y - v.y) > V.fearR) continue;
          vz.state = 'flee';
          vz.fleeT = 0;
          vz.shelter = nearestShelter(ctx, v.x, v.y);
          break;
        }
      }
      if (vz.state === 'walk') {
        out.push(v);
        return;
      }
    }
    if (vz.state === 'flee') {
      if (canRescue && p && escortCount(z) < V.escortMax && Math.hypot(p.x - v.x, p.y - v.y) <= V.rescueR) {
        vz.state = 'escort';
        ctx.fx.heart(v.x, v.y, 0, false);
        ctx.emit({ type: 'rescue', x: v.x, y: v.y });
        return;
      }
      const sh = ctx.shelters[vz.shelter];
      vz.fleeT += dtSec;
      if (!sh) {
        vz.state = 'hidden';
        vz.fleeT = 0;
        return;
      }
      const left = walkToward(v, sh.x, sh.y, V.fleeSpeed, dtSec, ctx);
      vz.state = 'flee';
      if (left <= V.arriveDist || vz.fleeT >= V.fleeTimeoutSec) {
        vz.state = 'hidden';
        vz.fleeT = 0;
        v.moving = false;
      }
      return;
    }
    if (vz.state === 'return') {
      const s = nearestS(ctx.loop, v.x, v.y);
      samplePath(ctx.loop, s, true, scratch);
      const left = walkToward(v, scratch.x, scratch.y, V.returnSpeed, dtSec, ctx);
      if (left <= V.returnArrive) {
        v.s = s;
        vz.state = 'walk';
        if (vz.done) {
          // 위기를 벗어났다: 평범한 방문객으로 돌아가고 구한 수에 들어간다
          vz.done = false;
          vz.scared = false;
          z.stats.recycled += 1;
        }
        out.push(v);
      }
    }
  });
  if (z.flow.mode === 'night') spawnCrisis(z, ctx, dtSec);
  return out;
}

/** 위기 방문객이 모자라면 길을 걷던 방문객 하나가 새로 위기에 빠진다(좀비 소동 내내 계속 구할 사람이 생긴다) */
function spawnCrisis(z: ZombieGame, ctx: ZCtx, dtSec: number): void {
  z.stats.crisisT -= dtSec;
  if (z.stats.crisisT > 0) return;
  z.stats.crisisT = V.crisisGapMin + ctx.rng.next() * (V.crisisGapMax - V.crisisGapMin);
  const crisis = z.vis.reduce((n, v) => n + (v.scared ? 1 : 0), 0);
  if (crisis >= V.scaredCount) return;
  const pool: number[] = [];
  z.vis.forEach((vz, i) => {
    if (!vz.scared && vz.state === 'walk' && ctx.visitors[i]) pool.push(i);
  });
  if (pool.length === 0) return;
  const i = pool[Math.min(pool.length - 1, Math.floor(ctx.rng.next() * pool.length))] as number;
  const vz = z.vis[i] as VisitorZ;
  const v = ctx.visitors[i] as Visitor;
  vz.scared = true;
  vz.caught = false;
  vz.done = false;
  vz.graceT = rollGrace(ctx.rng.next(), ctx.rng.next());
  vz.state = 'flee';
  vz.fleeT = 0;
  vz.shelter = nearestShelter(ctx, v.x, v.y);
  ctx.fx.puff(v.x, v.y);
  ctx.emit({ type: 'notice', text: tr().notice.newScared });
}
