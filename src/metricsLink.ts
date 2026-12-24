// 게임 이벤트(bus) → 익명 플레이 지표. 승패가 없는 공원이라 놀이기구 한 번과 한밤의 소동 한 번을 각각 한 판으로 센다.
import type { Metrics } from './metrics.js';
import type { EventBus } from './systems/eventBus';
import type { Game, GameEvent } from './world/game';

/** 돌려준 함수를 매 프레임 부른다(이벤트 없이 접힌 소동을 잡는다) */
export function linkMetrics(metrics: Metrics, bus: EventBus<GameEvent>, game: Game): () => void {
  let mayhem = false;
  bus.on('*', (e) => {
    if (e.type === 'zombieStart') {
      metrics.end('quit', { why: 'zombie' });
      metrics.start('zombie');
      mayhem = true;
    } else if (e.type === 'dawn') {
      const r = e.result;
      metrics.end('win', { score: r.score, stars: r.stars, faints: r.faints, boss: r.bossDown });
      mayhem = false;
    } else if (mayhem) return;
    else if (e.type === 'board') {
      metrics.end('quit');
      metrics.start(e.ride, { friends: game.party.length });
    }
    // 끝까지 타면 alight 뒤에 landed, 중간에 내리면 landed 만 온다
    else if (e.type === 'alight') metrics.end('win');
    else if (e.type === 'landed') metrics.end('quit');
  });
  return () => {
    if (!mayhem || game.zombie.flow.mode !== 'off') return;
    metrics.end('quit');
    mayhem = false;
  };
}
