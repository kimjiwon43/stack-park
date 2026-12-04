import { describe, expect, it } from 'vitest';
import { BALANCE } from '../../src/config/balance';
import { createClock } from '../../src/systems/clock';

describe('게임 시계 (G-04)', () => {
  it('탭 복귀처럼 큰 delta 가 와도 한 프레임에 maxDeltaMs 만 진행한다', () => {
    const clock = createClock();
    const dt = clock.tick(5000, true);
    expect(dt).toBe(BALANCE.clock.maxDeltaMs);
    expect(clock.nowMs).toBe(BALANCE.clock.maxDeltaMs);
  });

  it('큰 delta 한 번으로 타이머가 건너뛰어지지 않는다(조명 전환이 건너뛰어지지 않음)', () => {
    const clock = createClock();
    let fired = false;
    clock.after(100, () => (fired = true));
    clock.tick(60_000, true);
    expect(fired).toBe(false);
  });

  it('flowing=false 면 멈추고, 음수·NaN delta 는 0', () => {
    const clock = createClock();
    expect(clock.tick(16, false)).toBe(0);
    expect(clock.tick(-16, true)).toBe(0);
    expect(clock.tick(Number.NaN, true)).toBe(0);
    expect(clock.nowMs).toBe(0);
  });

  it('타이머는 시각 순서로 한 번만 실행되고, cancel 하면 실행되지 않는다', () => {
    const clock = createClock();
    const log: string[] = [];
    clock.after(30, () => log.push('b'));
    clock.after(10, () => log.push('a'));
    const id = clock.after(20, () => log.push('x'));
    clock.cancel(id);
    clock.tick(40, true);
    clock.tick(40, true);
    expect(log).toEqual(['a', 'b']);
  });
});
