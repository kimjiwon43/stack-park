import { describe, expect, it } from 'vitest';
import { BALANCE, LAYOUT, type Pt } from '../../src/config/balance';
import { MODELS, type ModelId } from '../../src/models';
import { PARK } from '../../src/world/layout';

/** 폴리라인까지의 최단 거리 */
function distToPolyline(x: number, y: number, pts: readonly Pt[]): number {
  let best = Infinity;
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1] as Pt;
    const b = pts[i] as Pt;
    const dx = b[0] - a[0];
    const dy = b[1] - a[1];
    const len2 = dx * dx + dy * dy;
    const t = len2 > 0 ? Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / len2)) : 0;
    best = Math.min(best, Math.hypot(x - (a[0] + dx * t), y - (a[1] + dy * t)));
  }
  return best;
}

/** 꽃차가 아래로 지나가도 되는 구조물: 문(아치)·관람차 바퀴 다리·레일 */
const PASS_UNDER: ReadonlySet<string> = new Set<string>([
  'gate',
  'landArchCandy',
  'landArchHarbor',
  'landArchForest',
  'landArchGalaxy',
  'ferrisWheel',
  'coasterRail',
  'coasterPillar',
  'coasterCar',
]);

describe('퍼레이드 길 — 소품이 길을 막지 않는다', () => {
  it('지나갈 길(clearPad) 안에는 장식 소품이 없다', () => {
    const bad = PARK.objects
      .filter((o) => !PASS_UNDER.has(o.model))
      .map((o) => ({ id: o.id, model: o.model as string, d: Math.round(distToPolyline(o.x, o.y, LAYOUT.paradePath)) }))
      .filter((o) => o.d < BALANCE.parade.clearPad);
    expect(bad).toEqual([]);
  });

  it('큰 소품과도 겹치지 않는다(꽃차 폭 10 + 여유)', () => {
    const half = (model: ModelId): number => {
      const def = MODELS[model].frames[0];
      if (!def) return 0;
      return Math.min(Math.max(def.w, def.d) * 0.5, 16);
    };
    const bad = PARK.objects
      .filter((o) => !PASS_UNDER.has(o.model))
      .map((o) => ({
        id: o.id,
        model: o.model as string,
        gap: Math.round(distToPolyline(o.x, o.y, LAYOUT.paradePath) - half(o.model) - 10),
      }))
      .filter((o) => o.gap < 0);
    expect(bad).toEqual([]);
  });
});
