// 같이 타기 파티: 모집 상한 없음 / 정원만큼만 탑승 / 좌석 번호·위치 겹침 없음 / 하차 후 다시 따라옴 / 정원 찬 놀이기구는 줄서기
import { describe, expect, it } from 'vitest';
import { BALANCE, RIDE_SEATS, type RideKind } from '../../src/config/balance';
import { noIntent, type Intent } from '../../src/systems/intent';
import { syncRemotes } from '../../src/systems/online';
import { altIndex, planBoarding, ringSlot, rowCell } from '../../src/systems/party';
import { rideSeats } from '../../src/systems/queue';
import { createGame, drainEvents, updateGame, type Game, type GameEvent } from '../../src/world/game';
import { PARK } from '../../src/world/layout';

const step = (g: Game, sec: number, intent: Partial<Intent> = {}, first: Partial<Intent> = {}): void => {
  const n = Math.round(sec / 0.02);
  for (let i = 0; i < n; i++) updateGame(g, 0.02, { ...noIntent(), ...intent, ...(i === 0 ? first : {}) });
};

/** 길 한가운데(놀이기구 없는 곳)에 세워 둔다 */
const OPEN = { x: 500, y: 900 };

/** 방문객 i 번을 내 옆으로 데려와 C 로 모집한다 */
const recruit = (g: Game, i: number): void => {
  const v = g.visitors[i];
  if (!v) throw new Error(`visitor ${i}`);
  v.x = g.player.x + 6;
  v.y = g.player.y + 6;
  step(g, 0.02, {}, { invite: true });
};

const recruitMany = (g: Game, n: number): void => {
  g.player.x = OPEN.x;
  g.player.y = OPEN.y;
  for (let i = 0; i < n; i++) recruit(g, i);
};

const standAt = (g: Game, rideId: string): void => {
  const it = PARK.interactables.find((x) => x.id === rideId);
  const o = PARK.objects.find((x) => x.id === rideId);
  if (!it || !o) throw new Error(rideId);
  g.player.x = o.x;
  g.player.y = o.y + o.r + 4;
};

const events = (g: Game): GameEvent[] => drainEvents(g);

describe('동행 모집: 상한이 없다', () => {
  it('방문객 12명을 막힘 없이 모집하고, 모집할 때마다 partyJoin 이 나온다', () => {
    const g = createGame();
    g.player.x = OPEN.x;
    g.player.y = OPEN.y;
    const joins: number[] = [];
    for (let i = 0; i < 12; i++) {
      recruit(g, i);
      for (const e of events(g)) if (e.type === 'partyJoin') joins.push(e.count);
      expect(g.party).toHaveLength(i + 1);
    }
    expect(joins).toEqual(Array.from({ length: 12 }, (_, i) => i + 1));
    expect(new Set(g.party.map((b) => b.visitorId)).size).toBe(12);
  });

  it('이미 동행인 사람은 다시 모집하지 않고, 근처에 새 사람이 없으면 C 로 전원 해산한다', () => {
    const g = createGame();
    recruitMany(g, 3);
    // 동행은 대열로 따라붙으니 모집 후보에서 빠진다: 나머지를 멀리 치우고 C
    for (const v of g.visitors) if (!g.party.some((b) => b.visitorId === v.id)) v.x = -9999;
    step(g, 1);
    events(g);
    step(g, 0.02, {}, { invite: true });
    expect(g.party).toHaveLength(0);
    expect(events(g).some((e) => e.type === 'notice' && e.text.includes('헤어졌'))).toBe(true);
  });

  it('동행은 서로 겹치지 않는 대열로 따라온다', () => {
    const g = createGame();
    recruitMany(g, 8);
    step(g, 1.5, { moveX: 1 });
    step(g, 4, { moveX: 1 });
    const vs = g.party.map((b) => g.visitors[b.visitorId]);
    for (let i = 0; i < vs.length; i++) {
      expect(Math.hypot((vs[i]?.x ?? 0) - g.player.x, (vs[i]?.y ?? 0) - g.player.y)).toBeLessThan(160);
      for (let j = i + 1; j < vs.length; j++) {
        const a = vs[i];
        const b = vs[j];
        expect(Math.hypot((a?.x ?? 0) - (b?.x ?? 0), (a?.y ?? 0) - (b?.y ?? 0))).toBeGreaterThan(5);
      }
    }
  });

  it('한밤의 소동이 시작되면 파티가 해산된다', () => {
    const g = createGame();
    recruitMany(g, 3);
    step(g, 0.02, {}, { skipTime: true });
    step(g, 0.02, {}, { skipTime: true });
    expect(g.cycle.phase).toBe('night');
    step(g, 0.02, {}, { zombie: true });
    step(g, 0.1);
    expect(g.zombie.flow.mode).not.toBe('off');
    expect(g.party).toHaveLength(0);
  });
});

