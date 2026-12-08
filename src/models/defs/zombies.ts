// 한밤의 소동 — 으스스하지만 귀여운 좀비 복셀 (ZOMBIE.md "모델 ID 계약").
// 색: 연초록 피부·보라 천·toxicGlow(발광) 눈. 피·고어 없음: 꿰맨 자국, 단추 눈, 삐져나온 솜, 반창고, 찢어진 소매뿐.
// 동작은 "포즈 값 → 복셀" 함수. 모든 프레임의 크기는 같고 발은 z=0, 정면은 +y(팔을 앞으로 뻗음).
// 낮·밤 구분: 초록 피부/털 + 팔 뻗은 자세 + 한쪽 눈(단추·발광·X).
import type { VoxelColor } from '../../config/palette';
import { createBuilder, still, type Builder, type ModelDef, type VoxelModel } from '../voxel';
import type { AnimState } from '../anims';
import { ellipsoid, line3 } from './food';

export type ZombieId = 'zombieVisitorA' | 'zombieVisitorB' | 'zombieCat' | 'zombieBear' | 'zombieBoss';
export type ZombieAnims = Partial<Record<AnimState, ModelDef>>;

const frames = (fps: number, ms: VoxelModel[]): ModelDef => ({ frames: ms, fps });

interface Foot {
  /** 앞(+)/뒤(-)로 내민 칸 수 */
  dy: number;
  /** 들어 올린 칸 수 */
  dz?: number;
}

/** 위쪽(z >= zFrom)만 x 로 dx 칸 민다 — 어슬렁 흔들림. 범위 밖은 가장자리 열로 눌러 담는다 */
function lean(m: VoxelModel, dx: number, zFrom: number): VoxelModel {
  if (dx === 0) return m;
  const cells = new Uint8Array(m.cells.length);
  for (let z = 0; z < m.h; z++)
    for (let y = 0; y < m.d; y++)
      for (let x = 0; x < m.w; x++) {
        const v = m.cells[(z * m.d + y) * m.w + x] ?? 0;
        if (v === 0) continue;
        const nx = z >= zFrom ? Math.min(m.w - 1, Math.max(0, x + dx)) : x;
        cells[(z * m.d + y) * m.w + nx] = v;
      }
  return { ...m, cells };
}

/** 타원체 앞면(+y 쪽 표면) y. 얼굴 점을 표면에 붙일 때 쓴다. 표면 밖이면 -1 */
const frontY =
  (cx: number, cy: number, cz: number, rx: number, ry: number, rz: number) =>
  (x: number, z: number): number => {
    const r = 1 - ((x - cx) / rx) ** 2 - ((z - cz) / rz) ** 2;
    return r < 0 ? -1 : Math.floor(cy + ry * Math.sqrt(r) + 1e-9);
  };

/** 표면(f)의 (x,z) 한 칸을 칠한다 */
function dot(b: Builder, f: (x: number, z: number) => number, x: number, z: number, c: VoxelColor): void {
  const y = f(x, z);
  if (y >= 0) b.set(x, y, z, c);
}

/** 두 점 사이를 둥근 팔다리(구를 이어 붙임)로 */
function limb(b: Builder, a: readonly [number, number, number], e: readonly [number, number, number], r0: number, r1: number, c: VoxelColor): void {
  const n = Math.max(2, Math.round(Math.max(Math.abs(e[0] - a[0]), Math.abs(e[1] - a[1]), Math.abs(e[2] - a[2])) / 1.5));
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    b.sphere(a[0] + (e[0] - a[0]) * t, a[1] + (e[1] - a[1]) * t, a[2] + (e[2] - a[2]) * t, r0 + (r1 - r0) * t, c);
  }
}

// ───────────────────────── 졸린 방문객 좀비 (10×8×16) ─────────────────────────
interface ZKidStyle {
  shirt: VoxelColor;
  stripe: VoxelColor;
  pants: VoxelColor;
  shoe: VoxelColor;
  hair: VoxelColor;
  /** 머리 윗면 반짝임·가르마 색 */
  hi: VoxelColor;
  /** 찢긴 옷에 덧댄 헝겊 */
  patch: VoxelColor;
  pigtails?: boolean;
  bow?: boolean;
  ahoge?: boolean;
  part?: boolean;
}

