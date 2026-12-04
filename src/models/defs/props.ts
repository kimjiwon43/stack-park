// 소품: 나무, 덤불, 꽃밭, 가로등, 벤치, 울타리, 분수, 풍선, 솜사탕.
import type { VoxelColor } from '../../config/palette';
import { createBuilder, still, type ModelDef } from '../voxel';
import { hash, pick, ring } from './util';

export function tree(): ModelDef {
  const b = createBuilder(14, 14, 22);
  b.cylinder(6.5, 6.5, 0, 8, 1.6, 'brown');
  b.box(5, 5, 0, 8, 8, 0, 'darkBrown');
  b.sphere(6.5, 6.5, 14, 6, 'leaf');
  b.sphere(3.8, 6.5, 11, 3.8, 'leaf');
  b.sphere(9.2, 6.5, 11, 3.8, 'leaf');
  b.sphere(6.5, 9.5, 11, 3.5, 'leaf');
  b.sphere(6.5, 3.8, 11, 3.5, 'leaf');
  // 아래쪽은 그늘색, 꽃 점
  b.paint((_x, _y, z) => z >= 8 && z <= 10, 'darkLeaf');
  b.paint((x, y, z) => z > 10 && hash(x, y, z, 19) === 0, 'pink');
  b.paint((x, y, z) => z > 10 && hash(x, y, z, 31) === 3, 'yellow');
  return still(b.build());
}

export function bush(): ModelDef {
  const b = createBuilder(8, 8, 6);
  b.sphere(4, 4, 2.6, 3.8, 'leaf');
  b.sphere(2, 4, 2, 2.2, 'leaf').sphere(6, 4, 2, 2.2, 'leaf');
  b.paint((_x, _y, z) => z <= 1, 'darkLeaf');
  b.paint((x, y, z) => z >= 2 && hash(x, y, z, 7) === 1, 'pink');
  b.set(4, 4, 5, 'leaf');
  return still(b.build());
}

export function flowerBed(): ModelDef {
  // 둥근 꽃 덤불: 평평한 잎 윗면 위에 2x2 꽃송이를 흩뿌린다(1px 낱알은 층 오프셋 때문에 체크무늬로 보임)
  const b = createBuilder(12, 12, 5);
  const blossoms: readonly VoxelColor[] = ['pink', 'yellow', 'white', 'lavender', 'hotPink'];
  b.cylinder(5.5, 5.5, 0, 0, 5.6, 'brown');
  b.cylinder(5.5, 5.5, 1, 2, 5.2, 'darkLeaf');
  b.cylinder(5.5, 5.5, 3, 3, 4.6, 'leaf');
  const spots: readonly (readonly [number, number])[] = [[2, 3], [6, 2], [4, 6], [8, 5], [2, 7], [7, 8], [5, 4]];
  spots.forEach(([x, y], i) => {
    const c = pick(blossoms, i % blossoms.length);
    b.box(x, y, 3, x + 1, y + 1, 3, c).set(x, y, 4, c).set(x + 1, y + 1, 4, 'white');
  });
  return still(b.build());
}

export function lamp(): ModelDef {
  const b = createBuilder(4, 4, 18);
  b.box(0, 0, 0, 3, 3, 1, 'darkBrown');
  b.box(1, 1, 2, 2, 2, 11, 'gray');
  b.box(1, 1, 5, 2, 2, 5, 'pink');
  b.box(0, 0, 12, 3, 3, 15, 'lampGlow');
  b.box(0, 0, 16, 3, 3, 16, 'pink');
  b.box(1, 1, 17, 2, 2, 17, 'lavender');
  return still(b.build());
}

