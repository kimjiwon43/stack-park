// 가판대: 줄무늬 차양 + 카운터. 정면 +y.
import type { VoxelColor } from '../../config/palette';
import { createBuilder, still, type Builder, type ModelDef } from '../voxel';
import { cone } from './util';

interface StandStyle {
  counter: VoxelColor;
  wall: VoxelColor;
  awning: VoxelColor;
  height: number;
  wheels: boolean;
}

function stall(s: StandStyle): Builder {
  const b = createBuilder(14, 14, s.height);
  // 뒷벽 + 카운터
  b.box(1, 1, 0, 12, 2, 11, s.wall);
  b.box(1, 3, 0, 1, 12, 11, s.wall).box(12, 3, 0, 12, 12, 11, s.wall);
  b.box(2, 3, 0, 11, 12, 0, s.counter);
  b.box(1, 8, 0, 12, 12, 5, s.counter);
  b.box(1, 12, 5, 12, 12, 5, 'white');
  b.box(2, 8, 6, 11, 11, 6, 'cream');
  b.paint((x, y, z) => y === 12 && z < 5 && x % 3 === 1, 'white');
  // 앞 기둥
  b.box(0, 12, 6, 0, 12, 12, 'white').box(13, 12, 6, 13, 12, 12, 'white');
  // 차양: 줄무늬 지붕 + 물결 가장자리
  b.box(0, 0, 12, 13, 13, 13, s.awning);
  b.paint((x, _y, z) => z >= 12 && Math.floor(x / 2) % 2 === 0, 'white');
  for (let x = 0; x < 14; x++) {
    if (x % 2 === 0) b.set(x, 13, 11, Math.floor(x / 2) % 2 === 0 ? 'white' : s.awning);
  }
  b.set(0, 0, 14, s.awning).set(13, 0, 14, s.awning);
  b.box(2, 1, 14, 11, 12, 14, s.awning);
  b.paint((x, _y, z) => z === 14 && Math.floor(x / 2) % 2 === 0, 'white');
  if (s.wheels) {
    for (const x of [0, 13]) {
      b.box(x, 8, 0, x, 11, 0, 'darkBrown').box(x, 7, 1, x, 12, 3, 'darkBrown');
      b.box(x, 9, 1, x, 10, 2, 'gray');
    }
  }
  return b;
}

export function balloonStand(): ModelDef {
  const b = stall({ counter: 'pink', wall: 'sky', awning: 'red', height: 24, wheels: false });
  // 카운터 위 작은 풍선 + 지붕 위 큰 풍선 다발
  b.sphere(3, 10, 8, 1.6, 'yellow').sphere(6, 10, 8, 1.6, 'mint').sphere(9, 10, 8, 1.6, 'purple');
  const bunch: Array<[number, number, number, VoxelColor]> = [
    [3, 5, 19, 'red'],
    [7, 7, 21, 'yellow'],
    [11, 5, 19, 'sky'],
    [5, 8, 17, 'pink'],
    [9, 8, 17, 'mint'],
  ];
  for (const [x, y, z, c] of bunch) b.sphere(x, y, z, 2, c);
  for (let z = 15; z <= 16; z++) b.set(7, 6, z, 'white');
  b.set(2, 6, 18, 'white');
  return still(b.build());
}

export function cottonCandyCart(): ModelDef {
  const b = stall({ counter: 'lavender', wall: 'pink', awning: 'pink', height: 23, wheels: true });
  // 솜사탕 기계 + 큰 솜사탕 장식
  b.cylinder(7, 9.5, 7, 8, 3, 'white');
  b.cylinder(7, 9.5, 9, 9, 2.4, 'pinkGlow');
  b.sphere(7, 9.5, 11, 2.2, 'pinkGlow');
  b.sphere(4, 5, 17, 2.4, 'pinkGlow').sphere(10, 5, 17, 2.4, 'lampGlow');
  b.sphere(7, 7, 18, 3, 'pinkGlow');
  b.box(7, 7, 15, 7, 7, 16, 'white');
  return still(b.build());
}

export function iceCreamCart(): ModelDef {
  const b = stall({ counter: 'cream', wall: 'mint', awning: 'mint', height: 25, wheels: true });
  // 카운터 위 작은 콘
  b.box(4, 10, 7, 4, 10, 8, 'peach').sphere(4, 10, 9, 1.2, 'pink');
  b.box(10, 10, 7, 10, 10, 8, 'peach').sphere(10, 10, 9, 1.2, 'white');
  // 지붕 위 거대한 아이스크림(뒤집힌 원뿔 + 스쿱)
  cone(b, 6.5, 6.5, 15, 19, 0.6, 3.4, 'orange');
  b.paint((x, y, z) => z >= 15 && z <= 19 && (x + y + z) % 3 === 0, 'peach');
  b.sphere(6.5, 6.5, 21, 3.2, 'pink');
  b.sphere(6.5, 6.5, 23, 2.4, 'white');
  b.sphere(6.5, 6.5, 24.6, 1, 'red');
  return still(b.build());
}
