// 악기 합성(Web Audio 노드 조립). 모든 수치는 config/audio.ts 의 VOICES / SFX.
// 이 파일은 브라우저 AudioContext 가 있어야 동작한다(순수 로직은 score·sequencer).
import { AUDIO, VOICES, type SfxLayer } from '../config/audio';
import { midiToHz } from './theory';

export interface Rig {
  readonly ctx: BaseAudioContext;
  readonly noise: AudioBuffer;
}

interface Env {
  readonly attack: number;
  readonly gate: number;
  readonly release: number;
  readonly peak: number;
  readonly sustain: number;
}

/** attack → (gate 까지 sustain 비율로 감쇠) → release 로 바닥까지. 끝 시각을 함께 돌려준다 */
function envelope(ctx: BaseAudioContext, t: number, e: Env): { node: GainNode; end: number } {
  const node = ctx.createGain();
  const hold = Math.max(e.gate, e.attack); // 램프 시각이 거꾸로 가지 않게
  const end = t + hold + e.release;
  node.gain.setValueAtTime(AUDIO.floor, t);
  node.gain.exponentialRampToValueAtTime(Math.max(e.peak, AUDIO.floor), t + e.attack);
  node.gain.exponentialRampToValueAtTime(Math.max(e.peak * e.sustain, AUDIO.floor), t + hold);
  node.gain.exponentialRampToValueAtTime(AUDIO.floor, end);
  return { node, end };
}

function osc(ctx: BaseAudioContext, type: OscillatorType, hz: number, t: number, end: number, cents = 0): OscillatorNode {
  const o = ctx.createOscillator();
  o.type = type;
  o.frequency.setValueAtTime(hz, t);
  o.detune.setValueAtTime(cents, t);
  o.start(t);
  o.stop(end + AUDIO.stopPad);
  return o;
}

function noiseSource(rig: Rig, t: number, end: number, loop: boolean): AudioBufferSourceNode {
  const s = rig.ctx.createBufferSource();
  s.buffer = rig.noise;
  s.loop = loop;
  s.start(t);
  s.stop(end + AUDIO.stopPad);
  return s;
}

function filter(ctx: BaseAudioContext, type: BiquadFilterType, hz: number, q: number): BiquadFilterNode {
  const f = ctx.createBiquadFilter();
  f.type = type;
  f.frequency.value = hz;
  f.Q.value = q;
  return f;
}

function noiseHit(rig: Rig, dest: AudioNode, t: number, hp: number, sec: number, gain: number): void {
  const { node } = envelope(rig.ctx, t, { attack: AUDIO.hitAttack, gate: 0, release: sec, peak: gain, sustain: 1 });
  noiseSource(rig, t, t + sec, true).connect(filter(rig.ctx, 'highpass', hp, 1)).connect(node).connect(dest);
}

// ── 드럼 ─────────────────────────────────────────────
export function kick(rig: Rig, dest: AudioNode, t: number, vel: number): void {
  const v = VOICES.kick;
  const { node, end } = envelope(rig.ctx, t, { attack: AUDIO.hitAttack, gate: 0, release: v.sec, peak: v.gain * vel, sustain: 1 });
  const o = osc(rig.ctx, 'sine', v.f0, t, end);
  o.frequency.exponentialRampToValueAtTime(v.f1, t + v.sweepSec);
  o.connect(node).connect(dest);
}

export function snare(rig: Rig, dest: AudioNode, t: number, vel: number): void {
  const v = VOICES.snare;
  noiseHit(rig, dest, t, v.noiseHp, v.noiseSec, v.noiseGain * vel);
  const { node, end } = envelope(rig.ctx, t, { attack: AUDIO.hitAttack, gate: 0, release: v.toneSec, peak: v.toneGain * vel, sustain: 1 });
  osc(rig.ctx, 'triangle', v.toneHz, t, end).connect(node).connect(dest);
}

export function hat(rig: Rig, dest: AudioNode, t: number, vel: number, open: boolean): void {
  const v = VOICES.hat;
  noiseHit(rig, dest, t, v.hp, open ? v.openSec : v.closedSec, v.gain * vel);
}

export function tambo(rig: Rig, dest: AudioNode, t: number, vel: number): void {
  const v = VOICES.tambo;
  noiseHit(rig, dest, t, v.hp, v.sec, v.gain * vel);
}

