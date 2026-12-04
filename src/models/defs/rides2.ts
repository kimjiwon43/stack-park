// 놀이기구 2: 롤러코스터, 꼬마 기차, 바이킹, 드롭 타워, 의자 그네, 로켓 스피너, 범퍼카, 백조 보트, 하트 터널. 계약: LANDS.md
// 좌표: x 가로, y 깊이(정면 +y), z 높이. 전부 오리지널 디자인.
import type { VoxelColor } from '../../config/palette';
import { createBuilder, still, type Builder, type ModelDef, type VoxelModel } from '../voxel';
import { cone, hash, pick, ring, turn } from './util';

const TAU = Math.PI * 2;

/** y-z 평면 원판(x 방향 한 칸) — 기차 바퀴: 중심 (cy,cz) */
function wheelYZ(b: Builder, x: number, cy: number, cz: number, r: number, rim: VoxelColor, hub: VoxelColor): void {
  for (let z = Math.floor(cz - r); z <= Math.ceil(cz + r); z++)
    for (let y = Math.floor(cy - r); y <= Math.ceil(cy + r); y++) {
      const d2 = (y - cy) ** 2 + (z - cz) ** 2;
      if (d2 <= r * r) b.set(x, y, z, d2 <= 1.3 ? hub : rim);
    }
}

// ───────────────────────── 롤러코스터 ─────────────────────────

/** 좌석 한 줄: 등받이(backY) + 쿠션 2칸 + 안전바 */
function coasterSeatRow(b: Builder, backY: number, seat: VoxelColor): void {
  b.box(2, backY, 3, 7, backY, 7, seat);
  b.box(2, backY + 1, 3, 7, backY + 2, 3, 'white');
  b.box(2, backY + 1, 4, 7, backY + 2, 4, seat);
  // 안전바: 양쪽 기둥 + 가로대(은색) + 손잡이(노랑)
  for (const x of [2, 7]) b.box(x, backY + 3, 4, x, backY + 3, 6, 'silver');
  b.box(2, backY + 3, 7, 7, backY + 3, 7, 'silver');
  b.box(4, backY + 3, 7, 5, backY + 3, 7, 'yellow');
}

function coasterBodyShell(b: Builder, y1: number, color: VoxelColor, glow: VoxelColor): void {
  b.box(2, 0, 1, 7, y1 + 1, 1, 'steel');
  b.box(2, 1, 2, 7, y1, 2, 'white');
  for (const x of [0, 8]) {
    b.box(x, 1, 2, x + 1, y1, 5, color);
    b.box(x, 1, 5, x + 1, y1, 5, 'white');
    for (let y = 2; y <= y1 - 1; y += 2) b.set(x === 0 ? 0 : 9, y, 3, glow);
  }
  // 바퀴
  for (const y of [2, y1 - 2]) for (const x of [0, 8]) b.box(x, y, 0, x + 1, y + 1, 1, 'black');
}

export const coasterCar = (): ModelDef => {
  const b = createBuilder(10, 14, 10);
  coasterBodyShell(b, 11, 'pink', 'cyanGlow');
  coasterSeatRow(b, 2, 'coral');
  coasterSeatRow(b, 7, 'coral');
  // 코: 귀여운 얼굴 판
  b.box(1, 12, 2, 8, 12, 7, 'pink');
  b.box(2, 13, 2, 7, 13, 6, 'pink');
  b.box(1, 12, 7, 8, 12, 7, 'white');
  // 귀
  for (const x of [1, 7]) b.box(x, 12, 8, x + 1, 12, 9, 'pink');
  for (const x of [2, 7]) b.set(x, 12, 8, 'white');
  // 얼굴: 눈, 볼터치, 입, 코 불빛
  for (const x of [3, 6]) b.box(x, 13, 5, x, 13, 6, 'outline');
  for (const x of [2, 7]) b.set(x, 13, 4, 'coral');
  b.set(3, 13, 3, 'outline');
  b.set(6, 13, 3, 'outline');
  b.box(4, 13, 2, 5, 13, 2, 'outline');
  b.box(4, 13, 4, 5, 13, 4, 'lampGlow');
  return still(b.build());
};

export const coasterCarBack = (): ModelDef => {
  const b = createBuilder(10, 12, 9);
  coasterBodyShell(b, 10, 'mint', 'pinkGlow');
  coasterSeatRow(b, 2, 'hotPink');
  coasterSeatRow(b, 7, 'hotPink');
  // 연결대와 꼬리등
  b.box(4, 11, 1, 5, 11, 2, 'steel');
  b.box(2, 0, 2, 7, 0, 4, 'mint');
  b.box(3, 0, 3, 3, 0, 3, 'redGlow');
  b.box(6, 0, 3, 6, 0, 3, 'redGlow');
  // 꼬리 깃대 + 별 전구
  b.box(4, 1, 5, 5, 1, 7, 'silver');
  b.box(4, 1, 8, 5, 1, 8, 'lampGlow');
  return still(b.build());
};

