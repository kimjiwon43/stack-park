import { describe, expect, it } from 'vitest';
import {
  AUDIO,
  BASS_TOKENS,
  LAYERS,
  PARADE,
  QUALITY_TONES,
  SECTIONS,
  SFX,
  SFX_KEYS,
  THREAT,
  TIMES_OF_DAY,
  type TimeOfDay,
} from '../../src/config/audio';
import { chordAt, layerTargets, stepEvents, threatChordAt, type MusicEvent } from '../../src/audio/score';
import { createSequencer, type Scheduled } from '../../src/audio/sequencer';
import { parseMuted, serializeMuted } from '../../src/audio/storage';
import { midiToHz, sfxLimit } from '../../src/audio/theory';

const mixTimes = (items: readonly Scheduled[]) => items.filter((i) => i.kind === 'mix');

/** 한 마디(16스텝)의 길이(초) */
const barSec = (t: TimeOfDay) => (AUDIO.secondsPerMinute / SECTIONS[t].bpm / AUDIO.stepsPerBeat) * AUDIO.stepsPerBar;

describe('악보 데이터 무결성', () => {
  it.each(TIMES_OF_DAY)('%s: 8마디 루프, 템포 100~112, 패턴은 16스텝', (t) => {
    const s = SECTIONS[t];
    expect(s.bpm).toBeGreaterThanOrEqual(100);
    expect(s.bpm).toBeLessThanOrEqual(112);
    expect(s.chords).toHaveLength(AUDIO.loopBars);
    expect(s.lead).toHaveLength(AUDIO.loopBars);
    for (const p of [s.kick, s.snare, s.hat, s.openHat, s.bass, s.keys]) expect(p).toHaveLength(AUDIO.stepsPerBar);
    for (const bar of s.chords) {
      expect([1, 2]).toContain(bar.length);
      for (const c of bar) expect(QUALITY_TONES[c.q]).toBeDefined();
    }
    for (const ch of s.bass) if (ch !== '.') expect(BASS_TOKENS[ch]).toBeDefined();
    for (const notes of s.lead) {
      for (const [start, , len] of notes) {
        expect(start).toBeGreaterThanOrEqual(0);
        expect(start + len).toBeLessThanOrEqual(AUDIO.stepsPerBar);
      }
    }
  });

  it('퍼레이드 패턴과 훅도 16스텝 안에 들어간다', () => {
    for (const p of [PARADE.kick, PARADE.hat, PARADE.tambo, PARADE.fill]) expect(p).toHaveLength(AUDIO.stepsPerBar);
    for (const hook of [PARADE.hookA, PARADE.hookB, PARADE.hookEnd]) {
      for (const [start, tone, len] of hook) {
        expect(start + len).toBeLessThanOrEqual(AUDIO.stepsPerBar);
        expect(tone).toBeLessThan(QUALITY_TONES.maj7.length);
      }
    }
  });

  it('효과음은 모든 키가 있고 길이가 0.05~0.4초', () => {
    for (const key of SFX_KEYS) {
      const layers = SFX[key];
      expect(layers.length).toBeGreaterThan(0);
      const total = Math.max(...layers.map((l) => l.at + l.dur));
      expect(total).toBeGreaterThanOrEqual(0.05);
      expect(total).toBeLessThanOrEqual(0.4);
      for (const l of layers) {
        expect(l.f0).toBeGreaterThan(0);
        expect(l.f1).toBeGreaterThan(0);
      }
    }
  });

  it('midiToHz: A4=440, 한 옥타브 위는 두 배', () => {
    expect(midiToHz(AUDIO.a4Midi)).toBeCloseTo(AUDIO.a4Hz);
    expect(midiToHz(AUDIO.a4Midi + AUDIO.semitonesPerOctave)).toBeCloseTo(AUDIO.a4Hz * AUDIO.octaveRatio);
  });
});

