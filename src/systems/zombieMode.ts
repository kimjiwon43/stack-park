// 한밤의 소동 모드 상태 머신: off → warning(3초) → night(1~3파·보스) → dawn(결과 카드) → off.
// DOM·캔버스를 모른다. 열림 조건: 저녁 + 퍼레이드 불꽃 피날레 뒤 자동 1회, 또는 Z. 온라인 접속 중에는 열지 않는다.
import { BALANCE, type WaveDef } from '../config/balance';
import type { Phase } from './dayCycle';

export type ZombieMode = 'off' | 'warning' | 'night' | 'dawn';

export interface ZombieFlow {
  /** Z 로 켜고 끈다(기본 켜짐). 꺼져 있으면 평화로운 저녁 */
  enabled: boolean;
  mode: ZombieMode;
  /** 지금 모드에서 흐른 시간(night 는 새벽까지의 경과 = 밤 시계) */
  t: number;
  /** 이번 저녁에 이미 열렸는지(저녁마다 자동 1회) */
  autoDone: boolean;
  /** 자동 열림까지 남은 초(-1 이면 대기 안 함) */
  openIn: number;
  /** 저녁이 시작된 뒤 흐른 시간(퍼레이드가 안 끝나도 열기 위한 보험) */
  sinceNight: number;
  wasNight: boolean;
  /** 지금까지 열린 판 수(첫 판 힌트용) */
  runs: number;
}

export type FlowStep = 'start' | 'night' | 'dawn' | 'end' | 'abort' | null;
export type ToggleResult = 'start' | 'abort' | 'enable' | 'disable' | 'net' | 'none';

export const createFlow = (): ZombieFlow => ({
  enabled: BALANCE.zombie.enabledDefault,
  mode: 'off',
  t: 0,
  autoDone: false,
  openIn: -1,
  sinceNight: 0,
  wasNight: false,
  runs: 0,
});

export const isActive = (f: ZombieFlow): boolean => f.mode === 'warning' || f.mode === 'night';

/** 밤 시계로 지금 파(마지막 파는 보스 구간) */
export function waveAt(nightT: number): WaveDef {
  const waves = BALANCE.zombie.waves;
  let cur = waves[0] as WaveDef;
  for (const w of waves) if (nightT >= w.from) cur = w;
  return cur;
}

/** 보스 구간인가 */
export const isBossTime = (nightT: number): boolean => nightT >= BALANCE.zombie.bossAtSec;

function startWarning(f: ZombieFlow): void {
  f.mode = 'warning';
  f.t = 0;
  f.enabled = true;
  f.autoDone = true;
  f.openIn = -1;
  f.runs += 1;
}

/** 퍼레이드 불꽃 피날레가 시작됐다 — 조금 뒤 자동으로 연다 */
export function paradeEnded(f: ZombieFlow): void {
  if (f.mode === 'off' && !f.autoDone && f.openIn < 0) f.openIn = BALANCE.zombie.autoOpenDelaySec;
}

/** Z 키 */
export function pressToggle(f: ZombieFlow, phase: Phase, netOn: boolean): ToggleResult {
  if (f.mode === 'dawn') return 'none';
  if (isActive(f)) {
    f.mode = 'off';
    f.t = 0;
    f.enabled = false;
    return 'abort';
  }
  if (phase === 'night') {
    if (netOn) return 'net';
    startWarning(f);
    return 'start';
  }
  f.enabled = !f.enabled;
  return f.enabled ? 'enable' : 'disable';
}

/** 새벽 시작(보스를 쓰러뜨렸거나 시간이 다 됐을 때) */
export function beginDawn(f: ZombieFlow): void {
  if (f.mode !== 'night') return;
  f.mode = 'dawn';
  f.t = 0;
}

/** 결과 카드를 닫는다(카드가 뜬 뒤에만) */
export function dismissCard(f: ZombieFlow): boolean {
  if (f.mode !== 'dawn' || f.t < BALANCE.zombie.dawn.cardMinSec) return false;
  f.mode = 'off';
  f.t = 0;
  return true;
}

/** 시간 진행. 상태가 바뀌면 그 단계를 돌려준다 */
export function tickFlow(f: ZombieFlow, dtSec: number, phase: Phase, netOn: boolean): FlowStep {
  const Z = BALANCE.zombie;
  const night = phase === 'night';
  if (night !== f.wasNight) {
    f.autoDone = false;
    f.openIn = -1;
    f.sinceNight = 0;
  }
  f.wasNight = night;
  if (!night) f.openIn = -1;

  // 저녁이 아니거나 온라인에 붙으면 판은 안전하게 끝낸다
  if (f.mode !== 'off' && (!night || netOn)) {
    f.mode = 'off';
    f.t = 0;
    return 'abort';
  }

  if (f.mode === 'off') {
    if (!night) return null;
    f.sinceNight += dtSec;
    if (f.enabled && !f.autoDone && f.openIn < 0 && f.sinceNight >= Z.autoOpenFallbackSec) f.openIn = 0;
    if (f.openIn >= 0) {
      f.openIn -= dtSec;
      if (f.openIn <= 0) {
        f.openIn = -1;
        if (f.enabled && !netOn) {
          startWarning(f);
          return 'start';
        }
      }
    }
    return null;
  }

  f.t += dtSec;
  if (f.mode === 'warning') {
    if (f.t >= Z.warningSec) {
      f.mode = 'night';
      f.t = 0;
      return 'night';
    }
    return null;
  }
  if (f.mode === 'night') {
    if (f.t >= Z.nightSec) {
      beginDawn(f);
      return 'dawn';
    }
    return null;
  }
  // dawn: 카드를 안 닫아도 오래 두면 낮으로 돌아간다
  if (f.t >= Z.dawn.cardMaxSec) {
    f.mode = 'off';
    f.t = 0;
    return 'end';
  }
  return null;
}