export const coasterRail = (): ModelDef => {
  const b = createBuilder(8, 8, 2);
  b.box(3, 0, 0, 4, 7, 0, 'steel'); // 가운데 척추
  for (const y of [1, 5]) b.box(0, y, 0, 7, y, 0, 'coral'); // 침목
  for (const x of [1, 6]) {
    b.box(x, 0, 0, x, 7, 0, 'steel');
    b.box(x, 0, 1, x, 7, 1, 'silver');
  }
  // 레일 끝의 등불은 발광 대신 일반 색 — 레일이 많아 번짐이 과해지는 것을 막는다
  b.set(0, 1, 1, 'cyan');
  b.set(7, 1, 1, 'cyan');
  b.set(0, 5, 1, 'pink');
  b.set(7, 5, 1, 'pink');
  return still(b.build());
};

export const coasterPillar = (): ModelDef => {
  const b = createBuilder(2, 2, 6);
  b.box(0, 0, 0, 1, 1, 5, 'white');
  b.box(0, 0, 2, 1, 1, 3, 'pink');
  return still(b.build());
};

// ───────────────────────── 꼬마 기차 ─────────────────────────

export const trainEngine = (): ModelDef => {
  const b = createBuilder(12, 20, 14);
  // 차대
  b.box(1, 0, 1, 10, 19, 3, 'black');
  b.box(1, 0, 3, 10, 19, 3, 'steel');
  // 보일러(y 방향 원통) — x-z 단면 원
  for (let y = 5; y <= 18; y++)
    for (let z = 3; z <= 11; z++)
      for (let x = 1; x <= 10; x++) if ((x - 5.5) ** 2 + (z - 7) ** 2 <= 16) b.set(x, y, z, y % 4 === 1 ? 'yellow' : 'red');
  // 앞 얼굴판
  for (let z = 3; z <= 11; z++) for (let x = 1; x <= 10; x++) if ((x - 5.5) ** 2 + (z - 7) ** 2 <= 16) b.set(x, 19, z, 'cream');
  for (const x of [3, 8]) b.box(x, 19, 8, x, 19, 9, 'outline');
  for (const x of [2, 9]) b.set(x, 19, 6, 'coral');
  b.box(5, 19, 6, 6, 19, 7, 'lampGlow'); // 코 헤드라이트
  b.set(3, 19, 5, 'outline');
  b.set(8, 19, 5, 'outline');
  b.box(4, 19, 4, 7, 19, 4, 'outline');
  // 카우캐처
  b.box(2, 19, 1, 9, 19, 2, 'pink');
  b.box(3, 18, 2, 8, 18, 2, 'pink');
  // 운전실
  b.box(1, 0, 4, 10, 7, 10, 'teal');
  b.box(2, 1, 4, 9, 6, 10, 'teal');
  for (const x of [1, 10]) b.box(x, 2, 6, x, 5, 8, 'lampGlow'); // 옆 창(밤에 켜짐)
  for (const x of [1, 10]) {
    b.set(x, 3, 6, 'white');
    b.set(x, 4, 8, 'white');
  }
  b.box(0, 0, 11, 11, 8, 12, 'yellow');
  b.box(0, 0, 12, 11, 8, 12, 'white');
  for (let x = 0; x <= 11; x += 2) b.set(x, 8, 12, 'pink');
  b.box(5, 0, 2, 6, 0, 2, 'redGlow'); // 꼬리등
  // 굴뚝
  b.cylinder(5.5, 14, 11, 12, 1.3, 'black');
  b.cylinder(5.5, 14, 13, 13, 2.2, 'yellow');
  b.set(5, 14, 13, 'pinkGlow');
  b.set(6, 14, 13, 'pinkGlow');
  // 큰 바퀴(양옆) + 연결봉
  for (const x of [0, 11]) {
    wheelYZ(b, x, 7, 3, 3, 'white', 'yellow');
    wheelYZ(b, x, 14, 3, 3, 'white', 'yellow');
    b.box(x, 8, 3, x, 13, 3, 'steel');
  }
  return still(b.build());
};

export const trainCar = (): ModelDef => {
  const b = createBuilder(12, 16, 10);
  b.box(1, 0, 1, 10, 15, 2, 'black');
  b.box(0, 0, 3, 11, 15, 3, 'white');
  // 낮은 벽 (좌석이 위에서 보임)
  for (const x of [0, 11]) {
    b.box(x, 0, 3, x, 15, 5, 'sky');
    b.box(x, 0, 5, x, 15, 5, 'white');
  }
  for (const y of [0, 15]) {
    b.box(0, y, 3, 11, y, 4, 'sky');
    b.box(0, y, 5, 11, y, 5, 'white');
  }
  // 좌석 2줄 (등받이는 바깥쪽)
  for (const [y0, back] of [
    [3, 3],
    [10, 12],
  ] as const) {
    b.box(1, y0, 4, 10, y0 + 2, 4, 'pink');
    b.box(1, back, 4, 10, back, 7, 'hotPink');
    b.set(1, y0 + 1, 5, 'lampGlow');
    b.set(10, y0 + 1, 5, 'lampGlow');
  }
  // 차양: 양옆으로만 비스듬히(가운데는 열려 있다) + 기둥
  for (const y of [0, 15]) for (const x of [0, 11]) b.box(x, y, 6, x, y, 8, 'white');
  for (let y = 0; y <= 15; y++) {
    const col: VoxelColor = Math.floor(y / 2) % 2 === 0 ? 'pink' : 'white';
    for (const x of [0, 1, 2, 9, 10, 11]) b.set(x, y, 9, col);
    b.set(0, y, 8, col);
    b.set(11, y, 8, col);
    if (y % 3 === 1) {
      b.set(0, y, 7, 'lampGlow');
      b.set(11, y, 7, 'lampGlow');
    }
  }
  // 연결 고리와 바퀴
  b.box(5, 0, 1, 6, 0, 1, 'steel');
  b.box(5, 15, 1, 6, 15, 1, 'steel');
  for (const x of [0, 11]) for (const y of [3, 12]) b.box(x, y, 0, x, y + 1, 2, 'white');
  return still(b.build());
};

