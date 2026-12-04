// 퍼레이드 v2: 꽃차 4종(Glow 전구 가득) + 마스코트 3종(고양이·펭귄·외계인). 계약: LANDS.md
import type { VoxelColor } from '../../config/palette';
import { createBuilder, still, type Builder, type ModelDef } from '../voxel';
import { alienModel, catModel, penguinModel } from './characters';
import { cone, hash, ring, turn as turn2 } from './util';
import { ellipse, ellipsoid, line3, pixels, STAR } from './food';

const W = 20;
const D = 28;
type P3 = readonly [number, number, number];

/** 바퀴 4개 + 받침판 + 가장자리 테두리 + 번갈아 켜지는 Glow 전구 */
function chassis(b: Builder, deck: VoxelColor, trim: VoxelColor, bulbs: readonly VoxelColor[]): void {
  for (const x of [0, 18])
    for (const y of [3, 20]) {
      for (let yy = y - 2; yy <= y + 2; yy++)
        for (let z = 0; z <= 4; z++) {
          const d2 = (yy - y) ** 2 + (z - 2) ** 2;
          if (d2 <= 6) b.box(x, yy, z, x + 1, yy, z, d2 <= 1 ? 'silver' : 'black');
        }
    }
  b.box(1, 1, 3, 18, 26, 4, deck);
  b.box(1, 1, 5, 18, 26, 5, trim);
  b.box(2, 2, 5, 17, 25, 5, deck);
  let i = 0;
  for (let x = 1; x <= 18; x++) for (const y of [1, 26]) if (x % 2 === y % 2 || x % 2 === 0) b.set(x, y, 6, pickColor(bulbs, i++));
  for (let y = 2; y <= 25; y += 2) for (const x of [1, 18]) b.set(x, y, 6, pickColor(bulbs, i++));
}

function pickColor(list: readonly VoxelColor[], i: number): VoxelColor {
  const c = list[i % list.length];
  if (!c) throw new Error('model data: empty bulb list');
  return c;
}

/** 두 점 사이에 늘어지는 전구 줄(sag = 가운데 처짐) */
function bulbString(b: Builder, a: P3, e: P3, sag: number, colors: readonly VoxelColor[]): void {
  const n = Math.round(Math.max(Math.abs(e[0] - a[0]), Math.abs(e[1] - a[1]), 4));
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const x = a[0] + (e[0] - a[0]) * t;
    const y = a[1] + (e[1] - a[1]) * t;
    const z = a[2] + (e[2] - a[2]) * t - sag * 4 * t * (1 - t);
    if (i % 2 === 0) b.set(x, y, z, pickColor(colors, i / 2));
    else b.set(x, y, z, 'white');
  }
}

const WARM: readonly VoxelColor[] = ['lampGlow', 'pinkGlow', 'orangeGlow'];
const COOL: readonly VoxelColor[] = ['cyanGlow', 'purpleGlow', 'pinkGlow'];

