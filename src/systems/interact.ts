// 상호작용 대상 찾기: 가장 가까운 것 하나.
import type { InteractKind } from '../config/balance';

export interface Interactable {
  readonly id: string;
  readonly kind: InteractKind;
  readonly x: number;
  readonly y: number;
  /** 이 거리 안이면 Space 로 상호작용 */
  readonly reach: number;
}

export function nearestInteractable(x: number, y: number, list: readonly Interactable[]): Interactable | null {
  let best: Interactable | null = null;
  let bestD = Infinity;
  for (const it of list) {
    const d = Math.hypot(it.x - x, it.y - y);
    if (d <= it.reach && d < bestD) {
      best = it;
      bestD = d;
    }
  }
  return best;
}
