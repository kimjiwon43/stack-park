// 오디오 수치·악보 단일 정보원 (G-06). 사운드 디자이너 소유. src/audio/** 가 읽는다.
// 곡은 전부 오리지널(original-work): 코드 진행·멜로디·리듬 모두 직접 작곡했고 기존 곡을 따라 하지 않았다.
// 키: E♭ 장조(keyRootMidi = E♭3). 코드 root 는 으뜸음 기준 반음 수.
import type { RideKind } from './balance';

export const TIMES_OF_DAY = ['day', 'sunset', 'evening'] as const;
export type TimeOfDay = (typeof TIMES_OF_DAY)[number];

export const SFX_KEYS = [
  'step',
  'interact',
  'rideStart',
  'rideEnd',
  'balloon',
  'cottonCandy',
  'iceCream',
  'paradeStart',
  'timeChange',
  'cameraTurn',
  // 동작
  'jump',
  'land',
  'dash',
  'shoot',
  'pickup',
  'pickupHeal',
  'pickupSpeed',
  'uiTap',
  'rescue',
  'lampOn',
  // 저녁 좀비 모드(한밤의 소동)
  'zombieGroan',
  'zombieHit',
  'purify',
  'waveStart',
  'playerHurt',
  'faint',
  'powerUp',
  'bossRoar',
  'dawn',
  'stamp',
] as const;
export type SfxKey = (typeof SFX_KEYS)[number];

/** 위협 단계: 0=평화(시간대 편곡), 1=한밤의 소동, 2=보스 */
export type ThreatLevel = 0 | 1 | 2;
export type ThreatArrangement = 1 | 2;

export const LAYERS = ['keys', 'bass', 'drums', 'lead', 'pad', 'brass'] as const;
export type Layer = (typeof LAYERS)[number];

export type ChordQuality = 'maj7' | 'maj7s11' | 'min7' | 'min9' | 'dom9' | 'dom13';
export interface ChordSpec {
  readonly root: number;
  readonly q: ChordQuality;
}
/** [시작 스텝, 으뜸음(lead 기준음) 대비 반음, 길이(스텝)] */
export type NoteSpec = readonly [step: number, pitch: number, len: number];

export interface SectionSpec {
  readonly bpm: number;
  /** 8마디. 마디마다 코드 1개(온마디) 또는 2개(반마디씩) */
  readonly chords: readonly (readonly ChordSpec[])[];
  /** 16스텝 문자열. 드럼: x=세게 o=여리게 .=쉼 */
  readonly kick: string;
  readonly snare: string;
  readonly hat: string;
  readonly openHat: string;
  /** 베이스: 숫자는 BASS_TOKENS 의 코드톤(1=근음 3 5 7 9, 8=옥타브 위 근음) */
  readonly bass: string;
  readonly bassGateSteps: number;
  /** 일렉 피아노 컴핑: x=코드 한 번 */
  readonly keys: string;
  readonly keysGateSteps: number;
  readonly lead: readonly (readonly NoteSpec[])[];
  /** 리드 코러스 디튠(센트) */
  readonly chorusCents: number;
  /** 레이어 음량(0~1) + 리버브 리턴 */
  readonly mix: Readonly<Record<Layer, number>>;
  readonly reverb: number;
}

const q = (root: number, quality: ChordQuality): ChordSpec => ({ root, q: quality });

export const AUDIO = {
  stepsPerBar: 16,
  stepsPerBeat: 4,
  loopBars: 8,
  secondsPerMinute: 60,
  pairPeriod: 2, // 짝/홀 판별(스윙, 훅 A/B)
  swing: 0.08, // 홀수 16분음표를 스텝 길이의 이 비율만큼 늦춤
  ghostVel: 0.4,
  half: 0.5,
  floor: 0.0001, // 지수 램프 바닥
  hitAttack: 0.002,
  stopPad: 0.05, // 노드 stop 여유(초)

  keyRootMidi: 51,
  leadBaseMidi: 63,
  bassDrop: 12,
  a4Hz: 440,
  a4Midi: 69,
  octaveRatio: 2,
  semitonesPerOctave: 12,
  centsPerOctave: 1200,

  lookaheadSec: 0.3,
  startDelaySec: 0.08,

  volume: { master: 0.8, music: 0.3, sfx: 0.5, muteFadeSec: 0.05, crossfadeSec: 1.6, crossfadeTauDiv: 3 },
  limiter: { threshold: -10, knee: 0, ratio: 20, attack: 0.003, release: 0.15 },
  reverb: { seconds: 2.4, decay: 2.6 },
  noiseSec: 1,

  // 앰비언스 베드(곡과 별개로 깔리는 환경음)
  ambience: { volume: 0.4, fadeSec: 2.4, stopFadeMult: 1.6 },
  // 놀이기구 탑승 루프. fadeTau/duckTau/releaseTau 는 시정수(초). 음악·앰비언스를 잠깐 낮춘다
  ride: { volume: 0.55, fadeTau: 0.12, duckTau: 0.15, releaseTau: 0.5, stopPadSec: 1.2, maxLoopSec: 120, peakBudget: 1, stingBudget: 2 },
  // 히트 스케줄러: 이 시간(초)보다 늦으면 놓친 히트를 몰아 재생하지 않고 지금부터 다시 맞춘다
  hits: { staleSec: 0.5, minGapSec: 0.02 },

  storage: { key: 'stack-park.audio', version: 1 },

  // 레이어별 리버브 센드 양
  send: { keys: 0.3, bass: 0, drums: 0.08, lead: 0.4, pad: 0.5, brass: 0.2 } as Readonly<Record<Layer, number>>,

  sfx: {
    pitchSpan: 0.1, // ±5%
    maxVoices: 3,
    minGapSec: 0.03, // 같은 키 연속 재생 최소 간격
    wetReturn: 0.7, // 효과음 리버브 리턴(레이어 wet 센드가 있는 소리만 울림)
    /** 키별 상한 덮어쓰기. 좀비 소리는 동시에 많이 나므로 더 낮고 넓게 */
    limits: {
      zombieGroan: { maxVoices: 2, minGapSec: 0.3 },
      jump: { maxVoices: 2, minGapSec: 0.08 },
      land: { maxVoices: 2, minGapSec: 0.1 },
      dash: { maxVoices: 1, minGapSec: 0.15 },
      shoot: { maxVoices: 3, minGapSec: 0.06 },
      pickup: { maxVoices: 3, minGapSec: 0.05 },
      pickupHeal: { maxVoices: 2, minGapSec: 0.12 },
      pickupSpeed: { maxVoices: 2, minGapSec: 0.12 },
      uiTap: { maxVoices: 2, minGapSec: 0.05 },
      rescue: { maxVoices: 1, minGapSec: 0.3 },
      lampOn: { maxVoices: 2, minGapSec: 0.2 },
    } as Readonly<
      Partial<Record<(typeof SFX_KEYS)[number], { readonly maxVoices: number; readonly minGapSec: number }>>
    >,
  },
} as const;

/** 코드 톤(근음 대비 반음): [근음, 3도, 5도, 7도, 9/11/13 텐션, 옥타브] */
export const QUALITY_TONES: Readonly<Record<ChordQuality, readonly number[]>> = {
  maj7: [0, 4, 7, 11, 14, 12],
  maj7s11: [0, 4, 7, 11, 18, 12],
  min7: [0, 3, 7, 10, 17, 12],
  min9: [0, 3, 7, 10, 14, 12],
  dom9: [0, 4, 7, 10, 14, 12],
  dom13: [0, 4, 7, 10, 21, 12],
};
/** 일렉 피아노는 근음을 빼고 3·5·7·텐션만 쌓는다(루트리스 보이싱) */
export const KEYS_VOICING: readonly number[] = [1, 2, 3, 4];
export const PAD_VOICING: readonly number[] = [1, 3, 4];
export const BASS_TOKENS: Readonly<Record<string, number>> = { '1': 0, '3': 1, '5': 2, '7': 3, '9': 4, '8': 5 };