/** 사탕성 꽃차 (20×28×30) */
export function floatCandyCastle(): ModelDef {
  const b = createBuilder(W, D, 30);
  chassis(b, 'pink', 'white', WARM);
  // 낮은 성벽(둘레) + 총안
  b.box(3, 5, 6, 16, 6, 10, 'cream').box(3, 21, 6, 16, 22, 10, 'cream');
  b.box(3, 5, 6, 4, 22, 10, 'cream').box(15, 5, 6, 16, 22, 10, 'cream');
  for (let x = 3; x <= 16; x += 2) {
    b.set(x, 5, 11, 'pink').set(x, 22, 11, 'pink');
  }
  for (let y = 5; y <= 22; y += 2) b.set(3, y, 11, 'pink').set(16, y, 11, 'pink');
  // 성문 + 앞 창문
  b.box(8, 22, 6, 11, 22, 9, 'chocolate').box(9, 22, 10, 10, 22, 10, 'chocolate');
  b.box(8, 22, 6, 8, 22, 9, 'white').box(11, 22, 6, 11, 22, 9, 'white');
  // 본관(줄무늬)
  b.box(7, 9, 6, 12, 18, 16, 'cream');
  b.paint((x, y, z) => z >= 6 && z <= 16 && y >= 9 && y <= 18 && x >= 7 && x <= 12 && (z >> 1) % 2 === 0, 'pink');
  for (const x of [8, 11]) b.box(x, 18, 11, x, 18, 13, 'lampGlow');
  for (const y of [11, 15]) b.box(12, y, 11, 12, y + 1, 13, 'pinkGlow').box(7, y, 11, 7, y + 1, 13, 'pinkGlow');
  // 모서리 탑 4개 + 원뿔 지붕(소용돌이 줄무늬)
  const tops: ReadonlyArray<readonly [number, number, VoxelColor]> = [[4, 6, 'mint'], [15, 6, 'lavender'], [4, 21, 'lavender'], [15, 21, 'mint']];
  for (const [x, y, c] of tops) {
    b.cylinder(x, y, 6, 18, 2.4, 'cream');
    b.paint((px, py, z) => z >= 6 && z <= 18 && (px - x) ** 2 + (py - y) ** 2 <= 6 && (z >> 1) % 2 === 1, 'white');
    b.cylinder(x, y, 19, 19, 3, c);
    cone(b, x, y, 20, 25, 2.8, 0.2, c);
    b.paint((px, py, z) => z >= 20 && z <= 25 && (px - x) ** 2 + (py - y) ** 2 <= 9 && (px + py + z) % 3 === 0, 'white');
    b.sphere(x, y, 26, 1.2, 'pinkGlow');
    b.set(x, y - 2, 14, 'lampGlow').set(x, y + 2, 14, 'lampGlow');
  }
  // 중앙 첨탑: 사탕 줄무늬 + 꼭대기 별 전구
  b.cylinder(9.5, 13.5, 17, 20, 3.4, 'lavender');
  b.cylinder(9.5, 13.5, 21, 21, 3.8, 'white');
  cone(b, 9.5, 13.5, 22, 28, 3.2, 0.3, 'pink');
  b.paint((x, y, z) => z >= 22 && z <= 28 && Math.floor((x + y + z * 0.9) / 2) % 2 === 0, 'white');
  b.sphere(9.5, 13.5, 28.6, 1.1, 'lampGlow');
  // 사탕 알갱이(검드롭)와 덩굴 전구
  const drops: ReadonlyArray<readonly [number, number, VoxelColor]> = [[2, 12, 'red'], [17, 12, 'sky'], [2, 17, 'yellow'], [17, 17, 'mint'], [9, 24, 'hotPink'], [12, 24, 'purple']];
  for (const [x, y, c] of drops) b.sphere(x, y, 7, 1.3, c).set(x - 0.4, y, 8, 'white');
  bulbString(b, [4, 6, 17], [15, 6, 17], 2, WARM);
  bulbString(b, [4, 21, 17], [15, 21, 17], 2, WARM);
  bulbString(b, [4, 6, 17], [4, 21, 17], 2, COOL);
  bulbString(b, [15, 6, 17], [15, 21, 17], 2, COOL);
  return still(b.build());
}

/** 고래 꽃차 (20×28×26) */
export function floatWhale(): ModelDef {
  const b = createBuilder(W, D, 26);
  chassis(b, 'sky', 'white', COOL);
  // 물보라 받침: 흰 거품 덩어리 + 시안 물결
  for (let i = 0; i < 26; i++) {
    const side = i % 2 === 0 ? 3 : 16;
    const y = 3 + Math.floor(i / 2) * 2;
    b.sphere(side + (hash(i, 1, 0, 3) - 1), y, 6.4, 1.6, 'white');
    if (i % 3 === 0) b.set(side, y, 8, 'cyan');
  }
  // 몸통(고래): 뒤 몸 + 큰 머리, 배는 흰색
  ellipsoid(b, 9.5, 11, 12, 6.8, 8, 5.4, 'blue');
  ellipsoid(b, 9.5, 18.5, 12, 7.6, 6.6, 6, 'blue');
  b.paint((_x, y, z) => z >= 6 && z <= 10 && y >= 6, 'white');
  b.paint((x, _y, z) => z >= 15 && x % 4 === 0, 'sky');
  // 꼬리: 위로 휘어 올라가 두 갈래 꼬리지느러미
  line3(b, [9, 5, 11], [9, 3, 15], 2, 'blue');
  line3(b, [9, 3, 15], [9, 2, 19], 2, 'blue');
  for (let k = 0; k <= 5; k++) {
    b.box(9 - k, 1, 19 + Math.floor(k / 2), 9 - k, 3, 19 + Math.floor(k / 2), k % 2 === 0 ? 'sky' : 'blue');
    b.box(10 + k, 1, 19 + Math.floor(k / 2), 10 + k, 3, 19 + Math.floor(k / 2), k % 2 === 0 ? 'sky' : 'blue');
  }
  // 옆지느러미
  b.box(1, 14, 8, 3, 18, 9, 'sky').box(16, 14, 8, 18, 18, 9, 'sky');
  // 얼굴: 큰 눈 + 볼 + 웃는 입
  for (const x of [3, 15]) {
    b.box(x, 22, 12, x + 1, 23, 14, 'outline').set(x, 23, 14, 'white');
    b.box(x, 23, 9, x + 1, 24, 10, 'blush');
  }
  b.box(6, 24, 8, 13, 24, 8, 'outline').set(5, 24, 9, 'outline').set(14, 24, 9, 'outline');
  b.box(7, 24, 9, 12, 24, 10, 'pink');
  // 분수(물줄기)와 물방울
  b.box(9, 14, 17, 10, 15, 22, 'skyGlow');
  for (const [dx, dy, dz] of [[-2, 0, 23], [3, 0, 23], [0, -2, 24], [1, 3, 24], [-3, 1, 21], [4, -1, 22], [0, 0, 24]] as const) b.set(9 + dx, 14 + dy, dz, 'cyanGlow');
  // 장식 전구 줄(몸 위를 가로지름)
  bulbString(b, [3, 12, 13], [16, 12, 13], -2.4, COOL);
  bulbString(b, [4, 20, 15], [15, 20, 15], -2.2, WARM);
  bulbString(b, [3, 8, 10], [16, 8, 10], 0, WARM);
  // 거품 방울
  b.sphere(17, 24, 11, 1.2, 'skyGlow').sphere(2, 25, 14, 1.2, 'skyGlow').sphere(17, 7, 12, 1, 'skyGlow');
  return still(b.build());
}

