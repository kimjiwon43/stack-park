// 게임 상태 → 그릴 물체 목록. 정적 배치 + 놀이기구 회전 + 플레이어·들고 있는 것·방문객·퍼레이드.
import { BALANCE, FOOD_SPOTS, MATH, type DropKind } from '../config/balance';
import { PALETTE } from '../config/palette';
import { MODELS, type ModelId } from '../models';
import { facingYaw } from '../systems/mathx';
import { paradeShowing } from '../systems/parade';
import { chargeFrac, chargeReady } from '../systems/zombieUlt';
import { nearestDarkLamp } from '../systems/zombieLamps';
import { modelOf } from '../systems/zombieEnemies';
import { visitorHidden } from '../systems/zombieVisitors';
import { pickDef, type AnimState } from '../world/anim';
import { buddyOf, playerScale, type Game } from '../world/game';
import { PARK } from '../world/layout';

export interface RenderItem {
  model: ModelId;
  x: number;
  y: number;
  yaw: number;
  lift: number;
  sxy: number;
  sz: number;
  /** 깊이 정렬 기준 월드 위치(기본은 자기 위치)와 보정 */
  ax: number;
  ay: number;
  bias: number;
  /** 그림자 크기 배율(0 = 없음) */
  shadow: number;
  /** 큰 물체에 가려져도 비쳐 보이게 한 번 더 반투명하게 그린다(플레이어) */
  ghost: boolean;
  /** 동작 애니메이션 상태(없으면 기본 모델)와 그 재생 시각 */
  anim: AnimState | null;
  animT: number;
  /** 위층일수록 이 월드 벡터(층당)만큼 밀려 기울어 보인다 */
  lx: number;
  ly: number;
  /** 고정 포즈 프레임(바이킹 배 기울기 등). -1 이면 시간 애니메이션 */
  frameOverride: number;
  /** 발광(가로등 번짐) 배율 0~1. 가로등이 꺼지면 0 */
  glow: number;
  /** 발밑 초록 번짐 세기(좀비). 0 이면 없음 */
  aura: number;
  // 렌더가 채움
  sx: number;
  sy: number;
  sortY: number;
  frame: number;
}

export class ItemList {
  readonly items: RenderItem[] = [];
  n = 0;

  reset(): void {
    this.n = 0;
  }

  push(model: ModelId, x: number, y: number, yaw: number): RenderItem {
    let it = this.items[this.n];
    if (!it) {
      it = { model, x, y, yaw, lift: 0, sxy: 1, sz: 1, ax: x, ay: y, bias: 0, shadow: 1, ghost: false, anim: null, animT: 0, lx: 0, ly: 0, frameOverride: -1, glow: 1, aura: 0, sx: 0, sy: 0, sortY: 0, frame: 0 };
      this.items.push(it);
    }
    this.n++;
    it.model = model;
    it.x = x;
    it.y = y;
    it.yaw = yaw;
    it.lift = 0;
    it.sxy = 1;
    it.sz = 1;
    it.ax = x;
    it.ay = y;
    it.bias = 0;
    it.shadow = 1;
    it.ghost = false;
    it.anim = null;
    it.animT = 0;
    it.lx = 0;
    it.ly = 0;
    it.frameOverride = -1;
    it.glow = 1;
    it.aura = 0;
    return it;
  }
}

const easeOutBack = (t: number): number => {
  const c1 = MATH.three * MATH.half;
  const k = t - 1;
  return 1 + (c1 + 1) * k * k * k + c1 * k * k;
};

/** idle 숨쉬기: 세로가 살짝 늘었다 줄고 가로는 반대로 */
function breathe(it: RenderItem, t: number, seed: number): void {
  const w = Math.sin(t * BALANCE.squash.breathRate + seed * BALANCE.squash.idleOffset) * BALANCE.squash.breathAmp;
  it.sz *= 1 + w;
  it.sxy *= 1 - w * BALANCE.squash.breathXY;
}

