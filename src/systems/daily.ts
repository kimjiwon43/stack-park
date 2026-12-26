// 「오늘의 할 일」 규칙(순수): 날짜마다 정해진 세 가지. 놓친 날이 있어도 잃는 것은 없다(연속 기록 없음). DOM·시계를 모른다.
import { RIDE_MOTION, type RideKind } from '../config/balance';
import { DAILY } from '../config/goal';
import type { StampId } from '../config/stamps';
import { createRng } from './rng';

export interface DailyState {
  /** 'YYYY-MM-DD' (기기 시간) */
  day: string;
  done: StampId[];
  /** 세 가지를 모두 해낸 날 수 */
  days: number;
}

export const dayKey = (d: Date): string =>
  [d.getFullYear(), d.getMonth() + 1, d.getDate()].map((n) => String(n).padStart(DAILY.pad, '0')).join('-');

/** 그날의 세 가지. 같은 날짜면 누구에게나 같다 */
export function dailyTasks(day: string): StampId[] {
  let seed = 1;
  for (const ch of day) seed = (Math.imul(seed, DAILY.hashMul) + ch.charCodeAt(0)) >>> 0;
  const rng = createRng(seed);
  rng.next();
  const rides = Object.keys(RIDE_MOTION) as RideKind[];
  const out: StampId[] = [];
  for (let i = 0; i < DAILY.rides; i++) {
    const pick = rng.pick(rides);
    rides.splice(rides.indexOf(pick), 1);
    out.push(`ride_${pick}`);
  }
  out.push(rng.pick(DAILY.others));
  return out;
}

/** 날이 바뀌었으면 새 할 일로. 바뀌었으면 true */
export function rollDay(s: DailyState, day: string): boolean {
  if (s.day === day) return false;
  s.day = day;
  s.done = [];
  return true;
}

export const dailyLeft = (s: DailyState): StampId[] => dailyTasks(s.day).filter((id) => !s.done.includes(id));

/** 방금 한 일을 넣는다. 오늘의 할 일이 아니거나 이미 했으면 null */
export function feedDaily(s: DailyState, id: StampId): { readonly completed: boolean } | null {
  if (!dailyLeft(s).includes(id)) return null;
  s.done.push(id);
  const completed = dailyLeft(s).length === 0;
  if (completed) s.days += 1;
  return { completed };
}

export const serializeDaily = (s: DailyState): string => JSON.stringify({ v: DAILY.version, day: s.day, done: s.done, days: s.days });

/** 형식·버전이 맞지 않으면 새로 시작한다(G-16) */
export function parseDaily(raw: string | null, day: string): DailyState {
  const s: DailyState = { day, done: [], days: 0 };
  if (raw === null) return s;
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return s;
  }
  if (typeof data !== 'object' || data === null) return s;
  const rec = data as Record<string, unknown>;
  if (rec['v'] !== DAILY.version || !Array.isArray(rec['done'])) return s;
  const days = rec['days'];
  if (typeof days === 'number' && Number.isInteger(days) && days > 0) s.days = days;
  const done: readonly unknown[] = rec['done'];
  if (rec['day'] === day) s.done = dailyTasks(day).filter((id) => done.includes(id));
  return s;
}
