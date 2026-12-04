// 중앙 랜드마크: 성, 입구 아치.
import type { VoxelColor } from '../../config/palette';
import { createBuilder, still, type Builder, type ModelDef } from '../voxel';
import { cone, ring } from './util';

/** 탑: 원기둥 + 원뿔 지붕 + 앞면 창문 */
function tower(b: Builder, cx: number, cy: number, r: number, h: number, body: VoxelColor, roof: VoxelColor, roofH: number): void {
  b.cylinder(cx, cy, 0, h, r, body);
  ring(b, cx, cy, h, r - 2, r + 0.5, 'white');
  cone(b, cx, cy, h + 1, h + roofH, r + 1.5, 0.5, roof);
  b.paint((x, y, z) => z > h && Math.floor(((x + y) / 2) % 2) === 0 && z % 2 === 0, 'white');
  // 앞면 창 (표면 칸만)
  b.paint((x, y, z) => x === cx && y === cy + r && (z === h - 7 || z === h - 6 || z === h - 5) && z < h, 'lampGlow');
}

export function castle(): ModelDef {
  const b = createBuilder(48, 48, 56);
  // 성벽 본체
  b.box(10, 10, 0, 37, 37, 14, 'pink');
  b.box(10, 10, 9, 37, 37, 9, 'white');
  b.box(10, 10, 15, 37, 37, 15, 'white');
  // 흉벽(톱니)
  for (let x = 10; x <= 37; x += 4) {
    b.box(x, 36, 16, x + 1, 37, 17, 'pink');
    b.box(x, 10, 16, x + 1, 11, 17, 'pink');
  }
  for (let y = 10; y <= 37; y += 4) {
    b.box(10, y, 16, 11, y + 1, 17, 'pink');
    b.box(36, y, 16, 37, y + 1, 17, 'pink');
  }
  // 대문 (둥근 아치)
  b.box(21, 37, 0, 26, 37, 6, 'purple');
  b.box(22, 37, 7, 25, 37, 8, 'purple');
  b.box(20, 37, 0, 20, 37, 8, 'white').box(27, 37, 0, 27, 37, 8, 'white').box(21, 37, 9, 26, 37, 9, 'white');
  b.set(25, 37, 3, 'yellow');
  // 성벽 창문 3개
  for (const x of [14, 32]) b.box(x, 37, 5, x + 1, 37, 8, 'lampGlow');
  b.box(16, 37, 12, 17, 37, 13, 'pinkGlow').box(30, 37, 12, 31, 37, 13, 'pinkGlow');
  // 모서리 탑 4개
  tower(b, 8, 8, 6, 24, 'lavender', 'purple', 12);
  tower(b, 40, 8, 6, 24, 'pink', 'purple', 12);
  tower(b, 8, 40, 6, 24, 'pink', 'red', 12);
  tower(b, 40, 40, 6, 24, 'lavender', 'red', 12);
  // 중앙 탑(가장 높게)
  tower(b, 24, 24, 8, 32, 'pink', 'purple', 15);
  b.box(24, 24, 48, 24, 24, 53, 'darkBrown');
  b.box(25, 24, 51, 28, 24, 53, 'yellow');
  b.set(25, 24, 52, 'orange');
  // 중앙 탑 둘레 창 (앞)
  b.box(23, 32, 20, 24, 32, 23, 'pinkGlow');
  return still(b.build());
}

export function gate(): ModelDef {
  const b = createBuilder(40, 8, 40);
  // 기둥 두 개(줄무늬) + 구슬 머리. 가운데 x8..31 은 비워 둔다
  for (const cx of [3.5, 35.5]) {
    b.cylinder(cx, 3.5, 0, 22, 3.5, 'white');
    b.cylinder(cx, 3.5, 0, 1, 3.5, 'pink');
    b.sphere(cx, 3.5, 24, 3.4, 'yellow');
  }
  b.paint((_x, _y, z) => z >= 2 && z <= 21 && z % 4 < 2, 'pink');
  b.box(0, 0, 2, 7, 7, 3, 'lavender');
  b.box(32, 0, 2, 39, 7, 3, 'lavender');
  // 아치 보
  b.box(4, 2, 22, 35, 5, 25, 'pink');
  b.box(4, 2, 22, 35, 5, 22, 'white');
  // 둥근 간판
  const sx = 19.5;
  const sz = 30;
  const inEllipse = (x: number, z: number, k: number): boolean => ((x - sx) / (11 * k)) ** 2 + ((z - sz) / (8 * k)) ** 2 <= 1;
  for (let z = 23; z < 40; z++)
    for (let x = 6; x < 34; x++)
      if (inEllipse(x, z, 1)) b.box(x, 2, z, x, 5, z, inEllipse(x, z, 0.78) ? 'cream' : 'yellow');
  // 별 모양 장식과 전구
  b.paint((x, y, z) => y === 5 && inEllipse(x, z, 1) && !inEllipse(x, z, 0.9) && (x + z) % 2 === 0, 'lampGlow');
  b.paint((x, y, z) => y === 5 && inEllipse(x, z, 0.78) && (Math.abs(x - 19.5) <= 1.5 && Math.abs(z - 30) <= 1.5), 'pink');
  b.paint((x, y, z) => y === 5 && (x === 12 || x === 27) && z === 30, 'pinkGlow');
  b.paint((x, y, z) => y === 5 && (x === 19 || x === 20) && (z === 33 || z === 27), 'orange');
  return still(b.build());
}