describe('스텝 이벤트(순수)', () => {
  it('첫 마디 첫 스텝: 킥 + 베이스 근음(옥타브 아래), 같은 입력은 같은 결과', () => {
    const a = stepEvents('day', false, 0, 0);
    expect(a).toEqual(stepEvents('day', false, 0, 0));
    expect(a.some((e) => e.kind === 'drum' && e.piece === 'kick')).toBe(true);
    const bass = a.find((e) => e.kind === 'bass');
    expect(bass).toBeDefined();
    if (bass?.kind === 'bass') expect(bass.midi).toBe(AUDIO.keyRootMidi + chordAt('day', 0, 0).root - AUDIO.bassDrop);
  });

  it('베이스 옥타브 점프: 같은 코드 안에서 1 → 8 토큰은 12반음 위', () => {
    const roots: number[] = [];
    for (let step = 0; step < AUDIO.stepsPerBar; step += 1) {
      for (const e of stepEvents('day', false, 0, step)) if (e.kind === 'bass') roots.push(e.midi);
    }
    expect(Math.max(...roots) - Math.min(...roots)).toBeGreaterThanOrEqual(AUDIO.semitonesPerOctave);
  });

  it('코드가 2개인 마디는 반마디에서 코드가 바뀐다', () => {
    const bar = SECTIONS.day.chords.findIndex((c) => c.length === 2);
    expect(bar).toBeGreaterThanOrEqual(0);
    const half = AUDIO.stepsPerBar / 2;
    expect(chordAt('day', bar, 0)).not.toEqual(chordAt('day', bar, half));
    expect(chordAt('day', bar, half - 1)).toEqual(chordAt('day', bar, 0));
  });

  it('브라스·탬버린은 퍼레이드에서만 나온다', () => {
    const kinds = (parade: boolean) => {
      const seen = new Set<string>();
      for (const t of TIMES_OF_DAY) {
        for (let bar = 0; bar < AUDIO.loopBars; bar += 1) {
          for (let step = 0; step < AUDIO.stepsPerBar; step += 1) {
            for (const e of stepEvents(t, parade, bar, step)) seen.add(e.kind === 'drum' ? e.piece : e.kind);
          }
        }
      }
      return seen;
    };
    expect(kinds(false).has('brass')).toBe(false);
    expect(kinds(false).has('tambo')).toBe(false);
    expect(kinds(true).has('brass')).toBe(true);
    expect(kinds(true).has('tambo')).toBe(true);
  });

  it('브라스 음은 항상 그 시점 코드의 코드톤이다(어떤 시간대 위에서도 어울림)', () => {
    for (const t of TIMES_OF_DAY) {
      for (let bar = 0; bar < AUDIO.loopBars; bar += 1) {
        for (let step = 0; step < AUDIO.stepsPerBar; step += 1) {
          const chord = chordAt(t, bar, step);
          const allowed = QUALITY_TONES[chord.q].map((n) => AUDIO.keyRootMidi + chord.root + n);
          for (const e of stepEvents(t, true, bar, step)) {
            if (e.kind === 'brass') expect(allowed).toContain(e.midi);
          }
        }
      }
    }
  });

  it('레이어 목표: 낮엔 리드가 작고 노을엔 크다, 퍼레이드에서만 브라스가 켜진다', () => {
    expect(layerTargets('day', false).lead).toBeLessThan(layerTargets('sunset', false).lead);
    expect(layerTargets('evening', false).bass).toBeGreaterThanOrEqual(layerTargets('day', false).bass);
    expect(layerTargets('day', false).brass).toBe(0);
    expect(layerTargets('day', true).brass).toBeGreaterThan(0);
    for (const layer of LAYERS) expect(layerTargets('sunset', true)[layer]).toBeGreaterThanOrEqual(0);
  });
});

