import { describe, expect, it } from 'vitest';
import { BALANCE } from '../../src/config/balance';
import { MODELS } from '../../src/models';
import { ANIMS } from '../../src/models/anims';
import { createEventBus } from '../../src/systems/eventBus';
import { createFireworks, launchShell, queueFinale, shellCount, sparkCount, tickFireworks } from '../../src/systems/fireworks';
import { noIntent } from '../../src/systems/intent';
import { createRng } from '../../src/systems/rng';
import { pickDef } from '../../src/world/anim';
import { createGame, updateGame } from '../../src/world/game';
import { PARK } from '../../src/world/layout';

const view = { w: 480, h: 270 };

describe('불꽃놀이', () => {
  it('발사 → 올라가다 터져 30~60 점이 퍼지고, 시간이 지나면 모두 사라진다', () => {
    const show = createFireworks();
    const rng = createRng(3);
    expect(launchShell(show, rng, view)).toBe(true);
    let bursts = 0;
    let peak = 0;
    for (let i = 0; i < 200; i++) {
      bursts += tickFireworks(show, 0.02, rng, view, 0).bursts;
      peak = Math.max(peak, sparkCount(show));
    }
    expect(bursts).toBe(1);
    expect(peak).toBeGreaterThanOrEqual(BALANCE.fireworks.ringMin);
    for (let i = 0; i < 300; i++) tickFireworks(show, 0.02, rng, view, 0);
    expect(sparkCount(show)).toBe(0);
    expect(shellCount(show)).toBe(0);
  });

  it('입자·포탄 수는 상한을 넘지 않는다(G-13)', () => {
    const show = createFireworks();
    const rng = createRng(5);
    queueFinale(show, 200);
    for (let i = 0; i < 1500; i++) {
      tickFireworks(show, 0.02, rng, view, 60);
      expect(sparkCount(show)).toBeLessThanOrEqual(BALANCE.fireworks.maxSparks);
      expect(shellCount(show)).toBeLessThanOrEqual(BALANCE.fireworks.maxShells);
    }
  });

  it('피날레 예약은 자동 발사가 꺼져 있어도 나간다', () => {
    const show = createFireworks();
    const rng = createRng(1);
    queueFinale(show, 3);
    let launches = 0;
    for (let i = 0; i < 100; i++) launches += tickFireworks(show, 0.05, rng, view, 0).launches;
    expect(launches).toBe(3);
  });
});

describe('관람차 밤하늘', () => {
  it('낮에 관람차를 타면 조명이 저녁으로 바뀌고 불꽃이 올라가며, 내리면 낮으로 복귀한다(사이클은 계속 흐름)', () => {
    const g = createGame();
    const o = PARK.objects.find((x) => x.id === 'ferris');
    if (!o) throw new Error('ferris');
    g.player.x = o.x;
    g.player.y = o.y + o.r + 4;
    updateGame(g, 0.02, { ...noIntent(), interact: true });
    let bursts = 0;
    for (let i = 0; i < 700; i++) {
      updateGame(g, 0.02, noIntent());
      bursts += g.events.filter((e) => e.type === 'fireworkBurst').length;
      g.events = [];
    }
    expect(g.cycle.phase).toBe('day');
    expect(g.light.lamp).toBeGreaterThan(0.8);
    expect(bursts).toBeGreaterThan(0);
    for (let i = 0; i < 2500; i++) updateGame(g, 0.02, noIntent());
    expect(g.mode.kind).toBe('walking');
    expect(g.light.lamp).toBeLessThan(0.1);
    expect(g.cycle.elapsedSec).toBeGreaterThan(30);
  });
});

describe('동작 애니메이션 대체(ANIMS)', () => {
  it('없으면 MODELS 로, 있으면 그 ModelDef 로', () => {
    const saved = ANIMS.bush;
    try {
      delete ANIMS.bush;
      expect(pickDef('bush', 'walk')).toBe(MODELS.bush);
      expect(pickDef('bush', null)).toBe(MODELS.bush);
      const custom = { frames: MODELS.bush.frames, fps: 8 };
      ANIMS.bush = { walk: custom };
      expect(pickDef('bush', 'walk')).toBe(custom);
      expect(pickDef('bush', 'idle')).toBe(MODELS.bush);
    } finally {
      if (saved) ANIMS.bush = saved;
      else delete ANIMS.bush;
    }
  });
});

describe('이벤트 버스', () => {
  it('type 별·전체 구독, 해제', () => {
    const bus = createEventBus<{ type: 'a' } | { type: 'b'; n: number }>();
    const log: string[] = [];
    const off = bus.on('a', () => log.push('a'));
    bus.on('*', (e) => log.push(`*${e.type}`));
    bus.on('b', (e) => log.push(`b${e.n}`));
    bus.emit({ type: 'a' });
    bus.emit({ type: 'b', n: 2 });
    off();
    bus.emit({ type: 'a' });
    expect(log).toEqual(['a', '*a', 'b2', '*b', '*a']);
  });
});
