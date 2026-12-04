// 원형 충돌: 정적 원들에서 밀어내기 + 경계 클램프.
import { BALANCE } from '../config/balance';
export interface Circle {
  readonly x: number;
  readonly y: number;
  readonly r: number;
}
export interface Pos {
  x: number;
  y: number;
}
export interface Bounds {
  readonly x0: number;
  readonly y0: number;
  readonly x1: number;
  readonly y1: number;
}

/** 서로 겹친 원이 여럿일 때를 위한 반복 횟수 */
const PASSES = BALANCE.collision.passes;

export function resolveCircles(p: Pos, radius: number, circles: readonly Circle[]): void {
  for (let pass = 0; pass < PASSES; pass++) {
    for (const c of circles) {
      const dx = p.x - c.x;
      const dy = p.y - c.y;
      const min = c.r + radius;
      const d2 = dx * dx + dy * dy;
      if (d2 >= min * min) continue;
      const d = Math.sqrt(d2);
      if (d === 0) {
        p.x = c.x + min;
        continue;
      }
      p.x = c.x + (dx / d) * min;
      p.y = c.y + (dy / d) * min;
    }
  }
}

export function clampBounds(p: Pos, radius: number, b: Bounds): void {
  p.x = Math.min(b.x1 - radius, Math.max(b.x0 + radius, p.x));
  p.y = Math.min(b.y1 - radius, Math.max(b.y0 + radius, p.y));
}
