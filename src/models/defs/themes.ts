// 테마 소품 15종: 사탕·네온·항구·숲 랜드 장식과 입구 아치. 계약: LANDS.md
// 'Glow' 색은 저녁 발광 — 가로등·네온·랜턴은 머리/테두리를 Glow 로.
import type { VoxelColor } from '../../config/palette';
import { createBuilder, still, type Builder, type ModelDef } from '../voxel';
import { cone, hash, ring, turn } from './util';
import { dome, ellipse, HEART, pixels, STAR } from './food';

/** 막대사탕 소용돌이 색: 위에서 보면 바람개비, 옆에서 보면 감긴 줄무늬 */
function swirl(b: Builder, cx: number, cy: number, zc: number, zMin: number, colors: readonly [VoxelColor, VoxelColor, VoxelColor]): void {
  colors.forEach((c, k) =>
    b.paint((x, y, z) => z >= zMin && Math.floor(turn(x, y, cx, cy) * 3 + (z - zc) * 0.2 + 30) % 3 === k, c),
  );
}

/** 막대사탕 나무 (10×10×22) */
export function lollipopTree(): ModelDef {
  const b = createBuilder(10, 10, 22);
  b.cylinder(4.5, 4.5, 0, 0, 3.2, 'mint');
  b.box(4, 4, 1, 5, 5, 11, 'white');
  b.paint((_x, _y, z) => z >= 1 && z <= 11 && (z >> 1) % 2 === 0, 'pink');
  b.sphere(4.5, 4.5, 16.5, 4.8, 'pink');
  swirl(b, 4.5, 4.5, 16.5, 12, ['pink', 'white', 'hotPink']);
  // 리본과 반짝이
  ring(b, 4.5, 4.5, 10, 0.5, 2, 'mint');
  b.set(2, 6, 9, 'mint').set(7, 6, 9, 'mint').set(4, 6, 12, 'yellow');
  return still(b.build());
}

/** 사탕 지팡이 가로등 (4×6×18): 머리가 Glow */
export function candyCaneLamp(): ModelDef {
  const b = createBuilder(4, 6, 18);
  b.box(0, 1, 0, 3, 4, 0, 'pink');
  b.box(1, 2, 1, 2, 3, 15, 'white');
  b.paint((_x, _y, z) => z >= 1 && z <= 15 && (z >> 1) % 2 === 0, 'red');
  // 휘어진 손잡이
  b.box(1, 2, 16, 2, 3, 16, 'red').box(1, 3, 17, 2, 4, 17, 'white').box(1, 4, 16, 2, 5, 16, 'red').box(1, 5, 15, 2, 5, 15, 'white');
  // 매달린 전구(머리)
  b.sphere(1.5, 4.5, 13, 1.6, 'lampGlow');
  b.set(1, 5, 14, 'orangeGlow');
  return still(b.build());
}

interface PalmStyle {
  trunk: VoxelColor;
  ringC: VoxelColor;
  frondMid: VoxelColor;
  frondEdge: VoxelColor;
  nut: VoxelColor;
}

function palm(s: PalmStyle): Builder {
  const b = createBuilder(16, 16, 26);
  ellipse(b, 7.5, 7.5, 0, 0, 3.4, 3.4, s.trunk === 'brown' ? 'sand' : 'black');
  const lean = (z: number) => 6 + Math.round(2 * (z / 21) ** 1.3);
  for (let z = 1; z <= 21; z++) b.box(lean(z), 7, z, lean(z) + 1, 8, z, z % 3 === 0 ? s.ringC : s.trunk);
  const xc = lean(21) + 0.5;
  const yc = 7.5;
  const cz = 22;
  b.sphere(xc - 1, yc, cz - 1.5, 1.1, s.nut).sphere(xc + 1, yc + 1, cz - 1.5, 1.1, s.nut);
  const n = 7;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + 0.3;
    const ca = Math.cos(a);
    const sa = Math.sin(a);
    for (let t = 0; t <= 7; t += 0.5) {
      const x = xc + ca * t;
      const y = yc + sa * t;
      const z = cz + 1.2 - 0.1 * t * t;
      for (const p of [-1, 0, 1]) {
        const w = t > 5.5 ? 0 : p;
        b.set(x - sa * w, y + ca * w, z - (p === 0 ? 0 : 1), p === 0 ? s.frondMid : s.frondEdge);
      }
      if (t > 5.5) b.set(x, y, z - 1, s.frondEdge);
    }
  }
  b.set(xc, yc, cz + 1, s.frondMid).set(xc, yc, cz + 2, s.frondEdge);
  return b;
}

