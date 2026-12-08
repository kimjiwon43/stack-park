// 키보드 입력 → Intent. DOM 은 여기서만 만진다. 클릭 입력은 이번 범위 밖(키보드 전용).
import type { Phase } from '../systems/dayCycle';
import type { Intent } from '../systems/intent';

const KEYS = {
  left: ['KeyA', 'ArrowLeft'],
  right: ['KeyD', 'ArrowRight'],
  up: ['KeyW', 'ArrowUp'],
  down: ['KeyS', 'ArrowDown'],
  rotL: ['KeyQ'],
  rotR: ['KeyE'],
} as const;
const INTERACT = 'Space';
const SKIP = 'KeyT';
const INVITE = 'KeyC';
const ACCEPT = 'KeyY';
const DECLINE = 'KeyN';
const OVERVIEW = 'KeyF';
const ZOMBIE = 'KeyZ';
const JUMP = 'KeyJ';
const PHASE_KEYS = { Digit1: 'day', Digit2: 'dusk', Digit3: 'night' } as const;
const DASH_KEYS = ['ShiftLeft', 'ShiftRight'] as const;
const FIRE_KEYS = ['KeyX', 'KeyK'] as const;

export interface Input {
  /** 이번 프레임의 의도를 읽고 엣지 입력(Space·T·C·Y·N·Z)을 비운다 */
  read(): Intent;
}

export function createInput(target: Window, isChatOpen: () => boolean): Input {
  const held = new Set<string>();
  let interact = false;
  let skip = false;
  let invite = false;
  let accept = false;
  let decline = false;
  let overview = false;
  let zombie = false;
  let dash = false;
  let jump = false;
  let fireTap = false;
  let phase: Phase | undefined;
  const handled = new Set<string>([...Object.values(KEYS).flat(), INTERACT, SKIP, INVITE, ACCEPT, DECLINE, OVERVIEW, ZOMBIE, JUMP, ...DASH_KEYS, ...FIRE_KEYS, ...Object.keys(PHASE_KEYS)]);

  target.addEventListener('keydown', (e) => {
    if (isChatOpen()) return; // 채팅 입력 중에는 게임 키를 받지 않는다
    if (!handled.has(e.code)) return;
    e.preventDefault();
    if (e.repeat) return;
    held.add(e.code);
    if (e.code === INTERACT) interact = true;
    if (e.code === SKIP) skip = true;
    if (e.code === INVITE) invite = true;
    if (e.code === ACCEPT) accept = true;
    if (e.code === DECLINE) decline = true;
    if (e.code === OVERVIEW) overview = true;
    if (e.code === ZOMBIE) zombie = true;
    if (e.code === JUMP) jump = true;
    if (e.code in PHASE_KEYS) phase = PHASE_KEYS[e.code as keyof typeof PHASE_KEYS];
    if (e.code === DASH_KEYS[0] || e.code === DASH_KEYS[1]) dash = true;
    if (e.code === FIRE_KEYS[0] || e.code === FIRE_KEYS[1]) fireTap = true;
  });
  target.addEventListener('keyup', (e) => {
    held.delete(e.code);
  });
  target.addEventListener('blur', () => held.clear());

  const any = (codes: readonly string[]): number => (codes.some((c) => held.has(c)) ? 1 : 0);
  return {
    read() {
      if (isChatOpen()) {
        held.clear();
        interact = false;
        skip = false;
        invite = false;
        accept = false;
        decline = false;
        overview = false;
        zombie = false;
        dash = false;
        jump = false;
        fireTap = false;
        phase = undefined;
        return { moveX: 0, moveY: 0, rotate: 0, interact: false, skipTime: false, invite: false, accept: false, decline: false, overview: false, zombie: false, dash: false, jump: false, fire: false };
      }
      const intent: Intent = {
        moveX: any(KEYS.right) - any(KEYS.left),
        moveY: any(KEYS.down) - any(KEYS.up),
        rotate: any(KEYS.rotR) - any(KEYS.rotL),
        interact,
        skipTime: skip,
        invite,
        accept,
        decline,
        overview,
        zombie,
        dash,
        jump,
        fire: fireTap || any(FIRE_KEYS) > 0,
        ...(phase ? { phase } : {}),
      };
      phase = undefined;
      interact = false;
      skip = false;
      invite = false;
      accept = false;
      decline = false;
      overview = false;
      zombie = false;
      dash = false;
      jump = false;
      fireTap = false;
      return intent;
    },
  };
}
