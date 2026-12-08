// 동작 효과음 · 시간대별 앰비언스 · 놀이기구별 탑승 사운드 (설정 검증 + 가짜 AudioContext 로 그래프 스모크)
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  AMBIENCE,
  AUDIO,
  MOODS,
  MOOD_SFX_PITCH,
  RIDE_SOUND,
  SFX,
  SFX_KEYS,
  SFX_MOOD,
  type BedLayer,
  type HitSpec,
  type Mood,
  type SfxKey,
  type SfxLayer,
  type SoundScape,
} from '../../src/config/audio';
import { RIDE_MOTION, type RideKind } from '../../src/config/balance';
import { createAudio } from '../../src/audio';
import { createHitScheduler } from '../../src/audio/hits';
import { moodOf } from '../../src/audio/mood';
import { sfxLayersFor, sfxLimit, sfxMoodPitch } from '../../src/audio/theory';

const RIDES = Object.keys(RIDE_MOTION) as RideKind[];
const ACTION_KEYS: readonly SfxKey[] = ['jump', 'land', 'dash', 'shoot', 'pickup', 'pickupHeal', 'pickupSpeed', 'uiTap', 'rescue', 'lampOn'];
const layerEnd = (layers: readonly SfxLayer[]) => Math.max(...layers.map((l) => l.at + l.dur));
const gainSum = (layers: readonly SfxLayer[]) => layers.reduce((a, l) => a + l.gain, 0);

/** 객체 안 모든 숫자가 유한한가 */
function allFinite(v: unknown): boolean {
  if (typeof v === 'number') return Number.isFinite(v);
  if (Array.isArray(v)) return v.every(allFinite);
  if (typeof v === 'object' && v !== null) return Object.values(v).every(allFinite);
  return true;
}

function checkLayer(l: SfxLayer): void {
  expect(l.f0).toBeGreaterThan(0);
  expect(l.f1).toBeGreaterThan(0);
  expect(l.at).toBeGreaterThanOrEqual(0);
  expect(l.dur).toBeGreaterThan(0);
  expect(l.attack).toBeGreaterThan(0);
  expect(l.gain).toBeGreaterThan(0);
  expect(l.gain).toBeLessThanOrEqual(1);
  if (l.wet !== undefined) {
    expect(l.wet).toBeGreaterThanOrEqual(0);
    expect(l.wet).toBeLessThanOrEqual(1);
  }
  if (l.filter?.cutoff !== undefined) expect(l.filter.cutoff).toBeGreaterThan(0);
}

function checkBed(b: BedLayer): void {
  expect(b.hz).toBeGreaterThan(0);
  expect(b.q).toBeGreaterThan(0);
  expect(b.gain).toBeGreaterThan(0);
  expect(b.gain).toBeLessThanOrEqual(1);
  if (b.cutoff !== undefined) expect(b.cutoff).toBeGreaterThan(0);
  if (b.gainLfo) {
    expect(b.gainLfo.hz).toBeGreaterThan(0);
    expect(b.gainLfo.depth).toBeGreaterThanOrEqual(0);
    expect(b.gainLfo.depth).toBeLessThanOrEqual(1);
  }
  if (b.pitchLfo) {
    expect(b.pitchLfo.hz).toBeGreaterThan(0);
    expect(b.pitchLfo.depth).toBeGreaterThanOrEqual(0);
    expect(b.pitchLfo.depth).toBeLessThan(1); // 1 이상이면 주파수가 0 이하로 간다
  }
  if (b.pan) {
    expect(b.pan.hz).toBeGreaterThan(0);
    expect(b.pan.depth).toBeLessThanOrEqual(1);
  }
}

function checkHit(h: HitSpec): void {
  expect(h.variants.length).toBeGreaterThan(0);
  expect(h.every[0]).toBeGreaterThan(0);
  expect(h.every[1]).toBeGreaterThanOrEqual(h.every[0]);
  expect(h.offset).toBeGreaterThanOrEqual(0);
  expect(h.jitter).toBeGreaterThanOrEqual(0);
  expect(h.jitter).toBeLessThan(1);
  if (h.window) {
    expect(h.window.from).toBeGreaterThanOrEqual(0);
    expect(h.window.to).toBeGreaterThan(h.window.from);
    expect(h.window.to).toBeLessThanOrEqual(h.window.cycle);
  }
  for (const v of h.variants) {
    expect(v.length).toBeGreaterThan(0);
    v.forEach(checkLayer);
  }
}

