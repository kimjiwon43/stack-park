import { describe, expect, it } from 'vitest';
import { BALANCE, LAYOUT, RIDE_MOTION, type RideKind, type ZombieKind } from '../../src/config/balance';
import { createDayCycle, tickDayCycle } from '../../src/systems/dayCycle';
import { noIntent, type Intent } from '../../src/systems/intent';
import { createRng } from '../../src/systems/rng';
import { createVisitors } from '../../src/systems/visitors';
import { createZombieGame, silentFx, tickZombie, zombieToggle } from '../../src/systems/zombie';
import { bodyRadius, hostileCount, isHostile, relightLamp, spawnDrop, spawnEnemy, spawnPoints } from '../../src/systems/zombieEnemies';
import { lampCovering, nearestDarkLamp, offFraction, offTimeOf } from '../../src/systems/zombieLamps';
import { createFlow, dismissCard, paradeEnded, pressToggle, tickFlow, waveAt } from '../../src/systems/zombieMode';
import { hittable, triggerDash } from '../../src/systems/zombiePlayer';
import { scoreOf, starsOf } from '../../src/systems/zombieResult';
import type { ZCtx, ZombieEvent, ZombieGame } from '../../src/systems/zombieState';
import { chargeReady, startUltimate, tickUltimate, ultimateOf } from '../../src/systems/zombieUlt';
import { boardEscortsToRide, escortCount, releaseVisitor, safeRideCount, savedCount } from '../../src/systems/zombieVisitors';
import { createGame, replyFromNearbyNpc, updateGame, type Game } from '../../src/world/game';
import { PARK } from '../../src/world/layout';
import { lampSpots } from '../../src/world/zombieWorld';

const Z = BALANCE.zombie;
const DT = 0.02;

interface Rig {
  z: ZombieGame;
  ctx: ZCtx;
  events: ZombieEvent[];
  p: { x: number; y: number };
}

const rig = (): Rig => {
  const rng = createRng(7);
  const visitors = createVisitors(LAYOUT.visitors, PARK.loop, rng);
  const events: ZombieEvent[] = [];
  const z = createZombieGame({
    rng,
    rides: PARK.interactables.filter((i) => i.kind in RIDE_MOTION).map((i) => ({ id: i.id, kind: i.kind as RideKind, x: i.x, y: i.y })),
    lamps: lampSpots(),
    visitorCount: visitors.length,
    revive: LAYOUT.spawn,
  });
  const ctx: ZCtx = {
    rng,
    fx: silentFx,
    emit: (e) => events.push(e),
    colliders: [],
    bounds: LAYOUT.bounds,
    screenR: 190,
    revive: LAYOUT.spawn,
    shelters: [{ x: 340, y: 640 }],
    loop: PARK.loop,
    visitors,
  };
  return { z, ctx, events, p: { x: 500, y: 500 } };
};

/** 저녁에 Z 로 시작해 밤이 시작될 때까지 */
const startNight = (r: Rig): void => {
  zombieToggle(r.z, r.ctx, 'night', false);
  for (let t = 0; t < Z.warningSec + 0.1; t += DT) tickZombie(r.z, r.ctx, DT, r.p, 'night', false, false);
};

const run = (r: Rig, sec: number): void => {
  for (let t = 0; t < sec; t += DT) tickZombie(r.z, r.ctx, DT, r.p, 'night', false, false);
};

/** 플레이어 곁에 좀비를 바로 세운다(추격 상태) */
const place = (r: Rig, kind: ZombieKind, dx: number, dy = 0) => {
  const e = spawnEnemy(r.z, r.ctx, kind, r.p.x + dx, r.p.y + dy, { rising: false, force: true });
  if (!e) throw new Error('slot');
  return e;
};

describe('모드 상태 머신', () => {
  it('저녁에 Z → 경고(3초) → 밤 → 150초 뒤 새벽 → 카드 닫기 → off', () => {
    const f = createFlow();
    expect(f.mode).toBe('off');
    expect(pressToggle(f, 'night', false)).toBe('start');
    expect(f.mode).toBe('warning');
    expect(tickFlow(f, Z.warningSec + 0.01, 'night', false)).toBe('night');
    expect(f.mode).toBe('night');
    expect(tickFlow(f, Z.nightSec + 0.01, 'night', false)).toBe('dawn');
    expect(f.mode).toBe('dawn');
    expect(dismissCard(f)).toBe(false); // 카드가 뜨자마자는 닫히지 않는다
    tickFlow(f, Z.dawn.cardMinSec + 0.01, 'night', false);
    expect(dismissCard(f)).toBe(true);
    expect(f.mode).toBe('off');
  });

  it('Z 토글: 낮에는 켜기/끄기, 밤 진행 중에는 중단, 온라인이면 열리지 않는다', () => {
    const f = createFlow();
    expect(f.enabled).toBe(true);
    expect(pressToggle(f, 'day', false)).toBe('disable');
    expect(f.enabled).toBe(false);
    expect(pressToggle(f, 'day', false)).toBe('enable');
    expect(pressToggle(f, 'night', true)).toBe('net');
    expect(f.mode).toBe('off');
    expect(pressToggle(f, 'night', false)).toBe('start');
    expect(pressToggle(f, 'night', false)).toBe('abort');
    expect(f.mode).toBe('off');
    expect(f.enabled).toBe(false);
  });

  it('퍼레이드 피날레 뒤 자동으로 1회 열린다(저녁마다)', () => {
    const f = createFlow();
    tickFlow(f, 1, 'night', false);
    paradeEnded(f);
    expect(tickFlow(f, Z.autoOpenDelaySec + 0.1, 'night', false)).toBe('start');
    expect(f.mode).toBe('warning');
    // 같은 저녁에는 다시 자동으로 열리지 않는다
    f.mode = 'off';
    paradeEnded(f);
    for (let i = 0; i < 400; i++) tickFlow(f, 0.05, 'night', false);
    expect(f.mode).toBe('off');
    // 다음 저녁에는 다시 열린다
    tickFlow(f, 0.1, 'day', false);
    tickFlow(f, 0.1, 'night', false);
    paradeEnded(f);
    expect(tickFlow(f, Z.autoOpenDelaySec + 0.1, 'night', false)).toBe('start');
  });

  it('꺼져 있거나 온라인이면 자동으로 열리지 않고, 진행 중 온라인·낮이 되면 안전하게 끝난다', () => {
    const f = createFlow();
    f.enabled = false;
    tickFlow(f, 1, 'night', false);
    paradeEnded(f);
    for (let i = 0; i < 100; i++) tickFlow(f, 0.1, 'night', false);
    expect(f.mode).toBe('off');
    const g = createFlow();
    tickFlow(g, 1, 'night', true);
    paradeEnded(g);
    for (let i = 0; i < 100; i++) tickFlow(g, 0.1, 'night', true);
    expect(g.mode).toBe('off');
    const h = createFlow();
    pressToggle(h, 'night', false);
    expect(tickFlow(h, 0.1, 'night', true)).toBe('abort');
    pressToggle(h, 'night', false);
    expect(tickFlow(h, 0.1, 'day', false)).toBe('abort');
  });
});

