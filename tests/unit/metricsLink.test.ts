import { describe, expect, it } from 'vitest';
import type { Metrics } from '../../src/metrics.js';
import { linkMetrics } from '../../src/metricsLink';
import { createEventBus } from '../../src/systems/eventBus';
import { createGame, type GameEvent } from '../../src/world/game';

function setup() {
  const log: string[] = [];
  let open = '';
  const metrics = {
    start: (level: string | number) => {
      open = String(level);
      log.push(`start ${open}`);
    },
    end: (result: string) => {
      if (open) log.push(`${result} ${open}`);
      open = '';
    },
  } as unknown as Metrics;
  const bus = createEventBus<GameEvent>();
  const game = createGame();
  return { log, bus, game, frame: linkMetrics(metrics, bus, game) };
}
const ride = (type: 'board' | 'alight' | 'landed'): GameEvent => ({ type, ride: 'ferris', x: 0, y: 0 });

describe('플레이 지표: 한 판', () => {
  it('끝까지 타면 win, 중간에 내리면 quit', () => {
    const { log, bus } = setup();
    for (const t of ['board', 'alight', 'landed', 'board', 'landed'] as const) bus.emit(ride(t));
    expect(log).toEqual(['start ferris', 'win ferris', 'start ferris', 'quit ferris']);
  });

  it('소동 중에 탄 기구는 소동 한 판에 묻힌다. 그만두면 quit', () => {
    const { log, bus, game, frame } = setup();
    game.zombie.flow.mode = 'night';
    bus.emit({ type: 'zombieStart' });
    for (const t of ['board', 'alight', 'landed'] as const) bus.emit(ride(t));
    frame();
    game.zombie.flow.mode = 'off';
    frame();
    bus.emit(ride('board'));
    expect(log).toEqual(['start zombie', 'quit zombie', 'start ferris']);
  });
});