export const SECTIONS: Readonly<Record<TimeOfDay, SectionSpec>> = {
  // 낮: 밝고 가벼움. 하이햇 위주 + 피아노
  day: {
    bpm: 108,
    chords: [
      [q(0, 'maj7')],
      [q(5, 'maj7s11')],
      [q(4, 'min7')],
      [q(9, 'min9')],
      [q(2, 'min9')],
      [q(7, 'dom9')],
      [q(0, 'maj7'), q(9, 'min7')],
      [q(2, 'min7'), q(7, 'dom13')],
    ],
    kick: 'x.....x...x.....',
    snare: '....x..o....x..o',
    hat: 'xoxoxoxoxoxoxoxo',
    openHat: '..............x.',
    bass: '1..8.1..5.1.8.7.',
    bassGateSteps: 1,
    keys: 'x..x..x...x..x..',
    keysGateSteps: 2,
    lead: [
      [[0, 7, 3], [4, 11, 2], [6, 12, 2], [10, 11, 2], [12, 7, 4]],
      [[2, 9, 2], [4, 12, 3], [8, 16, 2], [10, 14, 2], [12, 12, 4]],
      [[0, 16, 3], [4, 14, 2], [6, 11, 2], [10, 14, 2], [12, 11, 4]],
      [[0, 12, 2], [3, 16, 3], [8, 19, 2], [10, 16, 2], [12, 14, 2], [14, 12, 2]],
      [[0, 14, 4], [6, 12, 2], [8, 9, 4], [14, 12, 2]],
      [[0, 11, 2], [2, 14, 2], [4, 17, 4], [10, 16, 2], [12, 14, 2], [14, 11, 2]],
      [[0, 19, 3], [4, 16, 2], [6, 12, 2], [8, 9, 3], [12, 12, 2], [14, 16, 2]],
      [[0, 14, 2], [2, 17, 2], [4, 21, 4], [8, 19, 2], [10, 16, 2], [12, 14, 2]],
    ],
    chorusCents: 4,
    mix: { keys: 1, bass: 0.8, drums: 0.9, lead: 0.4, pad: 0, brass: 0 },
    reverb: 0.25,
  },
  // 노을: 따뜻하고 느긋. 리드 멜로디 + 디튠 코러스
  sunset: {
    bpm: 100,
    chords: [
      [q(5, 'maj7s11')],
      [q(4, 'min7'), q(9, 'min7')],
      [q(9, 'min9')],
      [q(7, 'dom13')],
      [q(0, 'maj7')],
      [q(10, 'maj7')],
      [q(5, 'maj7'), q(2, 'min7')],
      [q(2, 'min9'), q(7, 'dom13')],
    ],
    kick: 'x.......x.x.....',
    snare: '....x.......x...',
    hat: 'x.o.x.o.x.o.x.o.',
    openHat: '................',
    bass: '1.....8.5...1...',
    bassGateSteps: 2,
    keys: 'x.....x.....x...',
    keysGateSteps: 4,
    lead: [
      [[0, 12, 6], [6, 16, 2], [10, 21, 6]],
      [[0, 19, 4], [4, 16, 4], [8, 12, 4], [12, 9, 4]],
      [[0, 16, 6], [8, 14, 2], [10, 12, 6]],
      [[0, 17, 4], [4, 16, 4], [10, 14, 2], [12, 11, 4]],
      [[0, 19, 8], [8, 16, 4], [12, 11, 4]],
      [[0, 17, 6], [8, 14, 4], [12, 9, 4]],
      [[0, 12, 4], [4, 16, 4], [8, 17, 4], [12, 14, 4]],
      [[0, 12, 4], [4, 9, 4], [8, 14, 4], [12, 11, 4]],
    ],
    chorusCents: 14,
    mix: { keys: 0.8, bass: 0.7, drums: 0.6, lead: 1, pad: 0.6, brass: 0 },
    reverb: 0.45,
  },
  // 저녁: 네온 무드. 베이스 강조, 리버브 깊게
  evening: {
    bpm: 104,
    chords: [
      [q(9, 'min9')],
      [q(2, 'min9')],
      [q(7, 'dom13')],
      [q(0, 'maj7')],
      [q(9, 'min9')],
      [q(5, 'maj7s11')],
      [q(4, 'min7'), q(9, 'min7')],
      [q(2, 'min9'), q(7, 'dom9')],
    ],
    kick: 'x..x....x..x..x.',
    snare: '....x.......x..x',
    hat: 'x.x.x.x.x.x.x.xo',
    openHat: '..x.......x.....',
    bass: '1.1.8.1.1.5.8.7.',
    bassGateSteps: 1,
    keys: 'x.......x.....x.',
    keysGateSteps: 3,
    lead: [
      [[0, 9, 2], [4, 7, 2], [8, 4, 4], [14, 0, 2]],
      [[0, 2, 2], [4, 5, 2], [8, 9, 4], [12, 7, 2]],
      [[0, 2, 2], [4, 4, 2], [8, 5, 4], [12, 2, 4]],
      [[0, 7, 4], [4, 4, 2], [6, 11, 2], [8, 12, 4]],
      [[0, 9, 2], [2, 12, 2], [4, 16, 4], [10, 12, 2], [12, 9, 4]],
      [[0, 12, 4], [4, 11, 2], [6, 9, 2], [8, 5, 4], [12, 4, 4]],
      [[0, 7, 2], [2, 4, 2], [4, 2, 4], [8, 0, 2], [10, 4, 2], [12, 9, 4]],
      [[0, 5, 4], [4, 9, 4], [8, 2, 2], [10, 4, 2], [12, 11, 4]],
    ],
    chorusCents: 8,
    mix: { keys: 0.7, bass: 1, drums: 0.7, lead: 0.7, pad: 1, brass: 0 },
    reverb: 1,
  },
};

/** 퍼레이드 오버레이: 같은 키·같은 코드 위에 브라스 훅 + 탬버린 + 4온더플로어 킥 */
export const PARADE = {
  kick: 'x...x...x...x...',
  hat: 'xxoxxxoxxxoxxxox',
  tambo: '..x...x...x...xx',
  /** 마지막 마디 끝 스네어 롤 */
  fill: '............xoxx',
  /** 브라스 훅: [스텝, 코드톤 인덱스, 길이]. 코드톤이라 어떤 진행 위에서도 어울린다 */
  hookA: [[0, 2, 2], [2, 3, 2], [4, 4, 4], [10, 3, 2], [12, 2, 4]] as readonly NoteSpec[],
  hookB: [[0, 4, 3], [3, 3, 1], [4, 2, 2], [8, 0, 2], [10, 2, 2], [12, 3, 4]] as readonly NoteSpec[],
  hookEnd: [[0, 3, 2], [2, 4, 2], [4, 5, 4], [10, 4, 2], [12, 5, 4]] as readonly NoteSpec[],
  brassLevel: 1,
  /** 퍼레이드 중 레이어 배율 */
  scale: { keys: 1, bass: 1, drums: 1.2, lead: 0.7, pad: 0.6, brass: 1 } as Readonly<Record<Layer, number>>,
} as const;

/**
 * 위협 편곡(한밤의 소동 / 보스). 같은 키 E♭ 의 마이너 변주(Ebm9 – Cbmaj7 – Abm7 – Bb13 …), 직접 작곡.
 * 으스스 귀엽게: 심장박동 킥(x 다음 o = 쿵-둥), 느린 비브라토의 디튠 리드, 오르골 같은 벨, 깊은 리버브, 낮은 패드.
 * 주의: lead·bell 의 NoteSpec 두 번째 값은 반음이 아니라 "그 시점 코드의 코드톤 인덱스"(0 근음 … 5 옥타브)다.
 * 그래서 코드가 바뀌어도 항상 코드톤 위에 있다. 악보에 올리는 음높이는 leadLift/bellLift(반음)만큼 위.
 */
export interface ThreatSpec extends SectionSpec {
  readonly bell: readonly (readonly NoteSpec[])[];
  /** 필 스네어 패턴과 그 필이 들어가는 마디 */
  readonly fill: string;
  readonly fillBars: readonly number[];
  readonly leadLift: number;
  readonly bellLift: number;
}