describe('룩어헤드 시퀀서(순수)', () => {
  const musicTimes = (items: readonly Scheduled[]) => items.filter((i) => i.kind === 'music').map((i) => i.time);

  it('이벤트 시각은 now 보다 뒤이고 순서대로, lookahead 안쪽까지만 만든다', () => {
    const seq = createSequencer();
    const items = seq.advance(10);
    const times = musicTimes(items);
    expect(times.length).toBeGreaterThan(0);
    expect(Math.min(...times)).toBeGreaterThanOrEqual(10);
    expect(Math.max(...times)).toBeLessThan(10 + AUDIO.lookaheadSec + AUDIO.startDelaySec + barSec('day'));
    for (let i = 1; i < times.length; i += 1) expect(times[i]).toBeGreaterThanOrEqual(times[i - 1] ?? Infinity);
    // 같은 구간을 다시 요청해도 중복 스케줄하지 않는다
    expect(seq.advance(10)).toHaveLength(0);
  });

  it('첫 호출에 mix(레이어 음량) 이벤트가 한 번 나온다', () => {
    const seq = createSequencer();
    expect(mixTimes(seq.advance(0))).toHaveLength(1);
  });

  it('시작 전 setTimeOfDay 는 즉시 적용된다', () => {
    const seq = createSequencer();
    seq.setTimeOfDay('evening');
    const mix = mixTimes(seq.advance(0))[0];
    expect(mix?.kind === 'mix' && mix.section).toBe('evening');
  });

  it('마디 중간의 시간대 변경은 다음 마디 경계에서만 적용되고 루프는 0마디로 돌아간다', () => {
    const seq = createSequencer();
    let now = 0;
    // 3마디 반 진행
    const lookahead = barSec('day');
    seq.advance(now, lookahead * 3.5);
    seq.setTimeOfDay('sunset');
    expect(seq.snapshot().section).toBe('day'); // 아직 안 바뀜
    now = lookahead * 3.5;
    const after = seq.advance(now, lookahead * 0.9);
    const mix = mixTimes(after);
    expect(mix).toHaveLength(1);
    const m = mix[0];
    if (m?.kind !== 'mix') throw new Error('mix 이벤트 없음');
    expect(m.section).toBe('sunset');
    // 경계 시각은 정확히 마디 시작(스텝 길이의 배수)이고, 그 직전 스텝들은 day 템포다
    const dayStep = barSec('day') / AUDIO.stepsPerBar;
    const stepsFromStart = (m.time - AUDIO.startDelaySec) / dayStep;
    expect(stepsFromStart / AUDIO.stepsPerBar).toBeCloseTo(Math.round(stepsFromStart / AUDIO.stepsPerBar), 6);
    // 경계 뒤 스텝 길이는 노을 템포
    const afterMusic = after.filter((i): i is Extract<Scheduled, { kind: 'music' }> => i.kind === 'music' && i.time >= m.time);
    expect(afterMusic[0]?.stepSec).toBeCloseTo(barSec('sunset') / AUDIO.stepsPerBar, 9);
    expect(seq.snapshot().section).toBe('sunset');
  });

  it('바꿨다가 되돌리면(같은 시간대로) 보류가 취소되어 mix 가 나오지 않는다', () => {
    const seq = createSequencer();
    seq.advance(0, barSec('day') * 0.5);
    seq.setTimeOfDay('evening');
    seq.setTimeOfDay('day');
    expect(mixTimes(seq.advance(0, barSec('day') * 1.5))).toHaveLength(0);
  });

  it('퍼레이드 on/off 도 마디 경계에서 적용된다', () => {
    const seq = createSequencer();
    seq.advance(0, barSec('day') * 0.5);
    seq.setParade(true);
    expect(seq.snapshot().parade).toBe(false);
    const mixes = mixTimes(seq.advance(0, barSec('day') * 1.5));
    expect(mixes).toHaveLength(1);
    expect(seq.snapshot().parade).toBe(true);
    const m = mixes[0];
    expect(m?.kind === 'mix' && m.targets.brass).toBeGreaterThan(0);
  });

  it('프레임이 오래 멈추면 놓친 스텝을 몰아 재생하지 않고 지금 시각부터 다시 맞춘다', () => {
    const seq = createSequencer();
    seq.advance(0);
    const items = seq.advance(100);
    const times = musicTimes(items);
    expect(Math.min(...times)).toBeGreaterThanOrEqual(100);
    expect(times.length).toBeLessThan(AUDIO.stepsPerBar * 8);
  });

  it('홀수 16분음표에 스윙이 걸린다', () => {
    const seq = createSequencer();
    const items = seq.advance(0, barSec('day') * 0.3);
    const hats = items.filter((i): i is Extract<Scheduled, { kind: 'music' }> => i.kind === 'music' && i.event.kind === 'drum' && i.event.piece === 'hat');
    const stepSec = barSec('day') / AUDIO.stepsPerBar;
    // hat 패턴은 매 스텝: 0번째는 정시, 1번째는 늦다
    expect(hats[0]?.time).toBeCloseTo(AUDIO.startDelaySec, 9);
    expect(hats[1]?.time).toBeCloseTo(AUDIO.startDelaySec + stepSec + stepSec * AUDIO.swing, 9);
  });

  it('8마디를 돌면 루프 처음으로 돌아온다', () => {
    const seq = createSequencer();
    seq.advance(0, barSec('day') * AUDIO.loopBars + AUDIO.startDelaySec * 2);
    expect(seq.snapshot().bar).toBe(0);
  });

  it('모든 시간대·퍼레이드 조합이 한 루프 동안 예외 없이 이벤트를 만든다', () => {
    for (const t of TIMES_OF_DAY) {
      for (const parade of [false, true]) {
        const seq = createSequencer();
        seq.setTimeOfDay(t);
        seq.setParade(parade);
        const evs: MusicEvent[] = [];
        for (const i of seq.advance(0, barSec(t) * AUDIO.loopBars)) if (i.kind === 'music') evs.push(i.event);
        expect(evs.length).toBeGreaterThan(0);
      }
    }
  });
});

