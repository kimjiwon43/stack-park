// 악보 → 스텝별 이벤트. 순수 로직(시간·소리 없음): 어느 마디·스텝에 무엇이 울리는지만 정한다.
import {
  AUDIO,
  BASS_TOKENS,
  KEYS_VOICING,
  LAYERS,
  PAD_VOICING,
  PARADE,
  SECTIONS,
  THREAT,
  type ChordSpec,
  type Layer,
  type NoteSpec,
  type ThreatLevel,
  type TimeOfDay,
} from '../config/audio';
import { chordTone, pick, voicing } from './theory';

export type DrumPiece = 'kick' | 'snare' | 'hat' | 'openHat' | 'tambo';

export type MusicEvent =
  | { readonly kind: 'drum'; readonly piece: DrumPiece; readonly vel: number }
  | { readonly kind: 'bass'; readonly midi: number; readonly steps: number; readonly vel: number }
  | { readonly kind: 'keys'; readonly midis: readonly number[]; readonly steps: number; readonly vel: number }
  | { readonly kind: 'pad'; readonly midis: readonly number[]; readonly steps: number }
  | { readonly kind: 'lead'; readonly midi: number; readonly steps: number; readonly detune: number; readonly eerie?: boolean }
  | { readonly kind: 'brass'; readonly midi: number; readonly steps: number; readonly vel: number }
  | { readonly kind: 'bell'; readonly midi: number; readonly steps: number; readonly vel: number };

const chordIn = (chords: readonly (readonly ChordSpec[])[], bar: number, step: number): ChordSpec => {
  const inBar = pick(chords, bar % AUDIO.loopBars);
  return pick(inBar, Math.floor((step * inBar.length) / AUDIO.stepsPerBar));
};

/** 마디 안에서 스텝에 해당하는 코드(코드가 2개면 반마디씩) */
export function chordAt(section: TimeOfDay, bar: number, step: number): ChordSpec {
  return chordIn(SECTIONS[section].chords, bar, step);
}

/** 위협 편곡(1·2)의 코드 */
export function threatChordAt(level: 1 | 2, bar: number, step: number): ChordSpec {
  return chordIn(THREAT[level].chords, bar, step);
}

/** 지금 도는 편곡의 BPM. 위협이 있으면 위협 편곡이 시간대보다 우선한다 */
export function arrangementBpm(section: TimeOfDay, threat: ThreatLevel): number {
  return threat === 0 ? SECTIONS[section].bpm : THREAT[threat].bpm;
}

/** 같은 코드가 몇 스텝 동안 이어지는가 */
export function chordSpan(section: TimeOfDay, bar: number): number {
  return Math.floor(AUDIO.stepsPerBar / pick(SECTIONS[section].chords, bar % AUDIO.loopBars).length);
}

function drumVel(pattern: string, step: number): number {
  const c = pattern.charAt(step);
  if (c === 'x') return 1;
  if (c === 'o') return AUDIO.ghostVel;
  return 0;
}

/** 시간대·퍼레이드 여부에 따른 레이어 목표 음량 */
export function layerTargets(section: TimeOfDay, parade: boolean, threat: ThreatLevel = 0): Record<Layer, number> {
  const out = {} as Record<Layer, number>;
  if (threat !== 0) {
    // 위협 편곡이 우선: 퍼레이드 오버레이는 얹지 않는다
    for (const layer of LAYERS) out[layer] = THREAT[threat].mix[layer];
    return out;
  }
  const base = SECTIONS[section].mix;
  for (const layer of LAYERS) out[layer] = base[layer] * (parade ? PARADE.scale[layer] : 1);
  out.brass = parade ? PARADE.brassLevel : 0;
  return out;
}

