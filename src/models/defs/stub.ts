// 임시 모델. 아트 디렉터가 실제 모델로 바꾼다.
import type { VoxelColor } from '../../config/palette';
import { createBuilder, still, type ModelDef } from '../voxel';

export const stub = (w: number, h: number, c: VoxelColor): ModelDef =>
  still(createBuilder(w, w, h).box(0, 0, 0, w - 1, w - 1, h - 1, c).build());
