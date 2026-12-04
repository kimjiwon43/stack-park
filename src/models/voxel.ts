// 복셀 모델 = 1px 층을 쌓은 sprite-stacking 의 원본 데이터.
// 좌표: x(가로, 0..w-1), y(세로/깊이, 0..d-1), z(높이 층, 0=바닥).
// 모델은 데이터라서 이 폴더(src/models/**)는 숫자 리터럴을 허용한다(G-06 예외).
import type { VoxelColor } from '../config/palette';

export interface VoxelModel {
  readonly w: number;
  readonly d: number;
  readonly h: number;
  /** 0 = 빈칸, n = colors[n-1]. 인덱스 = (z*d + y)*w + x */
  readonly cells: Uint8Array;
  readonly colors: readonly VoxelColor[];
}

/** 정적 모델은 frames 1개. 애니메이션(관람차 바퀴 등)은 여러 프레임을 fps 로 돌린다. */
export interface ModelDef {
  readonly frames: readonly VoxelModel[];
  readonly fps: number;
}

export interface Builder {
  set(x: number, y: number, z: number, c: VoxelColor): Builder;
  box(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, c: VoxelColor): Builder;
  /** 세로 원기둥(채움). 중심 (cx,cy), 반지름 r, z0..z1 포함 */
  cylinder(cx: number, cy: number, z0: number, z1: number, r: number, c: VoxelColor): Builder;
  sphere(cx: number, cy: number, cz: number, r: number, c: VoxelColor): Builder;
  /** 이미 채워진 칸만 색을 바꾼다(줄무늬 등) */
  paint(pred: (x: number, y: number, z: number) => boolean, c: VoxelColor): Builder;
  build(): VoxelModel;
}

export function createBuilder(w: number, d: number, h: number): Builder {
  const cells = new Uint8Array(w * d * h);
  const colors: VoxelColor[] = [];
  const idx = (c: VoxelColor): number => {
    let i = colors.indexOf(c);
    if (i < 0) {
      colors.push(c);
      i = colors.length - 1;
    }
    return i + 1;
  };
  const inside = (x: number, y: number, z: number) => x >= 0 && y >= 0 && z >= 0 && x < w && y < d && z < h;
  const b: Builder = {
    set(x, y, z, c) {
      x = Math.round(x); y = Math.round(y); z = Math.round(z);
      if (inside(x, y, z)) cells[(z * d + y) * w + x] = idx(c);
      return b;
    },
    box(x0, y0, z0, x1, y1, z1, c) {
      for (let z = z0; z <= z1; z++) for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) b.set(x, y, z, c);
      return b;
    },
    cylinder(cx, cy, z0, z1, r, c) {
      for (let z = z0; z <= z1; z++)
        for (let y = Math.floor(cy - r); y <= Math.ceil(cy + r); y++)
          for (let x = Math.floor(cx - r); x <= Math.ceil(cx + r); x++)
            if ((x - cx) ** 2 + (y - cy) ** 2 <= r * r) b.set(x, y, z, c);
      return b;
    },
    sphere(cx, cy, cz, r, c) {
      for (let z = Math.floor(cz - r); z <= Math.ceil(cz + r); z++)
        for (let y = Math.floor(cy - r); y <= Math.ceil(cy + r); y++)
          for (let x = Math.floor(cx - r); x <= Math.ceil(cx + r); x++)
            if ((x - cx) ** 2 + (y - cy) ** 2 + (z - cz) ** 2 <= r * r) b.set(x, y, z, c);
      return b;
    },
    paint(pred, c) {
      const n = idx(c);
      for (let z = 0; z < h; z++)
        for (let y = 0; y < d; y++)
          for (let x = 0; x < w; x++) {
            const i = (z * d + y) * w + x;
            if (cells[i] !== 0 && pred(x, y, z)) cells[i] = n;
          }
      return b;
    },
    build() {
      return { w, d, h, cells, colors: [...colors] };
    },
  };
  return b;
}

export const still = (m: VoxelModel): ModelDef => ({ frames: [m], fps: 0 });