/** 조개 꽃차 (20×28×26): 진주를 품은 조개가 입을 벌리고 있다 */
export function floatShell(): ModelDef {
  const b = createBuilder(W, D, 26);
  chassis(b, 'peach', 'white', WARM);
  const ribColor = (a: number, n: number): VoxelColor => (Math.floor(((a + Math.PI / 2) / Math.PI) * n) % 2 === 0 ? 'peach' : 'coral');
  // 아랫 조개(오목한 접시)
  for (let y = 5; y <= 26; y++)
    for (let x = 1; x <= 18; x++) {
      const nx = (x - 9.5) / 8.8;
      const ny = (y - 16) / 10.8;
      const n2 = nx * nx + ny * ny;
      if (n2 > 1) continue;
      const top = 6 + Math.round(2.8 * n2);
      const c: VoxelColor = n2 < 0.5 ? 'cream' : n2 > 0.92 ? 'white' : ribColor(Math.atan2(x - 9.5, y - 7), 9);
      b.box(x, y, 6, x, y, top, c);
    }
  // 윗 조개(뒤쪽에 세워진 부채꼴)
  for (let y = 1; y <= 9; y++) {
    const z = 8 + Math.round((9 - y) * 1.5);
    const hw = 3.4 + (9 - y) * 1.1;
    for (let x = 0; x < W; x++) {
      const dx = Math.abs(x - 9.5);
      if (dx > hw || dx > 9.6) continue;
      const rim = dx > hw - 1.2 || y === 1;
      const c: VoxelColor = rim ? 'white' : ribColor(Math.atan2(x - 9.5, 10 - y), 7);
      b.box(x, y, z, x, y, z + 1, c);
    }
  }
  // 진주 + 반짝
  b.sphere(9.5, 16, 10.5, 3.4, 'white');
  b.sphere(8.5, 17, 12.5, 1.2, 'pinkGlow');
  // 가장자리 전구 줄: 윗 조개 둘레
  for (let y = 1; y <= 9; y++) {
    const z = 8 + Math.round((9 - y) * 1.5) + 2;
    const hw = 3.4 + (9 - y) * 1.1;
    const c = y % 2 === 0 ? 'lampGlow' : 'pinkGlow';
    b.set(9.5 - Math.min(hw, 9.4), y, z - 1, c).set(9.5 + Math.min(hw, 9.4), y, z - 1, c);
  }
  for (let x = 1; x <= 18; x += 2) b.set(x, 1, 8 + Math.round(8 * 1.5) + 2, x % 4 === 1 ? 'lampGlow' : 'orangeGlow');
  // 불가사리·거품
  for (const [sx, sy] of [[3, 25], [16, 24]] as const) {
    b.box(sx, sy, 6, sx, sy, 7, 'coral').box(sx - 1, sy, 7, sx + 1, sy, 7, 'coral').box(sx, sy - 1, 7, sx, sy + 1, 7, 'coral').set(sx, sy, 8, 'peach');
  }
  b.sphere(17, 12, 8, 1.2, 'skyGlow').sphere(2, 14, 9, 1.2, 'skyGlow').sphere(14, 22, 12, 1, 'cyanGlow').sphere(6, 20, 12, 1, 'pinkGlow');
  bulbString(b, [1, 24, 8], [18, 24, 8], 1.2, WARM);
  return still(b.build());
}

