import { describe, expect, it } from 'vitest';
import { RIDE_MOTION } from '../../src/config/balance';
import { GOAL } from '../../src/config/goal';
import { STAMPS, type StampId } from '../../src/config/stamps';
import { dailyLeft, dailyTasks, dayKey, feedDaily, parseDaily, rollDay, serializeDaily } from '../../src/systems/daily';
import { headingTo, pickGoal, placeOf, type GoalCtx } from '../../src/systems/goal';
import { parseRecord, recordRun, serializeRecord } from '../../src/systems/zombieRecord';
import { LAYOUT } from '../../src/config/balance';
import { PARK } from '../../src/world/layout';

const all = STAMPS.map((s) => s.id);
const ctx = (over: Partial<GoalCtx> = {}): GoalCtx => ({
  x: LAYOUT.spawn.x, y: LAYOUT.spawn.y, phase: 'day', online: false, parade: null, snack: false, feed: 0,
  got: new Set(), daily: [], skipped: new Set(), places: PARK.interactables, ...over,
});

describe('다음 할 일', () => {
  it('처음에는 가리킬 곳이 있는 할 일이 나온다', () => {
    const g = pickGoal(ctx(), null);
    expect(g?.place).not.toBeNull();
  });

  it('도장을 하나씩 받으며 끝까지 가도 다음 할 일이 끊기지 않고, 다 모으면 null', () => {
    const got = new Set<StampId>();
    let cur: StampId | null = null;
    for (let i = 0; i < STAMPS.length; i++) {
      const g = pickGoal(ctx({ got }), cur);
      expect(g, `${got.size}개`).not.toBeNull();
      if (!g) return;
      expect(got.has(g.id)).toBe(false);
      got.add(g.id);
      cur = g.id;
    }
    expect(pickGoal(ctx({ got }), cur)).toBeNull();
  });

  it('첫 선물을 받으면 한밤의 소동을 권한다. 넘기거나 온라인이면 권하지 않는다', () => {
    const got = new Set(all.slice(0, GOAL.mayhemAt));
    expect(pickGoal(ctx({ got: new Set(all.slice(0, GOAL.mayhemAt - 1)) }), null)?.id).not.toBe('dawn');
    expect(pickGoal(ctx({ got }), null)?.id).toBe('dawn');
    expect(pickGoal(ctx({ got, skipped: new Set(['dawn']) }), null)?.id).not.toBe('dawn');
    expect(pickGoal(ctx({ got, online: true }), null)?.id).not.toBe('dawn');
  });

  it('퍼레이드가 지나가면 먼저 가리킨다', () => {
    const g = pickGoal(ctx({ phase: 'night', parade: { x: 1, y: 2 } }), null);
    expect(g).toEqual({ id: 'parade', place: { x: 1, y: 2 } });
  });

  it('오늘의 할 일은 이미 받은 도장이어도 다시 권한다', () => {
    const g = pickGoal(ctx({ got: new Set(all), daily: ['ride_ferris'] }), null);
    expect(g?.id).toBe('ride_ferris');
  });

  it('조금 더 가까운 곳이 생겨도 화살표가 바로 바뀌지 않는다', () => {
    const places = [
      { id: 'a', kind: 'carousel' as const, x: 0, y: 0, reach: 1 },
      { id: 'b', kind: 'teacups' as const, x: 100, y: 0, reach: 1 },
    ];
    expect(pickGoal(ctx({ places, x: 40, y: 0 }), null)?.id).toBe('ride_carousel');
    expect(pickGoal(ctx({ places, x: 60, y: 0 }), 'ride_carousel')?.id).toBe('ride_carousel');
    expect(pickGoal(ctx({ places, x: 95, y: 0 }), 'ride_carousel')?.id).toBe('ride_teacups');
  });

  it('간식은 사기 전에는 트럭, 들고 있으면 피크닉 테이블. 먹이도 통 → 동물 순서', () => {
    const kindAt = (id: StampId, c: GoalCtx): string | undefined => {
      const p = placeOf(id, c);
      return PARK.interactables.find((i) => i.x === p?.x && i.y === p.y)?.kind;
    };
    expect(kindAt('snack', ctx())).toBe('truck');
    expect(kindAt('snack', ctx({ snack: true }))).toBe('picnic');
    expect(kindAt('feed', ctx())).toBe('feed');
    expect(kindAt('feed', ctx({ feed: 3 }))).toBe('animal');
  });

  it('장소가 있는 도장은 모두 공원에서 찾을 수 있다', () => {
    for (const s of STAMPS) if (s.group === 'rides' || s.group === 'treats' || s.group === 'animals') expect(placeOf(s.id, ctx()), s.id).not.toBeNull();
  });

  it('방향은 카메라 회전만큼 되돌린다', () => {
    expect(headingTo(0, 0, 0, { x: 10, y: 0 })).toBeCloseTo(Math.PI / 2);
    expect(headingTo(0, 0, Math.PI / 2, { x: 10, y: 0 })).toBeCloseTo(0);
  });
});

