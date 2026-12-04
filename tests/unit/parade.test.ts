import { describe, expect, it } from 'vitest';
import { BALANCE, LAYOUT, type ParadeTheme } from '../../src/config/balance';
import { createParade, paradeTotal, tickParade, type Parade } from '../../src/systems/parade';
import { createPath, samplePath } from '../../src/systems/path';

const mk = (): Parade => createParade(createPath(LAYOUT.paradePath));

/** 일정 시간 동안 틱하며 이벤트를 모은다 */
const run = (p: Parade, sec: number, phase: 'day' | 'dusk' | 'night', dt = 0.05): string[] => {
  const out: string[] = [];
  for (let t = 0; t < sec; t += dt) {
    const e = tickParade(p, dt, phase);
    if (e) out.push(e);
  }
  return out;
};

/** 밤 한 번(출발 → 한 바퀴 완주)을 통과시킨다 */
const night = (p: Parade, theme: ParadeTheme): string[] => {
  const events = run(p, BALANCE.parade.themes[theme].delaySec + 1, 'night');
  events.push(...run(p, paradeTotal(p) / BALANCE.parade.speed + BALANCE.parade.showSec + 2, 'night'));
  return events;
};

const THEMES = BALANCE.parade.themes;

describe('퍼레이드 — 저녁 전용 · 테마 3종 순환', () => {
  it('테마별 행렬이 계약과 같다', () => {
    const models = (t: ParadeTheme): string[] => THEMES[t].lineup.map((e) => e.model);
    expect(models('candy')).toEqual([
      'floatCake', 'mascotBunny', 'mascotBunny', 'floatPrincess', 'floatCircus',
      'mascotBear', 'mascotCat', 'floatCandyCastle', 'mascotCat', 'mascotBunny',
    ]);
    expect(models('ocean')).toEqual([
      'floatWhale', 'mascotPenguin', 'mascotPenguin', 'floatCircus', 'floatPrincess',
      'floatShell', 'mascotBear', 'mascotCat', 'mascotBear',
    ]);
    expect(models('electric')).toEqual([
      'floatStar', 'mascotAlien', 'mascotAlien', 'floatCircus', 'floatPrincess',
      'mascotCat', 'floatRocket', 'mascotBunny', 'mascotBear', 'mascotPenguin',
    ]);
    // 규모 확대: 불꽃차·서커스차·공주님 마차가 모든 행렬에 들어간다
    for (const key of ['candy', 'ocean', 'electric'] as ParadeTheme[]) {
      expect(THEMES[key].lineup.length).toBeGreaterThanOrEqual(9);
      expect(models(key)).toContain('floatCircus');
      expect(models(key)).toContain('floatPrincess');
      expect(THEMES[key].repeatSec).toBeNull();
    }
  });

  it('낮·노을에는 퍼레이드가 없다', () => {
    const p = mk();
    expect(run(p, 200, 'day')).toEqual([]);
    expect(p.state).toBe('idle');
    expect(run(p, 200, 'dusk')).toEqual([]);
    expect(p.state).toBe('idle');
    expect(run(p, THEMES.candy.delaySec + 1, 'night')).toEqual(['start']);
  });

  it('저녁: 한 바퀴 돌고 나면 곧바로 다시 열리지는 않는다', () => {
    const p = mk();
    const events = night(p, 'candy');
    expect(events[0]).toBe('start');
    expect(events[events.length - 1]).toBe('end');
    expect(p.state).toBe('idle');
    expect(run(p, 300, 'night')).toEqual([]);
  });

  it('같은 밤에도 15분마다 다시 열린다', () => {
    const p = mk();
    night(p, 'candy');
    expect(p.state).toBe('idle');
    expect(p.waitSec).toBeGreaterThan(BALANCE.parade.everySec - 5);
    expect(run(p, p.waitSec - 1, 'night')).toEqual([]);
    expect(run(p, 2, 'night')).toEqual(['start']);
    expect(p.theme).toBe('ocean');
  });

  it('밤마다 테마를 번갈아 돈다(캔디 → 오션 → 일렉트릭 → 캔디)', () => {
    const p = mk();
    run(p, 1, 'day');
    expect(night(p, 'candy')[0]).toBe('start');
    expect(p.theme).toBeNull();
    // 다음 밤: 오션
    run(p, 1, 'day');
    expect(run(p, THEMES.ocean.delaySec + 1, 'night')).toEqual(['start']);
    expect(p.theme).toBe('ocean');
    run(p, paradeTotal(p) / BALANCE.parade.speed + BALANCE.parade.showSec + 2, 'night');
    // 그 다음 밤: 일렉트릭
    run(p, 1, 'day');
    expect(run(p, THEMES.electric.delaySec + 1, 'night')).toEqual(['start']);
    expect(p.theme).toBe('electric');
  });

  it('길 중간에서 멈춰 인사·서커스 공연을 하고 다시 출발한다', () => {
    const p = mk();
    expect(run(p, THEMES.candy.delaySec + 1, 'night')).toEqual(['start']);
    const toShow = (p.path.length * BALANCE.parade.showAt) / BALANCE.parade.speed;
    expect(run(p, toShow - 1, 'night')).toEqual([]);
    expect(run(p, 2, 'night')).toEqual(['show']);
    expect(p.showing).toBe(true);
    const head = p.head;
    // 공연 중에는 길 위에 멈춰 있다
    expect(run(p, BALANCE.parade.showSec - 2, 'night')).toEqual([]);
    expect(p.showing).toBe(true);
    expect(p.head).toBe(head);
    expect(run(p, 3, 'night')).toEqual([]);
    expect(p.showing).toBe(false);
    expect(p.head).toBeGreaterThan(head);
    // 공연은 한 바퀴에 한 번만
    expect(run(p, paradeTotal(p) / BALANCE.parade.speed, 'night')).toEqual(['end']);
  });

  it('퍼레이드가 도는 중에 낮이 되어도 끝까지 돈다', () => {
    const p = mk();
    expect(run(p, THEMES.candy.delaySec + 1, 'night')).toEqual(['start']);
    run(p, 1, 'day');
    expect(p.state).toBe('active');
    const events = run(p, paradeTotal(p) / BALANCE.parade.speed + BALANCE.parade.showSec + 2, 'day');
    expect(events).toEqual(['show', 'end']);
    expect(run(p, 200, 'day')).toEqual([]);
  });

  it('확장 공원을 크게 한 바퀴: 정문에서 성 앞 허브까지 길게 돈다', () => {
    const p = mk();
    // 이전 버전(작은 공원) 경로보다 훨씬 길다
    expect(p.path.length).toBeGreaterThan(1200);
    let minY = Infinity;
    let maxY = -Infinity;
    for (let s = 0; s <= p.path.length; s += 20) {
      const q = samplePath(p.path, s, false);
      minY = Math.min(minY, q.y);
      maxY = Math.max(maxY, q.y);
    }
    expect(maxY).toBeGreaterThan(870); // 정문 쪽
    expect(minY).toBeLessThan(340); // 성 앞 허브 북쪽
    expect(p.path.pts.length).toBeGreaterThan(10);
  });
});