interface ZKidPose {
  oz?: number;
  /** 머리 좌우 기울임(-1..1) */
  hx?: number;
  legL?: Foot;
  legR?: Foot;
  /** 어깨 높이 변화(-1 | 0). 1 은 머리와 겹친다 */
  armL?: number;
  armR?: number;
  /** 몸 위쪽이 좌우로 밀리는 칸 수 */
  lean?: number;
}

function zKid(s: ZKidStyle, p: ZKidPose = {}): VoxelModel {
  const b = createBuilder(10, 8, 16);
  const oz = p.oz ?? 0;
  const hx = p.hx ?? 0;
  const zt = 3 + oz; // 몸통 바닥
  const zh = zt + 3; // 머리 바닥
  const legL = p.legL ?? { dy: 0 };
  const legR = p.legR ?? { dy: 0 };

  // 다리 + 신발(질질 끌림: dz 없이 바닥에 붙인다)
  for (const [x0, leg] of [[3, legL], [5, legR]] as const) {
    const zf = leg.dz ?? 0;
    b.box(x0, 3 + leg.dy, zf + 1, x0 + 1, 4 + leg.dy, Math.max(zf + 2, zt - 1), s.pants);
    b.box(x0, 3 + leg.dy, zf, x0 + 1, 5 + leg.dy, zf, s.shoe);
  }
  // 몸통(줄무늬 티) + 찢긴 자리(초록 맨살)와 덧댄 헝겊
  for (let i = 0; i < 3; i++) b.box(3, 2, zt + i, 6, 5, zt + i, i % 2 === 0 ? s.stripe : s.shirt);
  b.set(3, 5, zt + 1, 'sickGreen').set(4, 5, zt + 1, 'sickGreen').set(3, 5, zt, 'sickGreen');
  b.set(6, 5, zt + 2, s.patch).set(6, 5, zt + 1, s.patch);

  // 앞으로 뻗은 팔 + 늘어진 소매 자락 + 초록 손
  for (const [ax, dz] of [[2, p.armL ?? 0], [7, p.armR ?? 0]] as const) {
    const za = zt + 2 + dz;
    b.box(ax, 3, za, ax, 6, za, s.shirt);
    b.box(ax, 5, za - 1, ax, 6, za - 1, s.shirt);
    b.set(ax, 7, za, 'sickGreen');
  }

  // 머리: 모서리를 깎은 둥근 상자(연초록 피부) + 머리카락
  for (let rz = 0; rz <= 4; rz++)
    for (let y = 1; y <= 6; y++)
      for (let x = 2; x <= 7; x++) {
        const edgeX = x === 2 || x === 7;
        const edgeY = y === 1 || y === 6;
        if ((rz === 0 || rz === 4) && edgeX && edgeY) continue;
        const hair =
          rz === 4 ||
          (rz >= 2 && y <= 2) ||
          (rz === 3 && edgeX) ||
          (rz === 2 && edgeX && y <= 3) ||
          (rz === 3 && y === 6 && (x === 4 || x === 5));
        let c: VoxelColor = hair ? s.hair : 'sickGreen';
        if (rz === 4 && ((y === 5 && (x === 3 || x === 4)) || (s.part && x === 5 && y >= 4))) c = s.hi;
        b.set(x + hx, y, zh + rz, c);
      }

  // 졸린 X 눈(대각선 두 칸만 어둡게) + 볼터치 + 물결 입
  const ez = zh + 2;
  b.set(2 + hx, 6, ez, 'outline').set(3 + hx, 6, ez + 1, 'outline').set(3 + hx, 6, ez, 'white').set(2 + hx, 6, ez + 1, 'white');
  b.set(7 + hx, 6, ez, 'outline').set(6 + hx, 6, ez + 1, 'outline').set(6 + hx, 6, ez, 'white').set(7 + hx, 6, ez + 1, 'white');
  for (const ex of [2, 6]) b.box(ex + hx, 6, zh + 1, ex + 1 + hx, 6, zh + 1, 'blush');
  b.set(4 + hx, 6, zh + 1, 'outline').set(5 + hx, 6, zh, 'outline');
  // 이마 반창고(십자)
  b.box(3 + hx, 6, zh + 4, 6 + hx, 6, zh + 4, 'cream').set(4 + hx, 6, zh + 3, 'cream').set(5 + hx, 6, zh + 3, 'cream');

  // 축 처진 양갈래 / 리본 / 시든 아호게
  if (s.pigtails) {
    for (const tx of [1, 8]) {
      const X = tx + hx;
      b.box(X, 2, zh + 3, X, 3, zh + 3, 'hotPink');
      b.box(X, 2, zh, X, 3, zh + 2, s.hair);
    }
  }
  if (s.bow) b.set(6 + hx, 3, zh + 5, 'violetDark').set(5 + hx, 3, zh + 5, 'purple').set(7 + hx, 3, zh + 5, 'purple');
  if (s.ahoge) {
    b.box(4 + hx, 3, zh + 5, 4 + hx, 4, zh + 5, s.hair);
    b.box(5 + hx, 3, zh + 5, 5 + hx, 4, zh + 5, s.hair);
    b.box(6 + hx, 3, zh + 4, 6 + hx, 4, zh + 4, s.hair);
  }
  return lean(b.build(), p.lean ?? 0, zt);
}