function checkScape(s: SoundScape): void {
  expect(s.beds.length + s.hits.length).toBeGreaterThan(0);
  s.beds.forEach(checkBed);
  s.hits.forEach(checkHit);
}

/** 최악(모든 층이 동시에 정점)의 합: 베드(LFO 최대) + 가장 큰 히트 한 방 */
function scapePeak(s: SoundScape): number {
  const beds = s.beds.reduce((a, b) => a + b.gain * (1 + (b.gainLfo?.depth ?? 0)), 0);
  const hit = Math.max(0, ...s.hits.map((h) => Math.max(...h.variants.map(gainSum))));
  return beds + hit;
}

describe('동작 효과음', () => {
  it('새 키가 모두 SfxKey·SFX 에 있고 길이 0.05~0.4초, 기존 키도 SFX 에 전부 있다', () => {
    for (const k of ACTION_KEYS) expect(SFX_KEYS).toContain(k);
    for (const k of SFX_KEYS) {
      expect(SFX[k]).toBeDefined();
      expect(layerEnd(SFX[k])).toBeGreaterThanOrEqual(0.05);
      expect(layerEnd(SFX[k])).toBeLessThanOrEqual(0.4);
      SFX[k].forEach(checkLayer);
    }
  });

  it('동작 효과음은 서로 다른 소리다(점프·착지·대시·발사·줍기 종류·UI 탭·구출·가로등)', () => {
    const sigs = ACTION_KEYS.map((k) => JSON.stringify(SFX[k]));
    expect(new Set(sigs).size).toBe(ACTION_KEYS.length);
  });

  it('연타 제한: 새 키는 모두 동시 3개 이하·간격 30ms 이상, 대시·구출은 더 엄격하다', () => {
    for (const k of ACTION_KEYS) {
      expect(sfxLimit(k).maxVoices).toBeLessThanOrEqual(AUDIO.sfx.maxVoices);
      expect(sfxLimit(k).minGapSec).toBeGreaterThanOrEqual(AUDIO.sfx.minGapSec);
    }
    expect(sfxLimit('dash').maxVoices).toBe(1);
    expect(sfxLimit('rescue').minGapSec).toBeGreaterThanOrEqual(0.3);
  });
});

