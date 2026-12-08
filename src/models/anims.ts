// 캐릭터 동작 애니메이션 레지스트리 (아트 디렉터 소유).
// 게임플레이는 ANIMS[modelId]?.[state] 가 있으면 그 프레임을 쓰고, 없으면 MODELS[modelId] 로 대체한다.
// 모든 프레임의 w·d·h 는 MODELS[modelId] 와 같다(발 위치·회전 중심 고정).
import type { ModelId } from './index';
import type { ModelDef } from './voxel';
import { characterAnims } from './defs/characters';
import { zombieAnims } from './defs/zombies';

export type AnimState = 'idle' | 'walk' | 'cheer' | 'sit';

export const ANIMS: Partial<Record<ModelId, Partial<Record<AnimState, ModelDef>>>> = { ...characterAnims(), ...zombieAnims() };