const ZOMBIE_A: ZKidStyle = { shirt: 'pink', stripe: 'white', pants: 'violetDark', shoe: 'sky', hair: 'orange', hi: 'yellow', patch: 'sky', pigtails: true, bow: true };
const ZOMBIE_B: ZKidStyle = { shirt: 'orange', stripe: 'cream', pants: 'navy', shoe: 'gray', hair: 'darkBrown', hi: 'brown', patch: 'mint', ahoge: true, part: true };

const IDLE_Z: ZKidPose[] = [{ armL: 0, armR: 0 }, { oz: -1, hx: 1, armL: -1, armR: 0 }];
const WALK_Z: ZKidPose[] = [
  { legL: { dy: 1 }, legR: { dy: -1 }, armL: 0, armR: -1, lean: -1 },
  { oz: -1, hx: 1, armL: -1, armR: -1 },
  { legL: { dy: -1 }, legR: { dy: 1 }, armL: -1, armR: 0, lean: 1 },
  { oz: -1, hx: -1, armL: 0, armR: 0 },
];

function zKidAnims(s: ZKidStyle): ZombieAnims {
  return { idle: frames(2, IDLE_Z.map((p) => zKid(s, p))), walk: frames(5, WALK_Z.map((p) => zKid(s, p))) };
}

// ───────────────────────── 좀비 고양이 인형 (12×10×22) ─────────────────────────
interface PlushPose {
  oz?: number;
  hx?: number;
  legL?: Foot;
  legR?: Foot;
  /** 팔 높이 변화(-1 | 0) */
  armL?: number;
  armR?: number;
  lean?: number;
  /** 꼬리·귀의 늦은 흔들림(-1..1) */
  sway?: number;
}

