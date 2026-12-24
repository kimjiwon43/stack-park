// stack-park 오디오 공개 API. 게임 코드는 이 파일만 import 한다.
// 연결: boot.ts 가 createAudio() 를 한 번 만들고, 첫 키 입력에서 unlock(), 매 프레임 update().
import { createEngine, type Engine } from './engine';
import { createSequencer } from './sequencer';
import { loadMuted, saveMuted } from './storage';
import type { SfxKey, ThreatLevel, TimeOfDay } from '../config/audio';
import type { RideKind } from '../config/balance';
import { moodOf } from './mood';

export type { SfxKey, ThreatLevel, TimeOfDay, RideKind };

export interface Audio {
  /** 첫 키 입력 때 호출(AudioContext 생성·resume, G-09) */
  unlock(): void;
  /** 매 프레임 호출 — 음악 룩어헤드 스케줄 */
  update(): void;
  /** 시간대별 편곡. 다음 마디 경계에서 바뀌고 레이어가 크로스페이드된다 */
  setTimeOfDay(t: TimeOfDay): void;
  /** 퍼레이드 중 더 신나는 편곡(브라스 훅·탬버린·4온더플로어). 마디 경계에서 적용 */
  setParade(on: boolean): void;
  /**
   * 위협 편곡. 0=평화(현재 시간대 편곡), 1=한밤의 소동, 2=보스. 마디 경계에서 바뀌고 믹스가 크로스페이드된다.
   * 0 이 아니면 시간대·퍼레이드 편곡보다 우선하고, 0 으로 돌리면 현재 시간대(퍼레이드 포함)로 복귀한다.
   */
  setThreat(level: ThreatLevel): void;
  sfx(key: SfxKey): void;
  /**
   * 놀이기구 탑승 사운드. 종류를 주면 시작 스팅 + 그 기구의 탑승 루프가 돌고 음악·앰비언스가 잠깐 낮아진다.
   * null 이면 종료 스팅을 울리고 루프를 멈춘다(음악 복귀). 같은 종류를 다시 부르면 무시한다.
   */
  setRide(kind: RideKind | null): void;
  /** 탭 숨김 시 true, 복귀 시 false */
  setPaused(p: boolean): void;
  /** M 키. 돌려주는 값: 음소거 상태가 되었는가 */
  toggleMute(): boolean;
  isMuted(): boolean;
}

export function createAudio(): Audio {
  const sequencer = createSequencer();
  let engine: Engine | null = null;
  let muted = loadMuted();
  let paused = false;
  let timeOfDay: TimeOfDay = 'day';
  let threat: ThreatLevel = 0;
  let rideKind: RideKind | null = null;
  const applyMood = () => engine?.setMood(moodOf(timeOfDay, threat));

  return {
    unlock() {
      if (!engine) {
        engine = createEngine(muted);
        applyMood();
        if (rideKind !== null) engine?.setRide(rideKind);
      }
      if (engine && !paused) engine.resume();
    },
    update() {
      if (!engine || paused || !engine.running()) return;
      engine.schedule(sequencer.advance(engine.now()));
      engine.tick();
    },
    setTimeOfDay(t) {
      timeOfDay = t;
      sequencer.setTimeOfDay(t);
      applyMood();
    },
    setParade: (on) => sequencer.setParade(on),
    setThreat(level) {
      threat = level;
      sequencer.setThreat(level);
      applyMood();
    },
    sfx(key) {
      engine?.sfx(key);
    },
    setRide(kind) {
      rideKind = kind;
      engine?.setRide(kind);
    },
    setPaused(p) {
      paused = p;
      if (!engine) return;
      if (p) engine.suspend();
      else engine.resume();
    },
    isMuted: () => muted,
    toggleMute() {
      muted = !muted;
      engine?.setMuted(muted);
      saveMuted(muted);
      return muted;
    },
  };
}
