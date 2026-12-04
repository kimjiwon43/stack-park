// 동작 애니메이션 선택: ANIMS[id]?.[state] 가 있으면 그 ModelDef, 없으면 MODELS[id] 로 대체한다(아트 디렉터가 채움).
import { MODELS, type ModelId } from '../models';
import { ANIMS, type AnimState } from '../models/anims';
import type { ModelDef } from '../models/voxel';

export type { AnimState };

export const hasAnim = (id: ModelId, state: AnimState | null): boolean => state !== null && ANIMS[id]?.[state] !== undefined;

export function pickDef(id: ModelId, state: AnimState | null): ModelDef {
  return (state ? ANIMS[id]?.[state] : undefined) ?? MODELS[id];
}

/** 시각 t(초) 의 프레임 번호 */
export function frameIndex(def: ModelDef, t: number): number {
  if (def.fps <= 0 || def.frames.length <= 1) return 0;
  return Math.floor(t * def.fps) % def.frames.length;
}