describe('분위기별 소리(day / sunset / evening / zombie / boss)', () => {
  it('moodOf: 위협 0 은 시간대, 1 은 zombie, 2 는 boss', () => {
    expect(moodOf('day', 0)).toBe('day');
    expect(moodOf('sunset', 0)).toBe('sunset');
    expect(moodOf('evening', 0)).toBe('evening');
    expect(moodOf('day', 1)).toBe('zombie');
    expect(moodOf('evening', 2)).toBe('boss');
  });

  it('분위기마다 앰비언스 설정이 서로 다르다', () => {
    for (const a of MOODS) for (const b of MOODS) if (a < b) expect(JSON.stringify(AMBIENCE[a])).not.toBe(JSON.stringify(AMBIENCE[b]));
    for (const m of MOODS) checkScape(AMBIENCE[m]);
  });

  it('성격: 낮=새소리(고음 상승 스윕), 노을=종(긴 사인), 저녁=귀뚜라미(고음 펄스), 좀비·보스=심장박동(저음 사인) + 낮은 드론', () => {
    const hits = (m: Mood) => AMBIENCE[m].hits.flatMap((h) => h.variants.flat());
    expect(hits('day').some((l) => l.wave === 'sine' && l.f0 >= 2000 && l.f1 > l.f0)).toBe(true);
    expect(hits('sunset').some((l) => l.wave === 'sine' && l.dur >= 1.5 && l.f0 < 1000)).toBe(true);
    expect(hits('evening').filter((l) => l.f0 >= 4000).length).toBeGreaterThanOrEqual(5);
    for (const m of ['zombie', 'boss'] as const) {
      expect(hits(m).some((l) => l.wave === 'sine' && l.f0 < 80)).toBe(true);
      expect(AMBIENCE[m].beds.some((b) => b.wave === 'sawtooth' && b.hz < 80)).toBe(true);
    }
    // 보스는 더 낮고 더 빠르고 더 세다
    const lowest = (m: 'zombie' | 'boss') => Math.min(...AMBIENCE[m].beds.filter((b) => b.wave !== 'noise').map((b) => b.hz));
    expect(lowest('boss')).toBeLessThan(lowest('zombie'));
    const beat = (m: 'zombie' | 'boss') => AMBIENCE[m].hits.find((h) => h.variants[0]?.[0]?.f0 === 62);
    expect(beat('boss')?.every[0]).toBeLessThan(beat('zombie')?.every[0] ?? 0);
    expect(beat('boss')?.variants[0]?.[0]?.gain).toBeGreaterThan(beat('zombie')?.variants[0]?.[0]?.gain ?? 0);
  });

  it('앰비언스는 버스 음량까지 곱하면 음악 버스 이하로 깔린다(최악 합 기준)', () => {
    for (const m of MOODS) expect(scapePeak(AMBIENCE[m]) * AUDIO.ambience.volume).toBeLessThanOrEqual(AUDIO.volume.music);
  });

  it('발소리·UI 탭 음색이 분위기마다 다르고, 피치 배율은 낮→보스로 내려간다', () => {
    for (const k of ['step', 'uiTap'] as const) {
      const sigs = MOODS.map((m) => JSON.stringify(sfxLayersFor(k, m)));
      expect(new Set(sigs).size).toBe(MOODS.length);
      for (const m of MOODS) {
        const layers = SFX_MOOD[k]?.[m] ?? [];
        expect(layers.length).toBeGreaterThan(0);
        expect(layerEnd(layers)).toBeLessThanOrEqual(0.4);
        layers.forEach(checkLayer);
      }
    }
    const pitches = MOODS.map((m) => MOOD_SFX_PITCH[m]);
    expect(new Set(pitches).size).toBe(MOODS.length);
    expect(MOOD_SFX_PITCH.boss).toBeLessThan(MOOD_SFX_PITCH.zombie);
    expect(MOOD_SFX_PITCH.zombie).toBeLessThan(MOOD_SFX_PITCH.evening);
    expect(sfxMoodPitch('jump', 'boss')).toBe(MOOD_SFX_PITCH.boss);
    expect(sfxMoodPitch('step', 'boss')).toBe(1);
    expect(sfxLayersFor('jump', 'boss')).toBe(SFX.jump);
  });
});

