// 게임 시계 하나. 모든 게임 시간(타이머·트윈·조명 전환)은 여기서 나온다(G-04).
// - delta 상한: 탭 복귀·끊김 뒤 큰 delta 가 와도 한 프레임에 maxDeltaMs 만 진행
// - flowing=false(일시정지) 이면 시간이 멈춘다
import { BALANCE } from '../config/balance';

export type TimerId = number;

interface Timer {
  readonly id: TimerId;
  readonly dueMs: number;
  readonly fn: () => void;
}

export interface Clock {
  readonly nowMs: number;
  /** 프레임마다 한 번. 실제로 진행한 게임 시간(ms)을 돌려준다. */
  tick(rawDeltaMs: number, flowing: boolean): number;
  after(delayMs: number, fn: () => void): TimerId;
  cancel(id: TimerId): void;
}

export function createClock(maxDeltaMs: number = BALANCE.clock.maxDeltaMs): Clock {
  let nowMs = 0;
  let nextId = 1;
  let timers: Timer[] = [];

  return {
    get nowMs() {
      return nowMs;
    },
    tick(rawDeltaMs, flowing) {
      if (!flowing || !(rawDeltaMs > 0)) return 0;
      const dt = Math.min(rawDeltaMs, maxDeltaMs);
      nowMs += dt;
      const due = timers.filter((tm) => tm.dueMs <= nowMs).sort((a, b) => a.dueMs - b.dueMs);
      if (due.length > 0) {
        timers = timers.filter((tm) => tm.dueMs > nowMs);
        for (const tm of due) tm.fn();
      }
      return dt;
    },
    after(delayMs, fn) {
      const id = nextId++;
      timers.push({ id, dueMs: nowMs + delayMs, fn });
      return id;
    },
    cancel(id) {
      timers = timers.filter((tm) => tm.id !== id);
    },
  };
}