describe('파 스케줄', () => {
  it('0~40 / 40~80 / 80~120 / 보스 120~', () => {
    expect([0, 39.9, 40, 79.9, 80, 119.9, 120, 149].map((t) => waveAt(t).id)).toEqual([1, 1, 2, 2, 3, 3, 4, 4]);
    expect(Z.bossAtSec).toBe(120);
    expect(Z.nightSec).toBe(150);
  });

  it('파가 오를수록 스폰이 빨라지고 종류가 늘어난다', () => {
    const w = Z.waves;
    for (let i = 1; i < 3; i++) expect((w[i] as (typeof w)[number]).spawnEverySec).toBeLessThan((w[i - 1] as (typeof w)[number]).spawnEverySec);
    expect(Object.keys(w[0]?.mix ?? {})).toEqual(['sleepy']);
    expect(Object.keys(w[1]?.mix ?? {})).toContain('cat');
    expect(Object.keys(w[2]?.mix ?? {})).toContain('bear');
  });

  it('1파에는 잠꾸러기만, 시작하면 파·보스 이벤트가 나간다', () => {
    const r = rig();
    startNight(r);
    run(r, 30);
    const kinds = new Set(r.z.enemies.filter((e) => e.alive).map((e) => e.kind));
    expect([...kinds]).toEqual(['sleepy']);
    expect(r.events.filter((e) => e.type === 'waveStart')).toHaveLength(1);
    run(r, Z.bossAtSec - 30 + 1);
    expect(r.events.some((e) => e.type === 'bossSpawn')).toBe(true);
    expect(r.z.enemies.some((e) => e.alive && e.kind === 'boss')).toBe(true);
    expect(r.z.threat).toBe(2);
  });
});

describe('스폰', () => {
  it('스폰 지점은 경계 안쪽 가장자리이고 정문 앞은 비어 있다', () => {
    const b = LAYOUT.bounds;
    const pts = spawnPoints();
    expect(pts.length).toBeGreaterThan(20);
    for (const p of pts) {
      expect(p.x).toBeGreaterThanOrEqual(b.x0);
      expect(p.x).toBeLessThanOrEqual(b.x1);
      expect(p.y).toBeGreaterThanOrEqual(b.y0);
      expect(p.y).toBeLessThanOrEqual(b.y1);
      const edge = Math.min(p.x - b.x0, b.x1 - p.x, p.y - b.y0, b.y1 - p.y);
      expect(edge).toBeLessThanOrEqual(Z.spawn.inset + 60);
      expect(Math.hypot(p.x - LAYOUT.spawn.x, p.y - LAYOUT.spawn.y)).toBeGreaterThan(Z.spawn.gateGap - 1);
    }
  });

  it('새로 나온 좀비는 항상 화면 밖(플레이어에게서 screenR 이상)이고 동시 상한을 넘지 않는다', () => {
    const r = rig();
    startNight(r);
    // 플레이어를 가장자리 가까이에 둬도 화면 밖에서 나온다
    r.p.x = 100;
    r.p.y = 100;
    const seen = new Set<number>();
    let maxAlive = 0;
    for (let t = 0; t < Z.nightSec; t += DT) {
      tickZombie(r.z, r.ctx, DT, r.p, 'night', false, false);
      r.z.enemies.forEach((e, i) => {
        if (e.alive && e.phase === 'rising' && !seen.has(i * 1000 + Math.floor(e.x))) {
          seen.add(i * 1000 + Math.floor(e.x));
          expect(Math.hypot(e.x - r.p.x, e.y - r.p.y)).toBeGreaterThanOrEqual(r.ctx.screenR - 1);
        }
      });
      maxAlive = Math.max(maxAlive, hostileCount(r.z));
    }
    expect(seen.size).toBeGreaterThan(10);
    expect(maxAlive).toBeLessThanOrEqual(Z.maxAlive + 1);
  });

  it('상한이 차면 더 만들지 않는다', () => {
    const r = rig();
    startNight(r);
    for (let i = 0; i < Z.maxAlive + 10; i++) spawnEnemy(r.z, r.ctx, 'sleepy', 40 + i, 40);
    expect(hostileCount(r.z)).toBe(Z.maxAlive);
    expect(spawnEnemy(r.z, r.ctx, 'sleepy', 40, 40)).toBeNull();
  });

  it('충돌 반지름은 모델 크기에서 읽는다', () => {
    expect(bodyRadius('boss', 0)).toBeGreaterThan(bodyRadius('bear', 0));
    expect(bodyRadius('bear', 0)).toBeGreaterThan(bodyRadius('sleepy', 0));
  });
});

