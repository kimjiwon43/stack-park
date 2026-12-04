// 모델 제작 헬퍼. 좌표는 복셀 단위(데이터라서 숫자 리터럴 허용).
import type { VoxelColor } from '../../config/palette';
import type { Builder } from '../voxel';

/** 반지름이 z0 에서 r0, z1 에서 r1 로 줄어드는 원뿔(채움) */
export function cone(b: Builder, cx: number, cy: number, z0: number, z1: number, r0: number, r1: number, c: VoxelColor): void {
  const n = Math.max(1, z1 - z0);
  for (let z = z0; z <= z1; z++) b.cylinder(cx, cy, z, z, r0 + ((r1 - r0) * (z - z0)) / n, c);
}

/** 한 층짜리 고리 (rIn < r <= rOut) */
export function ring(b: Builder, cx: number, cy: number, z: number, rIn: number, rOut: number, c: VoxelColor): void {
  for (let y = Math.floor(cy - rOut); y <= Math.ceil(cy + rOut); y++)
    for (let x = Math.floor(cx - rOut); x <= Math.ceil(cx + rOut); x++) {
      const d2 = (x - cx) ** 2 + (y - cy) ** 2;
      if (d2 <= rOut * rOut && d2 > rIn * rIn) b.set(x, y, z, c);
    }
}

/** 결정적 의사난수(0..n-1). 꽃점·무늬용 */
export const hash = (x: number, y: number, z: number, n: number): number =>
  (((x * 73856093) ^ (y * 19349663) ^ (z * 83492791)) >>> 0) % n;

/** 중심 기준 각도(0..1 바퀴) */
export const turn = (x: number, y: number, cx: number, cy: number): number => {
  const a = Math.atan2(y - cy, x - cx) / (Math.PI * 2);
  return a < 0 ? a + 1 : a;
};

/** 배열 원소 꺼내기(noUncheckedIndexedAccess 대응). 범위 밖이면 제작 실수이므로 던진다 */
export function pick<T>(arr: readonly T[], i: number): T {
  const v = arr[i];
  if (v === undefined) throw new Error(`model data: index ${i} out of range`);
  return v;
}