describe('놀이기구 탑승 사운드', () => {
  it('RIDE_SOUND 는 RideKind 전부를 덮는다(타입 + 키 일치)', () => {
    expect(Object.keys(RIDE_SOUND).sort()).toEqual([...RIDES].sort());
    expect(RIDES.length).toBe(15);
  });

  it('기구마다 시작·종료 스팅과 루프가 있고 파라미터가 유효하다(NaN·무한대·음수 주파수 없음)', () => {
    for (const kind of RIDES) {
      const r = RIDE_SOUND[kind];
      expect(allFinite(r)).toBe(true);
      expect(layerEnd(r.sting)).toBeLessThanOrEqual(1);
      expect(layerEnd(r.end)).toBeLessThanOrEqual(1);
      r.sting.forEach(checkLayer);
      r.end.forEach(checkLayer);
      checkScape(r.loop);
      expect(r.loop.beds.length).toBeGreaterThan(0);
      expect(r.loop.hits.length).toBeGreaterThan(0);
      expect(r.duck.music).toBeGreaterThan(0);
      expect(r.duck.music).toBeLessThan(1);
      expect(r.duck.ambience).toBeGreaterThan(0);
      expect(r.duck.ambience).toBeLessThan(1);
    }
    expect(allFinite(AMBIENCE)).toBe(true);
    expect(allFinite(SFX)).toBe(true);
    expect(allFinite(SFX_MOOD)).toBe(true);
    expect(allFinite(AUDIO)).toBe(true);
  });

  it('모든 기구의 스팅·종료·루프가 서로 다르다. 패밀리는 9가지', () => {
    for (const pick of [(k: RideKind) => RIDE_SOUND[k].sting, (k: RideKind) => RIDE_SOUND[k].end, (k: RideKind) => RIDE_SOUND[k].loop]) {
      expect(new Set(RIDES.map((k) => JSON.stringify(pick(k)))).size).toBe(RIDES.length);
    }
    expect(new Set(RIDES.map((k) => RIDE_SOUND[k].family)).size).toBe(9);
  });

  it('패밀리가 다르면 루프의 뼈대(베드 구성·히트 주기·가장 낮은/높은 음)가 다르다', () => {
    const sig = (k: RideKind) => {
      const s = RIDE_SOUND[k].loop;
      const hz = s.hits.flatMap((h) => h.variants.flat().map((l) => l.f0));
      return JSON.stringify({
        beds: s.beds.map((b) => [b.wave, b.type]),
        every: s.hits.map((h) => h.every[0]),
        lo: Math.min(...hz),
        hi: Math.max(...hz),
      });
    };
    for (const a of RIDES) {
      for (const b of RIDES) {
        if (a < b && RIDE_SOUND[a].family !== RIDE_SOUND[b].family) expect(sig(a)).not.toBe(sig(b));
      }
    }
  });

  it('합성 후 피크 상한: 루프(최악 합)는 예산 이하, 스팅은 스팅 예산 이하 → 마스터 리미터 앞에서도 1.0 미만', () => {
    for (const kind of RIDES) {
      const r = RIDE_SOUND[kind];
      expect(scapePeak(r.loop)).toBeLessThanOrEqual(AUDIO.ride.peakBudget);
      expect(gainSum(r.sting)).toBeLessThanOrEqual(AUDIO.ride.stingBudget);
      expect(gainSum(r.end)).toBeLessThanOrEqual(AUDIO.ride.stingBudget);
      // 루프는 무음이 아니다
      expect(scapePeak(r.loop)).toBeGreaterThan(0.05);
    }
    // 출력까지: 버스 × 마스터 × 최악 합 < 1
    expect(AUDIO.ride.volume * AUDIO.volume.master * AUDIO.ride.peakBudget).toBeLessThan(1);
    expect(AUDIO.limiter.ratio).toBeGreaterThanOrEqual(10);
  });

  it('기구마다 루프의 히트가 실제로 나온다(24초 동안 비어 있지 않다)', () => {
    for (const kind of RIDES) {
      const sched = createHitScheduler(RIDE_SOUND[kind].loop.hits, () => 0.5);
      sched.start(0);
      const hits = [];
      for (let t = 0; t < 24; t += 0.1) hits.push(...sched.advance(t, 0.3));
      expect(hits.length).toBeGreaterThan(5);
      expect(hits.every((h) => Number.isFinite(h.time) && h.pitch > 0)).toBe(true);
    }
  });
});

describe('히트 스케줄러(순수)', () => {
  const layer = (hz: number): readonly SfxLayer[] => [{ wave: 'sine', f0: hz, f1: hz, at: 0, dur: 0.1, gain: 0.1, attack: 0.005 }];
  const spec = (over: Partial<HitSpec>): HitSpec => ({ variants: [layer(100), layer(200)], order: 'seq', every: [1, 1], offset: 0, jitter: 0, ...over });
  const run = (specs: HitSpec[], sec: number, rng = () => 0.5) => {
    const s = createHitScheduler(specs, rng);
    s.start(0);
    const out = [];
    for (let t = 0; t < sec; t += 0.1) out.push(...s.advance(t, 0.3));
    return out;
  };

  it('같은 입력은 같은 결과, 정확한 주기·offset·seq 순서', () => {
    const a = run([spec({ offset: 0.5 })], 5);
    expect(a.map((h) => h.time)).toEqual([0.5, 1.5, 2.5, 3.5, 4.5]);
    expect(a.map((h) => h.layers[0]?.f0)).toEqual([100, 200, 100, 200, 100]);
    expect(run([spec({ offset: 0.5 })], 5)).toEqual(a);
  });

  it('window 구간 밖에서는 울리지 않는다', () => {
    const hits = run([spec({ every: [0.5, 0.5], window: { cycle: 4, from: 0, to: 2 } })], 12);
    expect(hits.length).toBeGreaterThan(0);
    for (const h of hits) expect(h.time % 4).toBeLessThan(2);
  });

  it('프레임이 오래 멈추면 놓친 히트를 몰아 재생하지 않는다', () => {
    const s = createHitScheduler([spec({ every: [0.2, 0.2] })], () => 0.5);
    s.start(0);
    s.advance(0, 0.3);
    const late = s.advance(30, 0.3);
    expect(late.length).toBeLessThanOrEqual(2);
    expect(late.every((h) => h.time >= 30)).toBe(true);
  });

  it('피치 흔들림은 jitter 폭 안', () => {
    let i = 0;
    const rng = () => [0, 1][i++ % 2] ?? 0;
    const hits = run([spec({ jitter: 0.1, every: [1, 1] })], 5, rng);
    for (const h of hits) expect(Math.abs(h.pitch - 1)).toBeLessThanOrEqual(0.05 + 1e-9);
  });
});

