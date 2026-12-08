// 베드(끊김 없이 도는 환경음 층) 합성. 모든 수치는 config/audio.ts 의 AMBIENCE / RIDE_SOUND.
import type { BedLayer } from '../config/audio';
import type { Rig } from './synth';

export interface BedGroup {
  /** 이 그룹의 총 음량 노드. 호출자가 램프로 넣고 뺀다 */
  readonly out: GainNode;
  /** 모든 소스를 t 시각에 멈춘다 */
  stopAt(t: number): void;
}

/** 소스 → (필터) → 게인(+LFO) → (팬) → out */
export function startBeds(rig: Rig, dest: AudioNode, beds: readonly BedLayer[], t: number): BedGroup {
  const ctx = rig.ctx;
  const out = ctx.createGain();
  out.gain.value = 0;
  const sources: AudioScheduledSourceNode[] = [];

  const lfoInto = (hz: number, amount: number, param: AudioParam) => {
    const lfo = ctx.createOscillator();
    lfo.frequency.value = hz;
    const amp = ctx.createGain();
    amp.gain.value = amount;
    lfo.connect(amp).connect(param);
    lfo.start(t);
    sources.push(lfo);
  };

  for (const b of beds) {
    let head: AudioNode;
    let freq: AudioParam;
    if (b.wave === 'noise') {
      const src = ctx.createBufferSource();
      src.buffer = rig.noise;
      src.loop = true;
      src.start(t);
      sources.push(src);
      const f = ctx.createBiquadFilter();
      f.type = b.type;
      f.frequency.value = b.hz;
      f.Q.value = b.q;
      src.connect(f);
      head = f;
      freq = f.frequency;
    } else {
      const o = ctx.createOscillator();
      o.type = b.wave;
      o.frequency.value = b.hz;
      o.start(t);
      sources.push(o);
      freq = o.frequency;
      head = o;
      if (b.cutoff !== undefined) {
        const f = ctx.createBiquadFilter();
        f.type = b.type;
        f.frequency.value = b.cutoff;
        f.Q.value = b.q;
        o.connect(f);
        head = f;
      }
    }
    const g = ctx.createGain();
    g.gain.value = b.gain;
    head.connect(g);
    if (b.gainLfo) lfoInto(b.gainLfo.hz, b.gain * b.gainLfo.depth, g.gain);
    if (b.pitchLfo) lfoInto(b.pitchLfo.hz, b.hz * b.pitchLfo.depth, freq);
    if (b.pan) {
      const p = ctx.createStereoPanner();
      lfoInto(b.pan.hz, b.pan.depth, p.pan);
      g.connect(p).connect(out);
    } else {
      g.connect(out);
    }
  }
  out.connect(dest);
  return {
    out,
    stopAt(at) {
      for (const s of sources) s.stop(at);
    },
  };
}
