// 게임 상태 → 그릴 물체 목록. 정적 배치 + 놀이기구 회전 + 플레이어·들고 있는 것·방문객·퍼레이드.
import { BALANCE, MATH } from '../config/balance';
import { MODELS, type ModelId } from '../models';
import { facingYaw } from '../systems/mathx';
import { paradeShowing } from '../systems/parade';
import type { AnimState } from '../world/anim';
import { playerScale, type Game } from '../world/game';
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
      it = { model, x, y, yaw, lift: 0, sxy: 1, sz: 1, ax: x, ay: y, bias: 0, shadow: 1, ghost: false, anim: null, animT: 0, lx: 0, ly: 0, frameOverride: -1, sx: 0, sy: 0, sortY: 0, frame: 0 };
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

export function collectItems(g: Game, list: ItemList): void {
  list.reset();
  const t = g.timeSec;
  const rideYaw = new Map(g.rides.map((r) => [r.id, r.yaw] as const));
  for (const o of PARK.objects) {
    const it = list.push(o.model, o.x, o.y, rideYaw.get(o.id) ?? o.yaw);
    it.animT = t;
    it.lift = o.lift ?? 0;
    // 목장 동물은 가만히 서서 숨쉬기만 한다
    if (o.id.startsWith('animal')) breathe(it, t, o.x);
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
    const it = list.push(v.model, v.x, v.y, v.yaw);
    it.animT = t + v.id;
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

  const p = g.player;
  const pl = list.push('player', p.x, p.y, p.yaw);
  pl.animT = t;
  pl.lift = p.lift + (p.moving ? Math.abs(Math.sin(p.bob)) * BALANCE.player.bobHeight : 0);
  pl.ghost = true;
  if (p.squashT > 0) {
    const sc = playerScale(g);
    pl.sxy = sc.sxy;
    pl.sz = sc.sz;
    pl.anim = g.mode.kind === 'riding' ? 'sit' : 'cheer';
  } else if (g.mode.kind === 'riding' || g.mode.kind === 'eating') {
    pl.anim = 'sit';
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
  // 양손에 든 것(풍선·솜사탕 등) — 첫 번째는 오른손, 두 번째는 왼손
  p.held.forEach((item, i) => {
    const side = i === 0 ? 1 : -1;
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
