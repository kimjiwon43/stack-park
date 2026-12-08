// 식당 4 + 테이블 2 + 푸드트럭 6 + 음식 아이템 14. 계약: LANDS.md "아트 B".
// 정면 = +y. 식당은 정면 가운데에 주문 카운터, 창문과 간판은 Glow(저녁 발광).
import type { VoxelColor } from '../../config/palette';
import { createBuilder, still, type Builder, type ModelDef } from '../voxel';
import { cone, hash, ring, turn } from './util';

// ───────────────────────── 공용 도형 헬퍼(themes·parade2 도 가져다 쓴다) ─────────────────────────
/** 타원 기둥(채움) */
export function ellipse(b: Builder, cx: number, cy: number, z0: number, z1: number, rx: number, ry: number, c: VoxelColor): void {
  for (let z = z0; z <= z1; z++)
    for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++)
      for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++)
        if (((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 1) b.set(x, y, z, c);
}

/** 타원체(채움) */
export function ellipsoid(b: Builder, cx: number, cy: number, cz: number, rx: number, ry: number, rz: number, c: VoxelColor): void {
  for (let z = Math.floor(cz - rz); z <= Math.ceil(cz + rz); z++)
    for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++)
      for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++)
        if (((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 + ((z - cz) / rz) ** 2 <= 1) b.set(x, y, z, c);
}

/** 윗반구 돔(z0 에서 시작, 높이 rz) */
export function dome(b: Builder, cx: number, cy: number, z0: number, rx: number, ry: number, rz: number, c: VoxelColor): void {
  for (let z = z0; z <= z0 + rz; z++) {
    const k = Math.sqrt(Math.max(0, 1 - ((z - z0) / (rz + 0.5)) ** 2));
    ellipse(b, cx, cy, z, z, rx * k, ry * k, c);
  }
}

/** 두 점을 잇는 선(굵기 t: t×t 단면) */
export function line3(b: Builder, a: readonly [number, number, number], e: readonly [number, number, number], t: number, c: VoxelColor): void {
  const n = Math.max(Math.abs(e[0] - a[0]), Math.abs(e[1] - a[1]), Math.abs(e[2] - a[2]), 1);
  for (let i = 0; i <= n; i++) {
    const x = a[0] + ((e[0] - a[0]) * i) / n;
    const y = a[1] + ((e[1] - a[1]) * i) / n;
    const z = a[2] + ((e[2] - a[2]) * i) / n;
    for (let dx = 0; dx < t; dx++) for (let dy = 0; dy < t; dy++) b.set(x + dx, y + dy, z, c);
  }
}

/** x축 방향 막대(핫도그 등) */
function rodX(b: Builder, x0: number, x1: number, cy: number, cz: number, r: number, c: VoxelColor): void {
  for (let x = x0; x <= x1; x++)
    for (let y = Math.floor(cy - r); y <= Math.ceil(cy + r); y++)
      for (let z = Math.floor(cz - r); z <= Math.ceil(cz + r); z++) if ((y - cy) ** 2 + (z - cz) ** 2 <= r * r) b.set(x, y, z, c);
}

/** 도트 그림: 문자 → 색, 한 줄이 가장 높은 z. 정면(x-z 평면)에 y 로 깊이를 준다 */
export function pixels(b: Builder, x0: number, y0: number, y1: number, zTop: number, rows: readonly string[], map: Readonly<Record<string, VoxelColor>>): void {
  rows.forEach((row, i) => {
    for (let k = 0; k < row.length; k++) {
      const c = map[row.charAt(k)];
      if (c) b.box(x0 + k, y0, zTop - i, x0 + k, y1, zTop - i, c);
    }
  });
}

export const HEART: readonly string[] = [
  '.XXX.XXX.',
  'XXXXXXXXX',
  'XXXXXXXXX',
  'XXXXXXXXX',
  '.XXXXXXX.',
  '..XXXXX..',
  '...XXX...',
  '....X....',
];
export const STAR: readonly string[] = [
  '....X....',
  '....X....',
  '...XXX...',
  'XXXXXXXXX',
  '.XXXXXXX.',
  '..XXXXX..',
  '..XXXXX..',
  '.XXX.XXX.',
  '.XX...XX.',
];

// ───────────────────────── 식당 (40×32×30) ─────────────────────────
interface RestoStyle {
  wall: VoxelColor;
  trim: VoxelColor;
  counter: VoxelColor;
  floorA: VoxelColor;
  floorB: VoxelColor;
  paneFront: VoxelColor;
  paneSide: VoxelColor;
  awnA: VoxelColor;
  awnB: VoxelColor;
  /** 벽을 칠한 뒤, 창문을 달기 전에 호출 */
  decorate?: (b: Builder) => void;
}

/** 벽·테라스 바닥·창문·주문 카운터·차양·모서리 기둥. 지붕은 각 식당이 얹는다(z 14 이상) */
function resto(s: RestoStyle): Builder {
  const b = createBuilder(40, 32, 30);
  // 테라스(정면 y 22..31): 2×2 타일
  for (let y = 22; y < 32; y++) for (let x = 0; x < 40; x++) b.set(x, y, 0, ((x >> 1) + (y >> 1)) % 2 === 0 ? s.floorA : s.floorB);
  b.box(1, 0, 0, 38, 21, 0, s.trim);
  b.box(2, 1, 0, 37, 21, 13, s.wall);
  b.box(2, 1, 0, 37, 21, 1, s.trim);
  b.box(2, 1, 13, 37, 21, 13, s.trim);
  s.decorate?.(b);
  // 정면 양옆 창문
  for (const x0 of [5, 28]) {
    b.box(x0 - 1, 21, 4, x0 + 7, 21, 10, s.trim);
    b.box(x0, 21, 5, x0 + 6, 21, 9, s.paneFront);
    b.box(x0 + 3, 21, 5, x0 + 3, 21, 9, s.trim);
  }
  // 옆면 창문
  for (const x of [2, 37])
    for (const y0 of [5, 13]) {
      b.box(x, y0 - 1, 4, x, y0 + 4, 10, s.trim);
      b.box(x, y0, 5, x, y0 + 3, 9, s.paneSide);
    }
  // 주문 창(정면 가운데) + 카운터
  b.box(15, 21, 4, 24, 21, 11, s.trim);
  b.box(16, 21, 5, 23, 21, 10, s.paneFront);
  b.box(14, 22, 0, 25, 23, 3, s.counter);
  b.box(14, 22, 4, 25, 23, 4, 'white');
  b.set(23, 22, 5, 'yellow').set(16, 22, 5, 'white').set(17, 22, 5, 'white').set(16, 23, 5, 'pink');
  // 차양: 줄무늬, 앞으로 내려오는 경사 + 물결 가장자리
  for (let x = 12; x <= 27; x++) {
    const c = ((x - 12) >> 1) % 2 === 0 ? s.awnA : s.awnB;
    b.set(x, 22, 12, c).set(x, 23, 11, c).set(x, 24, 10, c);
    b.set(x, 22, 13, c);
    if (x % 2 === 0) b.set(x, 25, 9, c);
  }
  // 테라스 모서리 기둥 + 발광 전구
  for (const x of [0, 39])
    for (const y of [22, 31]) b.box(x, y, 0, x, y, 3, 'white').set(x, y, 4, 'lampGlow');
  return b;
}

/** 케이크 카페: 3단 케이크 지붕, 딸기, 체리 */
export function cakeCafe(): ModelDef {
  const b = resto({
    wall: 'cream',
    trim: 'white',
    counter: 'pink',
    floorA: 'pink',
    floorB: 'white',
    paneFront: 'lampGlow',
    paneSide: 'pinkGlow',
    awnA: 'hotPink',
    awnB: 'white',
    decorate: (bb) => bb.paint((x, _y, z) => z >= 2 && z <= 12 && (x >> 1) % 2 === 0, 'pink'),
  });
  const cx = 19.5;
  const cy = 11;
  // 1단
  ellipse(b, cx, cy, 14, 17, 18.5, 11.2, 'pink');
  ellipse(b, cx, cy, 18, 18, 19, 11.6, 'white');
  b.paint((x, y, z) => z >= 15 && z <= 17 && (((x - cx) / 18.5) ** 2 + ((y - cy) / 11.2) ** 2) > 0.8 && hash(x, y, 1, 3) === 0, 'white');
  // 2단
  ellipse(b, cx, cy, 19, 22, 12.5, 7.6, 'cream');
  ellipse(b, cx, cy, 23, 23, 13, 8, 'pink');
  b.paint((x, y, z) => z >= 20 && z <= 22 && (((x - cx) / 12.5) ** 2 + ((y - cy) / 7.6) ** 2) > 0.7 && hash(x, y, 2, 3) === 0, 'pink');
  // 3단
  ellipse(b, cx, cy, 24, 26, 7.4, 4.6, 'white');
  ellipse(b, cx, cy, 27, 27, 7.8, 4.9, 'pink');
  // 꼭대기 체리 + 딸기 고리
  b.sphere(cx, cy, 28, 2, 'red').set(cx, cy, 30 - 1, 'red').set(cx + 1, cy, 29, 'leaf');
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const sx = cx + Math.cos(a) * 10.5;
    const sy = cy + Math.sin(a) * 6.2;
    b.sphere(sx, sy, 24, 1.5, 'red').set(sx, sy, 25, 'leaf');
    b.set(sx - 0.4, sy, 24, 'white');
  }
  // 스프링클
  b.paint((x, y, z) => (z === 18 || z === 23 || z === 27) && hash(x, y, z, 6) === 0, 'yellow');
  b.paint((x, y, z) => (z === 18 || z === 23 || z === 27) && hash(x, y, z + 5, 9) === 1, 'sky');
  b.paint((x, y, z) => (z === 18 || z === 23) && hash(x, y, z + 9, 11) === 2, 'mint');
  return still(b.build());
}

