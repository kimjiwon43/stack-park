// 시간대 + 위협 단계 → 분위기(mood). 앰비언스·동작 효과음 음색의 기준. 순수 함수.
import type { Mood, ThreatLevel, TimeOfDay } from '../config/audio';

/** 위협 0 은 시간대 그대로, 1 은 좀비, 2 는 보스 */
export function moodOf(time: TimeOfDay, threat: ThreatLevel): Mood {
  if (threat === 0) return time;
  return threat === 1 ? 'zombie' : 'boss';
}