function zCat(p: PlushPose = {}): VoxelModel {
  const b = createBuilder(12, 10, 22);
  const BODY: VoxelColor = 'sickGreen';
  const oz = p.oz ?? 0;
  const hx = p.hx ?? 0;
  const sw = p.sway ?? 0;
  const zt = 2 + oz;
  const zc = zt + 9.5;
  const hf = frontY(5.5 + hx, 4.5, zc, 4.5, 4.5, 4.5);
  const legL = p.legL ?? { dy: 0 };
  const legR = p.legR ?? { dy: 0 };

  // 축 처진 꼬리(꿰맨 마디 + 솜 끝)
  for (let k = 0; k <= 7; k++) {
    const tx = 5 + Math.round(Math.sin(k * 0.7 + sw * 0.9) * 1.6);
    const c: VoxelColor = k === 3 ? 'outline' : k >= 6 ? 'cream' : BODY;
    b.box(tx, 0, zt + 1 + k, tx + 1, 1, zt + 1 + k, c);
  }
  // 발(질질) + 다리
  for (const [x0, leg] of [[3, legL], [6, legR]] as const) {
    const zf = leg.dz ?? 0;
    b.box(x0, 3 + leg.dy, zf, x0 + 2, 6 + leg.dy, zf + 1, BODY);
    b.set(x0 + 1, 6 + leg.dy, zf, 'purple');
    if (zt - 1 >= zf + 2) b.box(x0, 4, zf + 2, x0 + 2, 5, zt - 1, BODY);
  }
  // 몸 + 솜 배 + 꿰맨 자국 + 보라 헝겊
  b.cylinder(5.5, 4.5, zt, zt + 5, 3.6, BODY);
  b.paint((x, y, z) => z >= zt && z <= zt + 4 && y >= 7 && x >= 4 && x <= 7, 'cream');
  b.paint((x, y, z) => x >= 7 && y >= 6 && z >= zt && z <= zt + 1, 'violetDark');
  b.set(5, 8, zt + 1, 'outline').set(6, 8, zt + 2, 'outline').set(5, 8, zt + 3, 'outline').set(6, 8, zt + 4, 'outline');
  // 너덜한 목도리 + 방울
  b.paint((_x, _y, z) => z === zt + 5, 'violetDark');
  b.set(5, 8, zt + 5, 'yellow').set(6, 8, zt + 5, 'yellow');
  // 앞으로 뻗은 팔(손끝은 솜)
  for (const [x0, dz] of [[0, p.armL ?? 0], [10, p.armR ?? 0]] as const) {
    const za = zt + 3 + dz;
    b.box(x0, 4, za, x0 + 1, 8, za + 1, BODY);
    b.box(x0, 9, za, x0 + 1, 9, za + 1, 'cream');
  }

  // 머리
  b.sphere(5.5 + hx, 4.5, zc, 4.5, BODY);
  // 오른쪽 귀: 쫑긋(끝이 늦게 흔들림), 왼쪽 귀: 축 처짐
  for (let k = 0; k <= 3; k++) {
    const z = zt + 13 + k;
    const sy = Math.round((k * sw) / 3);
    const w = 3 - k;
    b.box(9 + hx - (w - 1), 4 + sy, z, 9 + hx, 5 + sy, z, BODY);
    if (k <= 1) b.box(9 + hx - (w - 1), 5 + sy, z, 8 + hx, 5 + sy, z, 'purple');
  }
  b.box(2 + hx, 4, zt + 13, 4 + hx, 5, zt + 13, BODY);
  b.box(1 + hx, 4, zt + 12, 2 + hx, 5, zt + 12, BODY);
  b.box(1 + hx, 4, zt + 11, 1 + hx, 5, zt + 11, BODY);
  b.set(3 + hx, 5, zt + 13, 'purple').set(2 + hx, 5, zt + 12, 'purple');
  // 주둥이·코·입
  for (let x = 4; x <= 7; x++) dot(b, hf, x + hx, zt + 7, 'cream');
  for (const x of [5, 6]) {
    dot(b, hf, x + hx, zt + 8, 'cream');
    dot(b, hf, x + hx, zt + 8, 'pink');
    dot(b, hf, x + hx, zt + 6, 'outline');
  }
  // 왼쪽 눈: 단추(X 실밥) / 오른쪽 눈: 졸린 발광 눈
  dot(b, hf, 3 + hx, zt + 10, 'cream');
  dot(b, hf, 4 + hx, zt + 11, 'cream');
  dot(b, hf, 3 + hx, zt + 11, 'outline');
  dot(b, hf, 4 + hx, zt + 10, 'outline');
  for (const x of [7, 8]) {
    dot(b, hf, x + hx, zt + 11, 'outline');
    dot(b, hf, x + hx, zt + 10, 'toxicGlow');
    dot(b, hf, x + hx, zt + 9, 'toxicGlow');
  }
  for (const bx of [3, 8]) {
    dot(b, hf, bx + hx, zt + 8, 'blush');
    dot(b, hf, bx + hx, zt + 7, 'blush');
  }
  // 이마 꿰맨 자국
  for (let x = 4; x <= 8; x++) dot(b, hf, x + hx, zt + 13, 'outline');
  for (const x of [5, 7]) {
    dot(b, hf, x + hx, zt + 12, 'outline');
    dot(b, hf, x + hx, zt + 14, 'outline');
  }
  return lean(b.build(), p.lean ?? 0, zt);
}

const IDLE_C: PlushPose[] = [{}, { oz: -1, hx: 1, sway: 1, armL: -1 }];
const WALK_C: PlushPose[] = [
  { legL: { dy: 1 }, legR: { dy: -1 }, armL: 0, armR: -1, lean: -1, sway: -1 },
  { oz: -1, hx: 1, armL: -1, armR: -1, sway: 1 },
  { legL: { dy: -1 }, legR: { dy: 1 }, armL: -1, armR: 0, lean: 1, sway: -1 },
  { oz: -1, hx: -1, armL: 0, armR: 0, sway: 1 },
];