/** 로켓 꽃차 (20×28×34): 발사대 위의 줄무늬 로켓, 궤도 링 전구 */
export function floatRocket(): ModelDef {
  const b = createBuilder(W, D, 34);
  chassis(b, 'purple', 'lavender', COOL);
  const cx = 9.5;
  const cy = 13.5;
  // 발사 연기와 불꽃
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2;
    b.sphere(cx + Math.cos(a) * 6.2, cy + Math.sin(a) * 6.2, 7, 1.6, i % 2 === 0 ? 'white' : 'lavender');
  }
  b.cylinder(cx, cy, 6, 7, 4.2, 'steel');
  b.cylinder(cx, cy, 6, 7, 3, 'orangeGlow');
  // 몸통
  b.cylinder(cx, cy, 8, 22, 4.6, 'white');
  b.paint((_x, _y, z) => z >= 11 && z <= 13, 'red');
  b.paint((_x, _y, z) => z >= 17 && z <= 19, 'red');
  b.paint((x, y, z) => z === 15 && (x + y) % 2 === 0, 'cyanGlow');
  // 코 원뿔 + 꼭대기 전구
  cone(b, cx, cy, 23, 30, 4.6, 0.4, 'red');
  b.paint((x, y, z) => z >= 23 && z <= 30 && Math.floor(turn2(x, y, cx, cy) * 4) % 2 === 0, 'hotPink');
  b.sphere(cx, cy, 31.4, 1.4, 'lampGlow');
  // 둥근 창(앞 +y)
  for (let z = 15; z <= 20; z++)
    for (let x = 6; x <= 13; x++) {
      const d2 = (x - cx) ** 2 + (z - 17.5) ** 2;
      const y = Math.round(cy + Math.sqrt(Math.max(0, 4.6 * 4.6 - (x - cx) ** 2)));
      if (d2 <= 5.5) b.set(x, y, z, 'cyanGlow');
      else if (d2 <= 8) b.set(x, y, z, 'steel');
    }
  // 지느러미 4개
  for (let z = 6; z <= 15; z++) {
    const out = Math.round(2 + (z - 6) * 0.35);
    b.box(out, 12, z, 4, 15, z, z % 3 === 0 ? 'cyan' : 'hotPink').box(15, 12, z, 19 - out, 15, z, z % 3 === 0 ? 'cyan' : 'hotPink');
    b.box(8, 3 + Math.round((z - 6) * 0.3), z, 11, 6, z, 'hotPink').box(8, 21, z, 11, 24 - Math.round((z - 6) * 0.3), z, 'hotPink');
  }
  // 궤도 링(기울어진 Glow 고리)
  for (let i = 0; i < 64; i++) {
    const a = (i / 64) * Math.PI * 2;
    const x = cx + Math.cos(a) * 8.6;
    const y = cy + Math.sin(a) * 8.6;
    b.set(x, y, 14 + (x - cx) * 0.3, i % 4 === 0 ? 'lampGlow' : 'cyanGlow');
  }
  // 앞쪽 별 장식 두 개(기둥 + 도트 별)
  for (const x0 of [2, 14]) {
    b.box(x0 + 2, 25, 6, x0 + 2, 25, 8, 'steel');
    pixels(b, x0, 25, 25, 15, STAR.slice(0, 9).map((r) => r.slice(2, 7).padEnd(5, '.')), { X: 'lampGlow' });
    b.box(x0 + 2, 25, 9, x0 + 2, 25, 9, 'steel');
  }
  // 로켓 몸통 위로 빙 두르는 전구 줄
  bulbString(b, [1, 24, 6], [2, 4, 6], 0, WARM);
  b.sphere(17, 5, 9, 1, 'cyanGlow').sphere(3, 4, 10, 1, 'pinkGlow');
  // 작은 행성(오른쪽 뒤)
  ellipse(b, 16, 5, 10, 11, 2, 2, 'purpleGlow');
  return still(b.build());
}