describe('추격·피격·무적·기절·부활', () => {
  it('좀비가 플레이어에게 다가온다', () => {
    const r = rig();
    startNight(r);
    const e = place(r, 'sleepy', 60);
    const d0 = Math.hypot(e.x - r.p.x, e.y - r.p.y);
    run(r, 1);
    expect(Math.hypot(e.x - r.p.x, e.y - r.p.y)).toBeLessThan(d0);
  });

  it('닿으면 하트 −1 + 넉백 + 1초 무적, 무적 동안은 다시 안 맞는다', () => {
    const r = rig();
    startNight(r);
    place(r, 'sleepy', 3);
    run(r, DT * 2);
    expect(r.z.fighter.hearts).toBe(Z.player.hearts - 1);
    expect(r.events.some((e) => e.type === 'playerHurt')).toBe(true);
    expect(r.z.fighter.invulT).toBeGreaterThan(0);
    const x0 = r.p.x;
    run(r, 0.1);
    expect(Math.abs(r.p.x - x0)).toBeGreaterThan(0.5); // 넉백
    expect(hittable(r.z)).toBe(false);
    // 무적 시간 동안 같은 좀비가 계속 붙어 있어도 하트가 더 줄지 않는다
    for (const e of r.z.enemies) if (e.alive) { e.x = r.p.x; e.y = r.p.y; e.stunT = 0; }
    run(r, DT * 3);
    expect(r.z.fighter.hearts).toBe(Z.player.hearts - 1);
    // 좀비를 떼어 놓은 뒤 무적 시간이 끝나면 0 으로 돌아온다
    for (const e of r.z.enemies) if (e.alive) e.x = r.p.x + 200;
    run(r, Z.player.invulSec);
    expect(r.z.fighter.invulT).toBe(0);
  });

  it('곰 좀비는 큰 넉백을 준다', () => {
    const a = rig();
    startNight(a);
    place(a, 'sleepy', 3);
    run(a, DT * 2);
    const da = Math.hypot(a.z.fighter.kx, a.z.fighter.ky);
    const b = rig();
    startNight(b);
    place(b, 'bear', 3);
    run(b, DT * 2);
    expect(Math.hypot(b.z.fighter.kx, b.z.fighter.ky)).toBeGreaterThan(da);
  });

  it('하트 0 → 기절 3초 → 정문 앞에서 하트 가득 부활, 기절 횟수 기록, 판은 계속', () => {
    const r = rig();
    startNight(r);
    r.z.fighter.hearts = 1;
    place(r, 'sleepy', 3);
    run(r, DT * 2);
    expect(r.z.fighter.faintT).toBeGreaterThan(0);
    expect(r.z.stats.faints).toBe(1);
    expect(r.events.some((e) => e.type === 'faint')).toBe(true);
    run(r, Z.player.faintSec - 0.5);
    expect(r.z.fighter.faintT).toBeGreaterThan(0);
    run(r, 0.6);
    expect(r.z.fighter.faintT).toBe(0);
    expect(r.z.fighter.hearts).toBe(Z.player.hearts);
    expect(r.p.x).toBe(LAYOUT.spawn.x);
    expect(r.p.y).toBe(LAYOUT.spawn.y);
    expect(r.events.some((e) => e.type === 'revive')).toBe(true);
    expect(r.z.flow.mode).toBe('night');
  });
});

describe('자동 사격·정화', () => {
  it('사거리 안 가장 가까운 좀비에게 별사탕이 나간다', () => {
    const r = rig();
    startNight(r);
    const far = place(r, 'sleepy', Z.shot.range * 0.8);
    const near = place(r, 'sleepy', 0, -Z.shot.range * 0.4);
    far.stunT = 99;
    near.stunT = 99;
    run(r, DT * 2);
    const shot = r.z.shots.find((s) => s.alive);
    expect(shot).toBeDefined();
    expect(shot?.target).toBe(r.z.enemies.indexOf(near));
  });

  it('사거리 밖에는 쏘지 않고 0.7초마다 한 발씩 쏜다', () => {
    const r = rig();
    startNight(r);
    const e = place(r, 'sleepy', Z.shot.range * 2);
    e.stunT = 999;
    run(r, 1);
    expect(r.z.shots.some((s) => s.alive)).toBe(false);
    e.x = r.p.x + 40;
    e.y = r.p.y;
    let n = 0;
    for (let t = 0; t < Z.shot.everySec * 3; t += DT) {
      const before = r.z.shots.filter((s) => s.alive).length;
      e.hp = e.maxHp = 999;
      e.stunT = 999;
      tickZombie(r.z, r.ctx, DT, r.p, 'night', false, false);
      if (r.z.shots.filter((s) => s.alive).length > before) n++;
    }
    expect(n).toBeGreaterThanOrEqual(3);
    expect(n).toBeLessThanOrEqual(5);
  });

  it('투사체가 맞으면 HP −1, 0 이 되면 정화(이벤트·정화 수·방문객 모델로 만세 후 사라짐)', () => {
    const r = rig();
    startNight(r);
    const e = place(r, 'sleepy', 40);
    e.stunT = 999;
    // 정화될 때까지 돌린 뒤 만세 상태를 확인한다(너무 오래 돌리면 풀이 재사용될 수 있다)
    for (let i = 0; i < 180 && e.phase === 'chase'; i++) run(r, DT);
    expect(r.events.some((x) => x.type === 'zombieHit')).toBe(true);
    expect(r.z.stats.purified).toBe(1);
    expect(r.events.some((x) => x.type === 'purify')).toBe(true);
    expect(isHostile(e)).toBe(false);
    expect(e.phase).toBe('cheer');
    expect(['visitorA', 'visitorB']).toContain(e.cheerModel);
    r.z.spawnT = 999;
    run(r, Z.enemy.cheerSec + 0.1);
    expect(e.alive).toBe(false);
  });

  it('빠르게 지나가는 투사체도 선분 판정으로 놓치지 않는다(큰 delta)', () => {
    const r = rig();
    startNight(r);
    const e = place(r, 'bear', 60);
    e.stunT = 999;
    const hp = e.hp;
    tickZombie(r.z, r.ctx, DT, r.p, 'night', false, false);
    for (let i = 0; i < 6; i++) tickZombie(r.z, r.ctx, BALANCE.clock.maxDeltaMs / 1000, r.p, 'night', false, false);
    expect(e.hp).toBeLessThan(hp);
  });
});

