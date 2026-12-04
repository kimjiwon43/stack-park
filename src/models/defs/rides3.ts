// 놀이기구 3: 회전 비행기(아이들이 타는 비행기 스피너). 오리지널 디자인.
import type { VoxelColor } from '../../config/palette';
import { createBuilder, still, type Builder, type ModelDef } from '../voxel';
import { ring, turn } from './util';

const TAU = Math.PI * 2;
const PLANE_COLORS: readonly VoxelColor[] = ['pink', 'mint', 'yellow', 'sky', 'lavender', 'coral'];

/** 비행기 한 대: 동체 + 주날개 + 꼬리 + 조종석 + 프로펠러. (r, t) 는 중심에서의 반경·접선 위치 */
function plane(b: Builder, cx: number, cy: number, r: number, t: number, ang: number, col: VoxelColor): void {
  const rx = Math.cos(ang);
  const ry = Math.sin(ang);
  const px = (dr: number, dt: number): number => cx + rx * (r + dr) - ry * (t + dt);
  const py = (dr: number, dt: number): number => cy + ry * (r + dr) + rx * (t + dt);
  // 동체(접선 방향으로 길다): z 6..10
  for (let dt = -3; dt <= 3; dt++)
    for (let z = 6; z <= 10; z++) {
      const taper = Math.abs(dt) >= 3 ? 0 : 1;
      if (!taper) continue;
      for (let du = -1; du <= 1; du++) b.set(px(du, dt), py(du, dt), z, z === 10 ? 'white' : col);
    }
  // 주날개: 동체 가운데에서 양옆으로
  for (let du = -3.5; du <= 3.5; du++) for (const dt of [-0.5, 0.5]) b.set(px(du, dt), py(du, dt), 8, 'white');
  for (const du of [-3.5, 3.5]) for (const dt of [-0.5, 0.5]) b.set(px(du, dt), py(du, dt), 9, 'pinkGlow');
  // 꼬리날개(뒤쪽 위로 솟음)
  for (let du = -1; du <= 1; du++) for (let z = 11; z <= 13; z++) b.set(px(du, -3), py(du, -3), z, 'white');
  for (let dt = -2; dt <= -1; dt++) b.set(px(0, dt), py(0, dt), 12, 'pinkGlow');
  // 조종석(위에서 보임) + 얼굴
  for (let du = -1; du <= 1; du++) for (let dt = 0; dt <= 1; dt++) b.set(px(du, dt), py(du, dt), 11, 'cyanGlow');
  b.set(px(0, 2), py(0, 2), 9, 'lampGlow');
  // 프로펠러(앞)
  for (const du of [-1, 1]) b.set(px(du, 4), py(du, 4), 8, 'silver');
  b.set(px(0, 4), py(0, 4), 9, 'cyanGlow');
}

export const airplaneSpinner = (): ModelDef => {
  const b = createBuilder(44, 44, 18);
  const c = 21.5;
  // 바닥 원판 + 중앙 기둥
  b.cylinder(c, c, 0, 1, 9, 'sky');
  ring(b, c, c, 1, 7.5, 9, 'cyanGlow');
  b.cylinder(c, c, 2, 12, 3, 'silver');
  b.paint((_x, _y, z) => z >= 2 && z <= 12 && z % 3 === 0, 'pink');
  // 허브 + 꼭대기
  b.cylinder(c, c, 13, 14, 4.5, 'navy');
  ring(b, c, c, 14, 3.5, 4.5, 'yellow');
  b.sphere(c, c, 16, 2.6, 'hotPink');
  b.box(c - 0.5, c - 0.5, 18, c + 0.5, c + 0.5, 18, 'lampGlow');
  b.paint((x, y, z) => z === 13 && Math.hypot(x - c, y - c) > 3.6 && Math.floor(turn(x, y, c, c) * 16) % 2 === 0, 'cyanGlow');
  // 팔 6개 + 비행기 6대
  for (let k = 0; k < 6; k++) {
    const ang = (k / 6) * TAU + Math.PI / 6;
    const rx = Math.cos(ang);
    const ry = Math.sin(ang);
    for (let r = 4; r <= 15.5; r += 0.5) {
      b.set(c + rx * r, c + ry * r, 12, 'white');
      b.set(c + rx * r, c + ry * r, 11, 'steel');
    }
    plane(b, c, c, 17.5, 0, ang, PLANE_COLORS[k] ?? 'pink');
  }
  return still(b.build());
};