/** 레트로 다이너: 은색 배럴 지붕, 핑크/시안 네온 띠, 지붕 위 네온 간판(하트·별), 체크 바닥 */
export function neonDiner(): ModelDef {
  const b = resto({
    wall: 'silver',
    trim: 'steel',
    counter: 'hotPink',
    floorA: 'black',
    floorB: 'white',
    paneFront: 'lampGlow',
    paneSide: 'pinkGlow',
    awnA: 'teal',
    awnB: 'white',
    decorate: (bb) => {
      bb.paint((x, y, z) => z === 11 && (y === 21 || x === 2 || x === 37), 'pinkGlow');
      bb.paint((x, y, z) => z === 12 && (y === 21 || x === 2 || x === 37), 'cyanGlow');
      bb.paint((x, y, z) => z >= 2 && z <= 3 && (y === 21 || x === 2 || x === 37), 'hotPink');
    },
  });
  // 배럴 지붕
  for (let y = 0; y <= 22; y++) {
    const k = Math.sqrt(Math.max(0, 1 - ((y - 11) / 11.8) ** 2));
    const top = 14 + Math.round(2.4 * k);
    for (let z = 14; z <= top; z++) b.box(1, y, z, 38, y, z, z === top ? 'silver' : 'steel');
  }
  b.paint((_x, y, z) => z >= 14 && y === 11, 'white');
  b.paint((_x, y, z) => z >= 14 && (y === 4 || y === 18), 'pinkGlow');
  b.paint((_x, y, z) => z >= 14 && (y === 3 || y === 19), 'cyanGlow');
  b.paint((x, _y, z) => z >= 14 && x >= 1 && x <= 38 && (x === 1 || x === 38) && z === 14, 'cyanGlow');
  // 네온 간판(지붕 위)
  b.box(10, 8, 16, 11, 9, 18, 'steel').box(28, 8, 16, 29, 9, 18, 'steel');
  b.box(6, 8, 18, 33, 8, 29, 'black');
  b.box(6, 9, 18, 33, 9, 29, 'black');
  b.box(6, 9, 18, 33, 9, 18, 'cyanGlow').box(6, 9, 29, 33, 9, 29, 'cyanGlow');
  b.box(6, 9, 18, 6, 9, 29, 'cyanGlow').box(33, 9, 18, 33, 9, 29, 'cyanGlow');
  pixels(b, 9, 9, 9, 27, HEART, { X: 'pinkGlow' });
  pixels(b, 22, 9, 9, 28, STAR, { X: 'lampGlow' });
  b.box(19, 9, 21, 20, 9, 22, 'purpleGlow');
  b.box(7, 9, 19, 32, 9, 19, 'black');
  b.paint((x, _y, z) => z === 19 && (x - 7) % 3 === 0, 'purpleGlow');
  return still(b.build());
}