// ── 가짜 AudioContext: 노드 그래프를 기록하고 잘못된 값(NaN·0 으로의 지수 램프·0 이하 시정수)이 들어오면 던진다 ──
class FakeParam {
  value = 0;
  readonly targets: number[] = [];
  private check(v: number, what: string): void {
    if (!Number.isFinite(v)) throw new Error(`${what}: non-finite ${v}`);
  }
  setValueAtTime(v: number, t: number): this {
    this.check(v, 'setValueAtTime');
    this.check(t, 'time');
    this.value = v;
    return this;
  }
  exponentialRampToValueAtTime(v: number, t: number): this {
    this.check(v, 'expRamp');
    this.check(t, 'time');
    if (v <= 0) throw new Error(`expRamp to ${v}`);
    return this;
  }
  setTargetAtTime(v: number, t: number, c: number): this {
    this.check(v, 'setTarget');
    this.check(t, 'time');
    if (!(c > 0)) throw new Error(`time constant ${c}`);
    this.targets.push(v);
    return this;
  }
}
class FakeNode {
  readonly frequency = new FakeParam();
  readonly detune = new FakeParam();
  readonly gain = new FakeParam();
  readonly Q = new FakeParam();
  readonly pan = new FakeParam();
  readonly threshold = new FakeParam();
  readonly knee = new FakeParam();
  readonly ratio = new FakeParam();
  readonly attack = new FakeParam();
  readonly release = new FakeParam();
  type = '';
  loop = false;
  buffer: unknown = null;
  started = -1;
  stopped = -1;
  constructor(readonly kind: string) {}
  connect<T>(n: T): T {
    return n;
  }
  start(t: number): void {
    if (!Number.isFinite(t)) throw new Error('start NaN');
    this.started = t;
  }
  stop(t: number): void {
    if (!Number.isFinite(t) || this.started < 0) throw new Error('stop before start / NaN');
    this.stopped = t;
  }
}
class FakeContext {
  static last: FakeContext | null = null;
  currentTime = 0;
  state = 'suspended';
  sampleRate = 8000;
  destination = new FakeNode('dest');
  nodes: FakeNode[] = [];
  constructor() {
    FakeContext.last = this;
  }
  private make(kind: string): FakeNode {
    const n = new FakeNode(kind);
    this.nodes.push(n);
    return n;
  }
  createGain = () => this.make('gain');
  createOscillator = () => this.make('osc');
  createBufferSource = () => this.make('src');
  createBiquadFilter = () => this.make('filter');
  createDynamicsCompressor = () => this.make('comp');
  createConvolver = () => this.make('conv');
  createStereoPanner = () => this.make('pan');
  createBuffer(ch: number, len: number) {
    return { numberOfChannels: ch, getChannelData: () => new Float32Array(len) };
  }
  resume(): Promise<void> {
    this.state = 'running';
    return Promise.resolve();
  }
  suspend(): Promise<void> {
    this.state = 'suspended';
    return Promise.resolve();
  }
}

