// 플레이어 모드 상태 머신: walking | riding(rideId, phase). 탑승 중에는 이동 입력을 무시한다.
import { BALANCE, type RideKind } from '../config/balance';

export type { RideKind };

export type RidePhase = 'boarding' | 'riding' | 'alighting';

export type PlayerMode =
  | { readonly kind: 'walking' }
  /** 테이블에 앉아 먹는 중(이동 입력을 무시한다) */
  | { readonly kind: 'eating'; readonly t: number }
  /** 정원이 차서 줄을 서는 중(Space 를 누르면 줄에서 빠진다) */
  | {
      readonly kind: 'queuing';
      readonly rideId: string;
      readonly ride: RideKind;
      /** 대기 줄 칸 번호 */
      readonly slot: number;
      readonly t: number;
    }
  | {
      readonly kind: 'riding';
      readonly rideId: string;
      readonly ride: RideKind;
      readonly phase: RidePhase;
      /** 현재 phase 안에서 흐른 시간(초) */
      readonly t: number;
      /** riding phase 에서 흐른 시간(초) — 한 바퀴 진행 계산용 */
      readonly rideT: number;
    };

export type RideEvent = 'seated' | 'alightStart' | 'landed';

export const walking = (): PlayerMode => ({ kind: 'walking' });

/** 카운터에서 주문해 테이블에 앉는다 */
export const eatingMode = (): PlayerMode => ({ kind: 'eating', t: 0 });

export const queueMode = (rideId: string, ride: RideKind, slot: number): PlayerMode => ({
  kind: 'queuing',
  rideId,
  ride,
  slot,
  t: 0,
});

export function board(mode: PlayerMode, rideId: string, ride: RideKind): PlayerMode {
  if (mode.kind !== 'walking' && mode.kind !== 'queuing') return mode;
  return { kind: 'riding', rideId, ride, phase: 'boarding', t: 0, rideT: 0 };
}

/** Space: 탑승 중(riding phase)이면 내리기 시작 */
export function requestAlight(mode: PlayerMode): PlayerMode {
  if (mode.kind !== 'riding' || mode.phase !== 'riding') return mode;
  return { ...mode, phase: 'alighting', t: 0 };
}

export function tickMode(mode: PlayerMode, dtSec: number): { mode: PlayerMode; event: RideEvent | null } {
  if (mode.kind === 'eating') {
    const t = mode.t + dtSec;
    const total = BALANCE.food.sitSec + BALANCE.food.eatSec + BALANCE.food.standSec;
    return t >= total ? { mode: walking(), event: null } : { mode: { kind: 'eating', t }, event: null };
  }
  if (mode.kind === 'queuing') return { mode: { kind: 'queuing', rideId: mode.rideId, ride: mode.ride, slot: mode.slot, t: mode.t + dtSec }, event: null };
  if (mode.kind !== 'riding') return { mode, event: null };
  const cfg = BALANCE.rides[mode.ride];
  const t = mode.t + dtSec;
  if (mode.phase === 'boarding') {
    if (t >= cfg.boardSec) return { mode: { ...mode, phase: 'riding', t: 0, rideT: 0 }, event: 'seated' };
    return { mode: { ...mode, t }, event: null };
  }
  if (mode.phase === 'riding') {
    const rideT = mode.rideT + dtSec;
    if (rideT >= cfg.rideSec) return { mode: { ...mode, phase: 'alighting', t: 0, rideT }, event: 'alightStart' };
    return { mode: { ...mode, t, rideT }, event: null };
  }
  if (t >= cfg.alightSec) return { mode: walking(), event: 'landed' };
  return { mode: { ...mode, t }, event: null };
}

export const canMove = (mode: PlayerMode): boolean => mode.kind === 'walking';

/** 이동 입력은 걷는 중에만 통한다 */
export function gatedMove(mode: PlayerMode, ix: number, iy: number): { x: number; y: number } {
  return canMove(mode) ? { x: ix, y: iy } : { x: 0, y: 0 };
}

/** 탑승 한 바퀴 진행 0~1 */
export function rideProgress(mode: PlayerMode): number {
  if (mode.kind !== 'riding') return 0;
  return Math.min(1, mode.rideT / BALANCE.rides[mode.ride].rideSec);
}