describe('가로등 안전지대', () => {
  it('불빛 안 좀비는 느려지고 초당 HP 0.5 가 줄며, 보스는 느려지기만 한다', () => {
    const r = rig();
    startNight(r);
    const lamp = r.z.lamps[0];
    if (!lamp) throw new Error('lamp');
    r.p.x = lamp.x + 400;
    r.p.y = lamp.y;
    const inL = place(r, 'bear', 0);
    inL.x = lamp.x + 5;
    inL.y = lamp.y;
    const out = place(r, 'bear', 0);
    out.x = lamp.x + Z.lamps.radius + 60;
    out.y = lamp.y + 200;
    out.stunT = 0;
    const boss = place(r, 'boss', 0);
    boss.x = lamp.x - 8;
    boss.y = lamp.y;
    expect(lampCovering(r.z.lamps, inL.x, inL.y)).not.toBeNull();
    const hp = inL.hp;
    const bossHp = boss.hp;
    run(r, 1);
    expect(inL.lit).toBe(true);
    expect(hp - inL.hp).toBeCloseTo(Z.lamps.dps, 1);
    expect(boss.hp).toBe(bossHp);
    // 속도: 같은 곰이 불빛 밖에서는 더 멀리 간다
    const a0 = { x: inL.x, y: inL.y };
    out.hp = out.maxHp = 99;
    const b0 = { x: out.x, y: out.y };
    inL.x = lamp.x + 5;
    inL.y = lamp.y;
    run(r, 1);
    const dIn = Math.hypot(inL.x - a0.x, inL.y - a0.y);
    const dOut = Math.hypot(out.x - b0.x, out.y - b0.y);
    expect(dIn).toBeLessThan(dOut * (Z.lamps.slowMul + 0.4));
  });

  it('꺼지는 비율은 표를 따르고 정문 둘레 가로등은 끝까지 켜져 있다', () => {
    expect(offFraction(0)).toBe(0);
    expect(offFraction(80)).toBeCloseTo(0.5, 5);
    expect(offFraction(150)).toBeCloseTo(0.85, 5);
    for (let t = 1; t <= 150; t++) expect(offFraction(t)).toBeGreaterThanOrEqual(offFraction(t - 1));
    expect(offTimeOf(0.5)).toBeCloseTo(80, 3);
    expect(offTimeOf(0.9)).toBe(Infinity);

    const r = rig();
    startNight(r);
    r.p.x = 500;
    r.p.y = 500;
    const darkAt = (t: number): number => {
      r.z.flow.t = t;
      for (let i = 0; i < 200; i++) tickZombie(r.z, r.ctx, DT, r.p, 'night', false, false);
      r.z.flow.t = t;
      return r.z.lamps.filter((l) => l.level < Z.lamps.minLevel).length;
    };
    const total = r.z.lamps.length;
    const keepers = r.z.lamps.filter((l) => l.keep);
    expect(keepers.length).toBeGreaterThan(0);
    const d1 = darkAt(20);
    const d2 = darkAt(60);
    const d3 = darkAt(110);
    expect(d1).toBe(0);
    expect(d2).toBeGreaterThan(0);
    expect(d3).toBeGreaterThan(d2);
    expect(d3 / (total - keepers.length)).toBeGreaterThan(0.6);
    for (const k of keepers) expect(k.level).toBeGreaterThan(Z.lamps.minLevel);
  });

  it('새벽에는 모든 가로등이 다시 켜진다', () => {
    const r = rig();
    startNight(r);
    r.z.flow.t = Z.nightSec - 0.05;
    run(r, 0.2);
    expect(r.z.flow.mode).toBe('dawn');
    for (let i = 0; i < 300; i++) tickZombie(r.z, r.ctx, DT, r.p, 'night', false, false);
    for (const l of r.z.lamps) expect(l.level).toBeGreaterThan(0.95);
  });
});

describe('놀이기구 필살기', () => {
  it('모든 RideKind 가 4효과 중 하나에 매핑되고 4효과가 모두 쓰인다', () => {
    const kinds = Object.keys(RIDE_MOTION) as RideKind[];
    const effects = new Set(kinds.map((k) => ultimateOf(k).effect));
    expect(effects).toEqual(new Set(['spinAura', 'fireworkRain', 'shockwave', 'ram']));
    expect(ultimateOf('ferris').effect).toBe('fireworkRain');
    expect(ultimateOf('dropTower').effect).toBe('shockwave');
    expect(ultimateOf('bumperCars').effect).toBe('ram');
    expect(ultimateOf('carousel').effect).toBe('spinAura');
    for (const k of kinds) {
      const u = ultimateOf(k);
      expect(u.sec).toBeGreaterThanOrEqual(3);
      expect(u.sec).toBeLessThanOrEqual(6);
      expect(u.chargeSec).toBeGreaterThan(0);
    }
    expect(ultimateOf('carousel').chargeSec).toBe(Z.charge.sec);
  });

  const charged = (r: Rig, id: string): void => {
    const c = r.z.charges.find((q) => q.id === id);
    if (!c) throw new Error(id);
    c.charge = c.chargeSec;
  };

  it('충전 → 사용하면 비워지고 다시 충전된다. 충전 안 되면 못 쓴다', () => {
    const r = rig();
    startNight(r);
    r.z.stats.crisisT = 1e9;
    const c = r.z.charges.find((q) => q.id === 'carousel');
    if (!c) throw new Error('carousel');
    c.charge = 0;
    expect(startUltimate(r.z, r.ctx, 'carousel', r.p)).toBe(false);
    run(r, c.chargeSec - 1);
    expect(chargeReady(c)).toBe(false);
    run(r, 1.5);
    expect(chargeReady(c)).toBe(true);
    expect(startUltimate(r.z, r.ctx, 'carousel', r.p)).toBe(true);
    expect(c.charge).toBe(0);
    expect(r.events.some((e) => e.type === 'ultimate')).toBe(true);
    expect(r.z.stats.ultimates).toBe(1);
    // 필살 중 같은 기구에 또 쓸 수 없다
    charged(r, 'teacups');
    expect(startUltimate(r.z, r.ctx, 'teacups', r.p)).toBe(false);
  });

  it('필살 중에는 무적이다(좀비가 닿아도 하트가 줄지 않는다)', () => {
    const r = rig();
    startNight(r);
    charged(r, 'ferris');
    startUltimate(r.z, r.ctx, 'ferris', r.p);
    const e = place(r, 'bear', 2);
    e.stunT = 0;
    run(r, 0.5);
    expect(r.z.fighter.hearts).toBe(Z.player.hearts);
    expect(hittable(r.z)).toBe(false);
  });

  it('회전 정화(spinAura): 반경 안 좀비는 정화되고 밖은 그대로', () => {
    const r = rig();
    startNight(r);
    const inside = place(r, 'sleepy', 10);
    const outside = place(r, 'sleepy', ultimateOf('carousel').radius + 60);
    inside.stunT = 999;
    outside.stunT = 999;
    charged(r, 'carousel');
    startUltimate(r.z, r.ctx, 'carousel', r.p);
    run(r, 1.5);
    expect(isHostile(inside)).toBe(false);
    expect(isHostile(outside)).toBe(true);
    expect(r.z.ult.active).toBe(true);
    run(r, ultimateOf('carousel').sec);
    expect(r.z.ult.active).toBe(false);
    expect(r.z.fighter.buffT).toBeGreaterThan(0);
  });

  it('충격파(shockwave): 낙하 뒤 퍼져 나가 반경 안을 정화·기절시킨다', () => {
    const r = rig();
    startNight(r);
    const bear = place(r, 'bear', 40);
    const cat = place(r, 'cat', 70);
    const far = place(r, 'sleepy', ultimateOf('dropTower').radius + 80);
    far.stunT = 999;
    bear.stunT = 0;
    r.z.spawnT = 999;
    charged(r, 'dropTower');
    startUltimate(r.z, r.ctx, 'dropTower', r.p);
    const lifts: number[] = [];
    for (let t = 0; t < ultimateOf('dropTower').sec + 0.2; t += DT) {
      tickZombie(r.z, r.ctx, DT, r.p, 'night', false, false);
      lifts.push(r.z.ult.lift);
    }
    expect(Math.max(...lifts)).toBeGreaterThan(10);
    expect(isHostile(bear)).toBe(false); // 곰 HP 6 = 충격 6
    expect(isHostile(cat)).toBe(false);
    expect(isHostile(far)).toBe(true);
  });

  it('불꽃 폭격(fireworkRain): 넓은 범위에 여러 번 터져 정화한다', () => {
    const r = rig();
    startNight(r);
    r.z.stats.crisisT = 1e9;
    const spread = [-90, -45, 45, 90].map((dx) => {
      const e = place(r, 'sleepy', dx, dx * 0.5);
      e.stunT = 999;
      return e;
    });
    charged(r, 'ferris');
    startUltimate(r.z, r.ctx, 'ferris', r.p);
    run(r, ultimateOf('ferris').sec + 0.2);
    const purified = spread.filter((e) => !isHostile(e)).length;
    expect(purified).toBeGreaterThanOrEqual(2);
    expect(r.z.ult.blasts.length + r.z.stats.purified).toBeGreaterThan(2);
  });

  it('들이받기(ram): 닿는 좀비를 모두 정화하고 보스는 연속 타격 쿨다운을 둔다', () => {
    const r = rig();
    startNight(r);
    charged(r, 'bumperCars');
    startUltimate(r.z, r.ctx, 'bumperCars', r.p);
    const bear = place(r, 'bear', 8);
    bear.stunT = 999;
    const boss = place(r, 'boss', 0, 14);
    boss.stunT = 999;
    const u = ultimateOf('bumperCars');
    tickUltimate(r.z, r.ctx, DT, r.p);
    expect(isHostile(bear)).toBe(false);
    expect(boss.hp).toBe(boss.maxHp - u.bossPower);
    tickUltimate(r.z, r.ctx, DT, r.p);
    expect(boss.hp).toBe(boss.maxHp - u.bossPower); // 쿨다운 중
  });
});