// ───────────────────────── 좀비 곰 인형 탱커 (14×12×24) ─────────────────────────
function zBear(p: PlushPose = {}): VoxelModel {
  const b = createBuilder(14, 12, 24);
  const BODY: VoxelColor = 'sickGreenDark';
  const oz = p.oz ?? 0;
  const hx = p.hx ?? 0;
  const zt = 3 + oz;
  const zc = zt + 12.5;
  const hf = frontY(6.5 + hx, 5.5, zc, 5, 5, 5);
  const mf = frontY(6.5 + hx, 9.3, zt + 10.8, 2.8, 2.3, 2.2);
  const legL = p.legL ?? { dy: 0 };
  const legR = p.legR ?? { dy: 0 };

  // 꼬리 솜뭉치
  b.sphere(6.5, 0.8, zt + 2, 1.7, 'cream');
  // 발 + 다리
  for (const [x0, leg] of [[3, legL], [8, legR]] as const) {
    const zf = leg.dz ?? 0;
    b.box(x0, 3 + leg.dy, zf, x0 + 2, 8 + leg.dy, zf + 1, BODY);
    b.box(x0 + 1, 7 + leg.dy, zf, x0 + 1, 8 + leg.dy, zf, 'sickGreen');
    if (zt - 1 >= zf + 2) b.box(x0, 4, zf + 2, x0 + 2, 7, zt - 1, BODY);
  }
  // 통통한 몸 + 부푼 배 + 삐져나온 솜 + 꿰맨 자국 + 보라 헝겊
  ellipsoid(b, 6.5, 5.5, zt + 3.5, 5.5, 4.5, 4, BODY);
  ellipsoid(b, 6.5, 8, zt + 3, 4.2, 3.6, 3.6, 'sickGreen');
  b.sphere(9.4, 10, zt + 4.6, 1.7, 'cream').sphere(10.6, 9.4, zt + 3, 1.3, 'cream').sphere(8.4, 10.8, zt + 2.6, 1.1, 'cream');
  const bf = frontY(6.5, 8, zt + 3, 4.2, 3.6, 3.6);
  for (const [x, z] of [[5, 1], [6, 2], [5, 3], [6, 4], [5, 5]] as const) dot(b, bf, x, zt + z, 'outline');
  b.paint((x, y, z) => x >= 11 && y >= 4 && y <= 7 && z >= zt + 5 && z <= zt + 6, 'violetDark');
  // 앞으로 뻗은 굵은 팔(손끝은 연초록) + 꿰맨 팔목
  for (const [x0, dz] of [[0, p.armL ?? 0], [11, p.armR ?? 0]] as const) {
    const za = zt + 3 + dz;
    b.box(x0, 5, za, x0 + 2, 9, za + 2, BODY);
    b.box(x0, 10, za, x0 + 2, 11, za + 2, 'sickGreen');
    b.box(x0, 7, za, x0 + 2, 7, za + 2, 'violetDark');
  }

  // 큰 머리 + 귀(오른쪽 동그랗게 / 왼쪽 축 처짐)
  b.sphere(6.5 + hx, 5.5, zc, 5, BODY);
  b.sphere(10.5 + hx, 5, zt + 16.7, 2.2, BODY).sphere(10.5 + hx, 6.3, zt + 16.7, 1.2, 'violetDark');
  b.sphere(1.6 + hx, 5, zt + 14.6, 2.1, BODY).sphere(1.6 + hx, 6.4, zt + 14.6, 1.1, 'violetDark');
  // 주둥이·코·꿰맨 입
  ellipsoid(b, 6.5 + hx, 9.3, zt + 10.8, 2.8, 2.3, 2.2, 'sickGreen');
  b.sphere(6.5 + hx, 10.8, zt + 12.2, 1.2, 'violetDark');
  for (const [x, z] of [[5, 9], [6, 8], [7, 9], [8, 8]] as const) dot(b, mf, x + hx, zt + z, 'outline');
  // 왼쪽 눈: 노란 단추(X 실밥) / 오른쪽 눈: 졸린 X
  dot(b, hf, 3 + hx, zt + 13, 'yellow');
  dot(b, hf, 4 + hx, zt + 14, 'yellow');
  dot(b, hf, 3 + hx, zt + 14, 'outline');
  dot(b, hf, 4 + hx, zt + 13, 'outline');
  dot(b, hf, 8 + hx, zt + 13, 'outline');
  dot(b, hf, 9 + hx, zt + 14, 'outline');
  dot(b, hf, 9 + hx, zt + 13, 'white');
  dot(b, hf, 8 + hx, zt + 14, 'white');
  for (const bx of [3, 10]) dot(b, hf, bx + hx, zt + 10, 'blush');
  // 이마 십자 꿰맨 자국
  for (const [x, z] of [[9, 14], [9, 15], [9, 16], [8, 15], [10, 15]] as const) dot(b, hf, x + hx, zt + z, 'outline');
  return lean(b.build(), p.lean ?? 0, zt);
}

