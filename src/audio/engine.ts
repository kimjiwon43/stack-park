// AudioContext 그래프와 이벤트 재생. 시퀀서가 만든 Scheduled 를 소리로 바꾼다.
//
// 그래프: 레이어 버스 → 음악 버스 → 마스터 → 리미터(컴프레서) → 출력
//         레이어 버스 → 리버브 센드 → 컨볼버 → 음악 버스
//         효과음 버스 → 마스터
import { AMBIENCE, AUDIO, LAYERS, RIDE_SOUND, SFX_KEYS, type Layer, type Mood, type SfxKey } from '../config/audio';
import type { RideKind } from '../config/balance';
import { startBeds, type BedGroup } from './beds';
import { createHitScheduler, type HitScheduler } from './hits';
import type { Scheduled } from './sequencer';
import * as synth from './synth';
import { sfxLayersFor, sfxLimit, sfxMoodPitch } from './theory';
import type { MusicEvent } from './score';

export interface Engine {
  now(): number;
  running(): boolean;
  resume(): void;
  suspend(): void;
  setMuted(muted: boolean): void;
  schedule(items: readonly Scheduled[]): void;
  sfx(key: SfxKey): void;
  /** 앰비언스·동작 음색을 이 분위기로 크로스페이드 */
  setMood(mood: Mood): void;
  /** 탑승 시작(루프·스팅·덕킹) / null 이면 종료 스팅 후 정지 */
  setRide(kind: RideKind | null): void;
  /** 매 프레임: 앰비언스·탑승 루프의 히트 스케줄 */
  tick(): void;
}

interface Scape {
  readonly group: BedGroup;
  readonly sched: HitScheduler;
}

function makeNoise(ctx: BaseAudioContext): AudioBuffer {
  const buf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * AUDIO.noiseSec), ctx.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < data.length; i += 1) data[i] = (Math.random() - AUDIO.half) / AUDIO.half;
  return buf;
}

/** 지수 감쇠 잡음 임펄스 응답(스테레오) = 간단한 방 울림 */
function makeImpulse(ctx: BaseAudioContext): AudioBuffer {
  const len = Math.floor(ctx.sampleRate * AUDIO.reverb.seconds);
  const buf = ctx.createBuffer(AUDIO.pairPeriod, len, ctx.sampleRate);
  for (let ch = 0; ch < buf.numberOfChannels; ch += 1) {
    const data = buf.getChannelData(ch);
    for (let i = 0; i < len; i += 1) {
      data[i] = ((Math.random() - AUDIO.half) / AUDIO.half) * Math.pow(1 - i / len, AUDIO.reverb.decay);
    }
  }
  return buf;
}