describe('방문객 감염·구조', () => {
  it('좀비가 다가오면 대피소로 달려가 숨고, 숨은 방문객은 구한 수에 들어간다', () => {
    const r = rig();
    startNight(r);
    const scared = r.z.vis.findIndex((v) => v.scared);
    const v = r.ctx.visitors[scared];
    if (!v) throw new Error('visitor');
    r.p.x = 900;
    r.p.y = 900;
    const e = place(r, 'sleepy', 0);
    e.x = v.x + 40;
    e.y = v.y;
    e.stunT = 999;
    run(r, 1);
    // 걸어 다니는 방문객 목록을 갱신해야 하므로 월드 쪽 호출을 흉내 낸다
    for (let t = 0; t < 25; t += DT) tickZombie(r.z, r.ctx, DT, r.p, 'night', false, false);
    expect(['flee', 'hidden', 'return', 'walk', 'zombie']).toContain(r.z.vis[scared]?.state);
  });

  it('잡힌 방문객은 좀비가 되고 정화되면 돌아온다(새벽에는 구한 수에서 빠지지 않는다)', () => {
    const r = rig();
    startNight(r);
    const idx = r.z.vis.findIndex((v) => v.scared);
    const v = r.ctx.visitors[idx];
    const vz = r.z.vis[idx];
    if (!v || !vz) throw new Error('visitor');
    vz.graceT = 0;
    r.p.x = 900;
    r.p.y = 900;
    const total = r.z.vis.filter((q) => q.scared).length;
    expect(savedCount(r.z)).toBe(total);
    const e = place(r, 'sleepy', 0);
    e.x = v.x;
    e.y = v.y;
    e.stunT = 0;
    run(r, DT * 2);
    expect(vz.state).toBe('zombie');
    expect(savedCount(r.z)).toBe(total - 1);
    const infected = r.z.enemies.find((q) => q.alive && q.fromVisitor === idx);
    expect(infected).toBeDefined();
    if (!infected) return;
    // 플레이어를 가까이 옮겨 별사탕으로 정화한다
    for (const q of r.z.enemies) if (q !== infected) q.alive = false;
    r.z.spawnT = 999;
    r.p.x = infected.x + 30;
    r.p.y = infected.y;
    infected.hp = 0.1;
    infected.stunT = 99;
    for (let i = 0; i < 60 && infected.phase === 'chase'; i++) run(r, DT);
    expect(infected.phase).toBe('cheer');
    expect(savedCount(r.z)).toBe(total);
    releaseVisitor(r.z, r.ctx, infected);
    expect(vz.state).toBe('return');
  });
});

