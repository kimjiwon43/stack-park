import { describe, expect, it } from 'vitest';
import { createDayCycle, phaseProgress, skipPhase, tickDayCycle } from '../../src/systems/dayCycle';
import { createLight, stepLight, targetLight } from '../../src/systems/lighting';

const D = { daySec: 10, duskSec: 4 };

describe('하루 사이클', () => {
  it('낮 → 노을 → 저녁으로 흐르고, 저녁에서 멈춘다', () => {
    const c = createDayCycle();
    expect(tickDayCycle(c, 9.9, D)).toBeNull();
    expect(tickDayCycle(c, 0.2, D)).toBe('dusk');
    expect(tickDayCycle(c, 4, D)).toBe('night');
    expect(tickDayCycle(c, 10_000, D)).toBeNull();
    expect(c.phase).toBe('night');
  });

  it('T 빨리 감기: 다음 시간대 처음으로, 저녁에서 한 번 더 누르면 낮', () => {
    const c = createDayCycle();
    expect(skipPhase(c)).toBe('dusk');
    expect(skipPhase(c)).toBe('night');
    expect(skipPhase(c)).toBe('day');
    expect(c.elapsedSec).toBe(0);
  });

  it('시간대 안 진행률', () => {
    const c = createDayCycle();
    tickDayCycle(c, 5, D);
    expect(phaseProgress(c, D)).toBeCloseTo(0.5);
  });

  it('조명은 목표 색으로 부드럽게 수렴한다(저녁엔 가로등이 켜진다)', () => {
    const l = createLight('day');
    expect(l.lamp).toBe(0);
    const t = targetLight('night');
    for (let i = 0; i < 600; i++) stepLight(l, t, 0.05);
    expect(l.lamp).toBeCloseTo(1, 2);
    expect(l.b).toBeGreaterThan(l.r);
    expect(l.r).toBeLessThan(255);
  });
});
