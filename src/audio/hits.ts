// 히트 스케줄러(순수): HitSpec 목록을 시간 위에 올린다. 앰비언스와 탑승 루프가 같이 쓴다.
// 시간은 AudioContext.currentTime 을 호출자가 넘긴다(clock 규칙, G-04). 난수는 주입해 테스트가 결정적이다.
import { AUDIO, type HitSpec, type SfxLayer } from '../config/audio';

export interface ScheduledHit {
  readonly time: number;
  readonly layers: readonly SfxLayer[];
  /** 전체 피치 배율 */
  readonly pitch: number;
}

export interface HitScheduler {
  /** 기준 시각 설정. 창(window)·주기는 이 시각부터 센다 */
  start(now: number): void;
  advance(now: number, lookahead: number): ScheduledHit[];
}

export function createHitScheduler(specs: readonly HitSpec[], rng: () => number): HitScheduler {
  let t0 = 0;
  const next: number[] = specs.map(() => 0);
  const count: number[] = specs.map(() => 0);

  const interval = (spec: HitSpec): number => {
    const [lo, hi] = spec.every;
    return Math.max(lo + (hi - lo) * rng(), AUDIO.hits.minGapSec);
  };
  const inWindow = (spec: HitSpec, t: number): boolean => {
    const w = spec.window;
    if (!w) return true;
    const phase = (t - t0) % w.cycle;
    return phase >= w.from && phase < w.to;
  };

  return {
    start(now) {
      t0 = now;
      specs.forEach((spec, i) => {
        next[i] = now + spec.offset;
        count[i] = 0;
      });
    },
    advance(now, lookahead) {
      const out: ScheduledHit[] = [];
      const horizon = now + lookahead;
      specs.forEach((spec, i) => {
        let t = next[i] ?? now;
        // 프레임이 오래 멈췄다: 놓친 히트를 몰아 재생하지 않는다
        if (t < now - AUDIO.hits.staleSec) t = now;
        while (t < horizon) {
          if (inWindow(spec, t)) {
            const n = count[i] ?? 0;
            const pick = spec.order === 'seq' ? n % spec.variants.length : Math.floor(rng() * spec.variants.length);
            const layers = spec.variants[pick];
            if (layers) out.push({ time: Math.max(t, now), layers, pitch: 1 + (rng() - AUDIO.half) * spec.jitter });
            count[i] = n + 1;
          }
          t += interval(spec);
        }
        next[i] = t;
      });
      return out;
    },
  };
}