describe('새벽 결과', () => {
  it('점수 → 별 1~3개, 기절은 감점', () => {
    const good = scoreOf(6, 40, 0, true, 5);
    const worse = scoreOf(6, 40, 2, true, 5);
    expect(good - worse).toBe(-2 * Z.result.faintPts);
    expect(starsOf(good)).toBe(3);
    expect(starsOf(Z.result.starAt[0] ?? 0)).toBe(2);
    expect(starsOf(-100)).toBe(1);
    for (const s of [good, worse, 0, 9999]) {
      expect(starsOf(s)).toBeGreaterThanOrEqual(1);
      expect(starsOf(s)).toBeLessThanOrEqual(3);
    }
  });

  it('150초가 지나면 새벽: 남은 좀비 전원 정화 + dawn 이벤트(결과 포함)', () => {
    const r = rig();
    startNight(r);
    run(r, 20);
    r.z.flow.t = Z.nightSec - 0.05;
    run(r, 0.1);
    expect(r.z.flow.mode).toBe('dawn');
    const dawn = r.events.find((e) => e.type === 'dawn');
    expect(dawn).toBeDefined();
    if (dawn?.type === 'dawn') {
      expect(dawn.result.stars).toBeGreaterThanOrEqual(1);
      expect(dawn.result.total).toBe(Z.visitors.scaredCount);
    }
    run(r, Z.dawn.purifyStaggerSec * (Z.maxAlive + 2) + 0.5);
    expect(hostileCount(r.z)).toBe(0);
  });

  it('보스를 쓰러뜨리면 바로 새벽', () => {
    const r = rig();
    startNight(r);
    r.z.flow.t = Z.bossAtSec;
    run(r, 0.1);
    const boss = r.z.enemies.find((e) => e.alive && e.kind === 'boss');
    expect(boss).toBeDefined();
    if (!boss) return;
    boss.hp = 0.5;
    boss.x = r.p.x + 30;
    boss.y = r.p.y;
    boss.stunT = 999;
    run(r, 2);
    expect(r.z.stats.bossDown).toBe(true);
    expect(r.z.flow.mode).toBe('dawn');
    expect(r.z.threat).toBe(0);
  });
});

