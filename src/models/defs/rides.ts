// 놀이기구: 회전목마, 찻잔, 관람차(프레임 애니메이션).
import type { VoxelColor } from '../../config/palette';
import { createBuilder, still, type Builder, type ModelDef, type VoxelModel } from '../voxel';
import { cone, pick, ring, turn } from './util';

const HORSE_COLORS: readonly VoxelColor[] = ['white', 'pink', 'mint', 'sky', 'yellow', 'lavender'];

/** 작은 말: axis 'x' 면 몸이 x 방향, 'y' 면 y 방향. dir 은 머리 쪽(+1/-1) */
function horse(b: Builder, cx: number, cy: number, z: number, axis: 'x' | 'y', dir: 1 | -1, c: VoxelColor): void {
  // a: 진행축 오프셋, s: 옆축 오프셋
  const at = (a: number, s: number, zz: number, col: VoxelColor): void => {
    if (axis === 'x') b.set(cx + a * dir, cy + s, zz, col);
    else b.set(cx + s, cy + a * dir, zz, col);
  };
  for (const a of [-2, 1]) for (const s of [0, 1]) for (let zz = 0; zz < 2; zz++) at(a, s, z + zz, 'white');
  for (let a = -2; a <= 1; a++) for (const s of [0, 1]) for (let zz = 2; zz < 5; zz++) at(a, s, z + zz, c);
  for (const s of [0, 1]) {
    at(2, s, z + 4, c);
    at(2, s, z + 5, c);
    at(2, s, z + 6, c);
    at(3, s, z + 5, c);
    at(3, s, z + 6, 'white');
    at(-3, s, z + 4, 'pink');
    at(0, s, z + 5, 'yellow');
    at(2, s, z + 7, 'pink');
  }
  at(3, 0, z + 6, 'outline');
}

export function carousel(): ModelDef {
  const b = createBuilder(40, 40, 30);
  const cx = 20;
  const cy = 20;
  b.cylinder(cx, cy, 0, 1, 19, 'pink');
  ring(b, cx, cy, 1, 17, 19, 'white');
  b.cylinder(cx, cy, 2, 2, 17, 'cream');
  ring(b, cx, cy, 2, 14, 17, 'lavender');
  // 중앙 기둥
  b.cylinder(cx, cy, 3, 16, 3, 'yellow');
  b.paint((_x, _y, z) => z >= 3 && z <= 16 && z % 4 < 2, 'orange');
  // 말 6마리 + 황금 기둥
  for (let k = 0; k < 6; k++) {
    const a = (k / 6) * Math.PI * 2 + 0.3;
    const hx = Math.round(cx + Math.cos(a) * 12);
    const hy = Math.round(cy + Math.sin(a) * 12);
    const axis: 'x' | 'y' = Math.abs(Math.sin(a)) >= 0.5 ? 'x' : 'y';
    const dir: 1 | -1 = (axis === 'x' ? -Math.sin(a) : Math.cos(a)) >= 0 ? 1 : -1;
    horse(b, hx, hy, 3 + (k % 2) * 2, axis, dir, pick(HORSE_COLORS, k));
    for (let z = 3; z <= 17; z++) b.set(hx, hy, z, 'yellow');
  }
  // 지붕: 줄무늬 원뿔 + 테 전구
  cone(b, cx, cy, 18, 28, 19, 1.5, 'pink');
  b.paint((x, y, z) => z >= 18 && Math.floor(turn(x, y, cx, cy) * 12) % 2 === 0, 'white');
  b.paint(
    (x, y, z) => z === 18 && (x - cx) ** 2 + (y - cy) ** 2 >= 16 * 16 && Math.floor(turn(x, y, cx, cy) * 36) % 2 === 0,
    'lampGlow',
  );
  b.sphere(cx, cy, 29, 1.5, 'yellow');
  return still(b.build());
}

