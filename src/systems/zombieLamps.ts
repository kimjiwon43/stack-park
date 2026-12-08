// 가로등 안전지대: 불빛 웅덩이 안에서 좀비는 느려지고 천천히 정화된다. 가로등은 파가 진행되며 깜빡이다 꺼지고 새벽에 복구된다.
import { BALANCE } from '../config/balance';
import { ease } from './mathx';
import type { Rng } from './rng';
import type { Lamp } from './zombieState';
import type { ZombieMode } from './zombieMode';

const L = BALANCE.zombie.lamps;

export interface LampSpot {
  readonly id: string;
  readonly x: number;
  readonly y: number;
}

/** 밤 경과 시각의 꺼진 가로등 비율(표를 선형 보간) */
export function offFraction(nightT: number): number {
  const s = L.schedule;
  const first = s[0];
  if (!first || nightT <= first[0]) return first ? first[1] : 0;
  for (let i = 1; i < s.length; i++) {
    const a = s[i - 1] as readonly [number, number];
    const b = s[i] as readonly [number, number];
    if (nightT <= b[0]) return a[1] + ((b[1] - a[1]) * (nightT - a[0])) / (b[0] - a[0]);
  }
  const last = s[s.length - 1] as readonly [number, number];
  return last[1];
}

/** 순서(rank)가 이 가로등이 꺼지는 밤 시각. 표의 최대 비율을 넘으면 끝까지 안 꺼진다 */
export function offTimeOf(rank: number): number {
  const s = L.schedule;
  const last = s[s.length - 1];
  if (!last || rank >= last[1]) return Infinity;
  for (let i = 1; i < s.length; i++) {
    const a = s[i - 1] as readonly [number, number];
    const b = s[i] as readonly [number, number];
    if (b[1] >= rank && b[1] > a[1]) return a[0] + (b[0] - a[0]) * Math.max(0, (rank - a[1]) / (b[1] - a[1]));
  }
  return Infinity;
}

/** 꺼지는 순서를 새로 섞는다(층화 추출 — 비율이 표대로 나온다). 정문 둘레는 항상 켜 둔다 */
export function shuffleLamps(lamps: Lamp[], rng: Rng): void {
  const free = lamps.filter((l) => !l.keep);
  const n = free.length;
  const order = free.map((_, i) => i);
  for (let i = n - 1; i > 0; i--) {
    const j = Math.min(i, Math.floor(rng.next() * (i + 1)));
    const t = order[i] as number;
    order[i] = order[j] as number;
    order[j] = t;
  }
  free.forEach((l, i) => {
    l.rank = (((order[i] as number) + rng.next()) / Math.max(1, n));
    l.offAt = offTimeOf(l.rank);
  });
  for (const l of lamps) {
    l.relightT = 0;
    if (!l.keep) continue;
    l.rank = 1;
    l.offAt = Infinity;
  }
}

export function createLamps(spots: readonly LampSpot[], rng: Rng, revive: { x: number; y: number }): Lamp[] {
  const lamps: Lamp[] = spots.map((s) => ({
    id: s.id,
    x: s.x,
    y: s.y,
    rank: 1,
    offAt: Infinity,
    keep: Math.hypot(s.x - revive.x, s.y - revive.y) <= L.keepLitR,
    level: 1,
    relightT: 0,
  }));
  shuffleLamps(lamps, rng);
  return lamps;
}

/** 이번 프레임 가로등이 되고 싶은 밝기 */
function targetLevel(l: Lamp, index: number, mode: ZombieMode, t: number): number {
  if (mode === 'warning') {
    const ph = (t * L.warnFlickerHz + index * L.warnPhase) % 1;
    return ph < L.warnDuty ? 1 : L.warnLow;
  }
  if (mode === 'night' && !l.keep) {
    if (l.relightT > 0) return 1;
    if (t >= l.offAt) return 0;
    if (t >= l.offAt - L.flickerSec) {
      const ph = (t * L.flickerHz + index * L.flickerPhase) % 1;
      return ph < L.flickerDuty ? 1 : L.flickerLow;
    }
  }
  return 1;
}

/** 밝기를 목표로 부드럽게 따라가게 한다. t = 지금 모드에서 흐른 시간 */
export function tickLamps(lamps: readonly Lamp[], dtSec: number, mode: ZombieMode, t: number): void {
  const k = ease(L.fadeRate, dtSec);
  lamps.forEach((l, i) => {
    if (l.relightT > 0) l.relightT = Math.max(0, l.relightT - dtSec);
    l.level += (targetLevel(l, i, mode, t) - l.level) * k;
  });
}

/** 플레이어 근처에서 꺼져 있는 가장 가까운 가로등(없으면 null) */
export function nearestDarkLamp(lamps: readonly Lamp[], x: number, y: number): Lamp | null {
  let best: Lamp | null = null;
  let bd: number = L.relightReach;
  for (const l of lamps) {
    if (l.level >= L.minLevel || l.relightT > 0) continue;
    const d = Math.hypot(l.x - x, l.y - y);
    if (d <= bd) {
      best = l;
      bd = d;
    }
  }
  return best;
}

/** 한 점이 켜진 가로등 불빛 안이면 그 가로등 */
export function lampCovering(lamps: readonly Lamp[], x: number, y: number): Lamp | null {
  let best: Lamp | null = null;
  let bd: number = L.radius;
  for (const l of lamps) {
    if (l.level < L.minLevel) continue;
    const d = Math.hypot(l.x - x, l.y - y);
    if (d <= bd) {
      best = l;
      bd = d;
    }
  }
  return best;
}

/** 지금 꺼져(또는 꺼지는 중이어서) 안전지대가 아닌 가로등 수 */
export const darkCount = (lamps: readonly Lamp[]): number => lamps.reduce((n, l) => n + (l.level < L.minLevel ? 1 : 0), 0);