/** 야자수 (16×16×26) */
export const palmTree = (): ModelDef => still(palm({ trunk: 'brown', ringC: 'darkBrown', frondMid: 'darkLeaf', frondEdge: 'leaf', nut: 'brown' }).build());

/** 네온 야자수 (16×16×26): 줄기 띠와 잎 테두리가 Glow */
export const neonPalm = (): ModelDef => {
  const b = palm({ trunk: 'purple', ringC: 'pinkGlow', frondMid: 'navy', frondEdge: 'mintGlow', nut: 'orangeGlow' });
  ring(b, 7.5, 7.5, 0, 3, 3.6, 'cyanGlow');
  return still(b.build());
};

/** 네온 사인 (20×4×16): 하트와 별 */
export function neonSign(): ModelDef {
  const b = createBuilder(20, 4, 16);
  b.box(6, 0, 0, 13, 3, 1, 'steel');
  b.box(9, 1, 2, 10, 2, 2, 'steel');
  b.box(0, 1, 3, 19, 2, 15, 'black');
  b.box(0, 3, 3, 19, 3, 3, 'purpleGlow').box(0, 3, 15, 19, 3, 15, 'purpleGlow');
  b.box(0, 3, 3, 0, 3, 15, 'purpleGlow').box(19, 3, 3, 19, 3, 15, 'purpleGlow');
  b.box(0, 2, 15, 19, 2, 15, 'purpleGlow');
  pixels(b, 1, 3, 3, 13, HEART, { X: 'pinkGlow' });
  pixels(b, 10, 3, 3, 13, STAR, { X: 'lampGlow' });
  b.box(9, 3, 5, 9, 3, 11, 'black');
  b.set(9, 3, 8, 'cyanGlow');
  return still(b.build());
}

/** 행성 가로등 (6×6×20): 머리는 링 행성 Glow */
export function planetLamp(): ModelDef {
  const b = createBuilder(6, 6, 20);
  b.cylinder(2.5, 2.5, 0, 0, 2.6, 'steel');
  b.cylinder(2.5, 2.5, 1, 1, 1.6, 'steel');
  b.box(2, 2, 2, 3, 3, 12, 'steel');
  b.paint((_x, _y, z) => z >= 2 && z <= 12 && z % 4 === 0, 'purple');
  b.sphere(2.5, 2.5, 15.5, 2.5, 'pinkGlow');
  b.paint((x, y, z) => z >= 15 && z <= 16 && (x + y) % 3 === 0, 'orangeGlow');
  // 기울어진 고리
  for (let i = 0; i < 40; i++) {
    const a = (i / 40) * Math.PI * 2;
    const x = 2.5 + Math.cos(a) * 3;
    const y = 2.5 + Math.sin(a) * 2.9;
    b.set(x, y, 15.5 + (x - 2.5) * 0.35, 'cyanGlow');
  }
  b.set(2, 2, 19, 'lampGlow').set(3, 3, 19, 'lampGlow');
  return still(b.build());
}

