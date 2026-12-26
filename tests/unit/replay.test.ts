import { describe, expect, it } from 'vitest';
import { BALANCE } from '../../src/config/balance';
import { heldOnly, noIntent } from '../../src/systems/intent';
import { createGame, drainEvents, holdsSnack, updateGame, type Game } from '../../src/world/game';
import { PARK } from '../../src/world/layout';
import { leaveDawn, retryZombie, startZombieNow } from '../../src/world/zombieWorld';

const Z = BALANCE.zombie;
const step = (g: Game, sec: number): void => {
  for (let t = 0; t < sec; t += 0.05) updateGame(g, 0.05, noIntent());
};
const toDawn = (g: Game): void => {
  startZombieNow(g);
  step(g, Z.warningSec + 0.2);
  g.zombie.flow.t = Z.nightSec;
  step(g, 0.1);
  expect(g.zombie.flow.mode).toBe('dawn');
};

describe('새벽 결과에서 이어 하기', () => {
  it('「한 번 더」는 카드가 다 뜬 뒤에만 되고, 저녁 그대로 점수만 새로 시작한다', () => {
    const g = createGame();
    toDawn(g);
    g.zombie.stats.score = 777;
    expect(retryZombie(g)).toBe(false);
    step(g, Z.dawn.cardMinSec + 0.1);
    drainEvents(g);
    expect(retryZombie(g)).toBe(true);
    expect(g.zombie.flow.mode).toBe('warning');
    expect(g.cycle.phase).toBe('night');
    expect(g.zombie.stats.score).toBe(0);
    expect(drainEvents(g).filter((e) => e.type === 'zombieStart')).toHaveLength(1);
  });

  it('「낮으로」는 낮으로 돌아간다', () => {
    const g = createGame();
    toDawn(g);
    step(g, Z.dawn.cardMinSec + 0.1);
    leaveDawn(g);
    expect(g.zombie.flow.mode).toBe('off');
    expect(g.cycle.phase).toBe('day');
  });
});

describe('새벽 정리', () => {
  it('햇살이 치운 좀비는 점수에 들어가지 않는다', () => {
    const g = createGame();
    startZombieNow(g);
    step(g, Z.warningSec + 6);
    expect(g.zombie.enemies.some((e) => e.alive)).toBe(true);
    const before = g.zombie.stats.score;
    g.zombie.flow.t = Z.nightSec;
    step(g, Z.dawn.cardMinSec);
    expect(g.zombie.stats.purified).toBeGreaterThan(0);
    expect(g.zombie.stats.score).toBe(before);
  });
});

describe('손이 가득 찼을 때 푸드트럭', () => {
  it('풍선과 솜사탕을 들고 있어도 간식을 살 수 있다(먹어서 비울 방법이 없으므로)', () => {
    const g = createGame();
    g.player.held = ['balloon', 'cottonCandy'];
    const truck = PARK.interactables.find((i) => i.kind === 'truck');
    if (!truck) throw new Error('truck');
    g.player.x = truck.x;
    g.player.y = truck.y;
    updateGame(g, 0.05, { ...noIntent(), interact: true });
    expect(holdsSnack(g)).toBe(true);
    expect(g.player.held).toHaveLength(BALANCE.player.heldMax);
  });
});

describe('긴 프레임 나눠 계산', () => {
  it('둘째 조각에는 누르고 있는 입력만 남는다', () => {
    expect(heldOnly({ ...noIntent(), moveX: 1, rotate: -1, fire: true, interact: true, zombie: true, invite: true, phase: 'night' })).toEqual({ ...noIntent(), moveX: 1, rotate: -1, fire: true });
  });
});
