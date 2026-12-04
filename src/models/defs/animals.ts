// 동물 목장: 사슴 · 양 · 염소. 우리 안에 서 있는 모습(정면 +y, 발 z=0).
import type { VoxelColor } from '../../config/palette';
import { createBuilder, still, type Builder, type ModelDef } from '../voxel';

/** 네 발: 몸통 아래에서 바닥까지 */
function legs(b: Builder, xs: readonly number[], ys: readonly number[], z0: number, z1: number, c: VoxelColor, hoof: VoxelColor): void {
  for (const x of xs)
    for (const y of ys) {
      b.box(x, y, z0, x + 1, y + 1, z1, c);
      b.box(x, y, z0, x + 1, y + 1, z0, hoof);
    }
}

export const deer = (): ModelDef => {
  const b = createBuilder(18, 12, 24);
  legs(b, [3, 13], [3, 8], 0, 7, 'brown', 'darkBrown');
  // 몸통 + 밝은 배
  b.box(2, 2, 7, 15, 9, 14, 'brown');
  b.box(4, 3, 7, 13, 8, 7, 'sand');
  // 목 · 머리
  b.box(7, 8, 14, 11, 10, 19, 'brown');
  b.box(5, 9, 19, 13, 11, 22, 'brown');
  b.box(6, 10, 20, 12, 11, 22, 'sand'); // 주둥이
  b.box(6, 11, 21, 7, 11, 21, 'outline'); // 눈
  b.box(11, 11, 21, 12, 11, 21, 'outline');
  b.box(7, 11, 22, 11, 12, 22, 'darkBrown'); // 코
  // 귀
  for (const x of [4, 13]) b.box(x, 9, 21, x + 1, 10, 22, 'brown');
  // 뿔(가지)
  for (const x of [5, 12]) {
    b.box(x, 9, 22, x, 9, 23, 'cream');
    b.box(x, 8, 23, x, 8, 23, 'cream');
    b.box(x > 8 ? x + 1 : x - 1, 9, 23, x > 8 ? x + 1 : x - 1, 9, 23, 'cream');
  }
  // 꼬리
  b.box(8, 1, 13, 10, 2, 14, 'cream');
  b.box(8, 0, 13, 10, 0, 13, 'white');
  return still(b.build());
};

export const sheep = (): ModelDef => {
  const b = createBuilder(16, 14, 16);
  legs(b, [3, 11], [3, 9], 0, 4, 'darkBrown', 'darkBrown');
  // 복슬복슬한 몸통
  b.sphere(8, 7, 9, 5.4, 'cream');
  b.sphere(5, 6, 10, 2.6, 'white');
  b.sphere(11, 8, 9, 2.4, 'white');
  b.sphere(8, 5, 11, 2.2, 'white');
  // 얼굴(앞쪽, 회색) + 볼
  b.box(5, 11, 8, 10, 13, 12, 'gray');
  b.box(6, 12, 11, 9, 13, 13, 'black');
  b.box(6, 13, 12, 6, 13, 12, 'outline');
  b.box(9, 13, 12, 9, 13, 12, 'outline');
  b.box(7, 12, 13, 8, 12, 13, 'pink');
  // 축 처진 귀
  for (const x of [4, 11]) b.box(x, 11, 9, x, 12, 10, 'gray');
  // 꼬리
  b.sphere(8, 2, 10, 1.6, 'white');
  return still(b.build());
};

export const goat = (): ModelDef => {
  const b = createBuilder(16, 12, 20);
  legs(b, [3, 11], [3, 8], 0, 6, 'cream', 'darkBrown');
  // 몸통
  b.box(2, 2, 6, 13, 9, 12, 'cream');
  b.box(4, 3, 6, 11, 8, 6, 'white');
  // 목 · 머리
  b.box(5, 8, 12, 10, 10, 16, 'cream');
  b.box(4, 9, 15, 11, 11, 18, 'white');
  b.box(5, 10, 17, 10, 11, 18, 'cream'); // 주둥이
  b.box(5, 11, 17, 6, 11, 17, 'outline');
  b.box(9, 11, 17, 10, 11, 17, 'outline');
  b.box(7, 10, 18, 8, 10, 18, 'pink'); // 코
  // 뿔(뒤로 휘어짐) + 수염
  for (const x of [4, 10]) {
    b.box(x, 9, 18, x, 9, 19, 'gray');
    b.box(x, 8, 19, x, 8, 19, 'gray');
  }
  b.box(6, 10, 15, 9, 10, 15, 'white');
  b.box(7, 10, 14, 8, 10, 14, 'white');
  // 귀
  for (const x of [2, 11]) b.box(x, 10, 16, x + 1, 10, 17, 'cream');
  return still(b.build());
};