export function createEngine(initiallyMuted: boolean): Engine | null {
  if (typeof AudioContext === 'undefined') return null;
  const ctx = new AudioContext();
  const rig: synth.Rig = { ctx, noise: makeNoise(ctx) };

  const limiter = ctx.createDynamicsCompressor();
  limiter.threshold.value = AUDIO.limiter.threshold;
  limiter.knee.value = AUDIO.limiter.knee;
  limiter.ratio.value = AUDIO.limiter.ratio;
  limiter.attack.value = AUDIO.limiter.attack;
  limiter.release.value = AUDIO.limiter.release;
  limiter.connect(ctx.destination);

  const master = ctx.createGain();
  master.gain.value = initiallyMuted ? 0 : AUDIO.volume.master;
  master.connect(limiter);

  const musicBus = ctx.createGain();
  musicBus.gain.value = AUDIO.volume.music;
  musicBus.connect(master);
  const sfxBus = ctx.createGain();
  sfxBus.gain.value = AUDIO.volume.sfx;
  sfxBus.connect(master);
  const ambBus = ctx.createGain();
  ambBus.gain.value = AUDIO.ambience.volume;
  ambBus.connect(master);
  const rideBus = ctx.createGain();
  rideBus.gain.value = AUDIO.ride.volume;
  rideBus.connect(master);

  // 효과음용 울림(보스 으르렁·정화 차임 등 wet 센드가 있는 소리만). 임펄스는 음악 리버브와 공유
  const sfxWetIn = ctx.createGain();
  const sfxConvolver = ctx.createConvolver();
  const sfxWetOut = ctx.createGain();
  sfxWetOut.gain.value = AUDIO.sfx.wetReturn;
  sfxWetIn.connect(sfxConvolver).connect(sfxWetOut).connect(sfxBus);

  const reverbIn = ctx.createGain();
  reverbIn.gain.value = 0;
  const convolver = ctx.createConvolver();
  convolver.buffer = makeImpulse(ctx);
  sfxConvolver.buffer = convolver.buffer;
  reverbIn.connect(convolver).connect(musicBus);

  const buses = {} as Record<Layer, GainNode>;
  for (const layer of LAYERS) {
    const bus = ctx.createGain();
    bus.gain.value = 0;
    bus.connect(musicBus);
    const send = ctx.createGain();
    send.gain.value = AUDIO.send[layer];
    bus.connect(send).connect(reverbIn);
    buses[layer] = bus;
  }

  let muted = initiallyMuted;
  const active = new Map<SfxKey, { ends: number[]; last: number }>();
  for (const key of SFX_KEYS) active.set(key, { ends: [], last: -Infinity });

  const play = (time: number, stepSec: number, e: MusicEvent) => {
    switch (e.kind) {
      case 'drum':
        if (e.piece === 'kick') synth.kick(rig, buses.drums, time, e.vel);
        else if (e.piece === 'snare') synth.snare(rig, buses.drums, time, e.vel);
        else if (e.piece === 'hat') synth.hat(rig, buses.drums, time, e.vel, false);
        else if (e.piece === 'openHat') synth.hat(rig, buses.drums, time, e.vel, true);
        else synth.tambo(rig, buses.drums, time, e.vel);
        break;
      case 'bass':
        synth.bass(rig, buses.bass, time, e.midi, e.steps * stepSec, e.vel);
        break;
      case 'keys':
        synth.keys(rig, buses.keys, time, e.midis, e.steps * stepSec, e.vel);
        break;
      case 'pad':
        synth.pad(rig, buses.pad, time, e.midis, e.steps * stepSec);
        break;
      case 'lead':
        if (e.eerie) synth.eerieLead(rig, buses.lead, time, e.midi, e.steps * stepSec, e.detune);
        else synth.lead(rig, buses.lead, time, e.midi, e.steps * stepSec, e.detune);
        break;
      case 'bell':
        synth.bell(rig, buses.keys, time, e.midi, e.vel);
        break;
      case 'brass':
        synth.brass(rig, buses.brass, time, e.midi, e.steps * stepSec, e.vel);
        break;
    }
  };

  const tau = AUDIO.volume.crossfadeSec / AUDIO.volume.crossfadeTauDiv;

  // ── 앰비언스 · 탑승 루프 ──
  let mood: Mood = 'day';
  let amb: Scape | null = null;
  let ride: (Scape & { kind: RideKind; startedAt: number }) | null = null;
  const ambTau = AUDIO.ambience.fadeSec / AUDIO.volume.crossfadeTauDiv;

  const playHits = (hits: ReturnType<HitScheduler['advance']>, dest: AudioNode) => {
    for (const h of hits) for (const layer of h.layers) synth.sfxLayer(rig, dest, layer, h.time, h.pitch, sfxWetIn);
  };
  const setDuck = (music: number, ambience: number, timeConst: number) => {
    const at = ctx.currentTime;
    musicBus.gain.setTargetAtTime(AUDIO.volume.music * music, at, timeConst);
    ambBus.gain.setTargetAtTime(AUDIO.ambience.volume * ambience, at, timeConst);
  };
  const stopRide = (withSting: boolean) => {
    if (!ride) return;
    const now = ctx.currentTime;
    ride.group.out.gain.setTargetAtTime(0, now, AUDIO.ride.fadeTau);
    ride.group.stopAt(now + AUDIO.ride.stopPadSec);
    if (withSting && ctx.state === 'running') for (const layer of RIDE_SOUND[ride.kind].end) synth.sfxLayer(rig, rideBus, layer, now, 1, sfxWetIn);
    ride = null;
    setDuck(1, 1, AUDIO.ride.releaseTau);
  };
  const startRide = (kind: RideKind) => {
    const now = ctx.currentTime;
    const spec = RIDE_SOUND[kind];
    const group = startBeds(rig, rideBus, spec.loop.beds, now);
    group.out.gain.setTargetAtTime(1, now, AUDIO.ride.fadeTau);
    const sched = createHitScheduler(spec.loop.hits, Math.random);
    sched.start(now);
    ride = { kind, group, sched, startedAt: now };
    if (ctx.state === 'running') for (const layer of spec.sting) synth.sfxLayer(rig, rideBus, layer, now, 1, sfxWetIn);
    setDuck(spec.duck.music, spec.duck.ambience, AUDIO.ride.duckTau);
  };

  return {
    now: () => ctx.currentTime,
    running: () => ctx.state === 'running',
    resume: () => void ctx.resume(),
    suspend: () => void ctx.suspend(),
    setMuted(m) {
      muted = m;
      master.gain.setTargetAtTime(m ? 0 : AUDIO.volume.master, ctx.currentTime, AUDIO.volume.muteFadeSec);
    },
    schedule(items) {
      for (const item of items) {
        if (item.kind === 'music') {
          play(item.time, item.stepSec, item.event);
        } else {
          for (const layer of LAYERS) buses[layer].gain.setTargetAtTime(item.targets[layer], item.time, tau);
          reverbIn.gain.setTargetAtTime(item.reverb, item.time, tau);
        }
      }
    },
    sfx(key) {
      if (muted || ctx.state !== 'running') return;
      const now = ctx.currentTime;
      const slot = active.get(key);
      if (!slot) return;
      slot.ends = slot.ends.filter((end) => end > now);
      // 동시 재생 수·연속 재생 간격 제한
      const limit = sfxLimit(key);
      if (slot.ends.length >= limit.maxVoices || now - slot.last < limit.minGapSec) return;
      const pitch = (1 + (Math.random() - AUDIO.half) * AUDIO.sfx.pitchSpan) * sfxMoodPitch(key, mood);
      let length = 0;
      for (const layer of sfxLayersFor(key, mood)) {
        synth.sfxLayer(rig, sfxBus, layer, now, pitch, sfxWetIn);
        length = Math.max(length, layer.at + layer.dur);
      }
      slot.ends.push(now + length);
      slot.last = now;
    },
    setMood(next) {
      if (amb && next === mood) return;
      mood = next;
      const now = ctx.currentTime;
      if (amb) {
        amb.group.out.gain.setTargetAtTime(0, now, ambTau);
        amb.group.stopAt(now + AUDIO.ambience.fadeSec * AUDIO.ambience.stopFadeMult);
      }
      const scape = AMBIENCE[next];
      const group = startBeds(rig, ambBus, scape.beds, now);
      group.out.gain.setTargetAtTime(1, now, ambTau);
      const sched = createHitScheduler(scape.hits, Math.random);
      sched.start(now);
      amb = { group, sched };
    },
    setRide(kind) {
      if (ride && ride.kind === kind) return;
      if (kind === null) {
        stopRide(true);
        return;
      }
      stopRide(false);
      startRide(kind);
    },
    tick() {
      const now = ctx.currentTime;
      if (amb) playHits(amb.sched.advance(now, AUDIO.lookaheadSec), ambBus);
      if (ride) {
        if (now - ride.startedAt > AUDIO.ride.maxLoopSec) stopRide(false);
        else playHits(ride.sched.advance(now, AUDIO.lookaheadSec), rideBus);
      }
    },
  };
}