const IDLE_B: PlushPose[] = [{}, { oz: -1, hx: 1, armL: -1, armR: -1 }];
const WALK_B: PlushPose[] = [
  { legL: { dy: 1 }, legR: { dy: -1 }, armL: 0, armR: -1, lean: -1 },
  { oz: -1, hx: 1, armL: -1, armR: -1 },
  { legL: { dy: -1 }, legR: { dy: 1 }, armL: -1, armR: 0, lean: 1 },
  { oz: -1, hx: -1, armL: 0, armR: 0 },
];

// ───────────────────────── 거대 곰 인형 좀비 보스 (30×26×46) ─────────────────────────
type BossArm = 'down' | 'fwd' | 'up' | 'slam';
interface BossPose {
  /** 몸·머리 높이 변화 */
  oz?: number;
  hx?: number;
  legL?: Foot;
  legR?: Foot;
  armL?: BossArm;
  armR?: BossArm;
  lean?: number;
}

/** 손 위치(왼손 기준 x,y,z — 오른손은 x 를 좌우 반전, z 는 oz 를 더함) */
const HAND: Record<BossArm, readonly [number, number, number]> = { down: [3, 15, 12], fwd: [4, 22, 21], up: [3, 11, 37], slam: [4, 21, 8] };
/** 솜사탕을 든 오른손은 위로 번쩍 들어도 머리 위 높이를 넘지 않게 낮춘다 */
const HAND_R_UP: readonly [number, number, number] = [3, 11, 31];

