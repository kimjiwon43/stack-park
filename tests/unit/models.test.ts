import { describe, expect, it } from 'vitest';
import { VOXEL } from '../../src/config/palette';
import { MODELS, type ModelId } from '../../src/models';
import { ANIMS } from '../../src/models/anims';

const entries = Object.entries(MODELS);

describe('복셀 모델', () => {
  it.each(entries)('%s: 프레임이 비어 있지 않고 크기가 같고 색이 팔레트에 있다', (_id, def) => {
    expect(def.frames.length).toBeGreaterThan(0);
    const first = def.frames[0]!;
    for (const m of def.frames) {
      expect([m.w, m.d, m.h]).toEqual([first.w, first.d, first.h]);
      expect(m.cells.length).toBe(m.w * m.d * m.h);
      expect(m.cells.some((c) => c !== 0)).toBe(true);
      for (const key of m.colors) expect(key in VOXEL).toBe(true);
      for (const c of m.cells) expect(c).toBeLessThanOrEqual(m.colors.length);
    }
  });

  // swingShipBoat 는 축에 매달려 기울어지는 배라 프레임이 바닥에 닿지 않는다(게임이 높이를 준다)
  const FLOATING: readonly string[] = ['swingShipBoat'];
  it.each(entries.filter(([id]) => !FLOATING.includes(id)))('%s: 맨 바닥층(z=0)에 칸이 있다(공중에 뜨지 않음)', (_id, def) => {
    for (const m of def.frames) expect(m.cells.slice(0, m.w * m.d).some((c) => c !== 0)).toBe(true);
  });

  it('gate: 가운데 통로(폭 16 이상)가 비어 있다', () => {
    const m = MODELS.gate.frames[0]!;
    const x0 = Math.floor(m.w / 2) - 8;
    for (let z = 0; z < m.h; z++)
      for (let y = 0; y < m.d; y++) for (let x = x0; x < x0 + 16; x++) if (z < 22) expect(m.cells[(z * m.d + y) * m.w + x]).toBe(0);
  });

  it('ferrisWheel: 애니메이션 프레임이 여러 개이고 서로 다르다', () => {
    const f = MODELS.ferrisWheel;
    expect(f.frames.length).toBeGreaterThan(1);
    expect(f.fps).toBeGreaterThan(0);
    expect(f.frames[0]!.cells).not.toEqual(f.frames[1]!.cells);
  });
});