export const THREAT: Readonly<Record<ThreatArrangement, ThreatSpec>> = {
  // 1: 한밤의 소동. 느리게 두근두근, 소리는 작고 리버브는 깊다
  1: {
    bpm: 100,
    chords: [
      [q(0, 'min9')],
      [q(8, 'maj7')],
      [q(5, 'min7')],
      [q(7, 'dom13')],
      [q(0, 'min9')],
      [q(3, 'maj7')],
      [q(8, 'maj7'), q(7, 'dom9')],
      [q(5, 'min7'), q(7, 'dom13')],
    ],
    kick: 'xo..xo..xo..xo..',
    snare: '........x.......',
    hat: 'x.o.x.o.x.o.x.o.',
    openHat: '..............x.',
    bass: '1.....8.1...5...',
    bassGateSteps: 2,
    keys: 'x.....x.......x.',
    keysGateSteps: 3,
    lead: [
      [[0, 2, 6], [8, 3, 4], [12, 1, 4]],
      [[0, 3, 4], [6, 2, 2], [8, 1, 6]],
      [[2, 1, 4], [8, 3, 2], [10, 2, 6]],
      [[0, 3, 4], [6, 1, 4], [12, 2, 4]],
      [[0, 3, 6], [8, 2, 2], [10, 1, 6]],
      [[0, 2, 4], [6, 3, 4], [12, 1, 4]],
      [[0, 1, 4], [4, 2, 4], [8, 3, 4], [12, 2, 4]],
      [[0, 2, 4], [4, 1, 2], [8, 3, 6]],
    ],
    bell: [
      [[3, 2, 1], [11, 3, 1]],
      [[3, 1, 1], [7, 3, 1], [14, 2, 1]],
      [[3, 2, 1], [11, 1, 1]],
      [[5, 3, 1], [13, 2, 1]],
      [[3, 1, 1], [11, 2, 1]],
      [[3, 3, 1], [7, 2, 1], [14, 1, 1]],
      [[3, 2, 1], [7, 1, 1], [11, 3, 1], [15, 2, 1]],
      [[3, 1, 1], [10, 3, 1]],
    ],
    fill: '................',
    fillBars: [],
    chorusCents: 18,
    mix: { keys: 0.6, bass: 0.85, drums: 0.55, lead: 0.8, pad: 0.3, brass: 0 },
    reverb: 1.3,
    leadLift: 12,
    bellLift: 24,
  },
  // 2: 보스. 템포가 오르고 베이스·드럼이 앞으로, 필이 들어간다
  2: {
    bpm: 112,
    chords: [
      [q(0, 'min9')],
      [q(8, 'maj7')],
      [q(5, 'min7')],
      [q(7, 'dom13')],
      [q(0, 'min9')],
      [q(3, 'maj7'), q(10, 'dom9')],
      [q(8, 'maj7'), q(7, 'dom9')],
      [q(5, 'min7'), q(7, 'dom13')],
    ],
    kick: 'xo.oxo.oxo.oxo.x',
    snare: '....x.......x..x',
    hat: 'xoxoxoxoxoxoxoxo',
    openHat: '..x...x...x...x.',
    bass: '1.1.8.1.1.1.8.5.',
    bassGateSteps: 1,
    keys: 'x..x..x...x..x..',
    keysGateSteps: 2,
    lead: [
      [[0, 2, 3], [4, 3, 3], [8, 2, 2], [10, 1, 2], [12, 3, 4]],
      [[0, 3, 2], [2, 2, 2], [4, 1, 4], [10, 2, 2], [12, 3, 4]],
      [[0, 1, 3], [4, 2, 3], [8, 3, 2], [10, 2, 2], [12, 1, 4]],
      [[0, 3, 3], [4, 1, 3], [8, 2, 2], [10, 3, 2], [12, 2, 4]],
      [[0, 2, 3], [4, 3, 3], [8, 1, 2], [10, 2, 2], [12, 3, 4]],
      [[0, 3, 3], [4, 2, 3], [8, 3, 2], [10, 1, 2], [12, 2, 4]],
      [[0, 1, 3], [4, 3, 3], [8, 2, 2], [10, 1, 2], [12, 3, 4]],
      [[0, 2, 2], [2, 3, 2], [4, 1, 4], [8, 3, 2], [10, 2, 2], [12, 1, 4]],
    ],
    bell: [
      [[2, 2, 1], [6, 3, 1], [10, 1, 1], [14, 2, 1]],
      [[1, 3, 1], [5, 2, 1], [9, 3, 1], [13, 1, 1]],
      [[2, 2, 1], [6, 3, 1], [10, 1, 1], [14, 2, 1]],
      [[1, 3, 1], [5, 2, 1], [9, 3, 1], [13, 1, 1]],
      [[2, 2, 1], [6, 3, 1], [10, 1, 1], [14, 2, 1]],
      [[1, 3, 1], [5, 2, 1], [9, 3, 1], [13, 1, 1]],
      [[2, 2, 1], [6, 3, 1], [10, 1, 1], [14, 2, 1]],
      [[1, 3, 1], [5, 2, 1], [9, 3, 1], [13, 1, 1]],
    ],
    fill: '............xoxx',
    fillBars: [3, 7],
    chorusCents: 22,
    mix: { keys: 0.7, bass: 1.15, drums: 1, lead: 0.9, pad: 0.3, brass: 0 },
    reverb: 1.1,
    leadLift: 12,
    bellLift: 24,
  },
};

/** 악기 합성 파라미터 */
export const VOICES = {
  kick: { f0: 160, f1: 48, sweepSec: 0.09, sec: 0.28, gain: 0.9 },
  snare: { noiseHp: 1400, noiseSec: 0.16, noiseGain: 0.45, toneHz: 200, toneSec: 0.09, toneGain: 0.3 },
  hat: { hp: 7500, closedSec: 0.04, openSec: 0.2, gain: 0.22 },
  tambo: { hp: 5500, sec: 0.07, gain: 0.2 },
  bass: { gain: 0.55, subGain: 0.5, attack: 0.004, sustain: 0.6, release: 0.04, lpStart: 1800, lpEnd: 260, lpSec: 0.14, q: 4 },
  keys: {
    gain: 0.45,
    attack: 0.004,
    sustain: 0.25,
    release: 0.25,
    modRatio: 1,
    modDepth: 1.6, // × 기본 주파수
    modSec: 0.35,
    tineRatio: 4,
    tineGain: 0.05,
    tineSec: 0.08,
  },
  lead: { gain: 0.3, attack: 0.012, sustain: 0.8, release: 0.12, lp: 2600, q: 1, squareMix: 0.5, vibratoHz: 5.5, vibratoCents: 7 },
  pad: { gain: 0.16, attack: 0.35, sustain: 1, release: 0.5, lp: 1100, q: 0.7, detune: 9 },
  // 으스스 리드: 삼각+톱니 디튠, 느린 큰 비브라토, 느리게 열리는 어택
  eerieLead: { gain: 0.24, attack: 0.07, sustain: 0.75, release: 0.4, lp: 1700, q: 1.5, sawMix: 0.3, vibratoHz: 3.1, vibratoCents: 24 },
  // 오르골 벨: 사인 + 비정수배 배음(귀여운데 살짝 어긋남) + 디튠 짝
  bell: { gain: 0.2, attack: 0.002, release: 0.8, partialRatio: 2.76, partialGain: 0.3, partialRelease: 0.25, detuneCents: 9 },
  brass: { gain: 0.26, attack: 0.02, sustain: 0.8, release: 0.08, lpStart: 700, lpEnd: 3200, lpSec: 0.1, q: 1, detune: 7 },
} as const;

/** 효과음 한 겹. noise 면 f0→f1 은 필터 중심 주파수 스윕 */
export interface SfxLayer {
  readonly wave: OscillatorType | 'noise';
  readonly f0: number;
  readonly f1: number;
  readonly at: number;
  readonly dur: number;
  readonly gain: number;
  readonly attack: number;
  /** noise: f0→f1 이 필터 스윕. 오실레이터: cutoff 가 있으면 그 주파수에 고정된 필터를 건다 */
  readonly filter?: { readonly type: BiquadFilterType; readonly q: number; readonly cutoff?: number };
  /** 효과음 리버브 센드(0~1). 없으면 드라이 */
  readonly wet?: number;
}
const tone = (wave: OscillatorType, f0: number, f1: number, at: number, dur: number, gain = 0.5, wet?: number): SfxLayer => ({
  wave,
  f0,
  f1,
  at,
  dur,
  gain,
  attack: 0.005,
  ...(wet === undefined ? {} : { wet }),
});
/** 로우패스를 건 오실레이터(톱니파를 둥글게) */
const softTone = (wave: OscillatorType, f0: number, f1: number, at: number, dur: number, gain: number, cutoff: number, wet?: number): SfxLayer => ({
  ...tone(wave, f0, f1, at, dur, gain, wet),
  filter: { type: 'lowpass', q: 1, cutoff },
});
const noise = (type: BiquadFilterType, f0: number, f1: number, at: number, dur: number, gain = 0.4, q = 1): SfxLayer => ({
  wave: 'noise',
  f0,
  f1,
  at,
  dur,
  gain,
  attack: 0.004,
  filter: { type, q },
});