// ───────────────────────── 마스코트 (모델 본체는 characters.ts 의 포즈 시스템) ─────────────────────────
/** 서커스 텐트 꽃차 (20×28×34) — 줄무늬 천막·입구 아치·깃대 전구 */
export function floatCircus(): ModelDef {
  const b = createBuilder(W, D, 34);
  chassis(b, 'red', 'cream', WARM);
  const cx = 9.5;
  const cy = 14;
  // 천막 본체(8줄무늬 원기둥)
  b.cylinder(cx, cy, 6, 18, 7.8, 'cream');
  b.paint((x, y, z) => z >= 6 && z <= 18 && Math.floor(turn2(x, y, cx, cy) * 8) % 2 === 0, 'red');
  // 지붕(원뿔) 줄무늬 반전
  cone(b, cx, cy, 19, 27, 8, 0.6, 'red');
  b.paint((x, y, z) => z >= 19 && z <= 27 && Math.floor(turn2(x, y, cx, cy) * 8) % 2 === 1, 'cream');
  // 깃대 + 꼭대기 전구
  b.box(9, 14, 28, 9, 14, 31, 'white');
  b.sphere(cx, cy, 32, 1.1, 'lampGlow');
  // 입구 아치(앞 +y)
  b.box(7, 20, 6, 12, 21, 12, 'steel');
  b.box(8, 21, 6, 11, 21, 11, 'orangeGlow');
  // 천막 아래 전구 줄
  for (let i = 0; i < 36; i++) {
    const a = (i / 36) * Math.PI * 2;
    b.set(cx + Math.cos(a) * 8.2, cy + Math.sin(a) * 8.2, 17, i % 2 === 0 ? 'lampGlow' : 'pinkGlow');
  }
  // 풍선 다발 세 곳
  for (const [x, y] of [
    [2, 4],
    [17, 24],
    [3, 24],
  ] as const) {
    b.box(x, y, 7, x, y, 12, 'white');
    b.sphere(x, y, 14, 1.8, x < 10 ? 'hotPink' : 'cyan');
  }
  return still(b.build());
}

/** 공주님 마차 (20×28×30) — 금장 마차 위의 드레스·왕관 인사 */
export function floatPrincess(): ModelDef {
  const b = createBuilder(W, D, 32);
  chassis(b, 'pink', 'lavender', WARM);
  // 마차 몸체(크림) + 금장 테두리
  b.box(4, 4, 6, 15, 22, 15, 'cream');
  b.box(4, 4, 6, 15, 22, 6, 'pink');
  b.paint((_x, _y, z) => z === 10 || z === 15, 'yellow');
  b.paint((x, _y, z) => (x === 4 || x === 15) && z >= 7 && z <= 14 && z % 3 === 0, 'yellow');
  // 옆 창문(하트빛)
  for (const x of [4, 15])
    for (const y of [8, 18]) b.box(x, y - 1, 11, x, y + 1, 13, 'pinkGlow');
  // 앞쪽 두 마리 흰 말
  for (const y of [9, 17]) {
    b.box(8, y - 1, 5, 11, y + 1, 10, 'white');
    b.box(11, y - 1, 5, 12, y + 1, 10, 'white');
    b.box(12, y - 1, 9, 14, y + 1, 11, 'white');
    b.box(13, y, 10, 14, y, 11, 'black');
    b.box(14, y, 6, 14, y, 11, 'white');
  }
  // 뒤 발코니 + 공주님
  b.box(6, 2, 6, 13, 4, 7, 'white');
  const px = 9.5;
  const py = 3;
  cone(b, px, py, 8, 13, 3, 1.3, 'hotPink');
  b.box(8, 2, 14, 11, 4, 15, 'cream');
  b.sphere(px, py, 17, 1.7, 'skin');
  b.box(px - 2, py - 2, 16, px + 2, py + 2, 17, 'yellow');
  b.box(px - 2, py - 2, 18, px + 2, py + 2, 18, 'yellow');
  ring(b, px, py, 19, 1, 2.6, 'yellow');
  b.set(px - 2, py, 20, 'lampGlow').set(px + 2, py, 20, 'lampGlow').set(px, py + 2, 20, 'lampGlow');
  // 인사하는 팔
  b.box(px - 3, py - 1, 12, px - 2, py + 1, 13, 'skin');
  b.box(px + 2, py, 14, px + 3, py + 1, 15, 'skin');
  // 하트 풍선 두 개
  for (const x of [2, 17]) {
    b.box(x, 2, 7, x, 2, 13, 'white');
    b.sphere(x, 2, 15, 2, 'hotPink');
  }
  return still(b.build());
}

export const mascotCat = (): ModelDef => catModel();
export const mascotPenguin = (): ModelDef => penguinModel();
export const mascotAlien = (): ModelDef => alienModel();