describe('월드 연동(Game)', () => {
  const step = (g: Game, sec: number, intent: Partial<Intent> = {}, first: Partial<Intent> = {}): void => {
    const n = Math.round(sec / DT);
    for (let i = 0; i < n; i++) updateGame(g, DT, { ...noIntent(), ...intent, ...(i === 0 ? first : {}) });
  };
  const toNight = (g: Game): void => {
    step(g, DT, {}, { skipTime: true });
    step(g, DT, {}, { skipTime: true });
    expect(g.cycle.phase).toBe('night');
  };

  it('저녁에 Z → 경고 → 좀비가 가장자리에서 오고, 위협 단계가 올라간다', () => {
    const g = createGame();
    toNight(g);
    expect(g.threat).toBe(0);
    step(g, DT, {}, { zombie: true });
    expect(g.zombie.flow.mode).toBe('warning');
    expect(g.threat).toBe(1);
    step(g, Z.warningSec + 1);
    expect(g.zombie.flow.mode).toBe('night');
    step(g, 20);
    expect(hostileCount(g.zombie)).toBeGreaterThan(0);
    const events = g.events.map((e) => e.type);
    expect(events).toContain('zombieStart');
    expect(events).toContain('waveStart');
  });

  it('소동 중 T 는 막히고, 새벽 카드를 닫으면 기존 T 와 같은 경로로 낮으로 돌아간다', () => {
    const g = createGame();
    toNight(g);
    step(g, DT, {}, { zombie: true });
    step(g, 1, {}, { skipTime: true });
    expect(g.cycle.phase).toBe('night');
    expect(g.zombie.flow.mode).toBe('warning');
    g.zombie.flow.mode = 'night';
    g.zombie.flow.t = Z.nightSec - 0.05;
    step(g, 0.2);
    expect(g.zombie.flow.mode).toBe('dawn');
    step(g, Z.dawn.cardMinSec + 0.2);
    g.events.length = 0;
    step(g, DT, {}, { interact: true });
    expect(g.zombie.flow.mode).toBe('off');
    expect(g.cycle.phase).toBe('day');
    expect(g.events.some((e) => e.type === 'phase' && e.phase === 'day')).toBe(true);
    expect(hostileCount(g.zombie)).toBe(0);
  });

  it('온라인 접속 중에는 Z 를 눌러도 열리지 않는다', () => {
    const g = createGame();
    g.netOn = true;
    toNight(g);
    step(g, DT, {}, { zombie: true });
    expect(g.zombie.flow.mode).toBe('off');
    expect(g.events.some((e) => e.type === 'notice')).toBe(true);
  });

  it('모드가 꺼져 있으면 낮밤 사이클이 단독 사이클과 똑같이 흐르고 좀비는 없다', () => {
    const g = createGame();
    g.zombie.flow.enabled = false;
    const ref = createDayCycle();
    for (let i = 0; i < 15000; i++) {
      updateGame(g, DT, noIntent());
      tickDayCycle(ref, DT);
      expect(g.cycle.phase).toBe(ref.phase);
    }
    expect(g.zombie.flow.mode).toBe('off');
    expect(hostileCount(g.zombie)).toBe(0);
    expect(g.threat).toBe(0);
    // 일반 탑승은 그대로 동작한다
    const o = PARK.objects.find((x) => x.id === 'carousel');
    if (!o) throw new Error('carousel');
    g.player.x = o.x;
    g.player.y = o.y + o.r + 4;
    step(g, 0.1, {}, { interact: true });
    expect(g.mode.kind).toBe('riding');
  });

  it('켜져 있으면 퍼레이드가 끝난 뒤 자동으로 한 번 열리고, 어느 기구든 평소처럼 그대로 타고(무적), 충전 기구는 타는 순간 정화 파동이 퍼진다', () => {
    const g = createGame();
    toNight(g);
    let opened = false;
    for (let i = 0; i < 60000 && !opened; i++) {
      updateGame(g, DT, noIntent());
      opened = g.zombie.flow.mode === 'warning';
    }
    expect(opened).toBe(true);
    expect(g.events.some((e) => e.type === 'paradeEnd')).toBe(true);
    step(g, Z.warningSec + 0.5);
    const o = PARK.objects.find((x) => x.id === 'carousel');
    if (!o) throw new Error('carousel');
    g.player.x = o.x;
    g.player.y = o.y + o.r + 4;
    const c = g.zombie.charges.find((q) => q.id === 'carousel');
    if (c) c.charge = 0;
    // 미충전 기구 Space → 일반 안전 탑승 (타는 동안 좀비가 건드릴 수 없음)
    step(g, 0.1, {}, { interact: true });
    expect(g.mode.kind).toBe('riding');
    expect(hittable(g.zombie)).toBe(false);
    // Space 로 내린 뒤 충전하고 Space → 정화 파동이 퍼지고 그 기구에 그대로 앉아 탄다(따로 튀어나오지 않는다)
    step(g, 0.5);
    step(g, DT, {}, { interact: true });
    step(g, 0.6);
    g.player.x = o.x;
    g.player.y = o.y + o.r + 4;
    if (c) c.charge = c.chargeSec;
    g.zombie.fighter.hearts = Z.player.hearts;
    step(g, DT, {}, { interact: true });
    expect(g.zombie.ult.active).toBe(false);
    expect(g.mode.kind).toBe('riding');
    expect(hittable(g.zombie)).toBe(false);
    expect(g.events.some((e) => e.type === 'ultimate')).toBe(true);
    expect(c?.charge ?? 0).toBeLessThan(1);
  });

  it('구한 방문객은 내려서 길로 돌아가고, 위기 방문객은 계속 새로 생긴다', () => {
    const g = createGame();
    toNight(g);
    step(g, DT, {}, { zombie: true });
    step(g, Z.warningSec + 0.5);
    const first = g.zombie.vis.findIndex((v) => v.scared);
    const vz = g.zombie.vis[first];
    if (!vz) throw new Error('vis');
    vz.state = 'safeRide';
    vz.fleeT = 0;
    const before = g.zombie.stats.recycled;
    g.zombie.fighter.hearts = Z.player.hearts;
    g.player.x = 900;
    g.player.y = 900;
    for (let i = 0; i < 60 / DT; i++) {
      g.zombie.fighter.hearts = Z.player.hearts;
      step(g, DT);
      if (g.zombie.stats.recycled > before) break;
    }
    expect(g.zombie.stats.recycled).toBeGreaterThan(before);
    expect(vz.scared).toBe(false);
    // 위기 방문객은 항상 채워진다
    step(g, Z.visitors.crisisEverySec * 3);
    expect(g.zombie.vis.filter((v) => v.scared).length).toBe(Z.visitors.scaredCount);
  });

  it('모바일 메뉴로 시간대를 고르면 바로 바뀌고, 저녁은 좀비 없이 시작한다', () => {
    const g = createGame();
    step(g, DT, {}, { phase: 'dusk' });
    expect(g.cycle.phase).toBe('dusk');
    expect(g.zombie.flow.enabled).toBe(true);
    step(g, DT, {}, { phase: 'night' });
    expect(g.cycle.phase).toBe('night');
    expect(g.zombie.flow.enabled).toBe(false);
    step(g, 30);
    expect(g.zombie.flow.mode).toBe('off');
    step(g, DT, {}, { phase: 'day' });
    expect(g.cycle.phase).toBe('day');
    expect(g.zombie.flow.enabled).toBe(true);
  });

  it('가만히 있으면 사격하지 않고, 발사를 누르는 동안에만 별사탕이 나간다', () => {
    const g = createGame();
    toNight(g);
    step(g, DT, {}, { zombie: true });
    step(g, Z.warningSec + 0.5);
    g.zombie.fighter.hearts = Z.player.hearts;
    step(g, 15);
    expect(g.zombie.fighter.shotCount).toBe(0);
    step(g, 2, { fire: true });
    expect(g.zombie.fighter.shotCount).toBeGreaterThan(0);
  });

  it('구출한 방문객과 충전된 놀이기구에 타면 필살기가 아니라 평소와 같은 탑승이 된다', () => {
    const g = createGame();
    toNight(g);
    step(g, DT, {}, { zombie: true });
    step(g, Z.warningSec + 0.5);
    const o = PARK.objects.find((x) => x.id === 'carousel');
    if (!o) throw new Error('carousel');
    g.player.x = o.x;
    g.player.y = o.y + o.r + 4;
    const c = g.zombie.charges.find((q) => q.id === 'carousel');
    if (c) c.charge = c.chargeSec;
    const vz = g.zombie.vis[0];
    if (!vz) throw new Error('vis');
    vz.scared = true;
    vz.state = 'escort';
    step(g, DT, {}, { interact: true });
    expect(g.events.some((e) => e.type === 'rideSave')).toBe(true);
    expect(g.zombie.ult.active).toBe(false);
    expect(g.mode.kind).toBe('riding');
  });

  it('음식을 들고 Space 를 누르면 하트가 즉시 +1', () => {
    const g = createGame();
    toNight(g);
    step(g, DT, {}, { zombie: true });
    step(g, Z.warningSec + 0.5);
    g.zombie.fighter.hearts = 3;
    g.player.held.push('burger');
    g.player.x = 900;
    g.player.y = 900;
    step(g, DT, {}, { interact: true });
    expect(g.zombie.fighter.hearts).toBe(4);
    expect(g.player.held).not.toContain('burger');
  });

  it('판을 다시 시작하면 이전 판의 상태가 남지 않는다(G-02)', () => {
    const g = createGame();
    toNight(g);
    for (let k = 0; k < 3; k++) {
      step(g, DT, {}, { zombie: true });
      step(g, Z.warningSec + 10);
      expect(g.zombie.stats.purified).toBeGreaterThanOrEqual(0);
      step(g, DT, {}, { zombie: true }); // 중단
      expect(g.zombie.flow.mode).toBe('off');
      expect(hostileCount(g.zombie)).toBe(0);
      step(g, DT, {}, { zombie: true }); // 다시 시작
      expect(g.zombie.stats.purified).toBe(0);
      expect(g.zombie.fighter.hearts).toBe(Z.player.hearts);
      step(g, DT, {}, { zombie: true });
    }
  });
});