/** 걷기: 발 디딜 때(바닥) 눌렸다가 공중에서 늘어난다 + 이동 방향으로 기울기 */
function walkMotion(it: RenderItem, phase: number, dirX: number, dirY: number): void {
  const w = BALANCE.squash.walkAmp * (Math.abs(Math.sin(phase)) * MATH.two - 1);
  it.sz *= 1 + w;
  it.sxy *= 1 - w * BALANCE.squash.walkXY;
  it.lx = dirX * BALANCE.squash.lean;
  it.ly = dirY * BALANCE.squash.lean;
}

const HELD_FOOD: ReadonlySet<ModelId> = new Set(FOOD_SPOTS.flatMap((s) => (s.kind === 'truck' ? (s.menu ?? []).map((m) => m.model) : [])));

export function collectItems(g: Game, list: ItemList): void {
  list.reset();
  const t = g.timeSec;
  const rideYaw = new Map(g.rides.map((r) => [r.id, r.yaw] as const));
  const rideMode = g.mode;
  const rideNow = rideMode.kind === 'riding' ? g.rides.find((r) => r.id === rideMode.rideId) : undefined;
  for (const o of PARK.objects) {
    const it = list.push(o.model, o.x, o.y, rideYaw.get(o.id) ?? o.yaw);
    it.animT = t;
    it.lift = o.lift ?? 0;
    // 목장 동물은 가만히 서서 숨쉬기만 한다
    if (o.id.startsWith('animal')) breathe(it, t, o.x);
    if (o.model === 'lamp') it.glow = g.zombie.lampById.get(o.id)?.level ?? 1;
    if (it.lift > 0) it.shadow = 0;
  }

  // 놀이기구의 움직이는 부분(차량·좌석 링·배·범퍼카)
  for (const v of g.vehicles) {
    const it = list.push(v.model, v.x, v.y, v.yaw);
    it.animT = t;
    it.lift = v.lift;
    it.frameOverride = v.frame;
    it.sxy = v.sxy ?? 1;
    it.sz = v.sz ?? 1;
    if (v.lift > 0) it.shadow = 0;
  }

  for (const v of g.visitors) {
    const vz = g.zombie.vis[v.id];
    if (visitorHidden(vz)) continue;
    const it = list.push(v.model, v.x, v.y, v.yaw);
    it.animT = t + v.id;
    // 동행: 좌석에 앉아 놀이기구 모션 그대로(높이는 좌석 높이), 못 탄 동행은 옆에서 가만히 선다
    const buddy = g.party.length > 0 ? buddyOf(g, v.id) : undefined;
    if (buddy?.status === 'seated') {
      it.anim = 'sit';
      it.lift = buddy.lift;
      breathe(it, t, v.id);
      // 나와 같은 방식으로 놀이기구 앞뒤에 겹쳐 그린다(좌석이 놀이기구 몸체에 가려지지 않게)
      if (rideNow) {
        it.ax = rideNow.x;
        it.ay = rideNow.y;
        it.bias = MATH.half;
      }
      continue;
    }
    if (vz?.state === 'safeRide') {
      const u = Math.abs(Math.sin(t * BALANCE.squash.cheerRate + v.id));
      it.anim = 'cheer';
      it.lift = BALANCE.zombie.visitors.safeRideLift + u * BALANCE.squash.cheerHop;
      continue;
    }
    if (v.state === 'watch') {
      const u = Math.abs(Math.sin(t * BALANCE.squash.cheerRate + v.id));
      it.anim = 'cheer';
      it.lift = u * BALANCE.squash.cheerHop;
      it.sz *= 1 + BALANCE.squash.cheerAmp * (u * MATH.two - 1);
      it.sxy *= 1 - BALANCE.squash.cheerAmp * (u * MATH.two - 1) * BALANCE.squash.walkXY;
    } else if (v.moving) {
      it.anim = 'walk';
      it.lift = Math.abs(Math.sin(v.bob)) * BALANCE.visitors.bobHeight;
      walkMotion(it, v.bob, -Math.sin(v.yaw), Math.cos(v.yaw));
    } else {
      it.anim = 'idle';
      breathe(it, t, v.id);
    }
  }

  // 공연 중에는 길에 서서 더 크게 팔짝이며 인사한다
  const showBounce = paradeShowing(g.parade) ? BALANCE.parade.showBounceGain : 1;
  for (const m of g.paradeMembers) {
    const phase = t * BALANCE.parade.bounceRate + m.index;
    const base = facingYaw(m.dx, m.dy);
    const pop = easeOutBack(m.pop);
    if (m.kind === 'mascot') {
      const it = list.push(m.model, m.x, m.y, base);
      it.anim = 'walk';
      it.animT = t + m.index;
      it.lift = Math.abs(Math.sin(phase)) * BALANCE.parade.mascotBounce * showBounce;
      walkMotion(it, phase, m.dx, m.dy);
      it.sxy *= pop;
      it.sz *= pop;
    } else {
      const it = list.push(m.model, m.x, m.y, base + Math.sin(t * BALANCE.parade.swayRate + m.index) * BALANCE.parade.floatSway);
      it.animT = t;
      it.lift = Math.abs(Math.sin(phase)) * BALANCE.parade.floatBounce * showBounce;
      breathe(it, t, m.index);
      it.sxy *= pop;
      it.sz *= pop;
    }
  }

  // 같이 접속한 다른 사람들
  for (const r of g.remotes) {
    const it = list.push(r.model, r.x, r.y, r.yaw);
    it.animT = t + r.x * MATH.half;
    it.lift = r.lift;
    it.anim = r.anim;
    if (r.anim === 'walk') walkMotion(it, t * BALANCE.squash.walkAmp, -Math.sin(r.yaw), Math.cos(r.yaw));
    else if (r.anim === 'idle') breathe(it, t, r.y * MATH.half);
  }

  collectZombies(g, list);

  const p = g.player;
  const Zf = g.zombie;
  // 피격 무적 동안 깜빡인다(필살·기절 중에는 깜빡이지 않는다)
  const blinkOff = Zf.fighter.invulT > 0 && Zf.fighter.faintT <= 0 && !Zf.ult.active && Math.floor(t * BALANCE.zombie.player.blinkHz) % MATH.two === 0;
  if (blinkOff) return;
  const pl = list.push('player', p.x, p.y, p.yaw);
  pl.animT = t;
  pl.lift = p.lift + (p.moving ? Math.abs(Math.sin(p.bob)) * BALANCE.player.bobHeight : 0);
  pl.ghost = true;
  if (p.squashT > 0) {
    const sc = playerScale(g);
    pl.sxy = sc.sxy;
    pl.sz = sc.sz;
    pl.anim = g.mode.kind === 'riding' ? 'sit' : 'cheer';
  } else if (g.mode.kind === 'riding' || g.mode.kind === 'eating' || Zf.fighter.faintT > 0 || (Zf.ult.active && Zf.ult.effect === 'ram')) {
    pl.anim = 'sit';
    if (Zf.ult.active && Zf.ult.effect === 'ram') pl.lift += BALANCE.zombie.fx.ramSeat;
    breathe(pl, t, 0);
  } else if (p.moving) {
    pl.anim = 'walk';
    walkMotion(pl, p.bob, -Math.sin(p.yaw), Math.cos(p.yaw));
  } else {
    pl.anim = 'idle';
    breathe(pl, t, 0);
  }
  const ride = g.mode.kind === 'riding' ? g.rides.find((r) => r.id === (g.mode.kind === 'riding' ? g.mode.rideId : '')) : undefined;
  if (ride) {
    pl.ax = ride.x;
    pl.ay = ride.y;
    pl.bias = MATH.half;
  }
  // 스탬프북 선물: 머리 위 모자 · 그 위에 떠 있는 별 풍선
  const headH = (MODELS.player.frames[0]?.h ?? 0) * pl.sz;
  const S = BALANCE.stamps;
  const wear = (model: ModelId, x: number, y: number, lift: number, bias: number): void => {
    const w = list.push(model, x, y, p.yaw);
    w.lift = lift;
    w.ax = pl.ax;
    w.ay = pl.ay;
    w.bias = pl.bias + bias;
    w.shadow = 0;
    w.ghost = true;
    w.lx = pl.lx;
    w.ly = pl.ly;
  };
  if (g.look.hat) wear(g.look.hat === 'crown' ? 'crown' : 'partyHat', p.x, p.y, pl.lift + headH - S.hatSink, MATH.half);
  if (g.look.balloon) {
    // 모자 위쪽에 띄운다(카메라를 돌려도 얼굴을 가리지 않는다)
    const bob = Math.sin(t * BALANCE.render.held.swayHz) * BALANCE.render.held.sway;
    wear('starBalloon', p.x, p.y, pl.lift + headH + S.balloonLift + bob * S.balloonLift, MATH.half);
  }
  // 양손에 든 것(풍선·솜사탕 등) — 첫 번째는 오른손, 두 번째는 왼손
  p.held.forEach((item, i) => {
    const side = i === 0 ? 1 : -1;
    if (HELD_FOOD.has(item)) {
      // 푸드트럭 음식은 손에 쥔 채 몸 앞쪽에 크게 보인다(상점마다 모양이 다르다)
      const H = BALANCE.render.held;
      const fx = -Math.sin(p.yaw);
      const fy = Math.cos(p.yaw);
      const f = list.push(item, p.x + fx * H.foodForward + fy * -side * H.foodSide, p.y + fy * H.foodForward + fx * side * H.foodSide, p.yaw);
      f.sxy = H.foodScale;
      f.sz = H.foodScale;
      f.lift = pl.lift + (MODELS.player.frames[0]?.h ?? 0) * pl.sz * H.foodLiftFrac;
      f.ax = pl.ax;
      f.ay = pl.ay;
      f.bias = pl.bias + MATH.half;
      f.shadow = 0;
      f.lx = pl.lx;
      f.ly = pl.ly;
      return;
    }
    const sway = Math.sin(t * BALANCE.render.held.swayHz + i) * BALANCE.render.held.sway;
    const h = list.push(item, p.x, p.y, p.yaw + side * BALANCE.render.held.handSide + sway);
    h.lift = pl.lift + (MODELS.player.frames[0]?.h ?? 0) * pl.sz + BALANCE.render.held.liftExtra;
    h.ax = pl.ax;
    h.ay = pl.ay;
    h.bias = pl.bias + side * BALANCE.stands.heldLiftPad * MATH.half;
    h.shadow = 0;
    h.ghost = true;
    h.lx = pl.lx;
    h.ly = pl.ly;
  });
}