describe('놀이기구2 계약(LANDS.md 아트 A)', () => {
  const dims = (id: ModelId): number[] => {
    const m = MODELS[id].frames[0]!;
    return [m.w, m.d, m.h];
  };
  const solid = (id: ModelId, x: number, y: number, z: number, f = 0): boolean => {
    const m = MODELS[id].frames[f]!;
    return (m.cells[(z * m.d + y) * m.w + x] ?? 0) !== 0;
  };
  const count = (m: { cells: Uint8Array }): number => m.cells.reduce((n, c) => n + (c !== 0 ? 1 : 0), 0);

  it('크기가 계약과 같다', () => {
    const expected: Record<string, number[]> = {
      coasterCar: [10, 14, 10], coasterCarBack: [10, 12, 9], coasterRail: [8, 8, 2], coasterPillar: [2, 2, 6],
      trainEngine: [12, 20, 14], trainCar: [12, 16, 10], trainStation: [36, 22, 24], swingShipBase: [40, 20, 36],
      swingShipBoat: [40, 14, 19], dropTowerBase: [22, 22, 64], dropTowerSeats: [22, 22, 6], chairSwing: [44, 44, 34],
      rocketSpinner: [44, 44, 20], bumperArena: [64, 48, 8], bumperCarPink: [10, 12, 7], bumperCarMint: [10, 12, 7],
      bumperCarYellow: [10, 12, 7], boatSwan: [12, 18, 12], tunnelArch: [24, 12, 20],
    };
    for (const [id, d] of Object.entries(expected)) expect(dims(id as ModelId)).toEqual(d);
  });

  it('swingShipBoat: 포즈 프레임 9개, fps 0, 프레임마다 다르고 크기(칸 수)가 비슷하다', () => {
    const def = MODELS.swingShipBoat;
    expect(def.frames.length).toBe(9);
    expect(def.fps).toBe(0);
    const n0 = count(def.frames[4]!);
    for (let i = 0; i < 9; i++) {
      expect(count(def.frames[i]!)).toBeGreaterThan(n0 * 0.85);
      if (i > 0) expect(def.frames[i]!.cells).not.toEqual(def.frames[i - 1]!.cells);
    }
  });

  it('통로: 터널 아치 가운데 폭 14, 바이킹 프레임 가운데, 드롭 타워 좌석 링 구멍', () => {
    for (let z = 0; z < 10; z++) for (let y = 0; y < 12; y++) for (let x = 5; x < 19; x++) expect(solid('tunnelArch', x, y, z)).toBe(false);
    for (let z = 2; z < 30; z++) for (let y = 3; y < 17; y++) for (let x = 12; x < 28; x++) if (z < 20) expect(solid('swingShipBase', x, y, z)).toBe(false);
    const seats = MODELS.dropTowerSeats.frames[0]!;
    for (let y = 0; y < seats.d; y++)
      for (let x = 0; x < seats.w; x++) if (Math.hypot(x - 10.5, y - 10.5) <= 6.4) for (let z = 0; z < seats.h; z++) expect(solid('dropTowerSeats', x, y, z)).toBe(false);
  });

  it('coasterRail: y 방향 앞뒤가 열려 이어 붙는다', () => {
    for (const y of [0, 7]) expect(solid('coasterRail', 1, y, 1) && solid('coasterRail', 6, y, 1)).toBe(true);
  });
});

const ART_B: Record<string, readonly [number, number, number]> = {
  cakeCafe: [40, 32, 30], neonDiner: [40, 32, 30], shellGrill: [40, 32, 30], mushroomTea: [40, 32, 30],
  cafeTable: [12, 12, 14], picnicTable: [16, 10, 5],
  burgerTruck: [28, 14, 22], churroTruck: [28, 14, 22], bobaTruck: [28, 14, 22], hotdogTruck: [28, 14, 22], crepeTruck: [28, 14, 22], takoyakiTruck: [28, 14, 22],
  floatCandyCastle: [20, 28, 30], floatWhale: [20, 28, 26], floatShell: [20, 28, 26], floatRocket: [20, 28, 34],
  lollipopTree: [10, 10, 22], candyCaneLamp: [4, 6, 18], palmTree: [16, 16, 26], neonPalm: [16, 16, 26], neonSign: [20, 4, 16], planetLamp: [6, 6, 20],
  giantMushroom: [18, 18, 24], lanternPost: [4, 4, 16], shellFountain: [20, 20, 12], buoy: [6, 6, 8], stringLightPole: [2, 2, 22],
  landArchCandy: [36, 8, 30], landArchGalaxy: [36, 8, 30], landArchHarbor: [36, 8, 30], landArchForest: [36, 8, 30],
};