// ── 선율·화성 악기 ─────────────────────────────────────
/** 슬랩 느낌 신스 베이스: 톱니파 + 서브 사인, 필터가 빠르게 닫힌다 */
export function bass(rig: Rig, dest: AudioNode, t: number, midi: number, gateSec: number, vel: number): void {
  const v = VOICES.bass;
  const hz = midiToHz(midi);
  const { node, end } = envelope(rig.ctx, t, { attack: v.attack, gate: gateSec, release: v.release, peak: v.gain * vel, sustain: v.sustain });
  const lp = filter(rig.ctx, 'lowpass', v.lpStart, v.q);
  lp.frequency.setValueAtTime(v.lpStart, t);
  lp.frequency.exponentialRampToValueAtTime(v.lpEnd, t + v.lpSec);
  osc(rig.ctx, 'sawtooth', hz, t, end).connect(lp).connect(node);
  const sub = rig.ctx.createGain();
  sub.gain.value = v.subGain;
  osc(rig.ctx, 'sine', hz, t, end).connect(sub).connect(node);
  node.connect(dest);
}

/** 로즈 톤 일렉 피아노: FM(사인 캐리어 + 감쇠하는 모듈레이터) + 짧은 고음 팅(tine) */
export function keys(rig: Rig, dest: AudioNode, t: number, midis: readonly number[], gateSec: number, vel: number): void {
  const v = VOICES.keys;
  const perNote = v.gain * vel;
  for (const midi of midis) {
    const hz = midiToHz(midi);
    const { node, end } = envelope(rig.ctx, t, { attack: v.attack, gate: gateSec, release: v.release, peak: perNote, sustain: v.sustain });
    const carrier = osc(rig.ctx, 'sine', hz, t, end);
    const mod = osc(rig.ctx, 'sine', hz * v.modRatio, t, end);
    const depth = rig.ctx.createGain();
    depth.gain.setValueAtTime(hz * v.modDepth * vel, t);
    depth.gain.exponentialRampToValueAtTime(hz * AUDIO.floor, t + v.modSec);
    mod.connect(depth).connect(carrier.frequency);
    carrier.connect(node).connect(dest);

    const tine = envelope(rig.ctx, t, { attack: v.attack, gate: 0, release: v.tineSec, peak: v.tineGain * vel, sustain: 1 });
    osc(rig.ctx, 'sine', hz * v.tineRatio, t, tine.end).connect(tine.node).connect(dest);
  }
}

/** 리드 신스: 톱니+사각 디튠 코러스, 살짝 비브라토 */
export function lead(rig: Rig, dest: AudioNode, t: number, midi: number, gateSec: number, detuneCents: number): void {
  const v = VOICES.lead;
  const hz = midiToHz(midi);
  const { node, end } = envelope(rig.ctx, t, { attack: v.attack, gate: gateSec, release: v.release, peak: v.gain, sustain: v.sustain });
  const lp = filter(rig.ctx, 'lowpass', v.lp, v.q);
  const a = osc(rig.ctx, 'sawtooth', hz, t, end, -detuneCents);
  const b = osc(rig.ctx, 'square', hz, t, end, detuneCents);
  const bGain = rig.ctx.createGain();
  bGain.gain.value = v.squareMix;
  a.connect(lp);
  b.connect(bGain).connect(lp);
  const lfo = osc(rig.ctx, 'sine', v.vibratoHz, t, end);
  const lfoGain = rig.ctx.createGain();
  lfoGain.gain.value = v.vibratoCents;
  lfo.connect(lfoGain);
  lfoGain.connect(a.detune);
  lfoGain.connect(b.detune);
  lp.connect(node).connect(dest);
}

/** 으스스 리드: 삼각+톱니 디튠, 느리고 큰 비브라토. 시티팝의 매끈함은 남기고 살짝 어긋난 느낌 */
export function eerieLead(rig: Rig, dest: AudioNode, t: number, midi: number, gateSec: number, detuneCents: number): void {
  const v = VOICES.eerieLead;
  const hz = midiToHz(midi);
  const { node, end } = envelope(rig.ctx, t, { attack: v.attack, gate: gateSec, release: v.release, peak: v.gain, sustain: v.sustain });
  const lp = filter(rig.ctx, 'lowpass', v.lp, v.q);
  const a = osc(rig.ctx, 'triangle', hz, t, end, -detuneCents);
  const b = osc(rig.ctx, 'sawtooth', hz, t, end, detuneCents);
  const bGain = rig.ctx.createGain();
  bGain.gain.value = v.sawMix;
  a.connect(lp);
  b.connect(bGain).connect(lp);
  const lfo = osc(rig.ctx, 'sine', v.vibratoHz, t, end);
  const lfoGain = rig.ctx.createGain();
  lfoGain.gain.value = v.vibratoCents;
  lfo.connect(lfoGain);
  lfoGain.connect(a.detune);
  lfoGain.connect(b.detune);
  lp.connect(node).connect(dest);
}