/** 조개 그릴: 조개 지붕(방사 줄무늬 + 진주), 파도 차양 */
export function shellGrill(): ModelDef {
  const b = resto({
    wall: 'sand',
    trim: 'teal',
    counter: 'coral',
    floorA: 'sand',
    floorB: 'cream',
    paneFront: 'lampGlow',
    paneSide: 'skyGlow',
    awnA: 'teal',
    awnB: 'white',
    decorate: (bb) => bb.paint((x, _y, z) => z >= 2 && z <= 12 && (x >> 2) % 2 === 0, 'peach'),
  });
  // 조개 돔: 경첩(뒤쪽 가운데)에서 퍼지는 줄무늬
  const cx = 19.5;
  const cy = 11;
  for (let z = 14; z <= 26; z++) {
    const k = Math.sqrt(Math.max(0, 1 - ((z - 14) / 13) ** 2));
    ellipse(b, cx, cy, z, z, 18.8 * k, 11.8 * k, 'peach');
  }
  b.paint((x, y, z) => {
    if (z < 14) return false;
    const a = Math.atan2(x - cx, y - 0.2);
    return Math.floor((a + Math.PI / 2) / (Math.PI / 9)) % 2 === 0;
  }, 'coral');
  // 조개 아랫단 프릴
  ring(b, cx, cy, 14, 16, 19.4, 'cream');
  b.paint((x, y, z) => z === 14 && y >= 18 && (x + y) % 2 === 0, 'white');
  // 진주
  b.sphere(cx, 12.5, 26.5, 2.4, 'white').set(cx - 1, 13, 28, 'pinkGlow');
  // 물결 차양 위 장식: 작은 불가사리(코랄)
  b.box(6, 22, 1, 6, 22, 1, 'coral');
  for (const [x, y, z] of [[5, 22, 2], [7, 22, 2], [6, 22, 3], [6, 22, 2]] as const) b.set(x, y, z, 'coral');
  b.set(6, 22, 2, 'peach');
  return still(b.build());
}

/** 버섯 찻집: 빨간 점 버섯 지붕, 둥근 창 */
export function mushroomTea(): ModelDef {
  const b = resto({
    wall: 'cream',
    trim: 'brown',
    counter: 'peach',
    floorA: 'leaf',
    floorB: 'mint',
    paneFront: 'lampGlow',
    paneSide: 'greenGlow',
    awnA: 'red',
    awnB: 'white',
  });
  // 둥근 창(정면 양옆을 원으로 덮는다)
  for (const cxw of [8, 31]) {
    b.cylinder(cxw, 21, 3, 3, 0, 'brown');
    for (let z = 4; z <= 11; z++)
      for (let x = cxw - 4; x <= cxw + 4; x++) b.set(x, 21, z, (x - cxw) ** 2 + (z - 7.5) ** 2 <= 11 ? 'greenGlow' : 'cream');
    for (let z = 4; z <= 11; z++)
      for (let x = cxw - 4; x <= cxw + 4; x++)
        if ((x - cxw) ** 2 + (z - 7.5) ** 2 > 8 && (x - cxw) ** 2 + (z - 7.5) ** 2 <= 12) b.set(x, 21, z, 'brown');
    b.box(cxw, 21, 5, cxw, 21, 10, 'brown');
  }
  // 버섯 갓
  const cx = 19.5;
  const cy = 11;
  ellipse(b, cx, cy, 14, 14, 19.4, 11.2, 'cream');
  const spots: ReadonlyArray<readonly [number, number, number]> = [
    [10, 8, 3], [27, 9, 3.4], [19, 14, 2.6], [15, 17, 2], [30, 15, 2], [6, 13, 1.8], [22, 4, 2.2], [34, 12, 1.4],
  ];
  for (let z = 15; z <= 28; z++) {
    const k = Math.sqrt(Math.max(0, 1 - ((z - 15) / 14.4) ** 2));
    ellipse(b, cx, cy, z, z, 19.4 * k, 11.4 * k, 'red');
  }
  b.paint((x, y, z) => z >= 15 && spots.some(([sx, sy, r]) => (x - sx) ** 2 + ((y - sy) * 1.3) ** 2 <= r * r), 'white');
  // 갓 가장자리 둥근 테
  ring(b, cx, cy, 15, 17.6, 19.6, 'pink');
  b.set(cx, 4, 29, 'pinkGlow');
  return still(b.build());
}

