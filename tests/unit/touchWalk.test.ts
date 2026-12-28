import { describe, expect, it } from 'vitest';
import { walkToward } from '../../src/ui/touch';

describe('화면을 눌러 걷기', () => {
  const me = { x: 180, y: 400 };
  it('누른 쪽으로 걷는다', () => {
    expect(walkToward(me, { x: 340, y: 400 })).toEqual({ x: 1, y: 0 });
    expect(walkToward(me, { x: 20, y: 400 })).toEqual({ x: -1, y: 0 });
    expect(walkToward(me, { x: 180, y: 100 })).toEqual({ x: 0, y: -1 });
  });
  it('어느 거리에서나 빠르기가 같다', () => {
    const d = walkToward(me, { x: 230, y: 450 });
    expect(Math.hypot(d.x, d.y)).toBeCloseTo(1);
  });
  it('캐릭터 바로 위를 누르면 멈춘다', () => {
    expect(walkToward(me, { x: 185, y: 395 })).toEqual({ x: 0, y: 0 });
  });
});
