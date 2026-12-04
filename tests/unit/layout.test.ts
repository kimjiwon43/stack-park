import { describe, expect, it } from 'vitest';
import { BALANCE, LAYOUT, RIDES, TRACKS, ZOO, type Pt, type TrackId } from '../../src/config/balance';

const TRACK_IDS: readonly TrackId[] = ['coaster', 'kiddieCoaster', 'train', 'boat', 'waterslide'];
import { MODELS } from '../../src/models';
import { queueSlots } from '../../src/systems/queue';
import { PARK } from '../../src/world/layout';

/** 스프라이트 가로·세로 중 큰 쪽의 반 */
const foot = (model: keyof typeof MODELS): number => {
  const def = MODELS[model].frames[0];
  return def ? Math.max(def.w, def.d) * 0.5 : 0;
};

/** 반복 배치·장식이라 겹침 검사에서 빼는 것들 */
const skip = (id: string): boolean =>
  /^(fence|zooFence|outer|edge|flowers|cl)/.test(id) || id.includes('Rail') || id.includes('Pillar');

describe('공원 배치', () => {
  it('소품과 놀이기구가 서로 크게 겹치지 않는다', () => {
    const list = PARK.objects.filter((o) => !skip(o.id));
    const bad: string[] = [];
    for (let i = 0; i < list.length; i++) {
      for (let j = i + 1; j < list.length; j++) {
        const a = list[i]!;
        const b = list[j]!;
        const ra = a.r > 0 ? a.r : foot(a.model) * 0.8;
        const rb = b.r > 0 ? b.r : foot(b.model) * 0.8;
        const overlap = ra + rb - Math.hypot(a.x - b.x, a.y - b.y);
        if (overlap > 3) bad.push(`${a.id} × ${b.id} (${overlap.toFixed(1)})`);
      }
    }
    expect(bad).toEqual([]);
  });

  it('대기 줄 칸은 비어 있고, 놀이기구·물·소품에 가리지 않는다', () => {
    const bad: string[] = [];
    for (const ride of RIDES) {
      for (const s of queueSlots(ride, ride.kind)) {
        if (Math.hypot(s.x - ride.x, s.y - ride.y) <= ride.r + BALANCE.player.radius) bad.push(`${ride.id} 줄이 기구 안`);
        if (s.x < LAYOUT.bounds.x0 || s.x > LAYOUT.bounds.x1 || s.y < LAYOUT.bounds.y0 || s.y > LAYOUT.bounds.y1) {
          bad.push(`${ride.id} 줄이 맵 밖`);
        }
        for (const p of LAYOUT.ponds) if (Math.hypot(s.x - p.x, s.y - p.y) < p.r + BALANCE.player.radius) bad.push(`${ride.id} 줄이 물속`);
        for (const c of PARK.colliders) {
          if (Math.hypot(s.x - c.x, s.y - c.y) < c.r + BALANCE.player.radius) {
            bad.push(`${ride.id} 줄(${Math.round(s.x)},${Math.round(s.y)})가 통행불가(${Math.round(c.x)},${Math.round(c.y)})`);
          }
        }
      }
    }
    expect(bad).toEqual([]);
  });

  it('나무·가로등·테이블 같은 소품은 통과할 수 없다(충돌체가 생긴다)', () => {
    for (const model of ['tree', 'lamp', 'cafeTable', 'bench'] as const) {
      const ob = PARK.objects.find((o) => o.model === model && !o.id.startsWith('outer'));
      if (!ob) continue;
      const hit = PARK.colliders.some((c) => Math.hypot(c.x - ob.x, c.y - ob.y) < 1);
      expect(hit, `${model} 충돌체 없음`).toBe(true);
    }
  });

  it('선로·물길 위에 나무·소품이 올라가지 않는다', () => {
    const props = new Set(['tree', 'bush', 'lamp', 'cafeTable', 'picnicTable', 'bench', 'flowerBed']);
    const dist = (x: number, y: number, pts: readonly Pt[]): number => {
      let best = Infinity;
      for (let i = 1; i < pts.length; i++) {
        const a = pts[i - 1] as Pt;
        const b = pts[i] as Pt;
        const dx = b[0] - a[0];
        const dy = b[1] - a[1];
        const l2 = dx * dx + dy * dy;
        const t = l2 > 0 ? Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / l2)) : 0;
        best = Math.min(best, Math.hypot(x - (a[0] + dx * t), y - (a[1] + dy * t)));
      }
      return best;
    };
    const bad: string[] = [];
    for (const o of PARK.objects) {
      if (!props.has(o.model)) continue;
      for (const id of TRACK_IDS) {
        const d = dist(o.x, o.y, PARK.tracks[id].path.pts);
        if (d < TRACKS[id].width * 0.5) bad.push(`${o.id}(${o.model}) on ${id} d=${d.toFixed(1)}`);
      }
    }
    expect(bad).toEqual([]);
  });

  it('동물 농장 입구는 열려 있다(울타리·충돌체가 막지 않는다)', () => {
    const zf = ZOO.fence;
    const blocked = PARK.colliders.filter((c) => Math.abs(c.y - zf.y1) < 4 && Math.abs(c.x - zf.gateX) < zf.gateHalf - 2);
    expect(blocked).toEqual([]);
    // 먹이통도 설치되어 있다
    expect(PARK.interactables.some((i) => i.kind === 'feed')).toBe(true);
  });

  it('시작 지점에는 아무것도 없다', () => {
    const sp = LAYOUT.spawn;
    for (const c of PARK.colliders) {
      expect(Math.hypot(c.x - sp.x, c.y - sp.y)).toBeGreaterThan(c.r + BALANCE.player.radius);
    }
  });
});