// ───────────────────────── 테이블 ─────────────────────────
/** 파라솔 테이블 + 의자 2 (12×12×14) */
export function cafeTable(): ModelDef {
  const b = createBuilder(12, 12, 14);
  // 의자 2(좌우)
  for (const [x0, c] of [[0, 'pink'], [9, 'mint']] as const) {
    b.box(x0, 4, 0, x0, 4, 3, 'white').box(x0 + 2, 4, 0, x0 + 2, 4, 3, 'white');
    b.box(x0, 7, 0, x0, 7, 3, 'white').box(x0 + 2, 7, 0, x0 + 2, 7, 3, 'white');
    b.box(x0, 4, 4, x0 + 2, 7, 4, c);
    b.box(x0 === 0 ? 0 : 11, 4, 5, x0 === 0 ? 0 : 11, 7, 7, c);
  }
  // 테이블: 기둥 + 둥근 상판
  b.cylinder(5.5, 5.5, 0, 0, 1.6, 'gray');
  b.box(5, 5, 1, 6, 6, 10, 'white');
  b.cylinder(5.5, 5.5, 5, 5, 3, 'cream');
  b.cylinder(5.5, 5.5, 6, 6, 2.2, 'brown');
  // 파라솔: 방사 줄무늬 + 물결 가장자리 + 꼭지
  for (let z = 11; z <= 12; z++) b.cylinder(5.5, 5.5, z, z, z === 11 ? 5.6 : 4.4, 'red');
  b.cylinder(5.5, 5.5, 13, 13, 1.8, 'red');
  b.paint((x, y, z) => z >= 11 && z <= 12 && Math.floor(turn(x, y, 5.5, 5.5) * 8) % 2 === 0, 'white');
  b.set(5, 5, 13, 'white').set(6, 6, 13, 'white');
  b.paint((x, y, z) => z === 11 && Math.floor(turn(x, y, 5.5, 5.5) * 8) % 2 === 1 && (x - 5.5) ** 2 + (y - 5.5) ** 2 > 24, 'pink');
  b.set(5, 5, 14 - 1, 'lampGlow');
  return still(b.build());
}

/** 피크닉 테이블 (16×10×5): 체크 식탁보 + 양쪽 벤치 */
export function picnicTable(): ModelDef {
  const b = createBuilder(16, 10, 5);
  for (const x of [1, 13]) {
    b.box(x, 3, 0, x + 1, 6, 1, 'darkBrown');
    b.box(x, 0, 0, x + 1, 1, 1, 'darkBrown').box(x, 8, 0, x + 1, 9, 1, 'darkBrown');
  }
  b.box(0, 0, 2, 15, 1, 2, 'brown').box(0, 8, 2, 15, 9, 2, 'brown');
  b.box(0, 2, 3, 15, 7, 4, 'brown');
  for (let x = 0; x < 16; x++) for (let y = 2; y <= 7; y++) b.set(x, y, 4, (x >> 1) % 2 === (y >> 1) % 2 ? 'red' : 'white');
  b.box(0, 2, 3, 15, 2, 3, 'darkBrown').box(0, 7, 3, 15, 7, 3, 'darkBrown');
  // 식탁보 위 작은 꽃병
  b.set(7, 4, 4, 'sky');
  return still(b.build());
}

// ───────────────────────── 푸드트럭 (28×14×22) ─────────────────────────
interface TruckStyle {
  body: VoxelColor;
  trim: VoxelColor;
  awnA: VoxelColor;
  awnB: VoxelColor;
  board: VoxelColor;
  sign: (b: Builder) => void;
}

/** 모서리가 둥근 상자(세로 모서리 깎음) */
function rbox(b: Builder, x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, c: VoxelColor): void {
  for (let z = z0; z <= z1; z++)
    for (let y = y0; y <= y1; y++)
      for (let x = x0; x <= x1; x++) if (!((x === x0 || x === x1) && (y === y0 || y === y1))) b.set(x, y, z, c);
}

function wheelX(b: Builder, cx: number, cz: number, r: number, y0: number, y1: number): void {
  for (let z = cz - r; z <= cz + r; z++)
    for (let x = cx - r; x <= cx + r; x++) {
      const d2 = (x - cx) ** 2 + (z - cz) ** 2;
      if (d2 <= r * r) b.box(x, y0, z, x, y1, z, d2 <= 1.5 ? 'silver' : 'black');
    }
}

function truck(s: TruckStyle): ModelDef {
  const b = createBuilder(28, 14, 22);
  // 차체(적재함) + 운전석 + 보닛
  rbox(b, 0, 2, 3, 19, 11, 12, s.body);
  rbox(b, 20, 2, 3, 27, 11, 7, s.body);
  rbox(b, 20, 2, 8, 25, 11, 11, s.body);
  b.box(20, 2, 12, 26, 11, 12, 'white');
  rbox(b, -0, 1, 13, 19, 12, 13, 'white');
  // 아랫단 띠 + 지붕 가장자리 전구
  b.paint((_x, _y, z) => z >= 3 && z <= 4, s.trim);
  b.paint((x, y, z) => z === 13 && (x === 0 || x === 19 || y === 1 || y === 12) && (x + y) % 2 === 0, 'lampGlow');
  // 운전석 유리 + 헤드라이트 + 범퍼
  b.box(25, 3, 8, 25, 10, 10, 'sky').box(25, 6, 8, 25, 7, 10, 'cyan');
  b.box(20, 11, 8, 24, 11, 10, 'sky').box(20, 2, 8, 24, 2, 10, 'sky');
  b.box(22, 11, 8, 22, 11, 10, s.body).box(22, 2, 8, 22, 2, 10, s.body);
  b.box(27, 3, 4, 27, 4, 5, 'lampGlow').box(27, 9, 4, 27, 10, 5, 'lampGlow');
  b.box(27, 2, 3, 27, 11, 3, 'steel');
  b.box(0, 2, 3, 0, 11, 3, 'steel');
  // 뒷문 창문 + 옆면(+y) 주문 창
  b.box(9, 11, 5, 19, 11, 11, s.trim);
  b.box(10, 11, 6, 18, 11, 10, 'lampGlow');
  b.box(14, 11, 6, 14, 11, 10, s.trim);
  b.box(9, 12, 5, 19, 13, 5, 'white');
  b.set(11, 12, 6, 'yellow').set(16, 12, 6, 'pink');
  // Glow 메뉴판(왼쪽 위)
  b.box(1, 11, 7, 7, 11, 12, 'black');
  b.box(2, 11, 8, 6, 11, 11, s.board);
  b.box(2, 11, 10, 6, 11, 10, 'black').box(3, 11, 8, 5, 11, 8, 'black');
  // 줄무늬 차양(+y 쪽으로 튀어나옴)
  for (let x = 8; x <= 20; x++) {
    const c = ((x - 8) >> 1) % 2 === 0 ? s.awnA : s.awnB;
    b.set(x, 12, 12, c).set(x, 13, 11, c);
    if (x % 2 === 0) b.set(x, 13, 10, c);
  }
  // 거대 음식 간판은 지붕(z 14 이상)에 놓는다
  s.sign(b);
  // 바퀴(양쪽)
  for (const cx of [4, 22])
    for (const [y0, y1] of [[0, 1], [12, 13]] as const) wheelX(b, cx, 3, 3, y0, y1);
  return still(b.build());
}