export function teacups(): ModelDef {
  const b = createBuilder(40, 40, 10);
  const cx = 20;
  const cy = 20;
  b.cylinder(cx, cy, 0, 1, 19, 'lavender');
  ring(b, cx, cy, 1, 17, 19, 'white');
  b.cylinder(cx, cy, 2, 2, 17, 'cream');
  b.cylinder(cx, cy, 3, 6, 3.5, 'purple');
  b.cylinder(cx, cy, 7, 8, 2, 'lavender');
  b.sphere(cx, cy, 9, 1.2, 'red');
  const cups: readonly VoxelColor[] = ['pink', 'mint', 'sky', 'yellow', 'orange'];
  cups.forEach((c, k) => {
    const a = (k / 5) * Math.PI * 2 - Math.PI / 2;
    const px = cx + Math.cos(a) * 12.5;
    const py = cy + Math.sin(a) * 12.5;
    b.cylinder(px, py, 3, 3, 4.5, 'white');
    b.cylinder(px, py, 3, 6, 3.7, c);
    b.cylinder(px, py, 6, 6, 2.2, 'white');
    const hx = px + Math.cos(a) * 4.6;
    const hy = py + Math.sin(a) * 4.6;
    b.box(hx - 0.4, hy - 0.4, 4, hx + 0.4, hy + 0.4, 5, c);
  });
  return still(b.build());
}

// ---- 관람차: 바퀴 면 = x-z 평면, 정면 +y ----
const WW = 64;
const WD = 10;
const WH = 64;
const HUB_X = 32;
const HUB_Z = 34;
const RADIUS = 26;
const FRAMES = 24;
const CABINS = 12;
const CABIN_COLORS: readonly VoxelColor[] = ['pink', 'mint', 'sky', 'yellow', 'purple', 'orange'];

function wheelFrame(f: number): VoxelModel {
  const b = createBuilder(WW, WD, WH);
  const theta = (f / FRAMES) * Math.PI * 2;
  // 받침과 A자 다리(앞·뒤)
  b.box(12, 0, 0, 51, 9, 1, 'pink');
  b.box(12, 0, 1, 51, 9, 1, 'white');
  for (let z = 2; z <= HUB_Z; z++) {
    const off = Math.round(17 * (1 - z / HUB_Z));
    for (const y of [0, 1, 8, 9])
      for (let dx = -1; dx <= 1; dx++) {
        b.set(HUB_X - off + dx, y, z, 'lavender');
        b.set(HUB_X + off + dx, y, z, 'lavender');
      }
  }
  for (const y of [0, 1, 8, 9]) b.box(HUB_X - 10, y, 12, HUB_X + 10, y, 13, 'white');
  // 바퀴: 테(줄무늬) + 살 8개 + 허브
  for (let z = 0; z < WH; z++)
    for (let x = 0; x < WW; x++) {
      const dx = x - HUB_X;
      const dz = z - HUB_Z;
      const r = Math.hypot(dx, dz);
      if (Math.abs(r - RADIUS) <= 1.2) {
        const seg = Math.floor(((Math.atan2(dz, dx) - theta) / (Math.PI * 2)) * 24);
        b.box(x, 3, z, x, 6, z, ((seg % 2) + 2) % 2 === 0 ? 'pink' : 'white');
      } else if (r < RADIUS - 1) {
        for (let k = 0; k < 8; k++) {
          const s = theta + (k * Math.PI) / 4;
          const along = dx * Math.cos(s) + dz * Math.sin(s);
          const perp = Math.abs(-dx * Math.sin(s) + dz * Math.cos(s));
          if (along > 0 && perp <= 0.7) b.box(x, 4, z, x, 5, z, 'white');
        }
      }
      if (r <= 3.5) b.box(x, 3, z, x, 6, z, 'yellow');
      if (r <= 1.6) b.box(x, 2, z, x, 7, z, 'red');
    }
  // 곤돌라: 항상 아래로 매달린다
  for (let k = 0; k < CABINS; k++) {
    const phi = theta + (k * Math.PI * 2) / CABINS;
    const px = Math.round(HUB_X + Math.cos(phi) * RADIUS);
    const pz = Math.round(HUB_Z + Math.sin(phi) * RADIUS);
    const c = pick(CABIN_COLORS, k % CABIN_COLORS.length);
    b.box(px, 4, pz - 1, px, 5, pz, 'gray');
    b.box(px - 2, 3, pz - 6, px + 2, 6, pz - 2, c);
    b.box(px - 3, 3, pz - 2, px + 3, 6, pz - 2, 'white');
    b.box(px - 1, 6, pz - 5, px + 1, 6, pz - 4, k % 2 === 0 ? 'lampGlow' : 'pinkGlow');
  }
  return b.build();
}

export function ferrisWheel(): ModelDef {
  const frames: VoxelModel[] = [];
  for (let f = 0; f < FRAMES; f++) frames.push(wheelFrame(f));
  return { frames, fps: 3 };
}
