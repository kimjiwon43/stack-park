import { describe, expect, it } from 'vitest';
import { AD_GATE, createAdGate } from '../../src/systems/adGate';

const night = (g: ReturnType<typeof createAdGate>, now: number): boolean => {
  const during = ['warning', 'night', 'dawn'].map((m) => g.step(m, now));
  expect(during).toEqual([false, false, false]);
  return g.step('off', now);
};

describe('광고 자리', () => {
  const late = AD_GATE.minGapMs + 1;
  it('첫 밤에는 나오지 않고 두 번째 밤이 끝난 뒤에만 나온다', () => {
    const g = createAdGate(0);
    expect(night(g, late)).toBe(false);
    expect(night(g, late)).toBe(true);
    expect(g.step('off', late)).toBe(false);
  });
  it('간격이 짧으면 나오지 않는다', () => {
    const g = createAdGate(0);
    night(g, 1);
    expect(night(g, AD_GATE.minGapMs - 1)).toBe(false);
  });
  it('보여 준 뒤에는 다시 세고, 못 보여 줬으면 다음 밤에 또 시도한다', () => {
    const g = createAdGate(0);
    night(g, late);
    expect(night(g, late)).toBe(true);
    expect(night(g, late)).toBe(true);
    g.shown(late);
    expect(night(g, late * 3)).toBe(false);
  });
  it('「한 번 더」로 새 판에 바로 들어갈 때는 나오지 않고, 밤 수만 센다', () => {
    const g = createAdGate(0);
    for (const m of ['warning', 'night', 'dawn', 'warning', 'night', 'dawn']) expect(g.step(m, late)).toBe(false);
    expect(g.step('off', late)).toBe(true);
  });
  it('중간에 그만둔 밤은 세지 않는다', () => {
    const g = createAdGate(0);
    g.step('night', late);
    expect(g.step('off', late)).toBe(false);
    expect(night(g, late)).toBe(false);
  });
});
