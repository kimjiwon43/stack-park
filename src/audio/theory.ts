// 음악 이론 순수 함수. 소리 없이 테스트할 수 있다.
import { AUDIO, QUALITY_TONES, type ChordSpec, type SfxKey } from '../config/audio';

export function midiToHz(midi: number): number {
  return AUDIO.a4Hz * Math.pow(AUDIO.octaveRatio, (midi - AUDIO.a4Midi) / AUDIO.semitonesPerOctave);
}

export function centsToRatio(cents: number): number {
  return Math.pow(AUDIO.octaveRatio, cents / AUDIO.centsPerOctave);
}

/** 효과음 키별 동시 재생 수·최소 간격(기본값 + 키별 덮어쓰기) */
export function sfxLimit(key: SfxKey): { readonly maxVoices: number; readonly minGapSec: number } {
  return AUDIO.sfx.limits[key] ?? { maxVoices: AUDIO.sfx.maxVoices, minGapSec: AUDIO.sfx.minGapSec };
}

/** 범위를 벗어난 접근은 조용히 넘기지 않고 바로 실패한다(악보 데이터 오류) */
export function pick<T>(items: readonly T[], index: number): T {
  const v = items[index];
  if (v === undefined) throw new Error(`audio: index ${index} out of range (len ${items.length})`);
  return v;
}

/** 코드의 근음 MIDI (E-flat 3 기준) */
export function chordBase(chord: ChordSpec): number {
  return AUDIO.keyRootMidi + chord.root;
}

/** 코드톤 인덱스(0 근음, 1 3도, 2 5도, 3 7도, 4 텐션, 5 옥타브) → MIDI */
export function chordTone(chord: ChordSpec, toneIndex: number): number {
  return chordBase(chord) + pick(QUALITY_TONES[chord.q], toneIndex);
}

export function voicing(chord: ChordSpec, toneIndices: readonly number[]): number[] {
  return toneIndices.map((i) => chordTone(chord, i));
}
