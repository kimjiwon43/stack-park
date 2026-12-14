// 동행 파티의 순수 규칙: 정원 나누기, 좌석 번호 → 배치, 따라오는 대열(내가 지나온 길), 대기 자리.
// 모집 인원 상한은 여기에도 없다. 상한은 오직 놀이기구 정원(탑승할 때)뿐이다.
import { BALANCE, MATH, RIDE_SEATS, type RideKind } from '../config/balance';
import { queueSlot, type QueueRide } from './queue';

export interface Pt2 {
  x: number;
  y: number;
}

// ── 정원 ──────────────────────────────────────────────
export interface BoardPlan {
  /** 같이 탄 동행 수 */
  readonly boarded: number;
  /** 자리가 없어 남은 동행 수 */
  readonly waiting: number;
}

/**
 * 동행 partySize 명 중 몇 명이 탈 수 있나.
 * freeSeats = 정원 - 이미 타고 있는 사람(나·온라인 친구 포함). 나 1자리가 먼저 빠진 뒤 남은 자리를 모집 순서대로 채운다.
 */
export function planBoarding(partySize: number, freeSeats: number): BoardPlan {
  const boarded = Math.max(0, Math.min(partySize, freeSeats - 1));
  return { boarded, waiting: partySize - boarded };
}

// ── 좌석 배치 ──────────────────────────────────────────
/** 0, +1, -1, +2, -2 … : 나를 가운데로 양옆에 번갈아 앉는다 */
export function altIndex(k: number): number {
  if (k <= 0) return 0;
  const n = Math.ceil(k * MATH.half);
  return k % MATH.two === 1 ? n : -n;
}

export interface RingSlot {
  readonly radius: number;
  /** 나(0번)를 기준으로 링 위에서 벌어진 각도 */
  readonly angle: number;
  /** 나로부터 몇 칸 떨어졌나(홀짝으로 위아래 번갈아 흔들 때) */
  readonly step: number;
  readonly layer: number;
}

/** 좌석 링: 안쪽 링(반지름 r0)부터 채우고, 차면 바깥 링으로. 칸 수는 spacing 으로 정해 서로 겹치지 않는다 */
export function ringSlot(k: number, r0: number, spacing: number, layerGap: number): RingSlot {
  let layer = 0;
  let rest = k;
  let radius = r0;
  for (;;) {
    const count = Math.max(1, Math.floor((MATH.tau * radius) / spacing));
    if (rest < count) {
      const step = altIndex(rest);
      return { radius, angle: (step * MATH.tau) / count, step, layer };
    }
    rest -= count;
    layer += 1;
    radius += layerGap;
  }
}

export interface RowCell {
  /** 몇 번째 차량 */
  readonly car: number;
  /** 차량 안 몇 번째 줄(앞이 0) */
  readonly row: number;
  /** 옆으로 얼마나 떨어졌나(왼쪽 음수) */
  readonly lateral: number;
}

/** 열 x 줄 배치: 줄 수가 모자라면 다음 차량으로 넘어간다. 서로 다른 번호는 서로 다른 (car,row,col) */
export function rowCell(k: number, seats: number, cars: number, cols: number, colGap: number): RowCell {
  const perCar = Math.max(1, Math.ceil(seats / Math.max(1, cars)));
  const car = Math.floor(k / perCar);
  const within = k % perCar;
  const col = within % cols;
  return { car, row: Math.floor(within / cols), lateral: (col - (cols - 1) * MATH.half) * colGap };
}

// ── 대기 자리 ──────────────────────────────────────────
/** 정원이 차서 못 탄 j번째 동행이 서 있는 자리: 줄 서는 칸 바로 옆에 격자로. open 에 가까운 쪽(광장 쪽) 옆에 선다 */
export function waitSpot(ride: QueueRide, kind: RideKind, j: number, open: Pt2): Pt2 {
  const W = BALANCE.visitors.party;
  const dir = RIDE_SEATS[kind].dir;
  const first = queueSlot(ride, kind, 0);
  const col = j % W.waitCols;
  const row = Math.floor(j / W.waitCols);
  const lean = Math.cos(dir + MATH.halfPi) * (open.x - first.x) + Math.sin(dir + MATH.halfPi) * (open.y - first.y);
  const side = lean >= 0 ? dir + MATH.halfPi : dir - MATH.halfPi;
  const lat = W.waitPad + (col + 1) * W.waitColGap;
  const along = row * W.waitRowGap;
  return {
    x: first.x + Math.cos(dir) * along + Math.cos(side) * lat,
    y: first.y + Math.sin(dir) * along + Math.sin(side) * lat,
  };
}

// ── 따라오는 대열(내가 지나온 길) ───────────────────────
export interface Trail {
  /** 오래된 점 → 최근 점 */
  pts: Pt2[];
}

export const createTrail = (): Trail => ({ pts: [] });

export function resetTrail(t: Trail, x: number, y: number): void {
  t.pts.length = 0;
  t.pts.push({ x, y });
}

/** 걸어서 trailStep 이상 움직였을 때만 한 점 남긴다. maxLen 을 넘는 오래된 점은 버린다 */
export function recordTrail(t: Trail, x: number, y: number, maxLen: number): void {
  const last = t.pts[t.pts.length - 1];
  if (!last) {
    t.pts.push({ x, y });
    return;
  }
  if (Math.hypot(x - last.x, y - last.y) < BALANCE.visitors.party.trailStep) return;
  t.pts.push({ x, y });
  let len = 0;
  let cut = 0;
  for (let i = t.pts.length - 1; i > 0; i--) {
    const a = t.pts[i] as Pt2;
    const b = t.pts[i - 1] as Pt2;
    len += Math.hypot(a.x - b.x, a.y - b.y);
    if (len > maxLen) {
      cut = i - 1;
      break;
    }
  }
  if (cut > 0) t.pts.splice(0, cut);
}

/**
 * 머리(내 현재 위치)에서 길을 따라 dist 만큼 거슬러 간 점.
 * 기록이 모자라면 가장 오래된 방향으로 쭉 이어 간다(기록이 없으면 내가 바라보는 반대쪽).
 */
export function trailPoint(t: Trail, headX: number, headY: number, headYaw: number, dist: number, out: Pt2): Pt2 {
  let cx = headX;
  let cy = headY;
  let left = dist;
  let dx = Math.sin(headYaw);
  let dy = -Math.cos(headYaw);
  for (let i = t.pts.length - 1; i >= 0; i--) {
    const p = t.pts[i] as Pt2;
    const seg = Math.hypot(p.x - cx, p.y - cy);
    if (seg > 0) {
      dx = (p.x - cx) / seg;
      dy = (p.y - cy) / seg;
      if (seg >= left) {
        out.x = cx + dx * left;
        out.y = cy + dy * left;
        return out;
      }
      left -= seg;
    }
    cx = p.x;
    cy = p.y;
  }
  out.x = cx + dx * left;
  out.y = cy + dy * left;
  return out;
}
