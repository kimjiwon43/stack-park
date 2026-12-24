// 스탬프북 규칙(순수): 게임 이벤트 → 도장, 선물 열림·착용, 저장 형식(G-16). DOM·localStorage 를 모른다.
import { REWARDS, STAMPS, STAMP_STORAGE, type RewardId, type StampId } from '../config/stamps';
import type { GameEvent } from '../world/game';

const SPECIES: Readonly<Record<string, StampId>> = { deer: 'deer', sheep: 'sheep', goat: 'goat' };
const STAND: Readonly<Record<string, StampId>> = { balloon: 'balloon', cottonCandy: 'cottonCandy', iceCream: 'iceCream' };

/** 이 이벤트가 찍는 도장들(없으면 빈 배열) */
export function stampsFor(e: GameEvent): StampId[] {
  switch (e.type) {
    case 'seated':
      return [`ride_${e.ride}`];
    case 'stand': {
      const id = STAND[e.stand];
      return id ? [id] : [];
    }
    case 'eat':
      return [e.plate ? 'meal' : 'snack'];
    case 'pet':
    case 'feed': {
      const animal = SPECIES[e.species];
      const out: StampId[] = animal ? [animal] : [];
      if (e.type === 'feed') out.push('feed');
      return out;
    }
    case 'partyJoin':
      return ['friend'];
    case 'partyBoard':
      return e.boarded > 0 ? ['together'] : [];
    case 'ultimate':
      return ['burst'];
    case 'rescue':
    case 'rideSave':
      return ['rescue'];
    case 'dawn':
      return e.result.bossDown ? ['dawn', 'boss'] : ['dawn'];
    default:
      return [];
  }
}

export interface StampState {
  readonly got: Set<StampId>;
  readonly worn: Set<RewardId>;
}

export const createStamps = (): StampState => ({ got: new Set(), worn: new Set() });

export const unlocked = (s: StampState, id: RewardId): boolean => s.got.size >= (REWARDS.find((r) => r.id === id)?.at ?? Infinity);

/** 같은 자리(slot)의 다른 선물은 벗고 이것을 쓴다 */
function wear(s: StampState, id: RewardId): void {
  const slot = REWARDS.find((r) => r.id === id)?.slot;
  for (const r of REWARDS) if (r.slot === slot) s.worn.delete(r.id);
  s.worn.add(id);
}

export function toggleReward(s: StampState, id: RewardId): void {
  if (!unlocked(s, id)) return;
  if (s.worn.has(id)) s.worn.delete(id);
  else wear(s, id);
}

export interface CollectResult {
  /** 이번에 새로 열린 선물(바로 착용한다) */
  readonly rewards: RewardId[];
  /** 방금 전부 모았다 */
  readonly completed: boolean;
}

/** 도장 하나. 이미 있으면 null */
export function collect(s: StampState, id: StampId): CollectResult | null {
  if (s.got.has(id)) return null;
  s.got.add(id);
  const rewards = REWARDS.filter((r) => r.at === s.got.size).map((r) => r.id);
  for (const r of rewards) wear(s, r);
  return { rewards, completed: s.got.size === STAMPS.length };
}

export const serializeStamps = (s: StampState): string => JSON.stringify({ v: STAMP_STORAGE.version, got: [...s.got], worn: [...s.worn] });

/** 형식·버전이 맞지 않으면 빈 책. 모르는 id 와 아직 못 여는 선물은 버린다 */
export function parseStamps(raw: string | null): StampState {
  const s = createStamps();
  if (raw === null) return s;
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return s;
  }
  if (typeof data !== 'object' || data === null) return s;
  const rec = data as Record<string, unknown>;
  if (rec['v'] !== STAMP_STORAGE.version || !Array.isArray(rec['got']) || !Array.isArray(rec['worn'])) return s;
  const got: readonly unknown[] = rec['got'];
  const worn: readonly unknown[] = rec['worn'];
  for (const d of STAMPS) if (got.includes(d.id)) s.got.add(d.id);
  for (const r of REWARDS) if (worn.includes(r.id) && unlocked(s, r.id)) wear(s, r.id);
  return s;
}

/** 착용 중인 선물 → 게임이 그릴 꾸미기 */
export interface Look {
  hat: 'party' | 'crown' | null;
  balloon: boolean;
  trail: boolean;
  gold: boolean;
}

export const lookOf = (s: StampState): Look => ({
  hat: s.worn.has('crown') ? 'crown' : s.worn.has('partyHat') ? 'party' : null,
  balloon: s.worn.has('starBalloon'),
  trail: s.worn.has('sparkleTrail'),
  gold: s.worn.has('goldFireworks'),
});
