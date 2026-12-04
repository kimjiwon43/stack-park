// 룩어헤드 스텝 시퀀서(순수). 시간은 AudioContext.currentTime 을 호출자가 넘긴다(Date.now·setTimeout 없음).
// 시간대·퍼레이드 변경은 "다음 마디 경계"에서만 적용한다: 마디 중간에 편곡이 바뀌어 음이 끊기지 않게.
import { AUDIO, SECTIONS, type Layer, type TimeOfDay } from '../config/audio';
import { layerTargets, stepEvents, type MusicEvent } from './score';

export type Scheduled =
  | { readonly kind: 'music'; readonly time: number; readonly stepSec: number; readonly event: MusicEvent }
  | {
      readonly kind: 'mix';
      readonly time: number;
      readonly section: TimeOfDay;
      readonly parade: boolean;
      readonly targets: Record<Layer, number>;
      readonly reverb: number;
    };

export interface SequencerSnapshot {
  readonly section: TimeOfDay;
  readonly parade: boolean;
  readonly bar: number;
  readonly step: number;
  readonly nextTime: number;
}

export interface Sequencer {
  setTimeOfDay(t: TimeOfDay): void;
  setParade(on: boolean): void;
  /** now 이후 lookahead 초 안에 시작하는 스텝의 이벤트를 만든다 */
  advance(now: number, lookahead?: number): Scheduled[];
  snapshot(): SequencerSnapshot;
}

export function createSequencer(): Sequencer {
  let section: TimeOfDay = 'day';
  let parade = false;
  let pendingSection: TimeOfDay | null = null;
  let pendingParade: boolean | null = null;
  let bar = 0;
  let step = 0;
  let nextTime = 0;
  let started = false;

  const stepSec = () => AUDIO.secondsPerMinute / SECTIONS[section].bpm / AUDIO.stepsPerBeat;

  return {
    setTimeOfDay(t) {
      if (!started) {
        section = t;
        pendingSection = null;
      } else {
        pendingSection = t === section ? null : t;
      }
    },
    setParade(on) {
      if (!started) {
        parade = on;
        pendingParade = null;
      } else {
        pendingParade = on === parade ? null : on;
      }
    },
    advance(now, lookahead = AUDIO.lookaheadSec) {
      const out: Scheduled[] = [];
      let first = false;
      if (!started) {
        started = true;
        first = true;
        nextTime = now + AUDIO.startDelaySec;
      } else if (nextTime < now) {
        // 프레임이 오래 멈췄다: 놓친 스텝을 몰아 재생하지 않고 지금부터 다시 맞춘다
        nextTime = now + AUDIO.startDelaySec;
      }
      const horizon = now + lookahead;
      while (nextTime < horizon) {
        if (step === 0) {
          let changed = first;
          first = false;
          if (pendingSection !== null) {
            section = pendingSection;
            bar = 0;
            changed = true;
          }
          if (pendingParade !== null) {
            parade = pendingParade;
            changed = true;
          }
          pendingSection = null;
          pendingParade = null;
          if (changed) {
            out.push({
              kind: 'mix',
              time: nextTime,
              section,
              parade,
              targets: layerTargets(section, parade),
              reverb: SECTIONS[section].reverb,
            });
          }
        }
        const dur = stepSec();
        const late = step % AUDIO.pairPeriod === 1 ? dur * AUDIO.swing : 0;
        for (const event of stepEvents(section, parade, bar, step)) {
          out.push({ kind: 'music', time: nextTime + late, stepSec: dur, event });
        }
        nextTime += dur;
        step += 1;
        if (step === AUDIO.stepsPerBar) {
          step = 0;
          bar = (bar + 1) % AUDIO.loopBars;
        }
      }
      return out;
    },
    snapshot() {
      return { section, parade, bar, step, nextTime };
    },
  };
}