export const trainStation = (): ModelDef => {
  const b = createBuilder(36, 22, 24);
  // 플랫폼
  b.box(0, 0, 0, 35, 21, 1, 'gray');
  b.box(0, 0, 1, 35, 21, 1, 'cream');
  for (let x = 0; x <= 35; x++) if (x % 2 === 0) b.set(x, 21, 1, 'yellow');
  // 본관
  b.box(2, 2, 2, 33, 11, 13, 'cream');
  b.box(2, 11, 2, 33, 11, 4, 'pink');
  for (let x = 2; x <= 33; x += 4) b.box(x, 11, 5, x, 11, 5, 'white');
  // 창과 문
  for (const x0 of [5, 9, 25, 29]) {
    b.box(x0, 11, 7, x0 + 1, 11, 10, 'lampGlow');
    b.box(x0 - 1, 11, 6, x0 + 2, 11, 6, 'white');
    b.box(x0 - 1, 11, 11, x0 + 2, 11, 11, 'white');
  }
  b.box(15, 11, 2, 20, 11, 8, 'chocolate');
  b.box(16, 11, 9, 19, 11, 9, 'chocolate');
  b.box(17, 11, 2, 18, 11, 8, 'brown');
  b.box(17, 12, 9, 18, 12, 9, 'lampGlow');
  // 본관 지붕
  b.box(1, 1, 14, 34, 12, 14, 'teal');
  b.box(3, 3, 15, 32, 10, 15, 'teal');
  b.box(1, 12, 14, 34, 12, 14, 'white');
  for (let x = 1; x <= 34; x += 2) b.set(x, 12, 14, 'pink');
  // 시계탑
  b.box(13, 3, 14, 22, 10, 21, 'cream');
  b.box(13, 10, 14, 22, 10, 14, 'pink');
  b.box(13, 3, 22, 22, 10, 22, 'teal');
  b.box(15, 5, 23, 20, 8, 23, 'mint');
  b.box(17, 6, 23, 18, 7, 23, 'lampGlow');
  // 시계: 흰 판 + 노란 테 + 바늘
  for (let z = 14; z <= 21; z++)
    for (let x = 12; x <= 23; x++) {
      const d2 = (x - 17.5) ** 2 + (z - 17.5) ** 2;
      if (d2 <= 12.5) b.set(x, 11, z, d2 > 8.5 ? 'yellow' : 'white');
    }
  b.box(17, 11, 17, 17, 11, 20, 'outline');
  b.box(17, 11, 17, 20, 11, 17, 'outline');
  b.set(17, 12, 17, 'pink');
  for (const [dx, dz] of [
    [0, 4],
    [4, 0],
    [0, -4],
    [-4, 0],
  ] as const)
    b.set(17.5 + dx - 0.5, 12, 17.5 + dz - 0.5, 'lampGlow');
  // 줄무늬 차양(플랫폼 쪽으로 처마가 내려옴) + 기둥 + 전구
  for (let y = 12; y <= 19; y++) {
    const z = 11 - Math.floor((y - 12) / 2);
    for (let x = 1; x <= 34; x++) b.set(x, y, z, Math.floor(x / 2) % 2 === 0 ? 'pink' : 'white');
  }
  for (const x of [2, 12, 23, 33]) b.box(x, 19, 2, x, 19, 7, 'white');
  for (let x = 1; x <= 34; x += 3) b.set(x, 19, 7, 'lampGlow');
  // 벤치와 간판 등불
  for (const x of [6, 28]) {
    b.box(x, 15, 2, x + 4, 15, 3, 'brown');
    b.box(x, 14, 2, x + 4, 14, 2, 'darkBrown');
  }
  b.box(15, 12, 10, 20, 12, 10, 'pinkGlow');
  return still(b.build());
};

// ───────────────────────── 바이킹 배 ─────────────────────────