function zBoss(p: BossPose = {}): VoxelModel {
  const b = createBuilder(30, 26, 46);
  const FUR: VoxelColor = 'purple';
  const zb = p.oz ?? 0;
  const hx = p.hx ?? 0;
  const legL = p.legL ?? { dy: 0 };
  const legR = p.legR ?? { dy: 0 };
  const cx = 14.5;

  // 등에 풍선 다발: 먼저 그려서 머리·몸이 앞을 덮는다
  const balloons: ReadonlyArray<readonly [number, number, number, VoxelColor]> = [
    [7.5, 36.5, 3.5, 'pink'],
    [14.5, 40.5, 3.6, 'sky'],
    [21.5, 36.5, 3.5, 'yellow'],
    [11, 33, 3, 'mint'],
  ];
  for (const [bx, bz, r, c] of balloons) {
    line3(b, [14, 5, zb + 22], [bx, 4, zb + bz - r], 1, 'gray');
    b.sphere(bx, 4, zb + bz, r, c);
    b.set(bx - 1, 8, zb + bz + 2, 'white');
  }
  b.set(14, 4, zb + 20, 'hotPink').set(15, 4, zb + 20, 'hotPink').set(14, 5, zb + 21, 'hotPink');

  // 발 + 다리(발은 z=0 에 붙고, 들 때만 dz)
  for (const [x0, leg] of [[9, legL], [20, legR]] as const) {
    const dz = leg.dz ?? 0;
    ellipsoid(b, x0, 11 + leg.dy, 3 + dz, 5, 6.5, 3.5, FUR);
    b.sphere(x0, 16.8 + leg.dy, 2 + dz, 1.5, 'violetDark');
    ellipsoid(b, x0, 12 + leg.dy * 0.5, 9 + dz, 4.5, 5, 5.5, FUR);
  }
  // 꼬리 솜뭉치
  b.sphere(cx, 3, zb + 12, 3, 'cream');
  // 몸 + 솜 배 + 꿰맨 배(세로 실밥 + 가로 마디) + 초록 헝겊
  ellipsoid(b, cx, 12.5, zb + 19, 11, 9, 10.5, FUR);
  ellipsoid(b, cx, 15.5, zb + 18, 7.8, 7.4, 8.2, 'lavender');
  const bf = frontY(cx, 15.5, zb + 18, 7.8, 7.4, 8.2);
  for (let z = 11; z <= 25; z++) {
    dot(b, bf, 14, zb + z, 'outline');
    dot(b, bf, 15, zb + z, 'outline');
  }
  for (const z of [12, 15, 18, 21, 24])
    for (const x of [11, 12, 17, 18]) dot(b, bf, x, zb + z, 'outline');
  for (const [x, z] of [[19, 14], [20, 14], [19, 15], [20, 15], [21, 15]] as const) dot(b, bf, x, zb + z, 'sickGreen');
  // 삐져나온 솜
  b.sphere(10.5, 20.5, zb + 12, 1.8, 'cream').sphere(9, 20, zb + 13.5, 1.2, 'cream');

  // 팔: 어깨에서 손까지 둥글게. 오른손에는 찢어진 솜사탕 막대
  const hands: Array<[BossArm | undefined, boolean]> = [[p.armL, true], [p.armR, false]];
  for (const [pose, left] of hands) {
    const arm = pose ?? 'down';
    const src = !left && arm === 'up' ? HAND_R_UP : HAND[arm];
    const hxx = left ? src[0] : 29 - src[0];
    const hy = src[1];
    const hz = zb + src[2];
    const shoulder: readonly [number, number, number] = [left ? 5.5 : 23.5, 12.5, zb + 24];
    limb(b, shoulder, [hxx, hy, hz], 3.6, 3, FUR);
    b.sphere(hxx, hy, hz, 3.2, 'lavender');
    b.sphere(hxx, hy + 2.4, hz, 1.2, 'violetDark');
    if (!left) {
      line3(b, [hxx, hy, hz + 2], [hxx, hy, hz + 11], 1, 'white');
      b.sphere(hxx - 1.5, hy, hz + 10, 3, 'pink').sphere(hxx - 3, hy + 0.5, hz + 8.5, 2, 'lavender').sphere(hxx - 0.5, hy, hz + 12.5, 1.8, 'pink');
    }
  }

  // 머리 + 귀(오른쪽 솜 삐짐 / 왼쪽 축 처짐) + 큰 나비넥타이
  const HZ = zb + 33;
  ellipsoid(b, cx + hx, 13, HZ, 10, 9, 8.5, FUR);
  b.sphere(23 + hx, 12, zb + 39.5, 3.8, FUR).sphere(23 + hx, 14.4, zb + 39.5, 2.2, 'violetDark');
  b.sphere(26 + hx, 13.8, zb + 41.2, 1.6, 'cream');
  b.sphere(4.2 + hx, 12, zb + 35, 3.6, FUR).sphere(3.6 + hx, 14.2, zb + 34.6, 2.1, 'violetDark');
  // 주둥이·코·꿰맨 입
  ellipsoid(b, cx + hx, 20, zb + 30, 5.5, 4, 4, 'lavender');
  b.sphere(cx + hx, 23, zb + 32, 1.9, 'violetDark');
  const mf = frontY(cx + hx, 20, zb + 30, 5.5, 4, 4);
  for (let x = 10; x <= 19; x++) dot(b, mf, x + hx, zb + (x % 2 === 0 ? 28 : 27), 'outline');
  // 눈: 졸린 발광(toxicGlow) + 무거운 눈꺼풀
  for (const ex of [9.5, 19.5]) {
    ellipsoid(b, ex + hx, 20, zb + 35, 2.9, 1.6, 3.2, 'toxicGlow');
    b.paint((x, y, z) => y >= 18 && z >= zb + 37 && Math.abs(x - ex - hx) <= 3.2 && z <= zb + 38, 'violetDark');
  }
  // 볼터치
  for (const bx of [5.5, 24.5]) b.sphere(bx + hx, 18, zb + 30.5, 1.4, 'blush');
  // 나비넥타이
  ellipsoid(b, 10.8, 19, zb + 25.5, 3.4, 2, 2.7, 'hotPink');
  ellipsoid(b, 18.2, 19, zb + 25.5, 3.4, 2, 2.7, 'hotPink');
  b.sphere(14.5, 20, zb + 25.5, 1.7, 'red');
  b.set(9, 21, zb + 26, 'white').set(19, 21, zb + 26, 'white');

  return lean(b.build(), p.lean ?? 0, 7);
}

const IDLE_BOSS: BossPose[] = [
  { armL: 'down', armR: 'down' },
  { oz: -1, hx: 1, armL: 'fwd', armR: 'down' },
];
const WALK_BOSS: BossPose[] = [
  { legL: { dy: 2 }, legR: { dy: -2 }, armL: 'fwd', armR: 'down', lean: -1 },
  { oz: -1, hx: 1, legR: { dy: 0, dz: 1 }, armL: 'fwd', armR: 'fwd' },
  { legL: { dy: -2 }, legR: { dy: 2 }, armL: 'down', armR: 'fwd', lean: 1 },
  { oz: -1, hx: -1, legL: { dy: 0, dz: 1 }, armL: 'fwd', armR: 'fwd' },
];
/** 발구르기 예고: 웅크림 → 팔 번쩍 → 쿵 */
const STOMP_BOSS: BossPose[] = [
  { oz: -1, armL: 'fwd', armR: 'fwd' },
  { oz: 1, armL: 'up', armR: 'up', legL: { dy: 0, dz: 2 } },
  { oz: -2, armL: 'slam', armR: 'slam' },
];