export const SFX: Readonly<Record<SfxKey, readonly SfxLayer[]>> = {
  // 발소리: 말랑한 톡
  step: [noise('lowpass', 900, 500, 0, 0.05, 0.3), tone('triangle', 230, 150, 0, 0.06, 0.25)],
  // 상호작용: 뿅
  interact: [tone('sine', 520, 880, 0, 0.12, 0.5), tone('triangle', 1040, 1760, 0.04, 0.1, 0.18)],
  // 탑승 시작: 위로 올라가는 반짝 아르페지오
  rideStart: [
    tone('triangle', 523, 523, 0, 0.14),
    tone('triangle', 659, 659, 0.08, 0.14),
    tone('triangle', 784, 784, 0.16, 0.14),
    tone('triangle', 1047, 1047, 0.24, 0.16, 0.45),
  ],
  // 탑승 끝: 내려오는 3음
  rideEnd: [tone('triangle', 784, 784, 0, 0.14), tone('triangle', 659, 659, 0.1, 0.14), tone('triangle', 523, 523, 0.2, 0.2, 0.45)],
  // 풍선: 뿌우웅 + 팝
  balloon: [tone('sine', 300, 900, 0, 0.2, 0.45), noise('highpass', 3500, 3500, 0.2, 0.06, 0.35)],
  // 솜사탕: 보송한 스와이프 + 반짝 3음
  cottonCandy: [
    noise('bandpass', 2500, 5000, 0, 0.16, 0.18, 0.8),
    tone('triangle', 1175, 1175, 0.06, 0.1, 0.3),
    tone('triangle', 1568, 1568, 0.12, 0.1, 0.3),
    tone('triangle', 1976, 1976, 0.18, 0.14, 0.3),
  ],
  // 아이스크림: 딩딩(벨 배음 포함)
  iceCream: [
    tone('sine', 1319, 1319, 0, 0.18, 0.4),
    tone('sine', 3640, 3640, 0, 0.08, 0.08),
    tone('sine', 1760, 1760, 0.12, 0.24, 0.4),
    tone('sine', 4850, 4850, 0.12, 0.1, 0.08),
  ],
  // 퍼레이드 시작: 짧은 팡파르(가장 화려)
  paradeStart: [
    tone('sawtooth', 523, 523, 0, 0.1, 0.22),
    tone('sawtooth', 523, 523, 0.1, 0.08, 0.22),
    tone('sawtooth', 659, 659, 0.18, 0.08, 0.22),
    tone('sawtooth', 784, 784, 0.26, 0.14, 0.3),
    tone('square', 1047, 1047, 0.26, 0.14, 0.1),
  ],
  // 시간대 전환: 부드러운 차임
  timeChange: [
    tone('sine', 784, 784, 0, 0.3, 0.35),
    tone('sine', 1175, 1175, 0, 0.3, 0.15),
    tone('sine', 988, 988, 0.12, 0.28, 0.35),
    tone('sine', 1480, 1480, 0.12, 0.28, 0.15),
  ],
  // 카메라 회전: 샥
  cameraTurn: [noise('bandpass', 600, 1800, 0, 0.12, 0.3, 1.2), tone('sine', 180, 120, 0, 0.05, 0.15)],

  // ── 동작 ──
  // 점프: 말랑하게 솟는 뿅
  jump: [tone('sine', 330, 700, 0, 0.12, 0.35), tone('triangle', 660, 1050, 0.02, 0.1, 0.1)],
  // 착지: 톡 + 낮은 쿵
  land: [noise('lowpass', 700, 300, 0, 0.08, 0.28), tone('sine', 150, 80, 0, 0.1, 0.35)],
  // 대시: 휙 스치는 바람
  dash: [noise('bandpass', 500, 3200, 0, 0.18, 0.32, 1.2), softTone('sawtooth', 200, 420, 0, 0.12, 0.1, 900)],
  // 별사탕 발사: 퐁 + 반짝 꼬리
  shoot: [tone('triangle', 1200, 2000, 0, 0.07, 0.25), tone('sine', 2400, 1600, 0.02, 0.08, 0.12), noise('highpass', 6000, 6000, 0, 0.04, 0.1)],
  // 아이템 줍기(일반): 짧은 딩딩
  pickup: [tone('sine', 988, 988, 0, 0.09, 0.3), tone('sine', 1319, 1319, 0.07, 0.15, 0.3)],
  // 회복 줍기: 포근한 3음 상승 + 울림
  pickupHeal: [tone('sine', 523, 523, 0, 0.12, 0.28, 0.3), tone('sine', 659, 659, 0.07, 0.12, 0.28, 0.3), tone('sine', 784, 784, 0.14, 0.2, 0.3, 0.3)],
  // 속도 줍기: 슝 올라가는 스윕 + 틱
  pickupSpeed: [softTone('sawtooth', 400, 1600, 0, 0.14, 0.14, 1800), tone('triangle', 1760, 1760, 0.12, 0.1, 0.22)],
  // UI 탭: 작고 깔끔한 톡
  uiTap: [tone('sine', 700, 500, 0, 0.05, 0.3), tone('triangle', 1400, 1000, 0, 0.04, 0.1)],
  // 방문객 구출: 신나는 4음 + 울림
  rescue: [
    tone('triangle', 659, 659, 0, 0.1, 0.3, 0.25),
    tone('triangle', 784, 784, 0.07, 0.1, 0.3, 0.25),
    tone('triangle', 1047, 1047, 0.14, 0.1, 0.3, 0.25),
    tone('triangle', 1319, 1319, 0.21, 0.16, 0.34, 0.3),
  ],
  // 가로등 켜짐: 찰칵 + 지잉 올라가는 불빛 + 딩
  lampOn: [noise('bandpass', 3000, 3000, 0, 0.03, 0.25, 2), tone('sine', 440, 880, 0.05, 0.12, 0.18), tone('sine', 1568, 1568, 0.15, 0.2, 0.2, 0.3)],

  // ── 저녁 좀비 모드: 전부 배경으로 작게, 귀엽게 ──
  // 좀비 "으어~": 졸린 두 음 하강 글라이드(동시에 많이 나므로 게인 낮게 + 별도 상한)
  zombieGroan: [
    tone('triangle', 205, 168, 0, 0.18, 0.2),
    tone('sine', 410, 340, 0, 0.18, 0.05),
    tone('triangle', 185, 124, 0.17, 0.21, 0.2),
    tone('sine', 370, 250, 0.17, 0.21, 0.05),
  ],
  // 별사탕 명중: 톡 + 퐁
  zombieHit: [tone('triangle', 880, 420, 0, 0.07, 0.3), tone('sine', 1760, 1320, 0.02, 0.1, 0.14), tone('sine', 520, 300, 0.05, 0.08, 0.2)],
  // 정화: 반짝 상승 차임 4음(E♭ 장조 분산화음) + 하트 팝. 가장 예쁘게
  purify: [
    tone('sine', 622, 622, 0, 0.13, 0.28),
    tone('sine', 1245, 1245, 0, 0.1, 0.07),
    tone('sine', 784, 784, 0.06, 0.13, 0.28),
    tone('sine', 1568, 1568, 0.06, 0.1, 0.07),
    tone('sine', 932, 932, 0.12, 0.13, 0.28),
    tone('sine', 1865, 1865, 0.12, 0.1, 0.07),
    tone('sine', 1245, 1245, 0.18, 0.2, 0.3, 0.3),
    tone('sine', 2489, 2489, 0.18, 0.12, 0.08),
    tone('sine', 600, 1300, 0.25, 0.1, 0.22),
  ],
  // 파도 시작 경고: 낮은 E♭ 에서 반음 위 E 로 부딪히는 긴장
  waveStart: [
    tone('triangle', 156, 156, 0, 0.2, 0.34, 0.2),
    tone('sine', 311, 311, 0, 0.2, 0.1),
    tone('triangle', 165, 165, 0.16, 0.22, 0.34, 0.2),
    tone('sine', 330, 330, 0.16, 0.22, 0.1),
  ],
  // 플레이어 아야: 짧은 하강 삑삑
  playerHurt: [tone('triangle', 720, 460, 0, 0.09, 0.28), tone('triangle', 540, 270, 0.09, 0.13, 0.28), tone('square', 360, 200, 0.09, 0.1, 0.06)],
  // 기절: 빙글빙글 하강 글리산도 + 작은 벨
  faint: [
    tone('triangle', 900, 200, 0, 0.3, 0.26),
    tone('sine', 1976, 1976, 0.2, 0.12, 0.14),
    tone('sine', 2637, 2637, 0.26, 0.12, 0.12),
  ],
  // 필살 탑승: 휘익 상승 스윕 + 반짝
  powerUp: [
    tone('triangle', 300, 1800, 0, 0.26, 0.26),
    tone('sine', 600, 3600, 0, 0.26, 0.08),
    tone('sine', 2093, 2093, 0.2, 0.1, 0.14),
    tone('sine', 2637, 2637, 0.25, 0.1, 0.14),
    tone('sine', 3136, 3136, 0.29, 0.09, 0.14),
  ],
  // 거대 곰 인형 으르렁: 낮고 두꺼운 톱니(둥글게 깎음) + 서브 + 울림
  bossRoar: [
    softTone('sawtooth', 92, 56, 0, 0.38, 0.3, 480, 0.55),
    softTone('sawtooth', 95, 58, 0, 0.38, 0.26, 480, 0.55),
    tone('sine', 62, 40, 0, 0.38, 0.4),
    noise('lowpass', 420, 140, 0, 0.3, 0.22, 1),
  ],
  // 새벽 팡파르: 퍼레이드보다 맑은 사인·삼각 상승 아르페지오 + 종소리
  dawn: [
    tone('triangle', 622, 622, 0, 0.14, 0.26),
    tone('triangle', 784, 784, 0.07, 0.14, 0.26),
    tone('triangle', 932, 932, 0.14, 0.14, 0.26),
    tone('sine', 1245, 1245, 0.2, 0.18, 0.32, 0.3),
    tone('sine', 3322, 3322, 0.2, 0.1, 0.06),
    tone('sine', 2489, 2489, 0.2, 0.18, 0.1),
  ],
  // 스탬프 도장: 쿵 + 딩동
  stamp: [noise('lowpass', 500, 200, 0, 0.07, 0.45), tone('sine', 180, 90, 0, 0.09, 0.45), tone('triangle', 988, 988, 0.08, 0.1, 0.3, 0.2), tone('triangle', 1481, 1481, 0.15, 0.18, 0.32, 0.3)],
};

