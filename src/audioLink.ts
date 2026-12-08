// 게임 이벤트(bus) → 오디오. 연결은 여기 한 곳에서만.
import type { Audio, TimeOfDay } from './audio';
import type { Phase } from './systems/dayCycle';
import type { EventBus } from './systems/eventBus';
import type { Game, GameEvent } from './world/game';

const TIME_OF: Readonly<Record<Phase, TimeOfDay>> = { day: 'day', dusk: 'sunset', night: 'evening' };

/** 이벤트가 없는 동작(점프·착지·발소리·별사탕 발사)은 매 프레임 상태 변화로 잡는다 */
export interface AudioFrame {
  (): void;
}

export function linkAudio(audio: Audio, bus: EventBus<GameEvent>, game: Game, target: Window): AudioFrame {
  audio.setTimeOfDay(TIME_OF[game.cycle.phase]);
  // 폰·태블릿: 손가락으로 만지거나 뗄 때(브라우저가 '사용자 조작'으로 인정하는 순간)에도 소리를 깨운다.
  // 키보드가 없는 기기는 이 경로로만 오디오가 열린다(G-09)
  for (const type of ['pointerup', 'touchend', 'click'] as const) target.addEventListener(type, () => audio.unlock(), { capture: true });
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
    // 기구마다 다른 시작 스팅·탑승 루프·종료 스팅(audio.setRide)
    if (e.type === 'board') {
      audio.setRide(e.ride);
      if (e.ride === 'ferris') audio.setTimeOfDay('evening');
    } else if (e.type === 'alight') {
      audio.setRide(null);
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
    else if (e.type === 'relight') audio.sfx('lampOn');
    else if (e.type === 'revive' || e.type === 'ultimate' || e.type === 'fever' || e.type === 'rideSave') audio.sfx('powerUp');
    else if (e.type === 'rescue') audio.sfx('rescue');
    else if (e.type === 'dash') audio.sfx('dash');
    else if (e.type === 'pickup') audio.sfx(e.kind === 'heal' ? 'pickupHeal' : e.kind === 'speed' ? 'pickupSpeed' : 'pickup');
    else if (e.type === 'bossSpawn' || e.type === 'bossStomp') audio.sfx('bossRoar');
    else if (e.type === 'dawn') audio.sfx('dawn');
  });

  let lift = game.player.lift;
  let stepIdx = 0;
  let shots = game.zombie.fighter.shotCount;
  return () => {
    const p = game.player;
    const airborne = p.lift > 0;
    if (airborne && lift <= 0 && game.mode.kind === 'walking') audio.sfx('jump');
    else if (!airborne && lift > 0 && game.mode.kind === 'walking') audio.sfx('land');
    lift = p.lift;
    // 보폭마다 발소리(한 걸음 = 몸 흔들림 반 주기)
    const idx = Math.floor(p.bob / Math.PI);
    if (idx !== stepIdx) {
      stepIdx = idx;
      if (game.mode.kind === 'walking' && !airborne) audio.sfx('step');
    }
    const sc = game.zombie.fighter.shotCount;
    if (sc > shots) audio.sfx('shoot');
    shots = sc;
  };
}
