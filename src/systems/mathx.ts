// 작은 수학 도우미. 순수 함수.
import { MATH } from '../config/balance';

export const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v));
export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;

/** (-π, π] 로 접는다 */
export function wrapAngle(a: number): number {
  let r = a % MATH.tau;
  if (r > MATH.pi) r -= MATH.tau;
  if (r < -MATH.pi) r += MATH.tau;
  return r;
}

/** 지수 보간 계수(프레임 독립) */
export const ease = (rate: number, dt: number): number => 1 - Math.exp(-rate * dt);
export const approach = (cur: number, target: number, rate: number, dt: number): number => cur + (target - cur) * ease(rate, dt);
export const approachAngle = (cur: number, target: number, rate: number, dt: number): number =>
  cur + wrapAngle(target - cur) * ease(rate, dt);

/** 모델 정면(+y 로컬)이 (dx,dy) 를 보게 하는 yaw. rotate(yaw)·R(yaw)(0,1) = (-sin, cos) */
export const facingYaw = (dx: number, dy: number): number => Math.atan2(-dx, dy);

/** 화면(카메라) 기준 입력 → 월드 방향. 화면 위 = (0,-1). */
export function screenToWorld(ix: number, iy: number, camYaw: number): { x: number; y: number } {
  const c = Math.cos(camYaw);
  const s = Math.sin(camYaw);
  return { x: ix * c - iy * s, y: ix * s + iy * c };
}