/** 거대 버섯 (18×18×24) + 아기 버섯 */
export function giantMushroom(): ModelDef {
  const b = createBuilder(18, 18, 24);
  b.cylinder(8.5, 8.5, 0, 11, 3.4, 'cream');
  b.paint((x, _y, z) => z <= 11 && x <= 6 && (z + x) % 5 === 0, 'peach');
  ring(b, 8.5, 8.5, 0, 3, 4.2, 'leaf');
  dome(b, 8.5, 8.5, 12, 8.6, 8.6, 11, 'red');
  ellipse(b, 8.5, 8.5, 11, 11, 8.6, 8.6, 'peach');
  const spots: ReadonlyArray<readonly [number, number, number]> = [[8, 8, 2.4], [4, 12, 1.8], [13, 12, 1.7], [12, 4, 1.8], [4, 5, 1.4], [8, 14, 1.2], [14, 8, 1.2]];
  b.paint((x, y, z) => z >= 13 && spots.some(([sx, sy, r]) => (x - sx) ** 2 + (y - sy) ** 2 <= r * r), 'white');
  // 아기 버섯 두 개
  for (const [x, y, c] of [[2, 15, 'pink'], [15, 15, 'lavender']] as const) {
    b.cylinder(x, y, 0, 2, 1, 'cream');
    dome(b, x, y, 3, 2.2, 2.2, 2, c);
    b.set(x, y, 5, 'white');
  }
  return still(b.build());
}

/** 반딧불 랜턴 (4×4×16): Glow */
export function lanternPost(): ModelDef {
  const b = createBuilder(4, 4, 16);
  b.box(0, 0, 0, 3, 3, 0, 'brown');
  b.box(1, 1, 1, 2, 2, 9, 'darkBrown');
  b.box(0, 0, 10, 3, 3, 13, 'lampGlow');
  b.box(0, 0, 10, 3, 3, 10, 'darkBrown').box(0, 0, 13, 3, 3, 13, 'darkBrown');
  for (const [x, y] of [[0, 0], [3, 0], [0, 3], [3, 3]] as const) b.box(x, y, 10, x, y, 13, 'darkBrown');
  b.box(1, 1, 11, 2, 2, 12, 'greenGlow');
  b.box(0, 0, 14, 3, 3, 14, 'darkBrown').box(1, 1, 15, 2, 2, 15, 'darkBrown');
  return still(b.build());
}

/** 조개 분수 (20×20×12) */
export function shellFountain(): ModelDef {
  const b = createBuilder(20, 20, 12);
  b.cylinder(9.5, 9.5, 0, 1, 9.5, 'peach');
  ring(b, 9.5, 9.5, 2, 8.4, 9.5, 'cream');
  ring(b, 9.5, 9.5, 3, 8.6, 9.5, 'white');
  b.cylinder(9.5, 9.5, 2, 2, 8.4, 'cyan');
  b.paint((x, y, z) => z === 2 && hash(x, y, 0, 9) === 0, 'skyGlow');
  b.cylinder(9.5, 9.5, 3, 5, 2.2, 'cream');
  // 조개(부채꼴 돔) — 경첩 뒤, 입은 정면
  dome(b, 9.5, 9.5, 6, 6.6, 5.4, 4, 'peach');
  b.paint((x, y, z) => z >= 6 && Math.floor((Math.atan2(x - 9.5, y - 4.5) + Math.PI / 2) / (Math.PI / 8)) % 2 === 0, 'coral');
  b.sphere(9.5, 11, 9.8, 1.4, 'white');
  // 흘러내리는 물줄기와 물방울
  for (const [y, z] of [[14, 8], [15, 8], [16, 7], [16, 6], [17, 5], [17, 4], [18, 3]] as const) b.box(9, y, z, 10, y, z, 'skyGlow');
  for (const [x, y] of [[6, 15], [13, 15], [5, 12], [14, 12]] as const) b.set(x, y, 3, 'white').set(x, y, 4, 'skyGlow');
  b.set(8, 18, 3, 'white').set(11, 18, 3, 'white').set(9, 19, 3, 'white');
  return still(b.build());
}

/** 부표 (6×6×8) */
export function buoy(): ModelDef {
  const b = createBuilder(6, 6, 8);
  b.cylinder(2.5, 2.5, 0, 0, 2.9, 'gray');
  for (let z = 1; z <= 4; z++) b.cylinder(2.5, 2.5, z, z, z <= 3 ? 2.6 : 2, z % 2 === 1 ? 'red' : 'white');
  b.cylinder(2.5, 2.5, 5, 5, 1.2, 'red');
  b.box(2, 2, 6, 3, 3, 6, 'steel');
  b.box(2, 2, 7, 3, 3, 7, 'lampGlow');
  return still(b.build());
}