describe('오늘의 할 일', () => {
  const day = '2026-12-26';
  it('같은 날은 같고, 서로 다른 세 가지이며, 날마다 바뀐다', () => {
    expect(dayKey(new Date(2026, 0, 5))).toBe('2026-01-05');
    expect(dailyTasks(day)).toEqual(dailyTasks(day));
    const seen = new Set<string>();
    for (let d = 1; d <= 28; d++) {
      const t = dailyTasks(dayKey(new Date(2027, 1, d)));
      expect(new Set(t).size).toBe(3);
      for (const id of t) expect(all).toContain(id);
      seen.add(t.join());
    }
    expect(seen.size).toBeGreaterThan(20);
    expect(Object.keys(RIDE_MOTION)).toHaveLength(15);
  });

  it('세 가지를 다 하면 한 번만 완료되고 날 수가 는다. 다음 날에는 새로 시작한다', () => {
    const s = parseDaily(null, day);
    const res = dailyTasks(day).map((id) => feedDaily(s, id)?.completed);
    expect(res).toEqual([false, false, true]);
    expect(s.days).toBe(1);
    expect(feedDaily(s, dailyTasks(day)[0] as StampId)).toBeNull();
    expect(rollDay(s, day)).toBe(false);
    expect(rollDay(s, '2026-12-28')).toBe(true); // 하루 건너뛰어도 날 수는 그대로
    expect(dailyLeft(s)).toHaveLength(3);
    expect(s.days).toBe(1);
  });

  it('저장·복원. 깨진 저장은 새로, 지난 날의 저장은 날 수만 이어진다(G-16)', () => {
    const s = parseDaily(null, day);
    feedDaily(s, dailyTasks(day)[1] as StampId);
    s.days = 4;
    expect(parseDaily(serializeDaily(s), day)).toEqual(s);
    expect(parseDaily(serializeDaily(s), '2026-12-27')).toEqual({ day: '2026-12-27', done: [], days: 4 });
    for (const bad of ['x', '3', 'null', '{"v":9,"done":[],"days":3}', '{"v":1,"days":3}']) expect(parseDaily(bad, day)).toEqual({ day, done: [], days: 0 });
  });
});

describe('한밤의 소동 최고 기록', () => {
  it('첫 판은 기준이 되고, 넘으면 새 기록', () => {
    const r = parseRecord(null);
    expect(recordRun(r, 500)).toEqual({ score: 500, best: 500, isNew: false, isFirst: true });
    expect(recordRun(r, 400)).toEqual({ score: 400, best: 500, isNew: false, isFirst: false });
    expect(recordRun(r, 900)).toEqual({ score: 900, best: 900, isNew: true, isFirst: false });
    expect(parseRecord(serializeRecord(r))).toEqual({ best: 900, runs: 3 });
    for (const bad of ['x', '1', '{"v":2,"best":1,"runs":1}', '{"v":1,"best":-1,"runs":1}']) expect(parseRecord(bad)).toEqual({ best: 0, runs: 0 });
  });
});