describe('정원 규칙', () => {
  it('좌석 계산: 정원 5 → 나 + 동행 4 만 탄다', () => {
    expect(planBoarding(10, 5)).toEqual({ boarded: 4, waiting: 6 });
    expect(planBoarding(2, 5)).toEqual({ boarded: 2, waiting: 0 });
    expect(planBoarding(3, 1)).toEqual({ boarded: 0, waiting: 3 });
  });

  it('정원 5 놀이기구에 동행 10명: 나+동행 4명만 타고 6명은 놀이기구 옆에서 기다린다', () => {
    const real = RIDE_SEATS.kiddieCoaster.seats;
    (RIDE_SEATS.kiddieCoaster as { seats: number }).seats = 5;
    try {
      const g = createGame();
      recruitMany(g, 10);
      events(g);
      standAt(g, 'kiddieCoaster');
      step(g, 0.1, {}, { interact: true });
      const ev = events(g);
      expect(ev.find((e) => e.type === 'partyBoard')).toEqual({ type: 'partyBoard', boarded: 4, waiting: 6 });
      expect(ev.some((e) => e.type === 'notice' && e.text.includes('동행 4명이 탔고 6명은 기다려요'))).toBe(true);
      const seated = g.party.filter((b) => b.status === 'seated');
      const waiting = g.party.filter((b) => b.status === 'waiting');
      expect(seated).toHaveLength(4);
      expect(waiting).toHaveLength(6);
      // 모집 순서대로 남은 자리를 채운다
      expect(g.party.slice(0, 4).every((b) => b.status === 'seated')).toBe(true);
      // 탑승이 끝나고 기다리는 동안 자리가 없다는 말풍선이 번갈아 나온다
      step(g, BALANCE.rides.kiddieCoaster.boardSec + 4);
      expect(g.party.some((b) => b.status === 'waiting' && b.say.includes('자리가 없어요'))).toBe(true);
      // 기다리는 동행은 놀이기구 옆에 서 있고 서로 다른 자리다
      const spots = waiting.map((b) => g.visitors[b.visitorId]);
      for (let i = 0; i < spots.length; i++)
        for (let j = i + 1; j < spots.length; j++)
          expect(Math.hypot((spots[i]?.x ?? 0) - (spots[j]?.x ?? 0), (spots[i]?.y ?? 0) - (spots[j]?.y ?? 0))).toBeGreaterThan(5);
    } finally {
      (RIDE_SEATS.kiddieCoaster as { seats: number }).seats = real;
    }
  });

  it('정원이 이미 찬 놀이기구는 파티가 있어도 줄서기, 아무도 타지 않는다', () => {
    const g = createGame();
    recruitMany(g, 4);
    const spot = PARK.objects.find((o) => o.id === 'waterSlide');
    if (!spot) throw new Error('waterSlide');
    syncRemotes(
      g.remotes,
      Array.from({ length: rideSeats('waterSlide') }, (_, i) => ({
        id: `r${i}`,
        name: `친구${i}`,
        model: 'visitorA' as const,
        x: spot.x + 40,
        y: spot.y,
        yaw: 0,
        lift: 0,
        anim: 'sit' as const,
        ride: 'waterSlide',
      })),
    );
    standAt(g, 'waterSlide');
    step(g, 0.1, {}, { interact: true });
    expect(g.mode.kind).toBe('queuing');
    expect(g.party.every((b) => b.status === 'follow')).toBe(true);
  });

  it('온라인 친구가 일부 타고 있으면 남은 자리만큼만 탄다', () => {
    const g = createGame();
    recruitMany(g, 6);
    const spot = PARK.objects.find((o) => o.id === 'waterSlide');
    if (!spot) throw new Error('waterSlide');
    syncRemotes(g.remotes, [{ id: 'r0', name: '친구', model: 'visitorA', x: spot.x + 40, y: spot.y, yaw: 0, lift: 0, anim: 'sit', ride: 'waterSlide' }]);
    events(g);
    standAt(g, 'waterSlide');
    step(g, 0.1, {}, { interact: true });
    // 정원 4 - 온라인 1 - 나 1 = 동행 2
    expect(events(g).find((e) => e.type === 'partyBoard')).toEqual({ type: 'partyBoard', boarded: 2, waiting: 4 });
  });
});

const RIDE_IDS: readonly { id: string; kind: RideKind }[] = [...new Map(PARK.interactables.filter((i) => i.kind in RIDE_SEATS).map((i) => [i.kind, { id: i.id, kind: i.kind as RideKind }])).values()];