export const swingShipBase = (): ModelDef => {
  const b = createBuilder(40, 20, 36);
  const mid = 19.5;
  // 바깥 두 발판
  for (const x0 of [0, 30]) {
    b.box(x0, 0, 0, x0 + 9, 19, 1, 'pink');
    b.box(x0, 0, 1, x0 + 9, 19, 1, 'white');
  }
  // 앞·뒤 A자 프레임 (y 0..2, 17..19), 꼭대기에 축
  for (const y0 of [0, 17]) {
    for (let z = 2; z <= 32; z++) {
      const off = 16.5 * (1 - (z - 2) / 30);
      for (const s of [-1, 1]) {
        const cx = Math.round(mid + s * off);
        for (let x = cx - 1; x <= cx + 1; x++)
          for (let y = y0; y <= y0 + 2; y++) b.set(x, y, z, Math.floor(z / 3) % 2 === 0 ? 'pink' : 'white');
        if (z % 4 === 0) b.set(cx + s * 2, y0 + 1, z, 'pinkGlow');
      }
    }
    // 가로 보강대
    for (let x = 9; x <= 30; x++) b.box(x, y0, 12, x, y0 + 2, 12, 'lavender');
    b.box(15, y0, 24, 24, y0 + 2, 24, 'lavender');
  }
  // 축 + 끝 전구 + 꼭대기 별
  b.box(17, 0, 31, 22, 19, 33, 'steel');
  b.box(17, 0, 32, 22, 19, 32, 'silver');
  for (const y of [0, 19]) b.box(18, y, 32, 21, y, 32, 'cyanGlow');
  for (const y of [0, 19]) {
    b.box(19, y, 34, 20, y, 35, 'yellow');
    b.set(19, y, 35, 'lampGlow');
    b.set(20, y, 35, 'lampGlow');
  }
  // 발 위 작은 전구 줄
  for (const x0 of [0, 30]) for (let y = 0; y <= 19; y += 3) b.set(x0 + (x0 === 0 ? 9 : 0), y, 2, 'lampGlow');
  return still(b.build());
};

/** 배 한 척(0° 자세). 가로 x 길이 방향, 뱃머리 +x(고래 머리), 꼬리 -x */
function whaleBoat(): VoxelModel {
  const b = createBuilder(40, 14, 19);
  const cy = 6.5;
  const x0 = 9;
  const x1 = 25;
  for (let x = x0; x <= x1; x++) {
    const u = (x - 17) / 8; // -1..1
    const hw = Math.round(5.6 - 1.6 * u * u);
    const zb = 5 + Math.floor(2.2 * u * u);
    const zt = 8 + Math.round(2.4 * u * u);
    for (let y = 0; y < 14; y++) {
      const dy = Math.abs(y - cy);
      if (dy > hw) continue;
      for (let z = zb; z <= zt; z++) {
        const wall = dy > hw - 1 || x === x0 || z <= zb + 1;
        if (!wall) continue;
        let col: VoxelColor = 'sky';
        if (z <= zb) col = 'blue';
        else if (z === zt) col = x % 3 === 0 ? 'lampGlow' : 'white';
        else if (z === zb + 1) col = 'white';
        b.set(x, y, z, col);
      }
    }
  }
  // 좌석 줄 3개 (등받이는 꼬리 쪽)
  for (const sx of [12, 16, 20]) {
    b.box(sx, 3, 7, sx + 1, 10, 7, 'pink');
    b.box(sx, 3, 8, sx, 10, 9, 'hotPink');
    b.box(sx + 1, 3, 8, sx + 1, 3, 8, 'silver');
    b.box(sx + 1, 10, 8, sx + 1, 10, 8, 'silver');
  }
  // 고래 머리 (뱃머리)
  b.sphere(26.5, cy, 8.5, 4.2, 'sky');
  b.paint((x, _y, z) => x >= 24 && z <= 8, 'white');
  b.paint((x, _y, z) => x >= 25 && z <= 6, 'white');
  for (const y of [3, 10]) {
    b.set(28, y, 10, 'outline');
    b.set(28, y, 11, 'outline');
  }
  for (const y of [2, 11]) b.set(28, y, 9, 'coral');
  b.box(30, 4, 8, 30, 9, 8, 'outline');
  b.set(29, 4, 9, 'outline');
  b.set(29, 9, 9, 'outline');
  // 물줄기(작은 하트 전구)
  b.set(26, 6, 13, 'cyanGlow');
  b.set(26, 7, 13, 'cyanGlow');
  b.set(26, 6, 12, 'skyGlow');
  b.set(26, 7, 12, 'skyGlow');
  // 꼬리 지느러미 (꼬리 쪽, 위로 솟음)
  b.box(8, 5, 9, 8, 8, 11, 'sky');
  b.box(7, 3, 11, 8, 4, 12, 'sky');
  b.box(7, 9, 11, 8, 10, 12, 'sky');
  b.box(7, 3, 12, 7, 4, 12, 'pinkGlow');
  b.box(7, 9, 12, 7, 10, 12, 'pinkGlow');
  return b.build();
}

/** x-z 평면에서 (cx,cz) 기준 deg 도 기울인 복제(+ 이면 뱃머리 +x 가 올라간다) */
function tilt(src: VoxelModel, deg: number, cx: number, cz: number): VoxelModel {
  const th = (deg * Math.PI) / 180;
  const cs = Math.cos(th);
  const sn = Math.sin(th);
  const out = createBuilder(src.w, src.d, src.h);
  for (let z = 0; z < src.h; z++)
    for (let x = 0; x < src.w; x++) {
      const dx = x - cx;
      const dz = z - cz;
      const sx = Math.round(cx + dx * cs + dz * sn);
      const sz = Math.round(cz - dx * sn + dz * cs);
      if (sx < 0 || sz < 0 || sx >= src.w || sz >= src.h) continue;
      for (let y = 0; y < src.d; y++) {
        const c = src.cells[(sz * src.d + y) * src.w + sx] ?? 0;
        if (c !== 0) out.set(x, y, z, pick(src.colors, c - 1));
      }
    }
  return out.build();
}