describe('위협 편곡(한밤의 소동·보스)', () => {
  const levels = [1, 2] as const;
  const music = (items: readonly Scheduled[]) => items.filter((i): i is Extract<Scheduled, { kind: 'music' }> => i.kind === 'music');
  const mixOf = (items: readonly Scheduled[]) => items.filter((i): i is Extract<Scheduled, { kind: 'mix' }> => i.kind === 'mix');
  const bar1 = (threat: 1 | 2) => (AUDIO.secondsPerMinute / THREAT[threat].bpm / AUDIO.stepsPerBeat) * AUDIO.stepsPerBar;

  it.each(levels)('위협 %i: 8마디, 패턴 16스텝, 마이너 계열 코드, 템포는 평화보다 느리지 않거나 같은 키', (lv) => {
    const s = THREAT[lv];
    expect(s.chords).toHaveLength(AUDIO.loopBars);
    expect(s.lead).toHaveLength(AUDIO.loopBars);
    expect(s.bell).toHaveLength(AUDIO.loopBars);
    for (const p of [s.kick, s.snare, s.hat, s.openHat, s.bass, s.keys, s.fill]) expect(p).toHaveLength(AUDIO.stepsPerBar);
    for (const ch of s.bass) if (ch !== '.') expect(BASS_TOKENS[ch]).toBeDefined();
    for (const bar of s.chords) expect([1, 2]).toContain(bar.length);
    // 첫 코드는 으뜸음 E♭ 의 마이너
    expect(s.chords[0]?.[0]).toEqual({ root: 0, q: 'min9' });
    for (const notes of [...s.lead, ...s.bell]) {
      for (const [start, toneIdx, len] of notes) {
        expect(start).toBeGreaterThanOrEqual(0);
        expect(start + len).toBeLessThanOrEqual(AUDIO.stepsPerBar);
        expect(toneIdx).toBeGreaterThanOrEqual(0);
        expect(toneIdx).toBeLessThan(QUALITY_TONES.maj7.length);
      }
    }
    expect(s.mix.pad).toBeLessThan(SECTIONS.evening.mix.pad); // 패드 낮게
    expect(s.reverb).toBeGreaterThanOrEqual(SECTIONS.evening.reverb); // 리버브 깊게
    expect(s.mix.brass).toBe(0);
  });

  it('보스는 템포가 오르고 베이스가 강조되며 드럼 필이 있다', () => {
    expect(THREAT[2].bpm).toBeGreaterThan(THREAT[1].bpm);
    expect(THREAT[2].mix.bass).toBeGreaterThan(THREAT[1].mix.bass);
    expect(THREAT[1].fillBars).toHaveLength(0);
    expect(THREAT[2].fillBars.length).toBeGreaterThan(0);
  });

  it('심장박동 킥: 센 킥 바로 뒤에 여린 킥(쿵-둥)이 온다', () => {
    const k = THREAT[1].kick;
    expect(k.charAt(0)).toBe('x');
    expect(k.charAt(1)).toBe('o');
  });

  it.each(levels)('위협 %i: 리드·벨 음은 항상 그 시점 코드의 코드톤(피치클래스)이고 같은 입력은 같은 결과', (lv) => {
    let leads = 0;
    let bells = 0;
    for (let bar = 0; bar < AUDIO.loopBars; bar += 1) {
      for (let step = 0; step < AUDIO.stepsPerBar; step += 1) {
        const chord = threatChordAt(lv, bar, step);
        const pcs = QUALITY_TONES[chord.q].map((n) => (AUDIO.keyRootMidi + chord.root + n) % AUDIO.semitonesPerOctave);
        const evs = stepEvents('day', false, bar, step, lv);
        expect(evs).toEqual(stepEvents('day', false, bar, step, lv));
        for (const e of evs) {
          if (e.kind === 'lead' || e.kind === 'bell') {
            expect(pcs).toContain(e.midi % AUDIO.semitonesPerOctave);
            if (e.kind === 'lead') {
              leads += 1;
              expect(e.eerie).toBe(true);
            } else bells += 1;
          }
          expect(e.kind).not.toBe('brass');
        }
      }
    }
    expect(leads).toBeGreaterThan(0);
    expect(bells).toBeGreaterThan(0);
  });

  it('시간대·퍼레이드와 무관하게 위협 편곡이 나온다(위협 우선, 브라스·탬버린 없음)', () => {
    for (const t of TIMES_OF_DAY) {
      for (const parade of [false, true]) {
        for (let step = 0; step < AUDIO.stepsPerBar; step += 1) {
          expect(stepEvents(t, parade, 0, step, 1)).toEqual(stepEvents('day', false, 0, step, 1));
        }
        expect(layerTargets(t, parade, 1)).toEqual(THREAT[1].mix);
      }
    }
  });

  it('평화(0)는 기존 편곡 그대로다', () => {
    for (const t of TIMES_OF_DAY) {
      expect(stepEvents(t, true, 3, 4, 0)).toEqual(stepEvents(t, true, 3, 4));
      expect(layerTargets(t, true, 0)).toEqual(layerTargets(t, true));
    }
  });

  it('setThreat 은 마디 경계에서만 적용된다', () => {
    const seq = createSequencer();
    seq.advance(0, barSec('day') * 0.5);
    seq.setThreat(1);
    expect(seq.snapshot().threat).toBe(0); // 마디 중간: 아직 평화
    const after = seq.advance(0, barSec('day') * 1.5);
    const mixes = mixOf(after);
    expect(mixes).toHaveLength(1);
    expect(seq.snapshot().threat).toBe(1);
    const m = mixes[0];
    if (!m) throw new Error('mix 없음');
    expect(m.threat).toBe(1);
    expect(m.reverb).toBe(THREAT[1].reverb);
    // 경계 시각은 평화 템포 마디의 시작이고, 그 뒤 스텝은 위협 템포
    const dayStep = barSec('day') / AUDIO.stepsPerBar;
    const k = (m.time - AUDIO.startDelaySec) / dayStep / AUDIO.stepsPerBar;
    expect(k).toBeCloseTo(Math.round(k), 6);
    const post = music(after).filter((i) => i.time >= m.time);
    expect(post[0]?.stepSec).toBeCloseTo(bar1(1) / AUDIO.stepsPerBar, 9);
    expect(music(after).filter((i) => i.time < m.time).every((i) => i.stepSec === dayStep)).toBe(true);
  });

  it('시작 전 setThreat 은 즉시 적용되고, 1→2 전환과 해제(0)도 마디 경계에서 일어난다', () => {
    const seq = createSequencer();
    seq.setThreat(1);
    expect(mixOf(seq.advance(0, 0.1))[0]?.threat).toBe(1);
    seq.setThreat(2);
    expect(seq.snapshot().threat).toBe(1);
    expect(mixOf(seq.advance(0, bar1(1) * 1.2))[0]?.threat).toBe(2);
    seq.setThreat(0);
    expect(seq.snapshot().threat).toBe(2);
    seq.advance(0, bar1(2) * 3);
    expect(seq.snapshot().threat).toBe(0);
  });

  it('위협을 켰다 바로 끄면 보류가 취소되어 mix 가 나오지 않는다', () => {
    const seq = createSequencer();
    seq.advance(0, barSec('day') * 0.5);
    seq.setThreat(2);
    seq.setThreat(0);
    expect(mixOf(seq.advance(0, barSec('day') * 1.5))).toHaveLength(0);
  });

  it('위협 중 시간대·퍼레이드가 바뀌어도 위협 편곡이 유지되고, 해제하면 현재 시간대로 복귀한다', () => {
    const seq = createSequencer();
    seq.setTimeOfDay('day');
    seq.setThreat(1);
    seq.advance(0, 0.1);
    seq.setTimeOfDay('evening');
    seq.setParade(true);
    const during = mixOf(seq.advance(0, bar1(1) * 1.5));
    expect(during).toHaveLength(1);
    expect(during[0]?.threat).toBe(1);
    expect(during[0]?.targets).toEqual(THREAT[1].mix); // 퍼레이드 브라스 없음
    expect(seq.snapshot().section).toBe('evening');
    seq.setThreat(0);
    const back = mixOf(seq.advance(0, bar1(1) * 3));
    const m = back[back.length - 1];
    expect(m?.threat).toBe(0);
    expect(m?.section).toBe('evening');
    expect(m?.parade).toBe(true);
    expect(m?.targets).toEqual(layerTargets('evening', true));
    expect(seq.snapshot().bar).toBeLessThan(AUDIO.loopBars);
  });

  it('위협 중 시간대 변경은 악보를 처음으로 돌리지 않는다(위협 루프 유지)', () => {
    const seq = createSequencer();
    seq.setThreat(1);
    seq.advance(0, bar1(1) * 2.5);
    seq.setTimeOfDay('sunset');
    seq.advance(0, bar1(1) * 3.2);
    expect(seq.snapshot().bar).toBeGreaterThanOrEqual(3);
  });

  it('위협 1·2 모두 한 루프 동안 예외 없이 이벤트를 만들고 위협 템포를 쓴다', () => {
    for (const lv of levels) {
      const seq = createSequencer();
      seq.setThreat(lv);
      const items = music(seq.advance(0, bar1(lv) * AUDIO.loopBars));
      expect(items.length).toBeGreaterThan(0);
      expect(items[0]?.stepSec).toBeCloseTo(bar1(lv) / AUDIO.stepsPerBar, 9);
      expect(seq.snapshot().bar).toBe(0);
    }
  });
});