export function bench(): ModelDef {
  const b = createBuilder(12, 5, 7);
  for (const x of [0, 10]) b.box(x, 0, 0, x + 1, 4, 1, 'white');
  b.box(0, 1, 2, 11, 4, 3, 'brown');
  b.box(0, 1, 3, 11, 4, 3, 'peach');
  b.box(0, 0, 3, 11, 0, 6, 'brown');
  b.box(0, 0, 6, 11, 0, 6, 'pink');
  b.paint((x, y, z) => y === 0 && z === 4 && x % 3 === 1, 'peach');
  b.box(0, 0, 3, 0, 4, 4, 'white').box(11, 0, 3, 11, 4, 4, 'white');
  return still(b.build());
}

export function fence(): ModelDef {
  const b = createBuilder(12, 2, 6);
  b.box(0, 0, 1, 11, 1, 1, 'pink').box(0, 0, 3, 11, 1, 3, 'pink');
  for (let x = 0; x < 12; x++) {
    if (x % 3 === 2) continue;
    b.box(x, 0, 0, x, 1, 4, 'white');
    if (x % 3 === 0) b.set(x, 0, 5, 'white').set(x, 1, 5, 'white');
  }
  return still(b.build());
}

const STREAMS: ReadonlyArray<readonly [number, number]> = [[4.6, 0], [-4.6, 0], [0, 4.6], [0, -4.6]];

export function fountain(): ModelDef {
  const b = createBuilder(24, 24, 13);
  const c = 11.5;
  b.cylinder(c, c, 0, 2, 11.5, 'white');
  ring(b, c, c, 3, 9.5, 11.5, 'pink');
  b.cylinder(c, c, 2, 2, 9.5, 'sky');
  b.paint((x, y, z) => z === 2 && hash(x, y, 3, 9) === 0, 'white');
  b.paint((x, y, z) => z <= 1 && Math.floor(((x + y) % 6) / 3) === 0 && (x - c) ** 2 + (y - c) ** 2 > 90, 'lavender');
  // 기둥과 윗 그릇
  b.cylinder(c, c, 3, 6, 1.8, 'pink');
  b.cylinder(c, c, 7, 7, 5.5, 'white');
  ring(b, c, c, 8, 4.4, 5.5, 'pink');
  b.cylinder(c, c, 7, 7, 4.4, 'sky');
  b.cylinder(c, c, 8, 10, 1.2, 'white');
  b.sphere(c, c, 11, 1.6, 'sky');
  b.set(c, c, 12, 'white');
  // 흘러내리는 물줄기
  for (const [dx, dy] of STREAMS) b.box(c + dx, c + dy, 3, c + dx, c + dy, 6, 'sky');
  return still(b.build());
}

/** 동물 농장 먹이통: 나무 통 + 건초 + 당근 */
export function feedBucket(): ModelDef {
  const b = createBuilder(12, 12, 12);
  b.cylinder(5.5, 5.5, 0, 5, 4.4, 'brown');
  b.paint((_x, _y, z) => z === 0 || z === 5, 'darkBrown');
  b.paint((x, _y, z) => z > 0 && z < 5 && (x === 1 || x === 10), 'darkBrown');
  b.sphere(5.5, 5.5, 8, 3.6, 'sand');
  b.paint((x, y, z) => z >= 7 && hash(x, y, z, 5) === 0, 'yellow');
  b.box(7, 4, 7, 7, 5, 10, 'orange');
  b.set(7, 4, 11, 'leaf');
  return still(b.build());
}

export function balloon(): ModelDef {
  const b = createBuilder(5, 5, 14);
  b.sphere(2, 2, 10.5, 2.6, 'red');
  b.set(2, 2, 7, 'darkBrown');
  b.set(1, 1, 12, 'white');
  for (let z = 0; z <= 6; z++) b.set(2, 2, z, 'white');
  return still(b.build());
}

export function cottonCandy(): ModelDef {
  const b = createBuilder(4, 4, 8);
  b.box(2, 2, 0, 2, 2, 3, 'white');
  b.sphere(2, 2, 5, 2.2, 'pinkGlow');
  b.set(1, 1, 7, 'white');
  return still(b.build());
}
