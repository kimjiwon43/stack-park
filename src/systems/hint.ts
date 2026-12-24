// 데스크톱 아래쪽 조작 안내: 지금 쓸 수 있는 키만 고른다(순수).
import type { Strings } from '../i18n';

export type HintId = keyof Strings['hint'];

export interface HintState {
  readonly mode: 'walking' | 'riding' | 'eating' | 'queuing';
  /** 앞에 있는 것: 놀이기구 · 그 밖의 상호작용 · 없음 */
  readonly near: 'ride' | 'other' | null;
  readonly npcNear: boolean;
  readonly party: boolean;
  /** 같이타기 요청을 받았다 */
  readonly invited: boolean;
  readonly online: boolean;
  /** 소동을 열 수 있는 저녁 */
  readonly night: boolean;
}

export function hintKeys(s: HintState): HintId[] {
  if (s.invited) return ['reply'];
  if (s.mode === 'eating') return ['rotate', 'book'];
  if (s.mode === 'queuing') return ['leave', 'rotate', 'book'];
  if (s.mode === 'riding') return ['alight', 'rotate', 'overview', 'book'];
  const out: HintId[] = ['move'];
  if (s.near === 'ride') out.push('ride', 'together');
  else if (s.near === 'other') out.push('interact');
  else if (s.npcNear) out.push('together', 'chat');
  else {
    out.push('rotate', 'jump');
    if (s.online || s.party) out.push('chat');
    if (s.night) out.push('zombie', 'overview');
  }
  out.push('book');
  return out;
}
