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
    if (e.code === 'Space') audio.sfx('interact');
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
  });
}
