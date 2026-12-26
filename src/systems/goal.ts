// 「다음 할 일」 고르기(순수): 아직 없는 도장·오늘의 할 일 가운데 지금 할 수 있는 가장 가까운 것. DOM 을 모른다.
import { GOAL } from '../config/goal';
import { STAMPS, type StampId } from '../config/stamps';
import type { InteractKind } from '../config/balance';
import type { Phase } from './dayCycle';

export interface GoalPlace {
  readonly x: number;
  readonly y: number;
  /** 이 안에 들어가면 바로 쓸 수 있다 */
  readonly reach?: number;
}

export interface GoalCtx {
  readonly x: number;
  readonly y: number;
  readonly phase: Phase;
  readonly online: boolean;
  /** 지금 지나가는 퍼레이드의 선두(없으면 null) */
  readonly parade: GoalPlace | null;
  /** 손에 푸드트럭 음식을 들고 있다 */
  readonly snack: boolean;
  /** 들고 있는 동물 먹이 */
  readonly feed: number;
  readonly got: ReadonlySet<StampId>;
  /** 아직 안 한 오늘의 할 일 */
  readonly daily: readonly StampId[];
  /** 눌러서 넘긴 것 */
  readonly skipped: ReadonlySet<StampId>;
  readonly places: readonly { readonly id: string; readonly kind: InteractKind; readonly x: number; readonly y: number; readonly reach: number }[];
}

export interface Goal {
  readonly id: StampId;
  /** 가리킬 곳(없으면 화살표 없음) */
  readonly place: GoalPlace | null;
}

const ANIMAL_SPOT: Readonly<Partial<Record<StampId, string>>> = { deer: 'zooDeer', sheep: 'zooSheep', goat: 'zooGoat' };

const distTo = (c: GoalCtx, p: GoalPlace): number => Math.hypot(p.x - c.x, p.y - c.y);

/** 이 도장을 받으러 갈 가장 가까운 곳 */
export function placeOf(id: StampId, c: GoalCtx): GoalPlace | null {
  if (id === 'parade') return c.parade;
  const spot = ANIMAL_SPOT[id];
  const kind = id.startsWith('ride_')
    ? id.slice('ride_'.length)
    : id === 'meal'
      ? 'cafe'
      : id === 'snack'
        ? c.snack
          ? 'picnic'
          : 'truck'
        : id === 'feed'
          ? c.feed > 0
            ? 'animal'
            : 'feed'
          : id;
  let best: GoalPlace | null = null;
  for (const p of c.places) {
    if (spot ? p.id !== spot : p.kind !== kind) continue;
    if (!best || distTo(c, p) < distTo(c, best)) best = p;
  }
  return best;
}

/** 가까운 것부터. 지금 목표가 아직 괜찮으면 그대로 둔다 */
function nearest(ids: readonly StampId[], c: GoalCtx, current: StampId | null): Goal | null {
  let best: { goal: Goal; d: number } | null = null;
  let kept: { goal: Goal; d: number } | null = null;
  for (const id of ids) {
    const place = placeOf(id, c);
    if (!place) continue;
    const row = { goal: { id, place }, d: distTo(c, place) };
    if (!best || row.d < best.d) best = row;
    if (id === current) kept = row;
  }
  if (kept && best && kept.d <= best.d * GOAL.stickRatio) return kept.goal;
  return best?.goal ?? null;
}

const NIGHT_IDS: ReadonlySet<StampId> = new Set(STAMPS.filter((s) => s.group === 'night').map((s) => s.id));

/**
 * 고르는 순서: 지나가는 퍼레이드 → (첫 선물을 받았으면) 한밤의 소동 한 판 → 오늘의 할 일 → 가까운 새 도장 → 친구 → 남은 소동 도장.
 * 다 했으면 null
 */
export function pickGoal(c: GoalCtx, current: StampId | null): Goal | null {
  const want = (id: StampId): boolean => !c.got.has(id) && !c.skipped.has(id);
  if (c.parade && want('parade')) return { id: 'parade', place: c.parade };
  if (!c.online && c.got.size >= GOAL.mayhemAt && want('dawn')) return { id: 'dawn', place: null };
  const daily = c.daily.filter((id) => !c.skipped.has(id));
  if (c.got.size >= GOAL.mayhemAt) {
    const g = nearest(daily, c, current);
    if (g) return g;
  }
  const near = nearest(
    STAMPS.map((s) => s.id).filter((id) => want(id) && id !== 'parade'),
    c,
    current,
  );
  if (near) return near;
  if (want('friend') || daily.includes('friend')) return { id: 'friend', place: null };
  if (want('together')) return { id: 'together', place: null };
  if (want('parade') && c.phase !== 'night') return { id: 'parade', place: null };
  if (!c.online) for (const s of STAMPS) if (NIGHT_IDS.has(s.id) && want(s.id)) return { id: s.id, place: null };
  return null;
}

/** 소동을 시작해야 받을 수 있는 도장인가 */
export const isNightGoal = (id: StampId): boolean => NIGHT_IDS.has(id);

/** 화면에서의 방향(라디안, 0 = 위, 시계 방향). 카메라가 돌아가 있으면 그만큼 되돌린다 */
export const headingTo = (px: number, py: number, yaw: number, to: GoalPlace): number => Math.atan2(to.x - px, py - to.y) - yaw;