describe('좌석 번호 · 배치', () => {
  it('altIndex·ringSlot·rowCell: 서로 다른 번호는 서로 다른 자리', () => {
    const idx = Array.from({ length: 11 }, (_, k) => altIndex(k));
    expect(new Set(idx).size).toBe(11);
    const ring = Array.from({ length: 30 }, (_, k) => ringSlot(k, 13, 8, 8)).map((s) => `${s.layer}:${s.step}`);
    expect(new Set(ring).size).toBe(30);
    const cells = Array.from({ length: 20 }, (_, k) => rowCell(k, 20, 3, 2, 7)).map((c) => `${c.car}:${c.row}:${c.lateral}`);
    expect(new Set(cells).size).toBe(20);
  });

  it('놀이기구 15종 모두: 좌석 번호가 겹치지 않고, 타고 있는 동안 서로 겹쳐 앉지 않는다', () => {
    expect(RIDE_IDS).toHaveLength(15);
    for (const { id, kind } of RIDE_IDS) {
      const g = createGame();
      const n = Math.min(rideSeats(kind) - 1, g.visitors.length - 1);
      recruitMany(g, n);
      standAt(g, id);
      step(g, 0.1, {}, { interact: true });
      expect(g.mode.kind, kind).toBe('riding');
      step(g, BALANCE.rides[kind].boardSec + 1);
      const seated = g.party.filter((b) => b.status === 'seated');
      expect(seated, kind).toHaveLength(n);
      expect(new Set(seated.map((b) => b.seat)).size, kind).toBe(n);
      expect(seated.map((b) => b.seat).sort((a, b) => a - b), kind).toEqual(Array.from({ length: n }, (_, i) => i + 1));
      // 탑승 중에 여러 시점에서 3차원 거리로 확인
      for (let s = 0; s < 6; s++) {
        const pts = [{ x: g.player.x, y: g.player.y, z: g.player.lift }, ...seated.map((b) => ({ x: (g.visitors[b.visitorId]?.x ?? 0), y: (g.visitors[b.visitorId]?.y ?? 0), z: b.lift }))];
        for (let i = 0; i < pts.length; i++)
          for (let j = i + 1; j < pts.length; j++) {
            const a = pts[i];
            const b = pts[j];
            if (!a || !b) continue;
            expect(Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z), `${kind} ${i}-${j}`).toBeGreaterThan(3);
          }
        step(g, 1.3);
      }
    }
  });

  it('동행은 놀이기구 모션을 따라 움직인다(높이·위치가 변한다)', () => {
    const g = createGame();
    recruitMany(g, 3);
    standAt(g, 'ferris');
    step(g, 0.1, {}, { interact: true });
    step(g, BALANCE.rides.ferris.boardSec + 0.5);
    const b = g.party[0];
    if (!b) throw new Error('party');
    const v = g.visitors[b.visitorId];
    const y0 = v?.y ?? 0;
    const l0 = b.lift;
    step(g, 6);
    expect(b.lift).toBeGreaterThan(l0 + 5);
    expect(Math.abs((v?.x ?? 0) - (v?.x ?? 0) + (v?.y ?? 0) - y0) + Math.abs(b.lift - l0)).toBeGreaterThan(0);
    // 나와 같은 칸이 아닌 자기 칸
    expect(Math.hypot((v?.x ?? 0) - g.player.x, (v?.y ?? 0) - g.player.y, b.lift - g.player.lift)).toBeGreaterThan(3);
  });
});

describe('하차', () => {
  it('내리면 동행도 내려서 다시 대열로 따라온다(앉았던 사람도, 기다리던 사람도)', () => {
    const real = RIDE_SEATS.kiddieCoaster.seats;
    (RIDE_SEATS.kiddieCoaster as { seats: number }).seats = 3;
    try {
      const g = createGame();
      recruitMany(g, 5);
      standAt(g, 'kiddieCoaster');
      step(g, 0.1, {}, { interact: true });
      step(g, BALANCE.rides.kiddieCoaster.boardSec + 1);
      expect(g.party.filter((b) => b.status === 'seated')).toHaveLength(2);
      step(g, 0.1, {}, { interact: true });
      step(g, BALANCE.rides.kiddieCoaster.alightSec + 0.3);
      expect(g.mode.kind).toBe('walking');
      expect(g.party.every((b) => b.status === 'follow' && b.seat === -1 && b.lift === 0)).toBe(true);
      // 걸어가면 전원이 다시 따라온다
      step(g, 4, { moveX: 1 });
      step(g, 6, { moveX: 1 });
      for (const b of g.party) {
        const v = g.visitors[b.visitorId];
        expect(Math.hypot((v?.x ?? 0) - g.player.x, (v?.y ?? 0) - g.player.y)).toBeLessThan(100);
      }
    } finally {
      (RIDE_SEATS.kiddieCoaster as { seats: number }).seats = real;
    }
  });
});
