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
] as const;
export type SfxKey = (typeof SFX_KEYS)[number];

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
  readonly filter?: { readonly type: BiquadFilterType; readonly q: number };
}
const tone = (wave: OscillatorType, f0: number, f1: number, at: number, dur: number, gain = 0.5): SfxLayer => ({
  wave,
  f0,
  f1,
  at,
  dur,
  gain,
  attack: 0.005,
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
};