const CX = 10;
const CY = 7;

function burgerSign(b: Builder): void {
  ellipse(b, CX, CY, 14, 14, 6.2, 4.2, 'orange');
  ellipse(b, CX, CY, 15, 15, 6.6, 4.6, 'chocolate');
  ellipse(b, CX, CY, 16, 16, 7.2, 5, 'leaf');
  b.paint((x, y, z) => z === 16 && hash(x, y, 0, 3) === 0, 'darkLeaf');
  b.box(4, 3, 17, 16, 11, 17, 'yellow');
  b.paint((x, y, z) => z === 17 && (x === 4 || x === 16 || y === 3 || y === 11) && (x + y) % 2 === 0, 'orange');
  dome(b, CX, CY, 18, 6.6, 4.6, 3, 'orange');
  b.paint((x, y, z) => z >= 20 && hash(x, y, z, 4) === 0, 'white');
  b.set(9, 7, 21, 'white').set(12, 6, 21, 'white').set(8, 5, 21, 'white');
}

function churroSign(b: Builder): void {
  cone(b, CX, CY, 14, 17, 2.6, 4.4, 'red');
  b.paint((x, y, z) => z >= 14 && z <= 17 && Math.floor(turn(x, y, CX, CY) * 8) % 2 === 0, 'white');
  ring(b, CX, CY, 17, 3.4, 4.6, 'white');
  [-1, 0, 1].forEach((k, i) => {
    const x0 = CX - 0.5 + k * 3;
    for (let z = 18; z <= 21; z++) {
      const off = k * (z - 17) * 0.5;
      const c: VoxelColor = z === 21 ? 'chocolate' : (z + i) % 2 === 0 ? 'orange' : 'yellow';
      b.box(x0 + off, CY - 1, z, x0 + off + 1, CY, z, c);
    }
  });
  b.set(CX - 3, CY, 21, 'white').set(CX + 3, CY - 1, 21, 'white');
}

function bobaSign(b: Builder): void {
  cone(b, CX, CY, 14, 19, 2.8, 4, 'peach');
  b.cylinder(CX, CY, 14, 15, 2.8, 'black');
  b.paint((x, y, z) => z >= 14 && z <= 15 && hash(x, y, z, 2) === 0, 'chocolate');
  b.paint((x, y, z) => z >= 16 && z <= 19 && hash(x, y, z, 7) === 0, 'cream');
  b.cylinder(CX, CY, 19, 19, 3.8, 'white');
  b.cylinder(CX, CY, 20, 20, 4.2, 'lavender');
  b.set(CX, CY, 21, 'lavender');
  b.box(CX + 1, CY, 19, CX + 1, CY, 21, 'hotPink');
  b.set(CX + 1, CY, 20, 'white');
}

function hotdogSign(b: Builder): void {
  rodX(b, 3, 17, CY, 16, 2.7, 'peach');
  b.set(2, CY, 16, 'peach').set(18, CY, 16, 'peach');
  rodX(b, 2, 18, CY, 17.8, 1.9, 'red');
  b.sphere(2, CY, 17.8, 1.9, 'red').sphere(18, CY, 17.8, 1.9, 'red');
  b.paint((x, y, z) => z >= 19 && z <= 20 && x >= 3 && x <= 17 && ((x + Math.floor(y / 1)) % 2 === 0), 'yellow');
  for (let x = 3; x <= 17; x++) b.set(x, x % 2 === 0 ? CY - 1 : CY + 1, 20, 'yellow');
}

function crepeSign(b: Builder): void {
  cone(b, CX, CY, 14, 17, 0.8, 3.6, 'cream');
  b.paint((x, y, z) => z >= 14 && z <= 17 && Math.floor(turn(x, y, CX, CY) * 6) % 2 === 0, 'pink');
  b.paint((x, y, z) => z === 17 && hash(x, y, 0, 2) === 0, 'white');
  ellipse(b, CX, CY, 18, 18, 4.4, 3.8, 'cream');
  ellipse(b, CX, CY, 19, 19, 4.2, 3.6, 'white');
  ellipse(b, CX, CY, 20, 20, 2.8, 2.4, 'white');
  b.paint((x, _y, z) => z === 18 && (x + z) % 3 === 0, 'chocolate');
  b.sphere(CX - 2, CY, 20, 1.3, 'red').sphere(CX + 2, CY - 1, 20, 1.3, 'red');
  b.set(CX, CY, 21, 'red').set(CX, CY + 1, 21, 'pinkGlow');
}