/** 좀비·보스·정화 중인 방문객·별사탕 투사체를 같은 정렬·층 쌓기·그림자 경로로 그린다 */
function collectZombies(g: Game, list: ItemList): void {
  const z = g.zombie;
  if (z.flow.mode === 'off') return;
  const t = g.timeSec;
  const F = BALANCE.zombie.fx;
  z.enemies.forEach((e, i) => {
    if (!e.alive) return;
    if (e.phase === 'cheer') {
      // 정화: 방문객 모델로 돌아와 만세
      const it = list.push(e.cheerModel, e.x, e.y, e.yaw);
      it.anim = 'cheer';
      it.animT = t + i;
      it.lift = e.lift;
      return;
    }
    const model = modelOf(e);
    const it = list.push(model, e.x, e.y, e.yaw);
    it.animT = e.age + i;
    it.aura = 1;
    if (e.phase === 'rising') {
      const k = easeOutBack(Math.min(1, e.age / BALANCE.zombie.enemy.riseSec));
      it.sxy = k;
      it.sz = k;
      it.anim = 'idle';
      return;
    }
    if (e.stompWarn > 0) {
      // 발구르기 예고 포즈(cheer 프레임)를 진행에 맞춰 보여 준다
      const def = pickDef(model, 'cheer');
      const warn = BALANCE.zombie.enemies.boss.stomp?.warnSec ?? 1;
      const prog = 1 - e.stompWarn / warn;
      it.anim = 'cheer';
      it.frameOverride = Math.min(def.frames.length - 1, Math.floor(prog * def.frames.length));
      it.sz *= 1 - F.stompSquash * prog;
      it.sxy *= 1 + F.stompSquash * prog;
    } else if (e.moving) {
      it.anim = 'walk';
      walkMotion(it, e.age * BALANCE.zombie.enemy.wobbleHz, -Math.sin(e.yaw), Math.cos(e.yaw));
    } else {
      it.anim = 'idle';
      breathe(it, t, i);
    }
    it.lift = e.lift;
    if (e.lift > 0) it.shadow = F.leapShadow;
    if (e.hitT > 0) {
      const k = e.hitT / BALANCE.zombie.enemy.hitFlashSec;
      it.sz *= 1 + F.hitPop * k;
      it.sxy *= 1 - F.hitPop * k * BALANCE.squash.walkXY;
    }
    if (e.stunT > 0) it.lx = Math.sin(t * F.stunWobbleHz) * F.stunWobble;
  });
  for (const s of z.shots) {
    if (!s.alive) continue;
    const it = list.push('candyShot', s.x, s.y, s.spin * F.shotSpin);
    it.lift = BALANCE.zombie.shot.lift;
    it.shadow = F.shotShadow;
    if (s.crit) {
      it.sxy = 1 + MATH.half;
      it.sz = 1 + MATH.half;
      it.aura = 1;
    }
  }
  const D = BALANCE.zombie.drops;
  const dropModel: Readonly<Record<DropKind, ModelId>> = {
    spread: 'cottonCandy',
    heal: 'plateParfait',
    speed: 'balloon',
  };
  for (const d of z.drops) {
    if (!d.alive) continue;
    const it = list.push(dropModel[d.kind], d.x, d.y, d.age * F.shotSpin * MATH.half);
    it.lift = D.lift + Math.sin(d.age * D.bobHz * MATH.tau) * D.bobAmp;
    it.shadow = F.shotShadow;
    it.aura = 1;
  }
}

