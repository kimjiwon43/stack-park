import { describe, expect, it } from 'vitest';
import { BALANCE } from '../../src/config/balance';
import { board, canMove, gatedMove, requestAlight, tickMode, walking, type PlayerMode } from '../../src/systems/ride';

const run = (m: PlayerMode, sec: number): PlayerMode => {
  let mode = m;
  for (let i = 0; i < sec * 100; i++) mode = tickMode(mode, 0.01).mode;
  return mode;
};

describe('탑승 상태 머신', () => {
  it('타기 → 앉기 → 내리기 → 다시 걷기', () => {
    let m = board(walking(), 'carousel', 'carousel');
    expect(m).toMatchObject({ kind: 'riding', phase: 'boarding' });
    m = run(m, BALANCE.rides.carousel.boardSec + 0.05);
    expect(m).toMatchObject({ phase: 'riding' });
    m = requestAlight(m);
    expect(m).toMatchObject({ phase: 'alighting' });
    m = run(m, BALANCE.rides.carousel.alightSec + 0.05);
    expect(m.kind).toBe('walking');
  });

  it('탑승 중에는 이동 입력을 무시한다', () => {
    const m = board(walking(), 'teacups', 'teacups');
    expect(canMove(m)).toBe(false);
    expect(gatedMove(m, 1, -1)).toEqual({ x: 0, y: 0 });
    expect(gatedMove(walking(), 1, -1)).toEqual({ x: 1, y: -1 });
  });

  it('시간이 다 되면 자동으로 내린다', () => {
    let m = board(walking(), 'ferris', 'ferris');
    m = run(m, BALANCE.rides.ferris.boardSec + BALANCE.rides.ferris.rideSec + 0.1);
    expect(m).toMatchObject({ phase: 'alighting' });
    m = run(m, BALANCE.rides.ferris.alightSec + 0.1);
    expect(m.kind).toBe('walking');
  });

  it('앉기 전(boarding)에는 내리기 요청이 무시되고, 이미 탄 상태에서 또 타도 바뀌지 않는다', () => {
    const m = board(walking(), 'a', 'carousel');
    expect(requestAlight(m)).toBe(m);
    expect(board(m, 'b', 'teacups')).toBe(m);
  });
});