function takoyakiSign(b: Builder): void {
  ellipse(b, CX, CY, 14, 15, 7.4, 4.6, 'white');
  b.paint((x, y, z) => z === 15 && (((x - CX) / 7.4) ** 2 + ((y - CY) / 4.6) ** 2) > 0.62, 'red');
  for (const bx of [CX - 4, CX, CX + 4]) {
    b.sphere(bx, CY, 17.6, 2.7, 'brown');
  }
  b.paint((x, y, z) => z >= 18 && z <= 20 && hash(x, y, z, 5) !== 0 && Math.abs(y - CY) <= 2, 'chocolate');
  b.paint((x, y, z) => z >= 19 && hash(x, y, z + 3, 7) === 0, 'white');
  b.paint((x, y, z) => z >= 19 && hash(x, y, z + 8, 9) === 0, 'lime');
  b.paint((x, y, z) => z >= 20 && hash(x, y, z + 1, 6) === 0, 'orange');
  b.box(CX, CY, 20, CX, CY, 21, 'sand').set(CX, CY, 21, 'red');
}

export const burgerTruck = (): ModelDef => truck({ body: 'orange', trim: 'red', awnA: 'red', awnB: 'white', board: 'lampGlow', sign: burgerSign });
export const churroTruck = (): ModelDef => truck({ body: 'yellow', trim: 'chocolate', awnA: 'brown', awnB: 'white', board: 'orangeGlow', sign: churroSign });
export const bobaTruck = (): ModelDef => truck({ body: 'lavender', trim: 'purple', awnA: 'hotPink', awnB: 'white', board: 'pinkGlow', sign: bobaSign });
export const hotdogTruck = (): ModelDef => truck({ body: 'red', trim: 'yellow', awnA: 'yellow', awnB: 'white', board: 'lampGlow', sign: hotdogSign });
export const crepeTruck = (): ModelDef => truck({ body: 'pink', trim: 'cream', awnA: 'hotPink', awnB: 'cream', board: 'pinkGlow', sign: crepeSign });
export const takoyakiTruck = (): ModelDef => truck({ body: 'teal', trim: 'coral', awnA: 'coral', awnB: 'white', board: 'cyanGlow', sign: takoyakiSign });