export interface GroundRing {
  x: number;
  y: number;
  r: number;
  color: string;
  alpha: number;
  /** 안쪽을 채우는 알파(0 이면 선만) */
  fill: number;
  /** 1 미만이면 그 비율만큼의 호만 그린다(충전 진행) */
  arc: number;
}

export class RingList {
  readonly items: GroundRing[] = [];
  n = 0;
  reset(): void {
    this.n = 0;
  }
  push(x: number, y: number, r: number, color: string, alpha: number, fill = 0, arc = 1): void {
    let it = this.items[this.n];
    if (!it) {
      it = { x, y, r, color, alpha, fill, arc };
      this.items.push(it);
    }
    this.n++;
    it.x = x;
    it.y = y;
    it.r = r;
    it.color = color;
    it.alpha = alpha;
    it.fill = fill;
    it.arc = arc;
  }
}

/** 바닥에 그리는 원들: 가로등 안전지대 · 충전된 기구 맥동 링 · 보스 충격파 예고 · 필살기 범위 */
export function collectRings(g: Game, out: RingList): void {
  out.reset();
  const z = g.zombie;
  const mode = z.flow.mode;
  if (mode === 'off') return;
  const Zc = BALANCE.zombie;
  const F = Zc.fx;
  const t = g.timeSec;
  const P = PALETTE.zombie;
  for (const l of z.lamps) {
    if (l.level < F.ringMinLevel) continue;
    out.push(l.x, l.y, Zc.lamps.radius, P.ringLamp, Zc.lamps.ringAlpha * l.level, F.ringFillAlpha * l.level);
  }
  if (mode === 'night') {
    const D = Zc.drops;
    for (const d of z.drops) {
      if (!d.alive) continue;
      const pulse = Math.sin(t * D.bobHz * MATH.tau);
      const col = d.kind === 'spread' ? P.ringReady : d.kind === 'heal' ? P.ringAura : P.ringLamp;
      out.push(d.x, d.y, D.ringR + pulse * F.ringPulse * MATH.half, col, F.readyAlpha, F.ringFillAlpha);
    }
    const dark = nearestDarkLamp(z.lamps, g.player.x, g.player.y);
    if (dark) {
      const pulse = Math.sin(t * Zc.charge.ringPulseHz * MATH.tau);
      out.push(dark.x, dark.y, Zc.lamps.relightReach * MATH.half + pulse * F.ringPulse, P.ringLamp, F.readyAlpha, F.ringFillAlpha);
    }
    // 위기에 처한 방문객(구출 대상) 맥동 링
    z.vis.forEach((vz, i) => {
      if (!vz.scared || (vz.state !== 'flee' && vz.state !== 'walk')) return;
      const v = g.visitors[i];
      if (!v) return;
      const pulse = Math.sin(t * Zc.charge.ringPulseHz * MATH.tau + i);
      out.push(v.x, v.y, Zc.visitors.rescueRingR + pulse * F.ringPulse * MATH.half, P.ringReady, F.readyAlpha, F.ringFillAlpha);
    });
    // 땅에서 막 출몰하는 좀비 포털 링
    for (const e of z.enemies) {
      if (!e.alive || e.phase !== 'rising') continue;
      out.push(e.x, e.y, Zc.visitors.emergeRingR, P.glow, F.readyAlpha, F.ringFillAlpha);
    }
    z.charges.forEach((c, i) => {
      const r = g.rides[i];
      const base = (r ? r.r : 0) + Zc.charge.ringR;
      if (z.ult.active && z.ult.rideId === c.id) return;
      if (chargeReady(c)) {
        const pulse = Math.sin(t * Zc.charge.ringPulseHz * MATH.tau);
        out.push(c.x, c.y, base + pulse * F.ringPulse, P.ringReady, F.readyAlpha + F.readyAlpha * MATH.half * pulse, F.ringFillAlpha * (MATH.half + MATH.half * pulse));
      } else {
        out.push(c.x, c.y, base, P.ringReady, F.chargingAlpha, 0, chargeFrac(c));
      }
    });
  }
  const st = Zc.enemies.boss.stomp;
  for (const e of z.enemies) {
    if (!e.alive || e.stompWarn <= 0 || !st) continue;
    const prog = 1 - e.stompWarn / st.warnSec;
    out.push(e.x, e.y, st.radius, P.ringWarn, F.warnAlpha, F.warnFill * prog);
    out.push(e.x, e.y, st.radius * prog, P.ringWarn, F.warnAlpha, 0);
  }
  const u = z.ult;
  if (u.active) {
    const p = g.player;
    if (u.effect === 'spinAura') out.push(p.x, p.y, u.radius * (1 + Math.sin(t * F.auraHz) * F.auraWobble), P.ringAura, F.auraAlpha, F.ringFillAlpha);
    if (u.effect === 'shockwave' && u.impacted) out.push(p.x, p.y, u.waveR, P.ringShock, F.auraAlpha, F.ringFillAlpha);
    if (u.effect === 'fireworkRain') {
      for (const b of u.blasts) out.push(b.x, b.y, Zc.ult.effects.fireworkRain.blastR * Math.min(1, b.age * F.blastGrow), P.ringBlast, Math.max(0, 1 - b.age * F.blastGrow * MATH.half), F.ringFillAlpha);
    }
  }
}