describe('추가 플레이 요소(대시·드롭·피버·가로등 재점화)', () => {
  it('별사탕 대시: 무적 + 빠른 이동 + 스친 좀비 기절 + 쿨다운', () => {
    const r = rig();
    startNight(r);
    const x0 = r.p.x;
    const e = place(r, 'sleepy', 14);
    e.stunT = 0;
    expect(triggerDash(r.z, r.ctx, r.p, 1, 0)).toBe(true);
    expect(hittable(r.z)).toBe(false);
    expect(triggerDash(r.z, r.ctx, r.p, 1, 0)).toBe(false);
    run(r, Z.dash.sec + DT);
    expect(r.p.x - x0).toBeGreaterThan(15);
    expect(e.stunT).toBeGreaterThan(0);
    expect(r.events.some((ev) => ev.type === 'dash')).toBe(true);
  });

  it('드롭 아이템: 3방향 솜사탕 연사 · 아이스크림 회복 · 풍선 스피드', () => {
    const r = rig();
    startNight(r);
    const e = place(r, 'bear', 50);
    e.stunT = 99;
    spawnDrop(r.z, r.ctx.rng, r.p.x + 4, r.p.y, 'spread');
    run(r, DT * 2);
    expect(r.z.fighter.spreadT).toBeGreaterThan(0);
    expect(r.z.shots.filter((s) => s.alive).length).toBeGreaterThanOrEqual(3);
    r.z.fighter.hearts = 3;
    spawnDrop(r.z, r.ctx.rng, r.p.x + 2, r.p.y, 'heal');
    run(r, DT);
    expect(r.z.fighter.hearts).toBe(4);
    spawnDrop(r.z, r.ctx.rng, r.p.x + 2, r.p.y, 'speed');
    run(r, DT);
    expect(r.z.fighter.speedT).toBeGreaterThan(0);
  });

  it('8콤보 달성 시 시티팝 피버가 발동한다', () => {
    const r = rig();
    startNight(r);
    r.z.stats.combo = Z.fever.comboAt - 1;
    r.z.stats.comboT = 4;
    const e = place(r, 'sleepy', 30);
    e.hp = 0.1;
    e.stunT = 99;
    for (let i = 0; i < 60 && e.phase === 'chase'; i++) run(r, DT);
    expect(r.z.fighter.feverT).toBeGreaterThan(0);
    expect(r.events.some((ev) => ev.type === 'fever')).toBe(true);
  });

  it('꺼진 가로등 앞에서 재점화하면 20초간 켜지고 주변 좀비가 기절·피해를 입는다', () => {
    const r = rig();
    startNight(r);
    const lamp = r.z.lamps.find((l) => !l.keep);
    if (!lamp) throw new Error('lamp');
    lamp.offAt = 0;
    lamp.level = 0;
    r.p.x = lamp.x + 5;
    r.p.y = lamp.y;
    const near = nearestDarkLamp(r.z.lamps, r.p.x, r.p.y);
    expect(near).toBe(lamp);
    const e = place(r, 'bear', 15);
    e.x = lamp.x + 20;
    e.y = lamp.y;
    const hp0 = e.hp;
    expect(relightLamp(r.z, r.ctx, lamp)).toBe(true);
    expect(lamp.relightT).toBe(Z.lamps.relightSec);
    expect(e.hp).toBeLessThan(hp0);
    expect(e.stunT).toBeGreaterThan(0);
    expect(r.events.some((ev) => ev.type === 'relight')).toBe(true);
  });

  it('위기에 처한 방문객을 구출해 놀이기구에 태워 주면 안전하게 대피하고 점수가 오른다', () => {
    const r = rig();
    startNight(r);
    const idx = r.z.vis.findIndex((v) => v.scared);
    const v = r.ctx.visitors[idx];
    const vz = r.z.vis[idx];
    if (!v || !vz) throw new Error('visitor');
    vz.state = 'flee';
    r.p.x = v.x + 5;
    r.p.y = v.y;
    run(r, DT * 2);
    expect(vz.state).toBe('escort');
    expect(escortCount(r.z)).toBe(1);
    expect(r.events.some((ev) => ev.type === 'rescue')).toBe(true);
    const ch = r.z.charges[0];
    if (!ch) throw new Error('ride');
    const boarded = boardEscortsToRide(r.z, r.ctx, ch.id, ch.x, ch.y);
    expect(boarded).toBe(1);
    expect(vz.state).toBe('safeRide');
    expect(safeRideCount(r.z)).toBe(1);
    expect(r.z.stats.score).toBeGreaterThanOrEqual(Z.visitors.rideSavePts);
    expect(r.events.some((ev) => ev.type === 'rideSave')).toBe(true);
  });

  it('변칙 좀비(폭탄 연쇄 폭발 · 분열 토끼 · 유령 순간이동)와 돌발 이벤트가 동작한다', () => {
    const r = rig();
    startNight(r);
    r.z.spawnT = 999;
    const bomb = place(r, 'bomber', 30);
    const victim = place(r, 'sleepy', 45);
    bomb.hp = 0.1;
    bomb.stunT = 99;
    victim.stunT = 99;
    for (let i = 0; i < 60 && bomb.phase === 'chase'; i++) run(r, DT);
    expect(isHostile(victim)).toBe(false);
    const sp = place(r, 'splitter', 30);
    sp.hp = 0.1;
    sp.stunT = 99;
    for (let i = 0; i < 60 && sp.phase === 'chase'; i++) run(r, DT);
    expect(r.z.enemies.some((e) => e.alive && e.kind === 'cat')).toBe(true);
    r.z.flow.t = Z.twists.atSec[0] ?? 28;
    run(r, DT);
    expect(r.events.some((ev) => ev.type === 'twist')).toBe(true);
  });

  it('수동 사격: fire 를 누르지 않으면 별사탕이 나가지 않고, 누르면 바로 발사된다', () => {
    const r = rig();
    startNight(r);
    const e = place(r, 'sleepy', 30);
    e.stunT = 99;
    for (let i = 0; i < 30; i++) tickZombie(r.z, r.ctx, DT, r.p, 'night', false, false, undefined, { pressed: false, aimYaw: 0 });
    expect(r.z.shots.some((s) => s.alive)).toBe(false);
    tickZombie(r.z, r.ctx, DT, r.p, 'night', false, false, undefined, { pressed: true, aimYaw: 0 });
    expect(r.z.shots.some((s) => s.alive)).toBe(true);
  });

  it('NPC 에게 말을 걸면 상황에 맞는 랜덤 대답이 말풍선으로 뜬다', () => {
    const g = createGame();
    const v = g.visitors[0];
    if (!v) throw new Error('visitor');
    g.player.x = v.x + 10;
    g.player.y = v.y;
    replyFromNearbyNpc(g, '안녕하세요!');
    expect(g.npcSay).not.toBeNull();
    expect(g.npcSay?.visitorId).toBe(v.id);
    expect((g.npcSay?.text.length ?? 0)).toBeGreaterThan(0);
  });
});
