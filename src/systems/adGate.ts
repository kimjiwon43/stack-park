// 광고 자리: 「한밤의 소동」이 끝나 낮으로 돌아온 순간뿐이다. 걷거나 싸우는 중에는 절대 나오지 않는다.
// 광고를 보여 주는 쪽(index.html 의 원스토어 연결)이 없으면 아무 일도 하지 않는다.
import { BALANCE } from '../config/balance';

export const AD_GATE = BALANCE.ads;

export interface AdGate {
  /** 매 프레임 현재 모드를 알려 준다. 지금 광고를 낼 차례면 true */
  step(mode: string, nowMs: number): boolean;
  /** 실제로 보여 줬을 때만 부른다. 못 보여 줬으면 다음 밤에 다시 시도한다 */
  shown(nowMs: number): void;
}

export function createAdGate(startMs: number): AdGate {
  let prev = 'off';
  let nights = 0;
  let last = startMs;
  return {
    step(mode, nowMs) {
      const ended = prev === 'dawn' && mode !== 'dawn';
      prev = mode;
      if (!ended) return false;
      nights += 1;
      // 「한 번 더」로 바로 새 판에 들어갔으면 세기만 하고 내지 않는다
      return mode === 'off' && nights >= AD_GATE.everyNights && nowMs - last >= AD_GATE.minGapMs;
    },
    shown(nowMs) {
      nights = 0;
      last = nowMs;
    },
  };
}