// ───────────────────────── 음식 아이템 ─────────────────────────
/** 접시: 가운데 원판 + 가장자리 */
function plate(b: Builder, cx: number, cy: number, rx: number, ry: number, rim: VoxelColor = 'white'): void {
  ellipse(b, cx, cy, 0, 0, rx, ry, 'white');
  b.paint((x, y, z) => z === 0 && (((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2) > 0.62, rim);
}

/** 버거 5×5×6 */
export function burger(): ModelDef {
  const b = createBuilder(5, 5, 6);
  ellipse(b, 2, 2, 0, 0, 2.3, 2.3, 'orange');
  ellipse(b, 2, 2, 1, 1, 2.5, 2.5, 'chocolate');
  ellipse(b, 2, 2, 2, 2, 2.6, 2.6, 'leaf');
  b.box(0, 0, 3, 4, 4, 3, 'yellow');
  ellipse(b, 2, 2, 4, 4, 2.5, 2.5, 'orange');
  ellipse(b, 2, 2, 5, 5, 1.7, 1.7, 'orange');
  b.set(1, 1, 5, 'white').set(3, 2, 5, 'white').set(2, 3, 4, 'white');
  return still(b.build());
}

/** 츄러스 4×4×8: 종이 슬리브에 꽂은 막대 */
export function churro(): ModelDef {
  const b = createBuilder(4, 4, 8);
  b.box(0, 0, 0, 3, 3, 3, 'white');
  b.paint((x, y, z) => z <= 3 && (x + y) % 2 === 0, 'red');
  for (let z = 4; z <= 7; z++) b.box(1, 1, z, 2, 2, z, z === 7 ? 'chocolate' : z % 2 === 0 ? 'orange' : 'yellow');
  b.set(0, 1, 4, 'orange').set(3, 2, 5, 'orange').set(1, 3, 6, 'white');
  return still(b.build());
}

/** 버블티 5×5×8: 펄 점이 보이는 컵 + 빨대 */
export function bobaTea(): ModelDef {
  const b = createBuilder(5, 5, 8);
  b.cylinder(2, 2, 0, 5, 2.2, 'peach');
  b.cylinder(2, 2, 0, 1, 2.2, 'black');
  b.paint((x, y, z) => z <= 3 && hash(x, y, z, 3) === 0, 'black');
  b.paint((x, y, z) => z <= 1 && hash(x, y, z, 2) === 0, 'chocolate');
  b.cylinder(2, 2, 5, 5, 2.2, 'white');
  b.cylinder(2, 2, 6, 6, 2.2, 'lavender');
  b.box(3, 2, 5, 3, 2, 7, 'hotPink');
  b.set(3, 2, 6, 'white');
  return still(b.build());
}

/** 핫도그 7×4×4 */
export function hotdog(): ModelDef {
  const b = createBuilder(7, 4, 4);
  rodX(b, 1, 5, 1.5, 1.4, 1.6, 'peach');
  b.set(0, 1, 1, 'peach').set(6, 1, 1, 'peach');
  rodX(b, 0, 6, 1.5, 2.4, 1.2, 'red');
  for (let x = 0; x <= 6; x++) b.set(x, x % 2 === 0 ? 1 : 2, 3, 'yellow');
  return still(b.build());
}

/** 크레페 5×5×7: 종이로 감싼 원뿔 + 크림 + 딸기 */
export function crepe(): ModelDef {
  const b = createBuilder(5, 5, 7);
  cone(b, 2, 2, 0, 3, 0.6, 2.4, 'cream');
  b.paint((x, y, z) => z <= 2 && Math.floor(turn(x, y, 2, 2) * 4) % 2 === 0, 'pink');
  b.paint((x, y, z) => z === 3 && (x + y) % 2 === 0, 'chocolate');
  ellipse(b, 2, 2, 4, 4, 2.5, 2.5, 'white');
  ellipse(b, 2, 2, 5, 5, 1.7, 1.7, 'white');
  b.set(2, 2, 6, 'red').set(1, 2, 5, 'red').set(3, 2, 5, 'red').set(2, 3, 6, 'pinkGlow');
  return still(b.build());
}

/** 타코야키 7×5×5: 꼬치 + 소스·마요·가쓰오부시 */
export function takoyaki(): ModelDef {
  const b = createBuilder(7, 5, 5);
  ellipse(b, 3, 2, 0, 0, 3.4, 2.4, 'white');
  b.paint((x, y, z) => z === 0 && (((x - 3) / 3.4) ** 2 + ((y - 2) / 2.4) ** 2) > 0.55, 'red');
  for (const bx of [1.4, 3, 4.6]) b.sphere(bx, 2, 2, 1.4, 'brown');
  b.paint((x, y, z) => z >= 2 && hash(x, y, z, 4) !== 0, 'chocolate');
  b.set(3, 2, 3, 'white').set(2, 2, 3, 'white').set(4, 1, 3, 'lime').set(1, 2, 3, 'orange').set(5, 2, 3, 'orange');
  b.box(3, 2, 3, 3, 2, 4, 'sand').set(3, 2, 4, 'red');
  return still(b.build());
}

/** 접시 케이크 7×7×5 */
export function plateCake(): ModelDef {
  const b = createBuilder(7, 7, 5);
  plate(b, 3, 3, 3.4, 3.4, 'pink');
  const rows: ReadonlyArray<readonly [number, number, number]> = [[5, 1, 5], [4, 1, 5], [3, 2, 4], [2, 3, 3]];
  for (const [y, xa, xb] of rows) {
    b.box(xa, y, 1, xb, y, 1, 'pink').box(xa, y, 2, xb, y, 2, 'white').box(xa, y, 3, xb, y, 3, 'pink');
  }
  b.set(3, 4, 4, 'red').set(3, 5, 4, 'red').set(3, 4, 4, 'red').set(4, 4, 4, 'white');
  b.set(2, 5, 4, 'leaf');
  return still(b.build());
}

/** 접시 파르페 7×7×8 */
export function plateParfait(): ModelDef {
  const b = createBuilder(7, 7, 8);
  plate(b, 3, 3, 3.4, 3.4, 'lavender');
  const layers: VoxelColor[] = ['lavender', 'lavender', 'white', 'yellow', 'white', 'pink'];
  layers.forEach((c, i) => b.cylinder(3, 3, 1 + i, 1 + i, 2.1, c));
  b.cylinder(3, 3, 7, 7, 1.4, 'white');
  b.set(3, 3, 7, 'red').set(5, 3, 6, 'sand').set(5, 3, 7, 'sand');
  b.set(2, 2, 7, 'pinkGlow');
  return still(b.build());
}

/** 접시 버거 세트 9×7×6: 버거 + 감자튀김 */
export function plateBurgerSet(): ModelDef {
  const b = createBuilder(9, 7, 6);
  plate(b, 4, 3, 4.4, 3.4, 'orange');
  ellipse(b, 2.5, 3, 1, 1, 2.3, 2.3, 'orange');
  ellipse(b, 2.5, 3, 2, 2, 2.4, 2.4, 'chocolate');
  ellipse(b, 2.5, 3, 3, 3, 2.5, 2.5, 'leaf');
  ellipse(b, 2.5, 3, 4, 4, 2.4, 2.4, 'orange');
  ellipse(b, 2.5, 3, 5, 5, 1.6, 1.6, 'orange');
  b.set(2, 3, 5, 'white').set(3, 2, 5, 'white');
  // 감자튀김(들쭉날쭉)
  for (let x = 5; x <= 7; x++) for (let y = 1; y <= 4; y++) b.box(x, y, 1, x, y, 2 + hash(x, y, 0, 3), 'yellow');
  b.set(7, 5, 1, 'red').set(6, 5, 1, 'red');
  return still(b.build());
}

/** 접시 밀크셰이크 7×7×9 */
export function plateMilkshake(): ModelDef {
  const b = createBuilder(7, 7, 9);
  plate(b, 3, 3, 3.4, 3.4, 'cyan');
  b.cylinder(3, 3, 1, 1, 1.6, 'steel');
  b.cylinder(3, 3, 2, 5, 2.2, 'pink');
  b.paint((x, y, z) => z >= 2 && z <= 5 && Math.floor(turn(x, y, 3, 3) * 4) % 2 === 0 && z % 2 === 0, 'white');
  b.cylinder(3, 3, 6, 6, 2.2, 'white');
  b.cylinder(3, 3, 7, 7, 1.4, 'white');
  b.set(3, 3, 8, 'red').set(2, 2, 8, 'white');
  b.box(4, 4, 4, 4, 4, 8, 'mint').set(4, 4, 6, 'white');
  return still(b.build());
}

/** 접시 새우튀김 9×7×4 */
export function plateShrimp(): ModelDef {
  const b = createBuilder(9, 7, 4);
  plate(b, 4, 3, 4.4, 3.4, 'coral');
  const shrimp: ReadonlyArray<ReadonlyArray<readonly [number, number]>> = [
    [[1, 1], [2, 1], [3, 1], [4, 2]],
    [[1, 3], [2, 3], [3, 3], [4, 3]],
    [[2, 5], [3, 5], [4, 5], [5, 4]],
  ];
  shrimp.forEach((cells, i) => {
    cells.forEach(([x, y], k) => b.box(x, y, 1, x, y, k === 1 || k === 2 ? 2 : 1, k % 2 === 0 ? 'orange' : 'yellow'));
    const [tx, ty] = cells[cells.length - 1] as readonly [number, number];
    b.set(tx + 1, ty, 1, 'red').set(tx + 1, ty + (i === 1 ? 0 : 1), 2, 'coral');
  });
  b.box(7, 2, 1, 7, 3, 2, 'yellow').set(7, 2, 2, 'lime').set(7, 5, 1, 'leaf');
  return still(b.build());
}

/** 접시 조개구이 9×7×4 */
export function plateClam(): ModelDef {
  const b = createBuilder(9, 7, 4);
  plate(b, 4, 3, 4.4, 3.4, 'teal');
  for (const [cx, cy] of [[2, 2], [5, 2], [3.5, 4.5]] as const) {
    ellipse(b, cx, cy, 1, 1, 1.9, 1.7, 'coral');
    ellipse(b, cx, cy, 2, 2, 1.4, 1.2, 'peach');
    b.set(cx, cy, 3, 'white');
    b.paint((x, y, z) => z === 1 && Math.floor(turn(x, y, cx, cy) * 6) % 2 === 0, 'peach');
  }
  b.box(7, 3, 1, 7, 4, 1, 'yellow').set(7, 4, 2, 'yellow').set(7, 2, 1, 'leaf');
  return still(b.build());
}

/** 접시 차 7×7×5: 찻잔 + 소서 + 쿠키 */
export function plateTea(): ModelDef {
  const b = createBuilder(7, 7, 5);
  plate(b, 3, 3, 3.4, 3.4, 'sky');
  b.cylinder(2.5, 3, 1, 3, 1.8, 'sky');
  b.cylinder(2.5, 3, 3, 3, 1.4, 'orange');
  b.set(4, 3, 2, 'sky').set(5, 3, 2, 'white').set(4, 3, 1, 'sky');
  b.set(5, 5, 1, 'pink').set(4, 5, 1, 'pink').set(5, 5, 2, 'hotPink');
  b.set(2, 3, 4, 'white');
  return still(b.build());
}

/** 접시 버섯 파이 7×7×5: 빨간 갓 + 흰 점 */
export function plateMushroomPie(): ModelDef {
  const b = createBuilder(7, 7, 5);
  plate(b, 3, 3, 3.4, 3.4, 'leaf');
  b.cylinder(3, 3, 1, 1, 3, 'sand');
  b.cylinder(3, 3, 2, 2, 1.3, 'cream');
  b.cylinder(3, 3, 3, 3, 2.9, 'red');
  b.cylinder(3, 3, 4, 4, 1.9, 'red');
  b.set(1, 3, 3, 'white').set(5, 2, 3, 'white').set(3, 5, 3, 'white').set(3, 3, 4, 'white').set(4, 2, 4, 'white');
  return still(b.build());
}

/** 아이스크림 콘 5×5×9: 와플 콘 + 딸기·민트 두 스쿱 + 체리 */
export function iceCreamCone(): ModelDef {
  const b = createBuilder(5, 5, 9);
  cone(b, 2, 2, 0, 3, 0.6, 2.2, 'sand');
  b.paint((x, y, z) => z <= 3 && (x + y + z) % 2 === 0, 'orange');
  ellipsoid(b, 2, 2, 4.5, 2.4, 2.4, 1.6, 'pink');
  ellipsoid(b, 2, 2, 6.5, 1.9, 1.9, 1.4, 'mint');
  b.set(2, 2, 8, 'red').set(1, 3, 5, 'white').set(3, 1, 6, 'white');
  return still(b.build());
}

/** 타코 7×4×5: 노란 반달 껍질 + 상추·토마토·치즈 */
export function taco(): ModelDef {
  const b = createBuilder(7, 4, 5);
  b.box(0, 1, 0, 6, 2, 0, 'yellow');
  b.box(0, 0, 1, 6, 0, 3, 'yellow');
  b.box(0, 3, 1, 6, 3, 3, 'yellow');
  b.box(1, 1, 1, 5, 2, 2, 'leaf');
  for (let x = 1; x <= 5; x++) b.set(x, 1 + (x % 2), 3, x % 2 === 0 ? 'red' : 'orange');
  b.set(3, 1, 4, 'lime').set(2, 2, 4, 'white');
  return still(b.build());
}

/** 도넛 5×5×3: 분홍 글레이즈 + 스프링클 */
export function donut(): ModelDef {
  const b = createBuilder(5, 5, 3);
  for (let y = 0; y < 5; y++)
    for (let x = 0; x < 5; x++) {
      const d = Math.hypot(x - 2, y - 2);
      if (d < 0.9 || d > 2.5) continue;
      b.set(x, y, 0, 'sand').set(x, y, 1, 'pink');
      if (hash(x, y, 2, 3) === 0) b.set(x, y, 2, 'white');
      else if (hash(x, y, 2, 3) === 1) b.set(x, y, 2, 'yellow');
    }
  return still(b.build());
}

/** 팝콘 5×5×7: 빨강·흰 줄무늬 컵 + 팝콘 */
export function popcorn(): ModelDef {
  const b = createBuilder(5, 5, 7);
  b.box(0, 0, 0, 4, 4, 3, 'white');
  b.paint((x, y, z) => z <= 3 && (x + y) % 2 === 0, 'red');
  for (let z = 4; z <= 6; z++) for (let y = 0; y < 5; y++) for (let x = 0; x < 5; x++) if (hash(x, y, z, 5) !== 0 && Math.hypot(x - 2, y - 2) <= 2.6 - (z - 4) * 0.5) b.set(x, y, z, hash(x, y, z, 2) === 0 ? 'yellow' : 'cream');
  return still(b.build());
}