describe('엔진 스모크(가짜 AudioContext)', () => {
  beforeEach(() => {
    vi.stubGlobal('AudioContext', FakeContext);
    FakeContext.last = null;
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  const boot = () => {
    const audio = createAudio();
    audio.unlock();
    const ctx = FakeContext.last as FakeContext;
    ctx.state = 'running';
    return { audio, ctx };
  };
  const play = (audio: ReturnType<typeof createAudio>, ctx: FakeContext, sec: number) => {
    const end = ctx.currentTime + sec;
    for (; ctx.currentTime < end; ctx.currentTime += 1 / 30) audio.update();
  };
  const withTarget = (ctx: FakeContext, v: number) => ctx.nodes.filter((n) => n.kind === 'gain' && n.gain.targets.some((x) => Math.abs(x - v) < 1e-9));

  it('모든 SFX 키를 모든 분위기에서 울려도 값 오류가 없다', () => {
    const { audio, ctx } = boot();
    const combos: [Parameters<typeof audio.setTimeOfDay>[0], Parameters<typeof audio.setThreat>[0]][] = [
      ['day', 0],
      ['sunset', 0],
      ['evening', 0],
      ['evening', 1],
      ['evening', 2],
    ];
    for (const [t, threat] of combos) {
      audio.setTimeOfDay(t);
      audio.setThreat(threat);
      play(audio, ctx, 1);
      for (const k of SFX_KEYS) {
        audio.sfx(k);
        ctx.currentTime += 0.5;
      }
    }
    expect(ctx.nodes.some((n) => n.kind === 'osc')).toBe(true);
  });

  it('분위기를 바꾸면 앰비언스가 크로스페이드된다(이전 층은 0 으로, 새 층은 1 로), 같은 분위기 재설정은 무시', () => {
    const { audio, ctx } = boot();
    audio.setTimeOfDay('day');
    play(audio, ctx, 1);
    const before = withTarget(ctx, 1).length;
    audio.setTimeOfDay('day');
    expect(withTarget(ctx, 1).length).toBe(before);
    audio.setTimeOfDay('sunset');
    expect(withTarget(ctx, 0).length).toBeGreaterThan(0);
    expect(ctx.nodes.filter((n) => n.stopped > ctx.currentTime).length).toBeGreaterThan(0);
    expect(withTarget(ctx, 1).length).toBeGreaterThan(before);
  });

  it('15개 기구 모두: 탑승 시작 → 루프가 소리를 내고 → 해제하면 종료 스팅 + 루프 정지', () => {
    for (const kind of RIDES) {
      const { audio, ctx } = boot();
      play(audio, ctx, 1);
      const n0 = ctx.nodes.length;
      audio.setRide(kind);
      const startNodes = ctx.nodes.length - n0;
      expect(startNodes).toBeGreaterThan(RIDE_SOUND[kind].sting.length); // 스팅 + 루프 소스
      const loopSources = ctx.nodes.slice(n0, n0 + startNodes).filter((n) => (n.kind === 'osc' || n.kind === 'src') && n.started >= 0 && n.stopped < 0);
      expect(loopSources.length).toBeGreaterThan(0);
      play(audio, ctx, 24);
      const n1 = ctx.nodes.length;
      audio.setRide(null);
      expect(ctx.nodes.length).toBeGreaterThan(n1); // 종료 스팅
      expect(loopSources.every((n) => n.stopped > ctx.currentTime)).toBe(true);
    }
  });

  it('탑승 중 음악이 덕킹되고 해제하면 복귀한다', () => {
    const { audio, ctx } = boot();
    audio.setRide('dropTower');
    expect(withTarget(ctx, AUDIO.volume.music * RIDE_SOUND.dropTower.duck.music).length).toBe(1);
    expect(withTarget(ctx, AUDIO.volume.music).length).toBe(0);
    audio.setRide(null);
    expect(withTarget(ctx, AUDIO.volume.music).length).toBe(1);
  });

  it('같은 기구를 다시 부르면 무시하고, 다른 기구로 바꾸면 이전 루프는 멈춘다. 오래 켜 둬도 maxLoopSec 뒤 자동 정지', () => {
    const { audio, ctx } = boot();
    audio.setRide('coaster');
    const n = ctx.nodes.length;
    audio.setRide('coaster');
    expect(ctx.nodes.length).toBe(n);
    audio.setRide('carousel');
    expect(ctx.nodes.slice(0, n).some((x) => x.stopped > 0)).toBe(true);
    ctx.currentTime += AUDIO.ride.maxLoopSec + 1;
    audio.update();
    expect(withTarget(ctx, AUDIO.volume.music).length).toBe(1); // 자동 정지로 음악 복귀
  });

  it('unlock 전에 setRide·setTimeOfDay 를 불러도 unlock 시 반영된다', () => {
    const audio = createAudio();
    audio.setTimeOfDay('evening');
    audio.setRide('ferris');
    audio.unlock();
    const ctx = FakeContext.last as FakeContext;
    expect(ctx.nodes.filter((n) => n.kind === 'osc' || n.kind === 'src').length).toBeGreaterThan(0);
  });
});