export const swingShipBoat = (): ModelDef => {
  const base = whaleBoat();
  const frames: VoxelModel[] = [];
  for (let i = 0; i < 9; i++) frames.push(tilt(base, -40 + 10 * i, 19.5, 9));
  return { frames, fps: 0 }; // 포즈 프레임 9: -40°..+40°
};

// ───────────────────────── 드롭 타워 ─────────────────────────

const STEM_R = 5.5;

export const dropTowerBase = (): ModelDef => {
  const b = createBuilder(22, 22, 64);
  const c = 10.5;
  const stemR = (z: number): number => (z < 6 ? STEM_R + (6 - z) * 0.5 : STEM_R + Math.sin(((z - 6) / 46) * Math.PI) * 0.8);
  for (let z = 0; z <= 52; z++) b.cylinder(c, c, z, z, stemR(z), 'cream');
  b.paint((x, y, z) => z < 52 && hash(x, y, z, 11) === 0 && Math.hypot(x - c, y - c) > stemR(z) - 1.6, 'sand');
  b.paint((_x, _y, z) => z < 3, 'pink');
  // 줄기에 점등 줄: 가로 고리 + 나선
  b.paint(
    (x, y, z) => z >= 8 && z <= 50 && z % 6 === 0 && Math.hypot(x - c, y - c) > stemR(z) - 1.4,
    'lampGlow',
  );
  b.paint(
    (x, y, z) => z >= 8 && z <= 50 && Math.hypot(x - c, y - c) > stemR(z) - 1.4 && (turn(x, y, c, c) + z / 14) % 1 < 0.05,
    'pinkGlow',
  );
  b.paint(
    (x, y, z) => z >= 8 && z <= 50 && z % 6 !== 0 && Math.hypot(x - c, y - c) > stemR(z) - 1.4 && (turn(x, y, c, c) + z / 14 + 0.5) % 1 < 0.05,
    'cyanGlow',
  );
  // 버섯 갓: 밑면(주름) + 돔
  b.cylinder(c, c, 52, 53, 10.5, 'lavender');
  ring(b, c, c, 52, 8, 10.5, 'pink');
  for (let z = 54; z <= 63; z++) {
    const t = (z - 54) / 9.6;
    b.cylinder(c, c, z, z, 10.5 * Math.sqrt(Math.max(0, 1 - t * t)), 'hotPink');
  }
  b.paint((x, y, z) => z >= 53 && hash(x >> 1, y >> 1, z >> 1, 5) === 0, 'white');
  b.paint((x, y, z) => z === 63 && Math.hypot(x - c, y - c) < 2, 'lampGlow');
  // 갓 테두리 전구
  b.paint((x, y, z) => z === 53 && Math.hypot(x - c, y - c) > 9.4 && Math.floor(turn(x, y, c, c) * 24) % 2 === 0, 'pinkGlow');
  return still(b.build());
};

export const dropTowerSeats = (): ModelDef => {
  const b = createBuilder(22, 22, 6);
  const c = 10.5;
  ring(b, c, c, 0, 6.5, 10.4, 'hotPink');
  ring(b, c, c, 1, 6.5, 10.4, 'white');
  for (let k = 0; k < 8; k++) {
    const a = ((k + 0.5) / 8) * TAU;
    const rx = Math.cos(a);
    const ry = Math.sin(a);
    // 등받이(안쪽, 기둥 쪽) + 쿠션 + 안전바(바깥)
    for (let t = -1.4; t <= 1.4; t += 0.5) {
      const px = (r: number): number => c + rx * r - ry * t;
      const py = (r: number): number => c + ry * r + rx * t;
      b.set(px(7.2), py(7.2), 2, 'yellow');
      b.set(px(7.2), py(7.2), 3, 'yellow');
      b.set(px(7.2), py(7.2), 4, 'orange');
      for (const r of [8, 9]) b.set(px(r), py(r), 2, 'yellow');
      b.set(px(9.7), py(9.7), 3, 'silver');
      b.set(px(9.7), py(9.7), 4, 'silver');
    }
    b.set(c + rx * 9.7 - ry * 1.5, c + ry * 9.7 + rx * 1.5, 5, 'silver');
    b.set(c + rx * 9.7 + ry * 1.5, c + ry * 9.7 - rx * 1.5, 5, 'silver');
    b.set(c + rx * 9.9, c + ry * 9.9, 5, 'lampGlow');
  }
  b.paint((x, y, z) => z === 1 && Math.hypot(x - c, y - c) > 9.4 && Math.floor(turn(x, y, c, c) * 16) % 2 === 0, 'cyanGlow');
  return still(b.build());
};

// ───────────────────────── 의자 그네 ─────────────────────────

const SWING_COLORS: readonly VoxelColor[] = ['pink', 'mint', 'sky', 'yellow', 'lavender', 'orange'];