// ───────────────────────── 별사탕 · 묘비 ─────────────────────────
/** 별사탕 투사체: 3축 별 모양(발광) */
function candyStar(): VoxelModel {
  const b = createBuilder(4, 4, 4);
  b.box(1, 1, 1, 2, 2, 2, 'pinkGlow');
  b.box(0, 1, 1, 0, 2, 2, 'lampGlow').box(3, 1, 1, 3, 2, 2, 'lampGlow');
  b.box(1, 1, 0, 2, 2, 0, 'lampGlow').box(1, 1, 3, 2, 2, 3, 'lampGlow');
  b.box(1, 0, 1, 2, 0, 2, 'pinkGlow').box(1, 3, 1, 2, 3, 2, 'pinkGlow');
  return b.build();
}

/** 귀여운 묘비: 동글한 윗면, 하트와 별 새김, 이끼 낀 흙더미 */
function grave(): VoxelModel {
  const b = createBuilder(10, 4, 14);
  b.box(0, 0, 0, 9, 3, 0, 'darkLeaf');
  const rows: ReadonlyArray<readonly [number, number, number]> = [
    // [z, x0, x1]
    [13, 3, 6],
    [12, 2, 7],
    [11, 1, 8],
  ];
  for (const [z, x0, x1] of rows) b.box(x0, 0, z, x1, 3, z, 'gray');
  b.box(1, 0, 1, 8, 3, 10, 'gray');
  // 앞면(y=3) 새김: 별(노랑) + 하트(분홍)
  b.set(4, 3, 12, 'yellow').set(5, 3, 12, 'yellow').box(3, 3, 11, 6, 3, 11, 'yellow').set(4, 3, 10, 'yellow').set(5, 3, 10, 'yellow');
  const heart = ['XX..XX', 'XXXXXX', '.XXXX.', '..XX..'];
  heart.forEach((row, i) => {
    for (let k = 0; k < row.length; k++) if (row.charAt(k) === 'X') b.set(2 + k, 3, 8 - i, 'pink');
  });
  // 이끼
  b.set(1, 3, 1, 'leaf').set(2, 3, 1, 'leaf').set(8, 3, 2, 'leaf').set(8, 3, 1, 'leaf').set(1, 3, 2, 'leaf');
  b.set(0, 3, 1, 'leaf').set(9, 3, 1, 'leaf').set(0, 0, 1, 'leaf').set(9, 1, 1, 'leaf');
  return b.build();
}

// ───────────────────────── 등록 ─────────────────────────
export const zombieVisitorA = (): ModelDef => still(zKid(ZOMBIE_A, IDLE_Z[0]));
export const zombieVisitorB = (): ModelDef => still(zKid(ZOMBIE_B, IDLE_Z[0]));
export const zombieCat = (): ModelDef => still(zCat(IDLE_C[0]));
export const zombieBear = (): ModelDef => still(zBear(IDLE_B[0]));
export const zombieBoss = (): ModelDef => still(zBoss(IDLE_BOSS[0]));
export const candyShot = (): ModelDef => still(candyStar());
export const gravestone = (): ModelDef => still(grave());

/** ANIMS 레지스트리(anims.ts)가 쓰는 좀비별 동작 */
export const zombieAnims = (): Record<ZombieId, ZombieAnims> => ({
  zombieVisitorA: zKidAnims(ZOMBIE_A),
  zombieVisitorB: zKidAnims(ZOMBIE_B),
  zombieCat: { idle: frames(2, IDLE_C.map((p) => zCat(p))), walk: frames(5, WALK_C.map((p) => zCat(p))) },
  zombieBear: { idle: frames(2, IDLE_B.map((p) => zBear(p))), walk: frames(5, WALK_B.map((p) => zBear(p))) },
  zombieBoss: {
    idle: frames(2, IDLE_BOSS.map((p) => zBoss(p))),
    walk: frames(3, WALK_BOSS.map((p) => zBoss(p))),
    cheer: frames(5, STOMP_BOSS.map((p) => zBoss(p))),
  },
});