/** 줄 전구 기둥 (2×2×22): 기둥 사이 전구 줄은 게임이 그린다 */
export function stringLightPole(): ModelDef {
  const b = createBuilder(2, 2, 22);
  b.box(0, 0, 0, 1, 1, 1, 'gray');
  b.box(0, 0, 2, 1, 1, 19, 'brown');
  b.paint((_x, _y, z) => z >= 2 && z % 6 === 5, 'darkBrown');
  b.box(0, 0, 20, 1, 1, 20, 'steel');
  b.box(0, 0, 21, 1, 1, 21, 'lampGlow');
  return still(b.build());
}

// ───────────────────────── 랜드 입구 아치 (36×8×30) ─────────────────────────
// 가운데 통로(x 9..26, 폭 18)는 전 높이가 비어 있다 — 기둥 두 개가 각각 랜드 아이콘을 이고 있다.
const PL = 4;
const PR = 31;

function inner(b: Builder, zs: readonly number[], c: VoxelColor): void {
  for (const z of zs) b.set(8, 3, z, c).set(27, 3, z, c);
}

/** 캔디: 사탕 줄무늬 기둥 + 막대사탕 */
export function landArchCandy(): ModelDef {
  const b = createBuilder(36, 8, 30);
  const sets: ReadonlyArray<readonly [number, readonly [VoxelColor, VoxelColor, VoxelColor]]> = [
    [PL, ['pink', 'white', 'hotPink']],
    [PR, ['mint', 'white', 'sky']],
  ];
  for (const [cx, cols] of sets) {
    b.box(cx - 4, 0, 0, cx + 4, 7, 1, 'pink');
    b.cylinder(cx, 3.5, 2, 17, 3.3, 'white');
    b.paint((x, y, z) => z >= 2 && z <= 17 && Math.floor(turn(x, y, cx, 3.5) * 2 + z * 0.25 + 20) % 2 === 0, 'red');
    b.cylinder(cx, 3.5, 18, 18, 4, 'white');
    b.box(cx, 3, 19, cx + 1, 4, 21, 'white');
    b.sphere(cx + 0.5, 3.5, 25, 4.2, cols[0]);
    swirl(b, cx + 0.5, 3.5, 25, 21, cols);
  }
  inner(b, [3, 5, 7, 9, 11, 13, 15, 17], 'pinkGlow');
  return still(b.build());
}

/** 갤럭시: 네온 링 기둥 + 고리 행성 / 별 */
export function landArchGalaxy(): ModelDef {
  const b = createBuilder(36, 8, 30);
  for (const cx of [PL, PR]) {
    b.box(cx - 4, 0, 0, cx + 4, 7, 1, 'navy');
    b.cylinder(cx, 3.5, 2, 17, 3.2, 'steel');
    b.paint((_x, _y, z) => z >= 2 && z <= 17 && z % 4 === 0, 'cyanGlow');
    b.paint((_x, _y, z) => z >= 2 && z <= 17 && z % 4 === 2, 'purple');
    b.cylinder(cx, 3.5, 18, 18, 3.9, 'black');
  }
  // 왼쪽: 고리 행성
  b.sphere(PL, 3.5, 23.5, 3.4, 'purple');
  b.paint((_x, _y, z) => z >= 20 && z % 3 === 0, 'lavender');
  for (let i = 0; i < 48; i++) {
    const a = (i / 48) * Math.PI * 2;
    const x = PL + Math.cos(a) * 4.3;
    const y = 3.5 + Math.sin(a) * 3.8;
    b.set(x, y, 23.5 + (x - PL) * 0.4, i % 3 === 0 ? 'lampGlow' : 'cyanGlow');
  }
  // 오른쪽: 별
  b.box(PR, 3, 19, PR + 1, 4, 20, 'steel');
  pixels(b, PR - 4, 3, 4, 29, STAR, { X: 'lampGlow' });
  b.set(PR, 4, 25, 'orangeGlow');
  inner(b, [3, 5, 7, 9, 11, 13, 15, 17], 'cyanGlow');
  return still(b.build());
}

