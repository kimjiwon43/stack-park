// 놀이기구 정원과 대기 줄 자리 계산(게임·바닥 그림·HUD 공용).
import { BALANCE, RIDE_SEATS, type RideKind } from '../config/balance';

/** 한 번에 탈 수 있는 인원 */
export const rideSeats = (kind: RideKind): number => RIDE_SEATS[kind].seats;

/** 줄 설 수 있는 칸 수 */
export const queueLength = (kind: RideKind): number => RIDE_SEATS[kind].queue;

/** 줄이 놓이는 놀이기구 정보(배치 데이터면 충분하다) */
export interface QueueRide {
  readonly x: number;
  readonly y: number;
  readonly r: number;
}

/** 대기 줄 i번째 칸의 좌표 */
export function queueSlot(ride: QueueRide, kind: RideKind, i: number): { x: number; y: number } {
  const cfg = RIDE_SEATS[kind];
  const dir = cfg.dir;
  const d = ride.r + (cfg.pad ?? BALANCE.queue.startPad) + i * BALANCE.queue.gap;
  return { x: ride.x + Math.cos(dir) * d, y: ride.y + Math.sin(dir) * d };
}

/** 줄의 모든 칸 */
export function queueSlots(ride: QueueRide, kind: RideKind): { x: number; y: number }[] {
  return Array.from({ length: queueLength(kind) }, (_, i) => queueSlot(ride, kind, i));
}