export const chairSwing = (): ModelDef => {
  const b = createBuilder(44, 44, 34);
  const c = 21.5;
  // 바닥판과 중앙 탑
  b.cylinder(c, c, 0, 0, 12, 'pink');
  b.cylinder(c, c, 1, 1, 11, 'white');
  ring(b, c, c, 1, 9.5, 11, 'lavender');
  b.cylinder(c, c, 2, 21, 2.6, 'mint');
  b.paint((_x, _y, z) => z >= 2 && z <= 21 && z % 4 < 2, 'white');
  b.cylinder(c, c, 22, 23, 7, 'white');
  ring(b, c, c, 22, 5.5, 7, 'pink');
  // 우산 지붕: 줄무늬 원뿔 + 테두리 Glow
  cone(b, c, c, 24, 30, 14, 2, 'pink');
  b.paint((x, y, z) => z >= 24 && Math.floor(turn(x, y, c, c) * 12) % 2 === 0, 'white');
  b.paint(
    (x, y, z) => z === 24 && Math.hypot(x - c, y - c) > 12.4 && Math.floor(turn(x, y, c, c) * 36) % 2 === 0,
    'lampGlow',
  );
  b.paint(
    (x, y, z) => z === 24 && Math.hypot(x - c, y - c) > 12.4 && Math.floor(turn(x, y, c, c) * 36) % 2 === 1,
    'pinkGlow',
  );
  b.box(c - 0.5, c - 0.5, 31, c + 0.5, c + 0.5, 32, 'yellow');
  b.sphere(c, c, 33, 1, 'lampGlow');
  // 사슬 의자 12개 (바깥으로 기울어진 자세)
  for (let k = 0; k < 12; k++) {
    const a = (k / 12) * TAU;
    const rx = Math.cos(a);
    const ry = Math.sin(a);
    const col = pick(SWING_COLORS, k % SWING_COLORS.length);
    for (let i = 0; i <= 22; i++) {
      const r = 12 + (6.3 * i) / 22;
      const z = 23 - (11 * i) / 22;
      b.set(c + rx * r, c + ry * r, z, i % 2 === 0 ? 'silver' : 'steel');
    }
    const R = 18.5;
    for (let t = -1.5; t <= 1.5; t += 0.5)
      for (let dr = -1.5; dr <= 1; dr += 0.5) {
        const px = c + rx * (R + dr) - ry * t;
        const py = c + ry * (R + dr) + rx * t;
        b.set(px, py, 11, col);
        if (dr <= -1) b.set(px, py, 12, col);
      }
    for (let t = -1.5; t <= 1.5; t += 0.5) b.set(c + rx * (R - 1.5) - ry * t, c + ry * (R - 1.5) + rx * t, 13, 'white');
    b.set(c + rx * R, c + ry * R, 10, 'lampGlow');
  }
  return still(b.build());
};

// ───────────────────────── 로켓 스피너 ─────────────────────────

const ROCKET_COLORS: readonly VoxelColor[] = ['pink', 'mint', 'sky', 'yellow', 'purple', 'orange'];

export const rocketSpinner = (): ModelDef => {
  const b = createBuilder(44, 44, 20);
  const c = 21.5;
  // 바닥 + 중앙 기둥 + 허브
  b.cylinder(c, c, 0, 1, 8, 'purple');
  ring(b, c, c, 1, 6.5, 8, 'cyanGlow');
  b.cylinder(c, c, 2, 16, 2.8, 'silver');
  b.paint((_x, _y, z) => z >= 2 && z % 4 < 1, 'steel');
  b.cylinder(c, c, 12, 15, 5, 'navy');
  ring(b, c, c, 14, 4, 5, 'yellow');
  b.sphere(c, c, 17, 3, 'hotPink');
  b.box(c - 0.5, c - 0.5, 19, c + 0.5, c + 0.5, 19, 'lampGlow');
  // 팔 6개 + 로켓 6대
  for (let k = 0; k < 6; k++) {
    const a = (k / 6) * TAU + Math.PI / 6;
    const rx = Math.cos(a);
    const ry = Math.sin(a);
    const col = pick(ROCKET_COLORS, k);
    for (let r = 4; r <= 16.5; r += 0.5) {
      for (const t of [-0.5, 0.5]) {
        b.set(c + rx * r - ry * t, c + ry * r + rx * t, 14, k % 2 === 0 ? 'lavender' : 'white');
        b.set(c + rx * r - ry * t, c + ry * r + rx * t, 13, 'steel');
      }
    }
    const R = 17.5;
    const at = (r: number, t: number, z: number, cc: VoxelColor): void => {
      b.set(c + rx * r - ry * t, c + ry * r + rx * t, z, cc);
    };
    // 동체: 반지름 1.7 원통 z 5..13
    for (let z = 5; z <= 13; z++)
      for (let u = -1.8; u <= 1.8; u += 0.5)
        for (let v = -1.8; v <= 1.8; v += 0.5) if (u * u + v * v <= 3.2) at(R + u, v, z, z === 9 ? 'white' : col);
    // 콕핏 유리(위에서 보임)
    for (let u = -0.8; u <= 0.8; u += 0.5)
      for (let v = -0.8; v <= 0.8; v += 0.5) at(R + u, v, 13, 'cyanGlow');
    // 노즈콘
    for (let z = 14; z <= 17; z++) {
      const rr = 1.6 - (z - 13) * 0.4;
      for (let u = -rr; u <= rr; u += 0.5) for (let v = -rr; v <= rr; v += 0.5) if (u * u + v * v <= rr * rr + 0.1) at(R + u, v, z, 'red');
    }
    // 핀(바깥·옆) + 노즐 Glow
    for (const t of [-2.4, 2.4]) for (let z = 4; z <= 6; z++) at(R, t, z, 'coral');
    at(R + 2.2, 0, 5, 'coral');
    at(R + 2.2, 0, 4, 'coral');
    for (let u = -0.8; u <= 0.8; u += 0.5) for (let v = -0.8; v <= 0.8; v += 0.5) {
      at(R + u, v, 4, 'orangeGlow');
      at(R + u, v, 3, 'redGlow');
    }
    at(R, 0, 2, 'lampGlow');
  }
  return still(b.build());
};