function threatStepEvents(level: 1 | 2, bar: number, step: number): MusicEvent[] {
  const spec = THREAT[level];
  const b = bar % AUDIO.loopBars;
  const chord = chordIn(spec.chords, b, step);
  const out: MusicEvent[] = [];
  const drum = (piece: DrumPiece, vel: number) => {
    if (vel > 0) out.push({ kind: 'drum', piece, vel });
  };
  drum('kick', drumVel(spec.kick, step));
  drum('snare', drumVel(spec.snare, step));
  if (spec.fillBars.includes(b)) drum('snare', drumVel(spec.fill, step));
  drum('hat', drumVel(spec.hat, step));
  drum('openHat', drumVel(spec.openHat, step));

  const token = BASS_TOKENS[spec.bass.charAt(step)];
  if (token !== undefined) {
    out.push({ kind: 'bass', midi: chordTone(chord, token) - AUDIO.bassDrop, steps: spec.bassGateSteps, vel: 1 });
  }
  const keyVel = drumVel(spec.keys, step);
  if (keyVel > 0) {
    out.push({ kind: 'keys', midis: voicing(chord, KEYS_VOICING), steps: spec.keysGateSteps, vel: keyVel });
  }
  const span = Math.floor(AUDIO.stepsPerBar / pick(spec.chords, b).length);
  if (step % span === 0 && spec.mix.pad > 0) {
    out.push({ kind: 'pad', midis: voicing(chord, PAD_VOICING), steps: span });
  }
  for (const [start, toneIndex, len] of pick(spec.lead, b)) {
    if (start === step) {
      out.push({ kind: 'lead', midi: chordTone(chord, toneIndex) + spec.leadLift, steps: len, detune: spec.chorusCents, eerie: true });
    }
  }
  for (const [start, toneIndex, len] of pick(spec.bell, b)) {
    if (start === step) out.push({ kind: 'bell', midi: chordTone(chord, toneIndex) + spec.bellLift, steps: len, vel: 1 });
  }
  return out;
}

function brassHook(bar: number): readonly NoteSpec[] {
  const b = bar % AUDIO.loopBars;
  if (b === AUDIO.loopBars - 1) return PARADE.hookEnd;
  return b % AUDIO.pairPeriod === 0 ? PARADE.hookA : PARADE.hookB;
}

export function stepEvents(section: TimeOfDay, parade: boolean, bar: number, step: number, threat: ThreatLevel = 0): MusicEvent[] {
  if (threat !== 0) return threatStepEvents(threat, bar, step);
  const spec = SECTIONS[section];
  const b = bar % AUDIO.loopBars;
  const chord = chordAt(section, b, step);
  const out: MusicEvent[] = [];

  const drum = (piece: DrumPiece, vel: number) => {
    if (vel > 0) out.push({ kind: 'drum', piece, vel });
  };
  drum('kick', drumVel(parade ? PARADE.kick : spec.kick, step));
  drum('snare', drumVel(spec.snare, step));
  drum('hat', drumVel(parade ? PARADE.hat : spec.hat, step));
  drum('openHat', drumVel(spec.openHat, step));
  if (parade) {
    drum('tambo', drumVel(PARADE.tambo, step));
    if (b === AUDIO.loopBars - 1) drum('snare', drumVel(PARADE.fill, step));
  }

  const token = BASS_TOKENS[spec.bass.charAt(step)];
  if (token !== undefined) {
    out.push({ kind: 'bass', midi: chordTone(chord, token) - AUDIO.bassDrop, steps: spec.bassGateSteps, vel: 1 });
  }

  const keyVel = drumVel(spec.keys, step);
  if (keyVel > 0) {
    out.push({ kind: 'keys', midis: voicing(chord, KEYS_VOICING), steps: spec.keysGateSteps, vel: keyVel });
  }

  const span = chordSpan(section, b);
  if (step % span === 0 && spec.mix.pad > 0) {
    out.push({ kind: 'pad', midis: voicing(chord, PAD_VOICING), steps: span });
  }

  for (const [start, pitch, len] of pick(spec.lead, b)) {
    if (start === step) {
      out.push({ kind: 'lead', midi: AUDIO.leadBaseMidi + pitch, steps: len, detune: spec.chorusCents });
    }
  }

  if (parade) {
    for (const [start, toneIndex, len] of brassHook(b)) {
      if (start === step) out.push({ kind: 'brass', midi: chordTone(chord, toneIndex), steps: len, vel: 1 });
    }
  }
  return out;
}