describe('아트 B 크기 계약(LANDS.md ±20%)', () => {
  it.each(Object.entries(ART_B))('%s 는 계약 크기 안이다', (id, want) => {
    const m = MODELS[id as ModelId].frames[0]!;
    [m.w, m.d, m.h].forEach((v, i) => {
      const w = want[i]!;
      expect(v).toBeGreaterThanOrEqual(Math.floor(w * 0.8));
      expect(v).toBeLessThanOrEqual(Math.ceil(w * 1.2));
    });
  });

  it.each(['burger', 'churro', 'bobaTea', 'hotdog', 'crepe', 'takoyaki', 'plateCake', 'plateParfait', 'plateBurgerSet', 'plateMilkshake', 'plateShrimp', 'plateClam', 'plateTea', 'plateMushroomPie'] as const)(
    '%s: 작은 음식 아이템(최대 변 10 이하)이고 색이 2가지 이상이다',
    (id) => {
      const m = MODELS[id].frames[0]!;
      expect(Math.max(m.w, m.d, m.h)).toBeLessThanOrEqual(10);
      expect(m.colors.length).toBeGreaterThanOrEqual(2);
    },
  );

  it.each(['cakeCafe', 'neonDiner', 'shellGrill', 'mushroomTea'] as const)('%s: 정면 가운데에 Glow 주문 창이 있다', (id) => {
    const m = MODELS[id].frames[0]!;
    const glow = m.colors.map((c, i) => [c, i + 1] as const).filter(([c]) => c.endsWith('Glow')).map(([, i]) => i);
    let found = false;
    for (let z = 4; z < 12; z++) if (glow.includes(m.cells[(z * m.d + 21) * m.w + 19]!)) found = true;
    expect(found).toBe(true);
  });

  it.each(['landArchCandy', 'landArchGalaxy', 'landArchHarbor', 'landArchForest'] as const)('%s: 가운데 통로(폭 18)는 전 높이가 비어 있다', (id) => {
    const m = MODELS[id].frames[0]!;
    const x0 = Math.floor(m.w / 2) - 9;
    for (let z = 0; z < m.h; z++) for (let y = 0; y < m.d; y++) for (let x = x0; x < x0 + 18; x++) expect(m.cells[(z * m.d + y) * m.w + x]).toBe(0);
  });

  it.each(['floatCandyCastle', 'floatWhale', 'floatShell', 'floatRocket'] as const)('%s: Glow 전구가 20개 이상이다', (id) => {
    const m = MODELS[id].frames[0]!;
    const glow = new Set(m.colors.map((c, i) => [c, i + 1] as const).filter(([c]) => c.endsWith('Glow')).map(([, i]) => i));
    let n = 0;
    for (const c of m.cells) if (glow.has(c)) n++;
    expect(n).toBeGreaterThanOrEqual(20);
  });
});

describe('캐릭터 동작(ANIMS)', () => {
  const states = Object.entries(ANIMS).flatMap(([id, byState]) =>
    Object.entries(byState ?? {}).map(([state, def]) => [`${id}.${state}`, id as ModelId, state, def] as const),
  );
  const same = (a: Uint8Array, b: Uint8Array) => a.length === b.length && a.every((v, i) => v === b[i]);

  it('캐릭터 8종 모두 idle·walk·cheer 가 있고, 사람 캐릭터는 sit 도 있다', () => {
    for (const id of ['player', 'visitorA', 'visitorB', 'mascotBunny', 'mascotBear', 'mascotCat', 'mascotPenguin', 'mascotAlien'] as const)
      for (const s of ['idle', 'walk', 'cheer'] as const) expect(ANIMS[id]?.[s]).toBeDefined();
    for (const id of ['player', 'visitorA', 'visitorB'] as const) expect(ANIMS[id]?.sit).toBeDefined();
  });

  it.each(states)('%s: 프레임 크기가 MODELS 와 같고 비어 있지 않고 색이 팔레트에 있다', (_n, id, _s, def) => {
    const base = MODELS[id].frames[0]!;
    expect(def.frames.length).toBeGreaterThan(0);
    expect(def.fps).toBeGreaterThan(0);
    for (const m of def.frames) {
      expect([m.w, m.d, m.h]).toEqual([base.w, base.d, base.h]);
      expect(m.cells.length).toBe(m.w * m.d * m.h);
      expect(m.cells.some((c) => c !== 0)).toBe(true);
      for (const key of m.colors) expect(key in VOXEL).toBe(true);
    }
    // 점프 프레임은 공중에 뜨지만, 한 번은 발이 바닥(z=0)에 닿는다
    expect(def.frames.some((m) => m.cells.slice(0, m.w * m.d).some((c) => c !== 0))).toBe(true);
  });

  it.each(states.filter(([, , s]) => s === 'walk'))('%s: 4프레임이고 프레임끼리 서로 다르다', (_n, _id, _s, def) => {
    expect(def.frames.length).toBe(4);
    for (let i = 0; i < def.frames.length; i++)
      for (let j = i + 1; j < def.frames.length; j++) expect(same(def.frames[i]!.cells, def.frames[j]!.cells)).toBe(false);
  });
});

