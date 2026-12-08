// 게임 이벤트(bus) → 오디오. 연결은 여기 한 곳에서만.
import type { Audio, TimeOfDay } from './audio';
import type { Phase } from './systems/dayCycle';
import type { EventBus } from './systems/eventBus';
import type { Game, GameEvent } from './world/game';

const TIME_OF: Readonly<Record<Phase, TimeOfDay>> = { day: 'day', dusk: 'sunset', night: 'evening' };

export function linkAudio(audio: Audio, bus: EventBus<GameEvent>, game: Game, target: Window): void {
  audio.setTimeOfDay(TIME_OF[game.cycle.phase]);
  target.addEventListener('keydown', (e) => {
    audio.unlock();
    if (e.repeat) return;
    if (e.code === 'KeyM') audio.toggleMute();
    if (e.code === 'KeyQ' || e.code === 'KeyE') audio.sfx('cameraTurn');
    if (e.code === 'Space' || e.code === 'KeyJ') audio.sfx('interact');
  });
  bus.on('phase', (e) => {
    audio.sfx('timeChange');
    audio.setTimeOfDay(TIME_OF[e.phase]);
  });
  bus.on('paradeStart', () => {
    audio.sfx('paradeStart');
    audio.setParade(true);
  });
  bus.on('paradeEnd', () => audio.setParade(false));
  // 관람차는 탑승 동안 밤하늘 — 음악도 저녁 편곡으로
  bus.on('*', (e) => {
    if (e.type === 'board') {
      audio.sfx('rideStart');
      if (e.ride === 'ferris') audio.setTimeOfDay('evening');
    } else if (e.type === 'alight') {
      audio.sfx('rideEnd');
      if (e.ride === 'ferris') audio.setTimeOfDay(TIME_OF[game.cycle.phase]);
    }
  });
  bus.on('stand', (e) => audio.sfx(e.stand));
  // 음식: 주문은 뿅, 다 먹으면 아이스크림 같은 소리
  bus.on('*', (e) => {
    if (e.type === 'order') audio.sfx('interact');
    else if (e.type === 'eat') audio.sfx('iceCream');
    else if (e.type === 'pet') audio.sfx('cottonCandy');
    else if (e.type === 'bump') audio.sfx('interact');
    else if (e.type === 'zombieStart' || e.type === 'waveStart') {
      audio.sfx('waveStart');
      audio.sfx('zombieGroan'); // 졸린 "으어~" 가 경고와 함께(엔진이 동시 2개·간격으로 소음을 막는다)
    } else if (e.type === 'twist') audio.sfx('waveStart');
    else if (e.type === 'zombieHit') audio.sfx('zombieHit');
    else if (e.type === 'purify' || e.type === 'crit') audio.sfx('purify');
    else if (e.type === 'playerHurt') audio.sfx('playerHurt');
    else if (e.type === 'faint') audio.sfx('faint');
    else if (e.type === 'revive' || e.type === 'ultimate' || e.type === 'fever' || e.type === 'relight' || e.type === 'rideSave') audio.sfx('powerUp');
    else if (e.type === 'rescue') audio.sfx('cottonCandy');
    else if (e.type === 'dash') audio.sfx('cameraTurn');
    else if (e.type === 'pickup') audio.sfx(e.kind === 'heal' ? 'iceCream' : e.kind === 'speed' ? 'balloon' : 'cottonCandy');
    else if (e.type === 'bossSpawn' || e.type === 'bossStomp') audio.sfx('bossRoar');
    else if (e.type === 'dawn') audio.sfx('dawn');
  });
}
