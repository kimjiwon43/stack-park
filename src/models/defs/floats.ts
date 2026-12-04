// 퍼레이드 꽃차: 바퀴 달린 받침 + 거대한 케이크/별. 전구는 *Glow 색.
import type { VoxelColor } from '../../config/palette';
import { createBuilder, still, type Builder, type ModelDef } from '../voxel';
import { pick, ring } from './util';

const CANDLES: ReadonlyArray<readonly [number, number]> = [[5, 11], [15, 11], [10, 16], [10, 6]];
const W = 20;
const D = 22;

/** 받침판 + 바퀴 4개 + 가장자리 전구 */
function chassis(b: Builder, deck: VoxelColor, trim: VoxelColor): void {
  for (const x of [0, 18])
    for (const y of [2, 16]) b.box(x, y, 0, x + 1, y + 3, 3, 'darkBrown').box(x, y + 1, 1, x, y + 2, 2, 'gray');
  b.box(1, 1, 3, 18, 20, 4, deck);
  b.box(1, 1, 4, 18, 20, 4, trim);
  b.box(2, 2, 4, 17, 19, 4, deck);
  b.paint((x, y, z) => z === 4 && (x === 1 || x === 18 || y === 1 || y === 20) && (x + y) % 2 === 0, 'lampGlow');
}

export function floatCake(): ModelDef {
  const b = createBuilder(W, D, 26);
  chassis(b, 'pink', 'white');
  const cx = 10;
  const cy = 11;
  b.cylinder(cx, cy, 5, 9, 8, 'pink');
  b.cylinder(cx, cy, 10, 14, 6, 'white');
  b.cylinder(cx, cy, 15, 18, 4, 'pink');
  ring(b, cx, cy, 9, 6.5, 8, 'white');
  ring(b, cx, cy, 14, 4.5, 6, 'pink');
  ring(b, cx, cy, 18, 2.5, 4, 'white');
  b.paint((x, y, z) => z >= 5 && z <= 8 && (x + y) % 4 === 0 && (x - cx) ** 2 + (y - cy) ** 2 > 40, 'white');
  b.paint((x, y, z) => z >= 10 && z <= 13 && (x + y) % 3 === 0 && (x - cx) ** 2 + (y - cy) ** 2 > 22, 'pink');
  // 딸기와 초
  b.sphere(cx, cy, 20, 2, 'red');
  b.set(cx, cy, 22, 'leaf');
  for (const [x, y] of CANDLES) {
    b.box(x, y, 19, x, y, 21, 'white');
    b.set(x, y, 22, 'orangeGlow');
  }
  return still(b.build());
}

export function floatStar(): ModelDef {
  const b = createBuilder(W, D, 32);
  chassis(b, 'purple', 'lavender');
  const cx = 10;
  const cz = 19;
  const rOut = 10;
  const rIn = 4.4;
  const pts: Array<[number, number]> = [];
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const r = i % 2 === 0 ? rOut : rIn;
    pts.push([cx + Math.cos(a) * r, cz - Math.sin(a) * r]);
  }
  const inPoly = (px: number, pz: number): boolean => {
    let inside = false;
    for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
      const [xi, zi] = pick(pts, i);
      const [xj, zj] = pick(pts, j);
      if (zi > pz !== zj > pz && px < ((xj - xi) * (pz - zi)) / (zj - zi) + xi) inside = !inside;
    }
    return inside;
  };
  b.box(8, 9, 5, 11, 12, 10, 'lavender');
  // 별 판(두께 4) — x-z 평면, 정면 +y
  for (let z = 9; z < 32; z++) for (let x = 0; x < W; x++) if (inPoly(x, z)) b.box(x, 9, z, x, 12, z, 'yellow');
  const edge = (x: number, z: number): boolean =>
    inPoly(x, z) && !(inPoly(x - 1, z) && inPoly(x + 1, z) && inPoly(x, z - 1) && inPoly(x, z + 1));
  b.paint((x, y, z) => y === 12 && z > 8 && edge(x, z) && (x + z) % 2 === 0, 'lampGlow');
  b.paint((x, y, z) => y === 12 && (x - cx) ** 2 + (z - cz) ** 2 <= 2, 'orange');
  // 눈·볼
  b.set(8, 12, 20, 'outline').set(12, 12, 20, 'outline');
  b.set(7, 12, 18, 'pink').set(13, 12, 18, 'pink').set(10, 12, 18, 'red');
  // 작은 별 장식 두 개
  b.box(2, 11, 6, 2, 11, 8, 'pink').box(17, 11, 6, 17, 11, 8, 'mint');
  b.set(1, 11, 7, 'pink').set(3, 11, 7, 'pink').set(16, 11, 7, 'mint').set(18, 11, 7, 'mint');
  return still(b.build());
}