// ───────────────────────── 범퍼카 ─────────────────────────

export const bumperArena = (): ModelDef => {
  const b = createBuilder(64, 48, 8);
  b.box(0, 0, 0, 63, 47, 0, 'navy');
  for (let y = 0; y < 48; y++)
    for (let x = 0; x < 64; x++) b.set(x, y, 1, (Math.floor(x / 4) + Math.floor(y / 4)) % 2 === 0 ? 'lavender' : 'sky');
  // 낮은 울타리: 안쪽 한 줄 두께 2, 빨강/흰 고무 + 위 네온 줄
  const fence = (x: number, y: number): void => {
    const seg = Math.floor((x + y) / 4) % 2 === 0;
    b.box(x, y, 2, x, y, 3, seg ? 'pink' : 'white');
    b.set(x, y, 4, Math.floor((x + y) / 3) % 2 === 0 ? 'pinkGlow' : 'cyanGlow');
  };
  for (let x = 4; x <= 59; x++)
    for (const y of [0, 1, 46, 47]) fence(x, y);
  for (let y = 4; y <= 43; y++)
    for (const x of [0, 1, 62, 63]) fence(x, y);
  // 모서리 기둥 4개(4×4) + Glow 머리
  for (const [px, py] of [
    [0, 0],
    [60, 0],
    [0, 44],
    [60, 44],
  ] as const) {
    b.box(px, py, 2, px + 3, py + 3, 6, 'silver');
    b.box(px, py, 2, px + 3, py + 3, 2, 'steel');
    b.box(px + 1, py + 1, 7, px + 2, py + 2, 7, 'lampGlow');
    b.paint((x, y, z) => z === 5 && x >= px && x <= px + 3 && y >= py && y <= py + 3, 'purpleGlow');
  }
  return still(b.build());
};

function bumperCar(body: VoxelColor, glow: VoxelColor): ModelDef {
  const b = createBuilder(10, 12, 7);
  // 바닥 스키드 + 바퀴
  b.box(2, 2, 0, 7, 9, 0, 'steel');
  // 몸통(모서리 둥글게)
  b.box(1, 1, 1, 8, 10, 3, body);
  for (const [x, y] of [
    [1, 1],
    [8, 1],
    [1, 10],
    [8, 10],
  ] as const)
    b.box(x, y, 3, x, y, 3, 'outline');
  b.paint((x, y, z) => z === 3 && (x === 1 || x === 8) && (y === 1 || y === 10), body);
  // 고무 테두리: 둘레를 감싼다
  b.box(0, 1, 1, 0, 10, 2, 'black');
  b.box(9, 1, 1, 9, 10, 2, 'black');
  b.box(1, 0, 1, 8, 0, 2, 'black');
  b.box(1, 11, 1, 8, 11, 2, 'black');
  for (const [x, y] of [
    [0, 5],
    [9, 5],
    [4, 0],
    [5, 11],
  ] as const)
    b.set(x, y, 2, 'white');
  // 보닛 + 헤드라이트
  b.box(2, 8, 3, 7, 10, 4, body);
  b.box(2, 8, 4, 7, 8, 4, 'white');
  b.set(2, 11, 3, 'lampGlow');
  b.set(7, 11, 3, 'lampGlow');
  // 운전석(위에서 보이게 파냄): 좌석 + 핸들
  b.box(2, 2, 3, 7, 6, 3, body);
  b.box(3, 3, 3, 6, 5, 3, 'white');
  b.box(3, 2, 4, 6, 2, 5, 'white');
  b.box(4, 6, 4, 5, 6, 4, 'steel');
  b.box(3, 7, 4, 6, 7, 4, 'cyan'); // 앞유리 테
  // 뒤 안테나 + 끝 Glow
  b.box(4, 1, 3, 5, 1, 5, 'silver');
  b.box(4, 1, 6, 5, 1, 6, glow);
  return still(b.build());
}

export const bumperCarPink = (): ModelDef => bumperCar('pink', 'pinkGlow');
export const bumperCarMint = (): ModelDef => bumperCar('mint', 'mintGlow');
export const bumperCarYellow = (): ModelDef => bumperCar('yellow', 'lampGlow');