// ══ 분위기(mood): 시간대 3종 + 위협 단계 ═══════════════════════════════
// 앰비언스·동작 효과음 음색은 mood 로 갈린다. day/sunset/evening 은 TimeOfDay, zombie=위협 1, boss=위협 2.
export const MOODS = ['day', 'sunset', 'evening', 'zombie', 'boss'] as const;
export type Mood = (typeof MOODS)[number];

/** 동작 효과음 피치 배율(mood 마다 다르게) */
export const MOOD_SFX_PITCH: Readonly<Record<Mood, number>> = { day: 1.08, sunset: 1, evening: 0.94, zombie: 0.82, boss: 0.7 };
/** MOOD_SFX_PITCH 를 적용하는 키 */
export const MOOD_PITCH_KEYS: readonly SfxKey[] = ['jump', 'land', 'pickup', 'pickupHeal', 'rescue', 'interact'];
/** mood 별로 레이어 자체가 다른 효과음(발소리·UI 탭). 없는 mood/키는 SFX 기본값 */
export const SFX_MOOD: Readonly<Partial<Record<SfxKey, Readonly<Record<Mood, readonly SfxLayer[]>>>>> = {
  step: {
    day: [noise('bandpass', 1800, 1000, 0, 0.04, 0.26, 1), tone('triangle', 320, 230, 0, 0.05, 0.2)],
    sunset: [noise('lowpass', 700, 400, 0, 0.06, 0.26), tone('triangle', 200, 140, 0, 0.07, 0.24)],
    evening: [noise('bandpass', 1200, 900, 0, 0.03, 0.3, 2), tone('sine', 170, 120, 0, 0.05, 0.22)],
    zombie: [noise('lowpass', 420, 180, 0, 0.1, 0.3, 2), tone('sine', 115, 70, 0, 0.1, 0.28)],
    boss: [tone('sine', 72, 44, 0, 0.14, 0.4), noise('lowpass', 260, 100, 0, 0.12, 0.3)],
  },
  uiTap: {
    day: [tone('sine', 880, 660, 0, 0.05, 0.3), tone('triangle', 1760, 1320, 0, 0.04, 0.1)],
    sunset: [tone('sine', 660, 520, 0, 0.07, 0.3, 0.2), tone('sine', 1320, 1040, 0, 0.05, 0.08)],
    evening: [tone('square', 1100, 900, 0, 0.04, 0.08), tone('sine', 550, 450, 0, 0.06, 0.28, 0.3)],
    zombie: [tone('triangle', 330, 250, 0, 0.07, 0.3, 0.3), tone('sine', 990, 740, 0.02, 0.06, 0.08)],
    boss: [tone('triangle', 220, 160, 0, 0.09, 0.32, 0.35), noise('lowpass', 500, 200, 0, 0.06, 0.15)],
  },
};

// ══ 반복 환경음 부품: 베드(끊김 없는 층) + 히트(가끔·주기적으로 울리는 한 방) ═══
/** 계속 도는 층. noise: hz 가 필터 중심(type/q). osc: hz 가 주파수, cutoff 가 있으면 로우패스 */
export interface BedLayer {
  readonly wave: 'noise' | OscillatorType;
  readonly hz: number;
  readonly type: BiquadFilterType;
  readonly q: number;
  readonly cutoff?: number;
  readonly gain: number;
  /** 음량 출렁임: depth 0~1(gain×(1±depth)) */
  readonly gainLfo?: { readonly hz: number; readonly depth: number };
  /** 주파수 출렁임(도플러·바람): depth 는 hz 의 비율, 1 미만 */
  readonly pitchLfo?: { readonly hz: number; readonly depth: number };
  /** 좌우 출렁임: depth 0~1 */
  readonly pan?: { readonly hz: number; readonly depth: number };
}

/** 한 방. variants 중 하나를 seq(차례로) 또는 random 으로 골라 SfxLayer 들을 울린다 */
export interface HitSpec {
  readonly variants: readonly (readonly SfxLayer[])[];
  readonly order: 'seq' | 'random';
  /** 다음 히트까지 간격(초) [최소,최대]. 같으면 정확한 주기 */
  readonly every: readonly [min: number, max: number];
  /** 시작 후 첫 히트까지(초) */
  readonly offset: number;
  /** 피치 흔들림 전체 폭(0.1 = ±5%) */
  readonly jitter: number;
  /** 시작부터 cycle 초 주기 중 [from,to) 구간에서만 울린다 */
  readonly window?: { readonly cycle: number; readonly from: number; readonly to: number };
}

export interface SoundScape {
  readonly beds: readonly BedLayer[];
  readonly hits: readonly HitSpec[];
}

const hit = (variants: readonly (readonly SfxLayer[])[], every: readonly [number, number], extra: Partial<HitSpec> = {}): HitSpec => ({
  variants,
  order: 'random',
  every,
  offset: 0,
  jitter: 0.1,
  ...extra,
});
/** 어택을 늘려 스웰(서서히 커졌다 사라짐)로 */
const atk = (l: SfxLayer, attack: number): SfxLayer => ({ ...l, attack });
const bed = (b: BedLayer): BedLayer => b;

// 소리 조각(전부 오리지널 합성)
const chirp = (hz: number, g: number): readonly SfxLayer[] => [
  tone('sine', hz, hz * 1.35, 0, 0.07, g),
  tone('sine', hz * 1.35, hz * 0.95, 0.08, 0.07, g),
  tone('sine', hz * 1.1, hz * 1.5, 0.17, 0.09, g * 0.8),
];
const cricket = (hz: number, g: number): readonly SfxLayer[] => [0, 0.06, 0.12, 0.18, 0.24].map((at) => tone('sine', hz, hz, at, 0.05, g));
const toll = (hz: number, g: number): readonly SfxLayer[] => [tone('sine', hz, hz, 0, 1.8, g, 0.6), tone('sine', hz * 2.76, hz * 2.76, 0, 0.6, g * 0.3, 0.6)];
const heartbeat = (g: number): readonly SfxLayer[] => [tone('sine', 62, 42, 0, 0.16, g), tone('sine', 54, 38, 0.22, 0.2, g * 0.75)];
const murmur = (lo: number, hi: number, g: number, sec: number): readonly SfxLayer[] => [
  atk(noise('bandpass', lo, hi, 0, sec, g, 1.5), sec / 2),
  atk(noise('bandpass', hi * 1.8, lo * 1.6, 0, sec, g * 0.5, 2), sec / 2),
];
const tick = (hz: number, g: number): readonly SfxLayer[] => [noise('bandpass', hz, hz, 0, 0.03, g, 3), tone('square', hz / 4, hz / 5, 0, 0.025, g * 0.3)];
const creak = (f0: number, f1: number, g: number, sec: number): readonly SfxLayer[] => [
  atk(softTone('sawtooth', f0, f1, 0, sec, g, 480), sec / 3),
  atk(noise('bandpass', f0 * 6, f1 * 6, 0, sec, g * 0.5, 6), sec / 3),
];
const thud = (hz: number, g: number): readonly SfxLayer[] => [tone('sine', hz, hz * 0.45, 0, 0.5, g), noise('lowpass', 420, 100, 0, 0.35, g * 0.7)];
const whoosh = (lo: number, hi: number, g: number, sec: number, rise: boolean): readonly SfxLayer[] => [
  atk(noise('bandpass', rise ? lo : hi, rise ? hi : lo, 0, sec, g, 1), sec / 2),
];
const bubble = (hz: number, g: number): readonly SfxLayer[] => [tone('sine', hz, hz * 2.2, 0, 0.07, g)];
const zap = (g: number): readonly SfxLayer[] => [noise('highpass', 3000, 8000, 0, 0.06, g), tone('square', 1800, 400, 0, 0.08, g * 0.4)];
const note = (hz: number, g: number): readonly SfxLayer[] => [softTone('square', hz, hz, 0, 0.24, g, 2200, 0.25), tone('sine', hz * 2, hz * 2, 0, 0.15, g * 0.35)];
const glock = (hz: number, g: number): readonly SfxLayer[] => [tone('sine', hz, hz, 0, 0.45, g, 0.35), tone('sine', hz * 2.76, hz * 2.76, 0, 0.12, g * 0.3)];
const chord = (hzs: readonly number[], g: number): readonly SfxLayer[] => hzs.map((hz) => softTone('triangle', hz, hz, 0, 0.18, g, 1800, 0.2));