describe('좀비 모드 효과음', () => {
  const zombieKeys = ['zombieGroan', 'zombieHit', 'purify', 'waveStart', 'playerHurt', 'faint', 'powerUp', 'bossRoar', 'dawn'] as const;
  const total = (k: (typeof zombieKeys)[number]) => Math.max(...SFX[k].map((l) => l.at + l.dur));

  it('9종이 모두 SfxKey 에 있고 길이 0.05~0.4초(엔진 꼬리 어택 포함)', () => {
    for (const k of zombieKeys) {
      expect(SFX_KEYS).toContain(k);
      expect(total(k)).toBeGreaterThanOrEqual(0.05);
      expect(total(k) + 0.005).toBeLessThanOrEqual(0.4);
    }
  });

  it('상한: 모든 키 동시 3개 이하·간격 30ms 이상, zombieGroan 은 더 낮고 넓다', () => {
    for (const k of SFX_KEYS) {
      expect(sfxLimit(k).maxVoices).toBeLessThanOrEqual(AUDIO.sfx.maxVoices);
      expect(sfxLimit(k).minGapSec).toBeGreaterThanOrEqual(AUDIO.sfx.minGapSec);
    }
    expect(sfxLimit('zombieGroan').maxVoices).toBe(2);
    expect(sfxLimit('zombieGroan').minGapSec).toBeGreaterThan(sfxLimit('step').minGapSec * 5);
    expect(sfxLimit('purify')).toEqual(sfxLimit('interact'));
  });

  it('게인은 배경으로 작다(기존 최대 0.5 이하) / 좀비 으르렁은 더 작다', () => {
    for (const k of zombieKeys) for (const l of SFX[k]) expect(l.gain).toBeLessThanOrEqual(0.5);
    const groan = Math.max(...SFX.zombieGroan.map((l) => l.gain));
    expect(groan).toBeLessThanOrEqual(0.25);
  });

  it('성격: 으르렁은 낮고 하강, 경고는 반음 부딪힘, 정화는 상승 4음 이상, 새벽은 퍼레이드보다 길지 않다', () => {
    for (const l of SFX.zombieGroan) expect(l.f1).toBeLessThan(l.f0);
    expect(Math.max(...SFX.zombieGroan.filter((l) => l.wave === 'triangle').map((l) => l.f0))).toBeLessThan(300);
    const ws = SFX.waveStart.filter((l) => l.wave === 'triangle').map((l) => l.f0);
    expect((ws[1] ?? 0) / (ws[0] ?? 1)).toBeCloseTo(Math.pow(2, 1 / 12), 1);
    const pu = SFX.purify.filter((l) => l.wave === 'sine' && l.f0 === l.f1 && l.gain >= 0.28);
    expect(pu.length).toBeGreaterThanOrEqual(4);
    for (let i = 1; i < pu.length; i += 1) expect(pu[i]?.f0).toBeGreaterThan(pu[i - 1]?.f0 ?? Infinity);
    expect(SFX.bossRoar.some((l) => l.wave === 'sawtooth' && l.f0 < 120)).toBe(true);
    expect(SFX.bossRoar.some((l) => l.wet !== undefined)).toBe(true);
    expect(total('dawn')).toBeLessThanOrEqual(total('bossRoar') + 0.02);
  });
});

describe('음소거 저장', () => {
  it('저장한 값은 그대로 읽힌다', () => {
    expect(parseMuted(serializeMuted(true))).toBe(true);
    expect(parseMuted(serializeMuted(false))).toBe(false);
  });
  it('없거나 깨졌거나 버전이 다르면 소리 켬(기본)', () => {
    expect(parseMuted(null)).toBe(false);
    expect(parseMuted('not json')).toBe(false);
    expect(parseMuted('{"v":999,"muted":true}')).toBe(false);
    expect(parseMuted('{"muted":true}')).toBe(false);
    expect(parseMuted('42')).toBe(false);
  });
});