// ───────────────────────── 백조 보트 / 하트 터널 ─────────────────────────

export const boatSwan = (): ModelDef => {
  const b = createBuilder(12, 18, 12);
  const cx = 5.5;
  // 몸통: 타원 + 위로 갈수록 좁아짐 (y 0..13)
  for (let y = 0; y <= 13; y++) {
    const t = (y - 6.5) / 7;
    const hw = 5.6 * Math.sqrt(Math.max(0, 1 - t * t * 0.9));
    for (let x = 0; x < 12; x++) {
      const dx = Math.abs(x - cx);
      if (dx > hw) continue;
      if (dx <= hw - 1.5) b.set(x, y, 0, 'blue');
      b.set(x, y, 1, 'blue');
      b.set(x, y, 2, 'white');
      b.set(x, y, 3, 'white');
      if (dx > hw - 1.1) b.set(x, y, 4, 'white'); // 날개 벽
    }
  }
  // 날개 깃: 옆 벽을 더 올리고 깃 끝
  for (const x of [1, 10]) {
    b.box(x, 4, 5, x, 9, 5, 'cream');
    b.box(x, 3, 4, x, 3, 5, 'cream');
    b.box(x, 2, 5, x, 2, 5, 'lavender');
  }
  // 좌석 쿠션 + 등받이
  b.box(3, 4, 3, 8, 8, 3, 'pink');
  b.box(3, 3, 4, 8, 3, 5, 'hotPink');
  // 꼬리 깃
  b.box(4, 0, 3, 7, 1, 5, 'white');
  b.box(5, 0, 6, 6, 1, 6, 'cream');
  b.box(5, 0, 6, 6, 0, 6, 'pinkGlow');
  b.box(4, 0, 4, 7, 0, 4, 'lavender');
  // 목: 앞으로 휘어 올라감
  const neck: readonly (readonly [number, number])[] = [
    [12, 3],
    [13, 4],
    [13, 5],
    [13, 6],
    [13, 7],
    [14, 8],
    [14, 9],
    [15, 9],
  ];
  for (const [y, z] of neck) b.box(5, y, z, 6, y, z, 'white');
  // 머리 + 부리 + 얼굴
  b.sphere(5.5, 15.5, 9.5, 1.9, 'white');
  b.box(5, 17, 8, 6, 17, 9, 'orange');
  b.box(5, 17, 9, 6, 17, 9, 'orange');
  b.set(4, 16, 10, 'outline');
  b.set(7, 16, 10, 'outline');
  b.set(4, 16, 9, 'coral');
  b.set(7, 16, 9, 'coral');
  b.box(5, 15, 11, 6, 15, 11, 'pinkGlow'); // 작은 왕관 전구
  return still(b.build());
};

/** 하트 안쪽 판정: 중심 기준 정규화 좌표 */
const inHeart = (nx: number, ny: number): boolean => (nx * nx + ny * ny - 1) ** 3 - nx * nx * ny ** 3 <= 0;

export const tunnelArch = (): ModelDef => {
  const b = createBuilder(24, 12, 20);
  // 양쪽 벽(기둥) + 가운데는 폭 14 비움
  for (const x0 of [0, 19]) {
    b.box(x0, 0, 0, x0 + 4, 11, 9, 'pink');
    for (let z = 0; z <= 9; z += 3) b.box(x0, 0, z, x0 + 4, 11, z, 'white');
    b.box(x0, 0, 0, x0 + 4, 11, 0, 'lavender');
  }
  // 터널 천장(상인방) z 10..11
  b.box(0, 0, 10, 23, 11, 11, 'hotPink');
  b.box(0, 0, 10, 23, 0, 10, 'white');
  b.box(0, 11, 10, 23, 11, 10, 'white');
  // 천장 아래 불빛 줄
  for (let x = 5; x <= 18; x += 2) {
    b.set(x, 1, 10, 'lampGlow');
    b.set(x, 10, 10, 'lampGlow');
  }
  // 하트 왕관(두께 y 1..10), 앞뒤 가장자리 Glow
  const hc = 11.5;
  const hz = 15;
  const heart = (x: number, z: number): boolean => inHeart((x - hc) / 6.5, (z - hz) / 4.2) && !(Math.abs(x - hc) < 1 && z >= 18);
  for (let z = 11; z <= 19; z++)
    for (let x = 0; x < 24; x++) {
      if (!heart(x, z)) continue;
      const edge = !heart(x - 1, z) || !heart(x + 1, z) || !heart(x, z - 1) || !heart(x, z + 1);
      for (let y = 1; y <= 10; y++) b.set(x, y, z, 'hotPink');
      for (const y of [0, 11]) b.set(x, y, z, edge ? ((x + z) % 2 === 0 ? 'pinkGlow' : 'lampGlow') : 'pink');
    }
  b.paint((x, y, z) => z >= 12 && (y === 0 || y === 11) && hash(x, y, z, 7) === 0 && heart(x, z), 'white');
  // 기둥 머리 랜턴
  for (const x of [2, 21]) {
    b.set(x, 5, 10, 'lampGlow');
    b.set(x, 6, 10, 'lampGlow');
  }
  return still(b.build());
};