// ══ 앰비언스 베드: mood 마다 서로 다른 환경음 ═══════════════════════════
export const AMBIENCE: Readonly<Record<Mood, SoundScape>> = {
  // 낮: 산들바람 + 새소리 + 멀리 웅성임
  day: {
    beds: [bed({ wave: 'noise', hz: 520, type: 'bandpass', q: 0.5, gain: 0.05, gainLfo: { hz: 0.12, depth: 0.6 } })],
    hits: [
      hit([chirp(2600, 0.05), chirp(3300, 0.05), chirp(4100, 0.045)], [1.2, 3.6], { offset: 0.6 }),
      hit([murmur(420, 700, 0.035, 2.2), murmur(380, 620, 0.03, 2.6)], [3, 6], { offset: 1.5 }),
    ],
  },
  // 노을: 따뜻한 종 + 낮게 부는 바람 + 한적한 웅성임
  sunset: {
    beds: [
      bed({ wave: 'noise', hz: 300, type: 'bandpass', q: 0.8, gain: 0.05, gainLfo: { hz: 0.08, depth: 0.7 } }),
      bed({ wave: 'sine', hz: 196, type: 'lowpass', q: 0.5, gain: 0.012, gainLfo: { hz: 0.1, depth: 0.5 } }),
    ],
    hits: [
      hit([toll(523, 0.05), toll(659, 0.045), toll(392, 0.05)], [6, 10], { offset: 1.2, jitter: 0 }),
      hit([murmur(300, 520, 0.025, 2.8)], [6, 10], { offset: 3 }),
    ],
  },
  // 저녁: 귀뚜라미 + 밤바람 + 먼 네온 윙
  evening: {
    beds: [
      bed({ wave: 'noise', hz: 350, type: 'lowpass', q: 0.7, gain: 0.04, gainLfo: { hz: 0.07, depth: 0.6 } }),
      bed({ wave: 'sawtooth', hz: 120, type: 'lowpass', q: 1, cutoff: 500, gain: 0.014, gainLfo: { hz: 0.5, depth: 0.4 } }),
      bed({ wave: 'sine', hz: 4800, type: 'lowpass', q: 0.5, gain: 0.004, gainLfo: { hz: 6, depth: 0.5 } }),
    ],
    hits: [hit([cricket(4200, 0.03), cricket(4500, 0.03), cricket(4800, 0.025)], [0.6, 1.6])],
  },
  // 좀비: 낮은 드론 + 심장박동 + 으스스한 바람
  zombie: {
    beds: [
      bed({ wave: 'sawtooth', hz: 55, type: 'lowpass', q: 1, cutoff: 160, gain: 0.06 }),
      bed({ wave: 'sawtooth', hz: 58, type: 'lowpass', q: 1, cutoff: 160, gain: 0.05 }),
      bed({ wave: 'noise', hz: 400, type: 'bandpass', q: 4, gain: 0.045, gainLfo: { hz: 0.2, depth: 0.8 }, pitchLfo: { hz: 0.17, depth: 0.3 } }),
    ],
    hits: [
      hit([heartbeat(0.14)], [1.2, 1.2], { jitter: 0 }),
      hit([creak(130, 210, 0.05, 1.2), creak(210, 120, 0.05, 1.4)], [5, 9], { offset: 2 }),
    ],
  },
  // 보스: 더 낮고 무거운 드론 + 빠르고 센 심장박동 + 땅울림
  boss: {
    beds: [
      bed({ wave: 'sawtooth', hz: 36, type: 'lowpass', q: 1, cutoff: 130, gain: 0.09 }),
      bed({ wave: 'sawtooth', hz: 38, type: 'lowpass', q: 1, cutoff: 130, gain: 0.08 }),
      bed({ wave: 'noise', hz: 220, type: 'bandpass', q: 3, gain: 0.06, gainLfo: { hz: 0.3, depth: 0.8 }, pitchLfo: { hz: 0.25, depth: 0.4 } }),
    ],
    hits: [
      hit([heartbeat(0.2)], [0.72, 0.72], { jitter: 0 }),
      hit([[atk(noise('lowpass', 160, 60, 0, 1.4, 0.18, 1), 0.5)]], [3, 6], { offset: 1 }),
    ],
  },
};

// ══ 놀이기구 탑승 사운드 ═══════════════════════════════════════════
export type RideFamily = 'calliope' | 'wheel' | 'coaster' | 'drop' | 'bumper' | 'train' | 'water' | 'spinner' | 'pendulum';

export interface RideSoundSpec {
  readonly family: RideFamily;
  /** 탑승 시작·종료 스팅 */
  readonly sting: readonly SfxLayer[];
  readonly end: readonly SfxLayer[];
  /** 탑승 중 계속 도는 소리 */
  readonly loop: SoundScape;
  /** 탑승 중 음악·앰비언스 배율(1 = 그대로) */
  readonly duck: { readonly music: number; readonly ambience: number };
}

const ticks = (n: number, gap: number, hz: number, g: number): readonly SfxLayer[] =>
  Array.from({ length: n }, (_, i) => noise('bandpass', hz, hz, i * gap, 0.03, g, 3));

// 캘리오프(오르골 오르간) 왈츠 멜로디: 12음. 한 음 0.28초 = 왈츠 4마디
const WALTZ = [523, 659, 784, 659, 523, 784, 880, 784, 659, 587, 659, 523] as const;
const BELL_TUNE = [784, 988, 1175, 988, 784, 1319, 1175, 988, 880, 988, 1175, 784] as const;
const BAR_SEC = 0.84;

