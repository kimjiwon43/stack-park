// 오디오 수치·악보 단일 정보원 (G-06). 사운드 디자이너 소유. src/audio/** 가 읽는다.
// 곡은 전부 오리지널(original-work): 코드 진행·멜로디·리듬 모두 직접 작곡했고 기존 곡을 따라 하지 않았다.
// 키: E♭ 장조(keyRootMidi = E♭3). 코드 root 는 으뜸음 기준 반음 수.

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

  storage: { key: 'stack-park.audio', version: 1 },

  // 레이어별 리버브 센드 양
  send: { keys: 0.3, bass: 0, drums: 0.08, lead: 0.4, pad: 0.5, brass: 0.2 } as Readonly<Record<Layer, number>>,

  sfx: {
    pitchSpan: 0.1, // ±5%
    maxVoices: 3,
    minGapSec: 0.03, // 같은 키 연속 재생 최소 간격
    wetReturn: 0.7, // 효과음 리버브 리턴(레이어 wet 센드가 있는 소리만 울림)
    /** 키별 상한 덮어쓰기. 좀비 소리는 동시에 많이 나므로 더 낮고 넓게 */
    limits: { zombieGroan: { maxVoices: 2, minGapSec: 0.3 } } as Readonly<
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
};
