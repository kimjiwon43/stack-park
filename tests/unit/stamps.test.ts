import { describe, expect, it } from 'vitest';
import { RIDE_MOTION } from '../../src/config/balance';
import { REWARDS, STAMPS, STAMP_STORAGE } from '../../src/config/stamps';
import { en } from '../../src/i18n/en';
import { ko } from '../../src/i18n/ko';
import { hintKeys, type HintState } from '../../src/systems/hint';
import { noIntent } from '../../src/systems/intent';
import { collect, createStamps, lookOf, parseStamps, serializeStamps, stampsFor, toggleReward } from '../../src/systems/stamps';
import { createGame, drainEvents, updateGame, type Game, type GameEvent } from '../../src/world/game';
import { PARK } from '../../src/world/layout';

const run = (g: Game, sec: number, first = {}): GameEvent[] => {
  const out: GameEvent[] = [];
  for (let i = 0; i < sec / 0.02; i++) {
    updateGame(g, 0.02, { ...noIntent(), ...(i === 0 ? first : {}) });
    out.push(...drainEvents(g));
  }
  return out;
};
const stand = (g: Game, id: string): void => {
  const it = PARK.interactables.find((i) => i.id === id);
  if (!it) throw new Error(id);
  g.player.x = it.x;
  g.player.y = it.y;
};

describe('스탬프북', () => {
  it('놀이기구 15종이 모두 도장이고, id 가 겹치지 않고, 두 언어 모두 이름이 있다', () => {
    const rides = STAMPS.filter((s) => s.group === 'rides');
    expect(rides).toHaveLength(Object.keys(RIDE_MOTION).length);
    expect(new Set(STAMPS.map((s) => s.id)).size).toBe(STAMPS.length);
    for (const s of STAMPS) if (s.group !== 'rides') for (const t of [ko, en]) expect(t.book.stamps[s.id as keyof typeof t.book.stamps], s.id).toBeDefined();
  });

  it('놀이기구를 타면 그 기구 도장이 나온다(실제 게임 이벤트)', () => {
    const g = createGame();
    stand(g, PARK.interactables.find((i) => i.kind === 'carousel')!.id);
    const ids = run(g, 2, { interact: true }).flatMap(stampsFor);
    expect(ids).toContain('ride_carousel');
  });

  it('울타리 앞에서 동물과 놀면 그 동물 도장이 나온다', () => {
    const g = createGame();
    stand(g, 'zooSheep');
    expect(run(g, 0.1, { interact: true }).flatMap(stampsFor)).toContain('sheep');
  });

  it('트럭 간식과 식당 요리는 다른 도장이다', () => {
    expect(stampsFor({ type: 'eat', food: 'x', plate: true, x: 0, y: 0 })).toEqual(['meal']);
    expect(stampsFor({ type: 'eat', food: 'x', plate: false, x: 0, y: 0 })).toEqual(['snack']);
    expect(stampsFor({ type: 'partyBoard', boarded: 0, waiting: 2 })).toEqual([]);
  });

  it('같은 도장은 한 번만, 단계마다 선물이 열려 바로 착용되고, 다 모으면 completed', () => {
    const s = createStamps();
    const opened: string[] = [];
    let completed = 0;
    for (const d of STAMPS) {
      const r = collect(s, d.id);
      expect(r).not.toBeNull();
      opened.push(...r!.rewards);
      if (r!.completed) completed++;
      expect(collect(s, d.id)).toBeNull();
    }
    expect(opened).toEqual(REWARDS.map((r) => r.id));
    expect(completed).toBe(1);
    // 같은 자리(모자)는 마지막에 열린 왕관만
    expect(lookOf(s)).toEqual({ hat: 'crown', balloon: true, trail: true, gold: true });
    toggleReward(s, 'partyHat');
    expect(lookOf(s).hat).toBe('party');
    toggleReward(s, 'partyHat');
    expect(lookOf(s).hat).toBeNull();
  });

  it('저장하고 다시 읽으면 같다. 버전·형식이 다르면 빈 책, 못 여는 선물은 버린다(G-16)', () => {
    const s = createStamps();
    for (const d of STAMPS.slice(0, 4)) collect(s, d.id);
    const back = parseStamps(serializeStamps(s));
    expect([...back.got]).toEqual([...s.got]);
    expect([...back.worn]).toEqual(['partyHat']);
    expect(parseStamps('{"v":99,"got":["balloon"],"worn":[]}').got.size).toBe(0);
    expect(parseStamps('[').got.size).toBe(0);
    const cheat = parseStamps(JSON.stringify({ v: STAMP_STORAGE.version, got: ['balloon', 'nope'], worn: ['crown'] }));
    expect([...cheat.got]).toEqual(['balloon']);
    expect(cheat.worn.size).toBe(0);
  });
});

describe('조작 안내: 지금 쓰는 키만', () => {
  const base: HintState = { mode: 'walking', near: null, npcNear: false, party: false, invited: false, online: false, night: false };
  it('평소에는 좀비 전용 키가 없고 다섯 개를 넘지 않는다', () => {
    const all: HintState[] = [base, { ...base, near: 'ride' }, { ...base, mode: 'riding' }, { ...base, npcNear: true }, { ...base, mode: 'queuing' }, { ...base, night: true, online: true }];
    for (const s of all) expect(hintKeys(s).length).toBeLessThanOrEqual(7);
    expect(hintKeys(base)).not.toContain('zombie');
    expect(hintKeys(base).length).toBeLessThanOrEqual(5);
    expect(hintKeys({ ...base, mode: 'riding' })).toContain('alight');
    expect(hintKeys({ ...base, mode: 'riding' })).not.toContain('move');
    expect(hintKeys({ ...base, night: true })).toContain('zombie');
  });
});