export const RIDE_SOUND: Readonly<Record<RideKind, RideSoundSpec>> = {
  // 회전목마: 캘리오프 오르골 왈츠(오르간 음 + 움파 반주) + 증기 쉬익
  carousel: {
    family: 'calliope',
    sting: [...[523, 659, 784, 1047, 1319].map((hz, i) => tone('triangle', hz, hz, i * 0.06, 0.14, 0.3, 0.3)), noise('highpass', 5000, 5000, 0, 0.1, 0.1)],
    end: [tone('triangle', 784, 784, 0, 0.14, 0.28, 0.3), tone('triangle', 659, 659, 0.1, 0.14, 0.28, 0.3), softTone('sawtooth', 400, 180, 0.18, 0.3, 0.1, 900)],
    loop: {
      beds: [bed({ wave: 'noise', hz: 4200, type: 'highpass', q: 0.5, gain: 0.015, gainLfo: { hz: 0.6, depth: 0.5 } })],
      hits: [
        hit(WALTZ.map((hz) => note(hz, 0.13)), [0.28, 0.28], { order: 'seq', jitter: 0 }),
        hit([[tone('sine', 131, 131, 0, 0.2, 0.2)]], [BAR_SEC, BAR_SEC], { jitter: 0 }),
        hit([chord([330, 392, 523], 0.05)], [BAR_SEC, BAR_SEC], { offset: 0.28, jitter: 0 }),
        hit([chord([330, 392, 523], 0.05)], [BAR_SEC, BAR_SEC], { offset: 0.56, jitter: 0 }),
      ],
    },
    duck: { music: 0.4, ambience: 0.3 },
  },
  // 찻잔: 글로켄슈필 왈츠 + 빙글빙글 도는 바람(좌우 팬 + 도플러)
  teacups: {
    family: 'spinner',
    sting: [tone('sine', 880, 880, 0, 0.12, 0.3, 0.3), tone('sine', 1175, 1175, 0.07, 0.12, 0.3, 0.3), tone('sine', 1480, 1480, 0.14, 0.2, 0.3, 0.3), noise('bandpass', 800, 2400, 0, 0.3, 0.12, 1)],
    end: [tone('sine', 1480, 1480, 0, 0.12, 0.28, 0.3), tone('sine', 1175, 1175, 0.08, 0.12, 0.28, 0.3), tone('sine', 880, 880, 0.16, 0.2, 0.28, 0.3)],
    loop: {
      beds: [bed({ wave: 'noise', hz: 900, type: 'bandpass', q: 1.5, gain: 0.04, pitchLfo: { hz: 0.55, depth: 0.25 }, pan: { hz: 0.55, depth: 0.9 }, gainLfo: { hz: 0.55, depth: 0.3 } })],
      hits: [hit(BELL_TUNE.map((hz) => glock(hz, 0.1)), [0.3, 0.3], { order: 'seq', jitter: 0 })],
    },
    duck: { music: 0.45, ambience: 0.35 },
  },
  // 의자 그네: 바람 가르는 소리 + 체인 짤랑
  chairSwing: {
    family: 'spinner',
    sting: [tone('triangle', 3200, 2800, 0, 0.06, 0.15), tone('triangle', 4700, 4000, 0.03, 0.06, 0.12), noise('bandpass', 400, 1800, 0.05, 0.25, 0.3, 1)],
    end: [noise('bandpass', 1800, 400, 0, 0.3, 0.28, 1), tone('triangle', 3200, 2800, 0.25, 0.05, 0.12)],
    loop: {
      beds: [bed({ wave: 'noise', hz: 700, type: 'bandpass', q: 0.8, gain: 0.08, gainLfo: { hz: 0.45, depth: 0.8 }, pitchLfo: { hz: 0.45, depth: 0.5 }, pan: { hz: 0.45, depth: 0.7 } })],
      hits: [hit([[tone('sine', 3200, 2800, 0, 0.04, 0.05), tone('sine', 4700, 4300, 0.01, 0.04, 0.04)]], [0.15, 0.5], { jitter: 0.3 })],
    },
    duck: { music: 0.55, ambience: 0.45 },
  },
  // 스타 플라이어: 반짝이는 비브라토 화음 + 별가루 트윙클
  starFlyer: {
    family: 'spinner',
    sting: [tone('sine', 1047, 2093, 0, 0.25, 0.25, 0.4), tone('sine', 1568, 3136, 0.05, 0.25, 0.15, 0.4), tone('sine', 3136, 3136, 0.25, 0.14, 0.12)],
    end: [tone('sine', 2093, 1047, 0, 0.3, 0.25, 0.4), tone('sine', 1047, 1047, 0.25, 0.14, 0.2, 0.3)],
    loop: {
      beds: [
        bed({ wave: 'sine', hz: 880, type: 'lowpass', q: 0.5, gain: 0.02, pitchLfo: { hz: 3, depth: 0.03 }, pan: { hz: 0.35, depth: 0.8 } }),
        bed({ wave: 'sine', hz: 1320, type: 'lowpass', q: 0.5, gain: 0.014, pitchLfo: { hz: 3.4, depth: 0.03 }, pan: { hz: 0.35, depth: 0.8 } }),
      ],
      hits: [hit([[tone('sine', 2000, 2000, 0, 0.12, 0.05, 0.4)], [tone('sine', 3000, 3000, 0, 0.12, 0.05, 0.4)], [tone('sine', 4000, 4000, 0, 0.1, 0.04, 0.4)]], [0.1, 0.5])],
    },
    duck: { music: 0.5, ambience: 0.4 },
  },
  // 로켓: 엔진 우웅(도플러) + 화염 쉬이 + 레이더 삐
  rocketSpinner: {
    family: 'spinner',
    sting: [tone('square', 880, 880, 0, 0.07, 0.15), tone('square', 880, 880, 0.15, 0.07, 0.15), tone('square', 1320, 1320, 0.3, 0.12, 0.18), noise('lowpass', 300, 2500, 0.3, 0.3, 0.3, 1)],
    end: [softTone('sawtooth', 300, 60, 0, 0.35, 0.2, 700), noise('lowpass', 2000, 200, 0, 0.3, 0.2, 1)],
    loop: {
      beds: [
        bed({ wave: 'sawtooth', hz: 70, type: 'lowpass', q: 1, cutoff: 400, gain: 0.07, pitchLfo: { hz: 0.5, depth: 0.3 }, pan: { hz: 0.5, depth: 0.6 } }),
        bed({ wave: 'noise', hz: 500, type: 'lowpass', q: 0.7, gain: 0.05, gainLfo: { hz: 0.5, depth: 0.5 } }),
      ],
      hits: [hit([[tone('triangle', 1200, 1200, 0, 0.08, 0.06)]], [1.5, 1.5], { jitter: 0 })],
    },
    duck: { music: 0.5, ambience: 0.4 },
  },
  // 비행기: 프로펠러 부르르르(빠른 떨림) + 스쳐 지나가는 바람
  airplaneSpinner: {
    family: 'spinner',
    sting: [softTone('sawtooth', 90, 180, 0, 0.35, 0.2, 700), noise('bandpass', 300, 1500, 0, 0.35, 0.18, 1), tone('triangle', 880, 1320, 0.3, 0.1, 0.15)],
    end: [softTone('sawtooth', 180, 80, 0, 0.35, 0.18, 700), noise('bandpass', 1500, 300, 0, 0.3, 0.15, 1)],
    loop: {
      beds: [
        bed({ wave: 'sawtooth', hz: 110, type: 'lowpass', q: 1, cutoff: 700, gain: 0.05, gainLfo: { hz: 18, depth: 0.6 }, pitchLfo: { hz: 0.4, depth: 0.2 }, pan: { hz: 0.4, depth: 0.6 } }),
        bed({ wave: 'noise', hz: 1200, type: 'highpass', q: 0.5, gain: 0.02, gainLfo: { hz: 0.4, depth: 0.5 } }),
      ],
      hits: [hit([whoosh(500, 1400, 0.1, 1.2, true), whoosh(400, 1100, 0.1, 1.2, false)], [3, 5], { offset: 1 })],
    },
    duck: { music: 0.5, ambience: 0.4 },
  },
  // 관람차: 느린 삐걱 + 종소리 + 바람 + 모터 웅
  ferris: {
    family: 'wheel',
    sting: [tone('triangle', 784, 784, 0, 0.3, 0.28, 0.4), tone('triangle', 1047, 1047, 0.15, 0.3, 0.28, 0.4), ...thud(90, 0.25)],
    end: [...thud(90, 0.25), tone('triangle', 1047, 1047, 0.12, 0.28, 0.25, 0.4), tone('triangle', 784, 784, 0.25, 0.14, 0.25, 0.4)],
    loop: {
      beds: [
        bed({ wave: 'noise', hz: 300, type: 'lowpass', q: 0.7, gain: 0.05, gainLfo: { hz: 0.1, depth: 0.6 } }),
        bed({ wave: 'sine', hz: 55, type: 'lowpass', q: 0.5, gain: 0.025, pitchLfo: { hz: 0.15, depth: 0.04 } }),
      ],
      hits: [
        hit([creak(120, 180, 0.1, 1.4), creak(180, 110, 0.1, 1.6)], [3, 5], { offset: 0.5 }),
        hit([toll(880, 0.09), toll(660, 0.09)], [7, 7], { offset: 2, jitter: 0 }),
        hit([[tone('sine', 150, 90, 0, 0.12, 0.12)]], [4, 7], { offset: 3 }),
      ],
    },
    duck: { music: 0.45, ambience: 0.35 },
  },
  // 스윙쉽: 진자 한 번(2.27초)마다 삐걱 위·아래 + 바닥에서 쉬익 + 피벗 쿵
  swingShip: {
    family: 'pendulum',
    sting: [tone('sine', 523, 523, 0, 0.3, 0.28, 0.4), tone('sine', 392, 392, 0.2, 0.3, 0.28, 0.4), ...creak(110, 160, 0.14, 0.4)],
    end: [...creak(160, 100, 0.14, 0.4), tone('sine', 392, 392, 0.3, 0.2, 0.25, 0.4)],
    loop: {
      beds: [bed({ wave: 'noise', hz: 600, type: 'bandpass', q: 0.8, gain: 0.07, gainLfo: { hz: 0.22, depth: 0.9 }, pitchLfo: { hz: 0.22, depth: 0.6 }, pan: { hz: 0.22, depth: 0.5 } })],
      hits: [
        hit([creak(120, 200, 0.1, 1.2), creak(200, 120, 0.1, 1.2)], [2.27, 2.27], { order: 'seq', jitter: 0 }),
        hit([whoosh(400, 1800, 0.14, 0.8, true)], [2.27, 2.27], { offset: 1.1, jitter: 0 }),
        hit([[tone('sine', 60, 40, 0, 0.3, 0.2)]], [4.54, 4.54], { jitter: 0 }),
      ],
    },
    duck: { music: 0.5, ambience: 0.4 },
  },
  // 드롭타워: 철컥철컥 올라가는 긴장 + 정적 + 휘이이잉 낙하 + 쿵 + 반동 딩 (10초 주기)
  dropTower: {
    family: 'drop',
    sting: [...thud(80, 0.3), ...ticks(4, 0.06, 1500, 0.25), tone('sawtooth', 120, 320, 0.25, 0.14, 0.12)],
    end: [...whoosh(3000, 300, 0.3, 0.3, false), ...thud(70, 0.3)],
    loop: {
      beds: [
        bed({ wave: 'sine', hz: 60, type: 'lowpass', q: 0.5, gain: 0.03 }),
        bed({ wave: 'noise', hz: 2500, type: 'highpass', q: 0.5, gain: 0.015 }),
      ],
      hits: [
        hit([[atk(softTone('sawtooth', 70, 420, 0, 2, 0.16, 900), 1.8)]], [10, 10], { jitter: 0 }),
        hit([tick(1500, 0.2)], [0.5, 0.5], { jitter: 0, window: { cycle: 10, from: 0, to: 3.6 } }),
        hit([[tone('sine', 1900, 180, 0, 1.1, 0.14), atk(noise('bandpass', 3000, 400, 0, 1.2, 0.28, 1), 0.2)]], [10, 10], { offset: 4.6, jitter: 0 }),
        hit([thud(90, 0.5)], [10, 10], { offset: 5.9, jitter: 0 }),
        hit([[tone('sine', 220, 330, 0, 0.5, 0.1, 0.3)]], [10, 10], { offset: 7, jitter: 0 }),
      ],
    },
    duck: { music: 0.35, ambience: 0.2 },
  },
  // 롤러코스터: 체인 따닥따닥 올라감(12초 주기) → 꼭대기 휙 → 하강 쏴아 + 와아 → 레일 덜컹
  coaster: {
    family: 'coaster',
    sting: [...ticks(6, 0.05, 1600, 0.25), tone('sine', 500, 1500, 0.3, 0.3, 0.1)],
    end: [noise('highpass', 4000, 1500, 0, 0.3, 0.25, 1), ...thud(100, 0.3)],
    loop: {
      beds: [
        bed({ wave: 'noise', hz: 180, type: 'lowpass', q: 0.7, gain: 0.07 }),
        bed({ wave: 'noise', hz: 700, type: 'bandpass', q: 1, gain: 0.04, gainLfo: { hz: 0.9, depth: 0.5 } }),
      ],
      hits: [
        hit([tick(1800, 0.22)], [0.34, 0.34], { jitter: 0.06, window: { cycle: 12, from: 0, to: 5.5 } }),
        hit([whoosh(400, 2500, 0.3, 0.8, true)], [12, 12], { offset: 5.6, jitter: 0 }),
        hit([[atk(noise('bandpass', 2500, 300, 0, 2.2, 0.3, 1), 0.4), tone('sine', 700, 1500, 0.1, 1, 0.07)]], [12, 12], { offset: 6.4, jitter: 0 }),
        hit([tick(1000, 0.14)], [0.45, 0.45], { jitter: 0.1, window: { cycle: 12, from: 6.5, to: 12 } }),
      ],
    },
    duck: { music: 0.35, ambience: 0.25 },
  },
  // 키디 코스터: 작고 귀여운 딸깍 + 뿌우 기적 + 딩
  kiddieCoaster: {
    family: 'coaster',
    sting: [...ticks(3, 0.07, 2600, 0.2), tone('triangle', 784, 1047, 0.22, 0.15, 0.25), tone('triangle', 1047, 1319, 0.34, 0.1, 0.25)],
    end: [tone('triangle', 1319, 1047, 0, 0.12, 0.25), tone('triangle', 1047, 784, 0.1, 0.18, 0.25)],
    loop: {
      beds: [bed({ wave: 'noise', hz: 900, type: 'bandpass', q: 0.8, gain: 0.04, gainLfo: { hz: 1.3, depth: 0.5 } })],
      hits: [
        hit([tick(2600, 0.16)], [0.22, 0.22], { jitter: 0.06, window: { cycle: 8, from: 0, to: 3 } }),
        hit([[tone('triangle', 660, 880, 0, 0.18, 0.16), tone('triangle', 880, 1100, 0.2, 0.2, 0.16)]], [8, 8], { offset: 3.2, jitter: 0 }),
        hit([[tone('sine', 1568, 1568, 0, 0.2, 0.1, 0.3)]], [4, 8], { offset: 5 }),
      ],
    },
    duck: { music: 0.55, ambience: 0.4 },
  },
  // 꼬마기차: 칙칙폭폭(쉬 쉬 쿵 쿵) + 기적 뿌우웅 + 레일 웅
  parkTrain: {
    family: 'train',
    sting: [tone('sine', 740, 740, 0, 0.3, 0.2, 0.2), tone('sine', 880, 880, 0.18, 0.3, 0.2, 0.2), noise('lowpass', 900, 300, 0.45, 0.12, 0.2, 1)],
    end: [noise('bandpass', 3500, 1500, 0, 0.3, 0.2, 3), noise('lowpass', 900, 200, 0.3, 0.1, 0.2, 1)],
    loop: {
      beds: [bed({ wave: 'noise', hz: 250, type: 'lowpass', q: 0.7, gain: 0.05 })],
      hits: [
        hit(
          [
            [noise('bandpass', 3000, 2000, 0, 0.08, 0.2, 1)],
            [noise('bandpass', 3000, 2000, 0, 0.08, 0.2, 1)],
            [tone('sine', 100, 60, 0, 0.1, 0.25), noise('lowpass', 900, 300, 0, 0.1, 0.2, 1)],
            [tone('sine', 100, 60, 0, 0.1, 0.25), noise('lowpass', 900, 300, 0, 0.1, 0.2, 1)],
          ],
          [0.22, 0.22],
          { order: 'seq', jitter: 0 },
        ),
        hit([[atk(tone('sine', 740, 740, 0, 0.5, 0.14, 0.3), 0.05), atk(tone('sine', 880, 880, 0.3, 0.6, 0.14, 0.3), 0.05)]], [9, 9], { offset: 3, jitter: 0 }),
      ],
    },
    duck: { music: 0.5, ambience: 0.4 },
  },
  // 보트: 찰랑이는 물결 + 뽀글뽀글 + 노 첨벙 + 가끔 꽥
  boatRide: {
    family: 'water',
    sting: [tone('sine', 500, 1100, 0, 0.08, 0.25), noise('lowpass', 1200, 400, 0.06, 0.25, 0.2, 1), tone('triangle', 659, 784, 0.2, 0.12, 0.2, 0.3)],
    end: [noise('lowpass', 900, 300, 0, 0.3, 0.2, 1), tone('triangle', 784, 523, 0.15, 0.18, 0.2, 0.3)],
    loop: {
      beds: [
        bed({ wave: 'noise', hz: 600, type: 'lowpass', q: 0.7, gain: 0.08, gainLfo: { hz: 0.35, depth: 0.7 } }),
        bed({ wave: 'noise', hz: 1400, type: 'bandpass', q: 2, gain: 0.02, gainLfo: { hz: 0.6, depth: 0.8 } }),
      ],
      hits: [
        hit([bubble(400, 0.1), bubble(550, 0.1), bubble(700, 0.08)], [0.4, 1.4]),
        hit([[tone('sine', 250, 120, 0, 0.12, 0.2), noise('lowpass', 800, 300, 0, 0.15, 0.15, 1)]], [1.8, 3], { offset: 1 }),
        hit([[tone('triangle', 500, 350, 0, 0.15, 0.1)]], [8, 14], { offset: 5 }),
      ],
    },
    duck: { music: 0.5, ambience: 0.35 },
  },
  // 워터슬라이드: 빠른 물 쏴아 + 철썩 + 뽀글 + 와~
  waterSlide: {
    family: 'water',
    sting: [noise('bandpass', 600, 3000, 0, 0.3, 0.3, 1), tone('sine', 600, 1200, 0.1, 0.2, 0.1)],
    end: [noise('bandpass', 2000, 500, 0, 0.35, 0.35, 0.8), tone('sine', 300, 120, 0.05, 0.2, 0.3)],
    loop: {
      beds: [
        bed({ wave: 'noise', hz: 1800, type: 'bandpass', q: 0.8, gain: 0.11, gainLfo: { hz: 1.1, depth: 0.5 } }),
        bed({ wave: 'noise', hz: 4000, type: 'highpass', q: 0.5, gain: 0.03 }),
      ],
      hits: [
        hit([[noise('bandpass', 2000, 600, 0, 0.3, 0.3, 1)]], [2.5, 4], { offset: 1 }),
        hit([bubble(500, 0.08), bubble(800, 0.08)], [0.15, 0.6]),
        hit([[tone('sine', 800, 1400, 0, 0.5, 0.07)]], [5, 9], { offset: 2 }),
      ],
    },
    duck: { music: 0.45, ambience: 0.3 },
  },
  // 범퍼카: 지지직 전기 + 팍 스파크 + 쿵 부딪힘 + 빵
  bumperCars: {
    family: 'bumper',
    sting: [softTone('sawtooth', 60, 900, 0, 0.3, 0.2, 1500), ...zap(0.2), tone('triangle', 1319, 1760, 0.28, 0.1, 0.15)],
    end: [softTone('sawtooth', 600, 50, 0, 0.35, 0.2, 1200), ...zap(0.15)],
    loop: {
      beds: [
        bed({ wave: 'sawtooth', hz: 60, type: 'lowpass', q: 1, cutoff: 900, gain: 0.05, gainLfo: { hz: 8, depth: 0.5 } }),
        bed({ wave: 'noise', hz: 5000, type: 'highpass', q: 0.5, gain: 0.03, gainLfo: { hz: 12, depth: 1 } }),
      ],
      hits: [
        hit([zap(0.18), zap(0.14)], [0.5, 1.6]),
        hit([[tone('sine', 110, 60, 0, 0.15, 0.35), noise('lowpass', 600, 200, 0, 0.1, 0.25, 1), tone('triangle', 500, 250, 0.02, 0.12, 0.1)]], [1.2, 3], { offset: 1 }),
        hit([[softTone('sawtooth', 330, 300, 0, 0.3, 0.08, 800)]], [4, 8], { offset: 2.5 }),
      ],
    },
    duck: { music: 0.45, ambience: 0.3 },
  },
};