/** 오르골 벨: 사인 한 쌍(미세 디튠) + 짧게 사라지는 비정수배 배음 */
export function bell(rig: Rig, dest: AudioNode, t: number, midi: number, vel: number): void {
  const v = VOICES.bell;
  const hz = midiToHz(midi);
  const main = envelope(rig.ctx, t, { attack: v.attack, gate: 0, release: v.release, peak: v.gain * vel, sustain: 1 });
  osc(rig.ctx, 'sine', hz, t, main.end, -v.detuneCents).connect(main.node);
  osc(rig.ctx, 'sine', hz, t, main.end, v.detuneCents).connect(main.node);
  main.node.connect(dest);
  const top = envelope(rig.ctx, t, { attack: v.attack, gate: 0, release: v.partialRelease, peak: v.gain * v.partialGain * vel, sustain: 1 });
  osc(rig.ctx, 'sine', hz * v.partialRatio, t, top.end).connect(top.node).connect(dest);
}

/** 패드: 느리게 열리는 디튠 톱니 화음 */
export function pad(rig: Rig, dest: AudioNode, t: number, midis: readonly number[], gateSec: number): void {
  const v = VOICES.pad;
  const { node, end } = envelope(rig.ctx, t, { attack: v.attack, gate: gateSec, release: v.release, peak: v.gain, sustain: v.sustain });
  const lp = filter(rig.ctx, 'lowpass', v.lp, v.q);
  for (const midi of midis) {
    const hz = midiToHz(midi);
    osc(rig.ctx, 'sawtooth', hz, t, end, -v.detune).connect(lp);
    osc(rig.ctx, 'sawtooth', hz, t, end, v.detune).connect(lp);
  }
  lp.connect(node).connect(dest);
}

/** 퍼레이드 브라스: 디튠 톱니 2개 + 필터가 열리는 스웰 */
export function brass(rig: Rig, dest: AudioNode, t: number, midi: number, gateSec: number, vel: number): void {
  const v = VOICES.brass;
  const hz = midiToHz(midi);
  const { node, end } = envelope(rig.ctx, t, { attack: v.attack, gate: gateSec, release: v.release, peak: v.gain * vel, sustain: v.sustain });
  const lp = filter(rig.ctx, 'lowpass', v.lpStart, v.q);
  lp.frequency.setValueAtTime(v.lpStart, t);
  lp.frequency.exponentialRampToValueAtTime(v.lpEnd, t + v.lpSec);
  osc(rig.ctx, 'sawtooth', hz, t, end, -v.detune).connect(lp);
  osc(rig.ctx, 'sawtooth', hz, t, end, v.detune).connect(lp);
  lp.connect(node).connect(dest);
}

// ── 효과음 ───────────────────────────────────────────
/** pitch: 전체 배율(±5% 랜덤), vol: 효과음 개별 배율 */
export function sfxLayer(rig: Rig, dest: AudioNode, layer: SfxLayer, t0: number, pitch: number, wetDest?: AudioNode): void {
  const start = t0 + layer.at;
  const { node, end } = envelope(rig.ctx, start, { attack: layer.attack, gate: 0, release: layer.dur, peak: layer.gain, sustain: 1 });
  if (layer.wave === 'noise') {
    const src = noiseSource(rig, start, end, true);
    if (layer.filter) {
      const f = filter(rig.ctx, layer.filter.type, layer.f0 * pitch, layer.filter.q);
      f.frequency.setValueAtTime(layer.f0 * pitch, start);
      f.frequency.exponentialRampToValueAtTime(layer.f1 * pitch, end);
      src.connect(f).connect(node);
    } else {
      src.connect(node);
    }
  } else {
    const o = osc(rig.ctx, layer.wave, layer.f0 * pitch, start, end);
    o.frequency.exponentialRampToValueAtTime(layer.f1 * pitch, end);
    if (layer.filter?.cutoff !== undefined) o.connect(filter(rig.ctx, layer.filter.type, layer.filter.cutoff, layer.filter.q)).connect(node);
    else o.connect(node);
  }
  node.connect(dest);
  if (layer.wet !== undefined && wetDest) {
    const send = rig.ctx.createGain();
    send.gain.value = layer.wet;
    node.connect(send).connect(wetDest);
  }
}