/** 항구: 말뚝 기둥 + 조개 / 소라 */
export function landArchHarbor(): ModelDef {
  const b = createBuilder(36, 8, 30);
  for (const cx of [PL, PR]) {
    b.box(cx - 4, 0, 0, cx + 4, 7, 1, 'darkBrown');
    b.cylinder(cx, 3.5, 2, 17, 3.2, 'brown');
    b.paint((_x, _y, z) => z >= 2 && z <= 17 && (z === 6 || z === 7 || z === 12 || z === 13), 'sand');
    b.paint((x, y, z) => z >= 2 && z <= 17 && hash(x, y, z, 7) === 0, 'darkBrown');
    b.cylinder(cx, 3.5, 18, 18, 4, 'sand');
  }
  // 왼쪽: 세워 둔 가리비 조개
  for (let z = 19; z <= 29; z++)
    for (let x = PL - 4; x <= PL + 4; x++) {
      const dx = x - PL;
      const r2 = dx * dx + (z - 19) ** 2;
      if (r2 > 10.4 * 10.4 || Math.abs(dx) > (z - 19) * 0.5 + 1.5) continue;
      const rim = r2 > 8.6 * 8.6;
      const c: VoxelColor = rim ? 'white' : Math.floor((Math.atan2(dx, z - 19) + Math.PI / 2) / (Math.PI / 9)) % 2 === 0 ? 'peach' : 'coral';
      b.box(x, 2, z, x, 5, z, c);
    }
  b.sphere(PL, 3.5, 22, 1.4, 'white');
  // 오른쪽: 소라
  cone(b, PR, 3.5, 19, 28, 4.2, 0.4, 'peach');
  b.paint((x, y, z) => z >= 19 && z <= 28 && Math.floor(turn(x, y, PR, 3.5) * 2 + z * 0.35 + 20) % 2 === 0, 'coral');
  b.set(PR, 3, 29, 'white').set(PR - 4, 3, 20, 'white');
  inner(b, [3, 5, 7, 9, 11, 13, 15, 17], 'orangeGlow');
  return still(b.build());
}

/** 숲: 나무 기둥 + 버섯 */
export function landArchForest(): ModelDef {
  const b = createBuilder(36, 8, 30);
  for (const cx of [PL, PR]) {
    b.box(cx - 4, 0, 0, cx + 4, 7, 0, 'darkBrown');
    ring(b, cx, 3.5, 1, 2.5, 4, 'darkBrown');
    b.cylinder(cx, 3.5, 1, 17, 3.2, 'brown');
    b.paint((x, y, z) => z >= 1 && z <= 17 && hash(x, y, z, 5) === 0, 'darkBrown');
    b.paint((x, y, z) => z >= 1 && z <= 9 && hash(x, y, z + 3, 3) === 0 && y < 4, 'leaf');
    b.cylinder(cx, 3.5, 18, 18, 4, 'darkLeaf');
  }
  for (const [cx, cap, big] of [[PL, 'red', 1], [PR, 'pink', 0.85]] as const) {
    b.cylinder(cx, 3.5, 19, 21, 1.7, 'cream');
    dome(b, cx, 3.5, 22, 4.4 * big, 3.8 * big, 7, cap);
    b.paint((x, y, z) => z >= 22 && (hash(x, y, 0, 5) === 0 || (x === cx && y === 3)), 'white');
  }
  inner(b, [3, 5, 7, 9, 11, 13, 15, 17], 'greenGlow');
  b.set(8, 5, 8, 'lampGlow').set(27, 2, 12, 'lampGlow').set(8, 2, 14, 'lampGlow').set(27, 5, 6, 'lampGlow');
  return still(b.build());
}
