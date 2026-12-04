// 하루 사이클 상태 머신: day → dusk → night(지속). T 로 다음 시간대로 빨리 감기, night 에서 T 는 낮으로 돌아간다.
import { BALANCE } from '../config/balance';

export type Phase = 'day' | 'dusk' | 'night';
export const NEXT_PHASE: Readonly<Record<Phase, Phase>> = { day: 'dusk', dusk: 'night', night: 'day' };

export interface DayCycle {
  phase: Phase;
  elapsedSec: number;
}

export interface DayDurations {
  readonly daySec: number;
  readonly duskSec: number;
}

export const createDayCycle = (): DayCycle => ({ phase: 'day', elapsedSec: 0 });

const durationOf = (phase: Phase, d: DayDurations): number =>
  phase === 'day' ? d.daySec : phase === 'dusk' ? d.duskSec : Infinity;

/** 시간 진행. 시간대가 바뀌면 새 시간대를 돌려준다. */
export function tickDayCycle(c: DayCycle, dtSec: number, d: DayDurations = BALANCE.dayCycle): Phase | null {
  c.elapsedSec += dtSec;
  if (c.elapsedSec >= durationOf(c.phase, d)) {
    c.phase = NEXT_PHASE[c.phase];
    c.elapsedSec = 0;
    return c.phase;
  }
  return null;
}

/** T 키: 다음 시간대 처음으로 */
export function skipPhase(c: DayCycle): Phase {
  c.phase = NEXT_PHASE[c.phase];
  c.elapsedSec = 0;
  return c.phase;
}

/** 현재 시간대 안의 진행(0~1). night 는 끝이 없어 0 */
export function phaseProgress(c: DayCycle, d: DayDurations = BALANCE.dayCycle): number {
  const dur = durationOf(c.phase, d);
  return Number.isFinite(dur) ? Math.min(1, c.elapsedSec / dur) : 0;
}