describe('한밤의 소동 좀비 모델(ZOMBIE.md 계약)', () => {
  const ZOMBIE_DIMS: Record<string, readonly [number, number, number]> = {
    zombieVisitorA: [10, 8, 16], zombieVisitorB: [10, 8, 16], zombieCat: [12, 10, 22], zombieBear: [14, 12, 24],
    zombieBoss: [30, 26, 46], candyShot: [4, 4, 4], gravestone: [10, 4, 14],
  };
  it.each(Object.entries(ZOMBIE_DIMS))('%s: 크기가 계약(±20%)이고 비어 있지 않다', (id, want) => {
    const m = MODELS[id as ModelId].frames[0]!;
    [m.w, m.d, m.h].forEach((v, i) => {
      const w = want[i]!;
      expect(v).toBeGreaterThanOrEqual(Math.floor(w * 0.8));
      expect(v).toBeLessThanOrEqual(Math.ceil(w * 1.2));
    });
    expect(m.cells.filter((c) => c !== 0).length).toBeGreaterThan(20);
  });

  it.each(['zombieVisitorA', 'zombieVisitorB', 'zombieCat', 'zombieBear', 'zombieBoss', 'gravestone'] as const)('%s: 발이 바닥(z=0)에 닿는다', (id) => {
    const m = MODELS[id].frames[0]!;
    expect(m.cells.slice(0, m.w * m.d).some((c) => c !== 0)).toBe(true);
  });

  it('candyShot 은 발광(*Glow) 색만 쓴다 — 밤에도 보인다', () => {
    const m = MODELS.candyShot.frames[0]!;
    for (const c of m.colors) expect(c.endsWith('Glow')).toBe(true);
  });

  it('보스 눈은 toxicGlow(발광) 이다', () => {
    expect(MODELS.zombieBoss.frames[0]!.colors).toContain('toxicGlow');
  });

  it('좀비 4종은 연초록(sickGreen 계열) 색을 쓴다 — 방문객과 색으로 구분', () => {
    for (const id of ['zombieVisitorA', 'zombieVisitorB', 'zombieCat', 'zombieBear'] as const) {
      const cs = MODELS[id].frames[0]!.colors;
      expect(cs.some((c) => c === 'sickGreen' || c === 'sickGreenDark')).toBe(true);
    }
  });

  const same = (a: Uint8Array, b: Uint8Array) => a.length === b.length && a.every((v, i) => v === b[i]);
  it('좀비 ANIMS: 4종은 idle(2f)·walk(4f), 보스는 idle(2f)·walk(4f)·cheer(3f)', () => {
    for (const id of ['zombieVisitorA', 'zombieVisitorB', 'zombieCat', 'zombieBear', 'zombieBoss'] as const) {
      expect(ANIMS[id]?.idle?.frames.length).toBe(2);
      expect(ANIMS[id]?.walk?.frames.length).toBe(4);
    }
    expect(ANIMS.zombieBoss?.cheer?.frames.length).toBe(3);
  });

  it.each(['zombieVisitorA', 'zombieVisitorB', 'zombieCat', 'zombieBear', 'zombieBoss'] as const)('%s: idle·walk 프레임끼리 서로 다르고 크기가 MODELS 와 같다', (id) => {
    const base = MODELS[id].frames[0]!;
    for (const s of ['idle', 'walk', 'cheer'] as const) {
      const def = ANIMS[id]?.[s];
      if (!def) continue;
      for (let i = 0; i < def.frames.length; i++) {
        const m = def.frames[i]!;
        expect([m.w, m.d, m.h]).toEqual([base.w, base.d, base.h]);
        for (let j = i + 1; j < def.frames.length; j++) expect(same(m.cells, def.frames[j]!.cells)).toBe(false);
      }
    }
  });
});
