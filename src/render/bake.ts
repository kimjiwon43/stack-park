// 모델 굽기: 복셀 모델의 프레임·z 층마다 오프스크린 캔버스 조각(w+2 × d+2)을 만든다.
// - 각 층: 채워진 칸에 인접한 빈 칸을 outline 색으로(진한 외곽선)
// - 아래층일수록 어둡게, 맨 위 노출면(위에 칸이 없는 곳)은 원색 → 입체감
// - Glow 로 끝나는 색은 별도 glow 조각에도 그려 둔다(저녁 조명 그레이딩 뒤에 밝게 다시 그림)
// 프레임은 처음 쓸 때 굽는다(관람차 24프레임처럼 많은 프레임의 메모리·시작 시간).
import { BALANCE, MATH } from '../config/balance';
import { VOXEL, type VoxelColor } from '../config/palette';
import type { ModelId } from '../models';
import { frameIndex, hasAnim, pickDef, type AnimState } from '../world/anim';
import type { VoxelModel } from '../models/voxel';

export interface GlowAnchor {
  /** 모델 중심 기준 로컬 위치(x,y 는 중심 0, z 는 층) */
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly color: string;
}

export interface BakedFrame {
  readonly w: number;
  readonly d: number;
  readonly h: number;
  readonly layers: readonly (HTMLCanvasElement | null)[];
  readonly glow: readonly (HTMLCanvasElement | null)[];
  readonly anchor: GlowAnchor | null;
}

const isGlow = (c: VoxelColor): boolean => c.endsWith('Glow');

function makeCanvas(w: number, h: number): { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D } {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('2D 컨텍스트를 만들 수 없다');
  return { canvas, ctx };
}

export function bakeFrame(m: VoxelModel): BakedFrame {
  const pad = BALANCE.render.outlinePad;
  const { w, d, h } = m;
  const cw = w + pad + pad;
  const ch = d + pad + pad;
  const at = (x: number, y: number, z: number): number =>
    x < 0 || y < 0 || z < 0 || x >= w || y >= d || z >= h ? 0 : (m.cells[(z * d + y) * w + x] as number);

  const layers: (HTMLCanvasElement | null)[] = [];
  const glow: (HTMLCanvasElement | null)[] = [];
  let gx = 0;
  let gy = 0;
  let gz = 0;
  let gn = 0;
  const glowColors = new Map<VoxelColor, number>();

  for (let z = 0; z < h; z++) {
    let any = false;
    for (let y = 0; y < d && !any; y++) for (let x = 0; x < w; x++) if (at(x, y, z) !== 0) { any = true; break; }
    if (!any) {
      layers.push(null);
      glow.push(null);
      continue;
    }
    const { canvas, ctx } = makeCanvas(cw, ch);
    let gl: { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D } | null = null;
    // 외곽선: 빈 칸 중 4방향 이웃이 채워진 곳. 단 바로 아래층이 채워진 자리(윗면 위의 작은 장식 둘레)는 그리지 않는다 — 꽃·전구 1px 장식이 검은 격자로 보이는 문제
    ctx.fillStyle = VOXEL.outline;
    for (let y = -pad; y < d + pad; y++) {
      for (let x = -pad; x < w + pad; x++) {
        if (at(x, y, z) !== 0 || at(x, y, z - 1) !== 0) continue;
        if (at(x - 1, y, z) || at(x + 1, y, z) || at(x, y - 1, z) || at(x, y + 1, z)) ctx.fillRect(x + pad, y + pad, 1, 1);
      }
    }
    const darken = BALANCE.render.darkenMax * (1 - z / Math.max(1, h - 1));
    for (let y = 0; y < d; y++) {
      let x = 0;
      while (x < w) {
        const idx = at(x, y, z);
        if (idx === 0) {
          x++;
          continue;
        }
        const exposed = at(x, y, z + 1) === 0;
        let run = 1;
        while (x + run < w && at(x + run, y, z) === idx && (at(x + run, y, z + 1) === 0) === exposed) run++;
        const key = m.colors[idx - 1] as VoxelColor;
        ctx.fillStyle = VOXEL[key];
        ctx.fillRect(x + pad, y + pad, run, 1);
        if (!exposed && darken > 0) {
          ctx.globalAlpha = darken;
          ctx.fillStyle = VOXEL.outline;
          ctx.fillRect(x + pad, y + pad, run, 1);
          ctx.globalAlpha = 1;
        }
        if (isGlow(key)) {
          gl ??= makeCanvas(cw, ch);
          gl.ctx.fillStyle = VOXEL[key];
          gl.ctx.fillRect(x + pad, y + pad, run, 1);
          for (let k = 0; k < run; k++) {
            gx += x + k + MATH.half - w * MATH.half;
            gy += y + MATH.half - d * MATH.half;
            gz += z;
            gn++;
          }
          glowColors.set(key, (glowColors.get(key) ?? 0) + run);
        }
        x += run;
      }
    }
    layers.push(canvas);
    glow.push(gl ? gl.canvas : null);
  }

  let anchor: GlowAnchor | null = null;
  if (gn > 0) {
    let best: VoxelColor | null = null;
    let bestN = 0;
    for (const [k, n] of glowColors) if (n > bestN) { best = k; bestN = n; }
    anchor = { x: gx / gn, y: gy / gn, z: gz / gn, color: VOXEL[best as VoxelColor] };
  }
  return { w, d, h, layers, glow, anchor };
}

/** 모델 id·동작·프레임 → 구워 둔 조각(지연 생성). 동작 정의가 없으면 기본 모델로 대체 */
export class ModelBank {
  private readonly cache = new Map<string, BakedFrame>();

  frame(id: ModelId, anim: AnimState | null, frame: number): BakedFrame {
    const key = `${id}:${hasAnim(id, anim) ? anim : ''}:${frame}`;
    let baked = this.cache.get(key);
    if (!baked) {
      const def = pickDef(id, anim);
      baked = bakeFrame((def.frames[frame] ?? def.frames[0]) as VoxelModel);
      this.cache.set(key, baked);
    }
    return baked;
  }

  /** 시각 t(초)의 프레임 번호 */
  frameAt(id: ModelId, anim: AnimState | null, timeSec: number): number {
    return frameIndex(pickDef(id, anim), timeSec);
  }
}
