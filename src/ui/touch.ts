// 모바일 터치 조작: 왼쪽 조이스틱 + 오른쪽 엄지 자리 행동 버튼.
// 키보드 입력(ui/input.ts)과 같은 Intent 모양을 만들어 게임은 입력 출처를 구분하지 않는다.
import { BALANCE, MATH } from '../config/balance';
import { noIntent, type Intent } from '../systems/intent';
import { bindDrag, createButton } from './Button';

export interface TouchPad {
  /** 이번 프레임의 의도(엣지 입력은 읽은 뒤 비운다) */
  read(): Intent;
}

/** 손가락(거친 포인터) 기기인지 — 터치 패드를 띄울지 결정한다.
 *  ?touch=1 / ?touch=0 으로 강제할 수 있다(태블릿·데스크톱 테스트용) */
export const isTouchDevice = (): boolean => {
  if (typeof window === 'undefined') return false;
  const forced = new URLSearchParams(window.location.search).get('touch');
  if (forced === '1') return true;
  if (forced === '0') return false;
  return typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches;
};

/** 키보드 · 터치 의도를 하나로 합친다(이동은 터치 우선, 엣지는 OR) */
export function mergeIntent(a: Intent, b: Intent | null): Intent {
  if (!b) return a;
  const move = (k: number, t: number): number => (Math.abs(t) > Math.abs(k) ? t : k);
  return {
    moveX: move(a.moveX, b.moveX),
    moveY: move(a.moveY, b.moveY),
    rotate: b.rotate !== 0 ? b.rotate : a.rotate,
    interact: a.interact || b.interact,
    skipTime: a.skipTime || b.skipTime,
    invite: a.invite || b.invite,
    accept: a.accept || b.accept,
    decline: a.decline || b.decline,
    overview: a.overview || b.overview,
    zombie: a.zombie || b.zombie,
    dash: Boolean(a.dash || b.dash),
    jump: Boolean(a.jump || b.jump),
    fire: Boolean(a.fire || b.fire),
  };
}

/** 모바일 게임 손맛: 왼쪽 아래 조이스틱(▲▼◀▶) + 오른쪽 아래 엄지 자리의 큰 행동 버튼(Space 대신)과 사격·대시.
 *  오른쪽 버튼은 엄지가 쉬는 모서리에서 부채꼴로 놓는다(CSS .pad-actions). 사격·대시는 한밤의 소동 중에만 보인다 */
export function createTouch(root: HTMLElement): TouchPad {
  const t = BALANCE.touch;
  const pad = document.createElement('div');
  pad.id = 'pad';
  const stick = document.createElement('div');
  stick.id = 'stick';
  for (const [cls, ch] of [['up', '▲'], ['down', '▼'], ['left', '◀'], ['right', '▶']] as const) {
    const a = document.createElement('span');
    a.className = `arrow ${cls}`;
    a.textContent = ch;
    stick.appendChild(a);
  }
  const knob = document.createElement('div');
  knob.className = 'knob';
  stick.appendChild(knob);
  pad.appendChild(stick);
  const actions = document.createElement('div');
  actions.className = 'pad-actions';
  pad.appendChild(actions);
  root.appendChild(pad);

  let moveX = 0;
  let moveY = 0;
  let interact = false;
  let dash = false;
  let jump = false;
  let fire = false;

  const moveStick = (e: PointerEvent): void => {
    const r = stick.getBoundingClientRect();
    const max = r.width * MATH.half * t.knobFrac;
    let dx = e.clientX - (r.left + r.width * MATH.half);
    let dy = e.clientY - (r.top + r.height * MATH.half);
    const len = Math.hypot(dx, dy);
    if (len > max && len > 0) {
      dx = (dx / len) * max;
      dy = (dy / len) * max;
    }
    knob.style.transform = `translate(${dx}px, ${dy}px)`;
    const nx = dx / max;
    const ny = dy / max;
    const mag = Math.hypot(nx, ny);
    if (mag <= t.deadZone) {
      moveX = 0;
      moveY = 0;
      return;
    }
    const k = (mag - t.deadZone) / (1 - t.deadZone) / mag;
    moveX = nx * k;
    moveY = ny * k;
  };
  bindDrag(stick, {
    onMove: moveStick,
    onEnd: (): void => {
      moveX = 0;
      moveY = 0;
      knob.style.transform = '';
    },
  });

  const add = (key: string, label: string, opts: Parameters<typeof createButton>[2]): void => {
    createButton(actions, label, opts).el.dataset.k = key;
  };
  add('act', '타기\n받기', { onTap: () => (interact = true) });
  add('fire', '쏘기', { onHold: (held) => (fire = held) });
  add('dash', '대시', { onTap: () => (dash = true) });
  add('jump', '점프', { onTap: () => (jump = true) });

  return {
    read(): Intent {
      const out: Intent = { ...noIntent(), moveX, moveY, interact, dash, jump, fire };
      interact = false;
      dash = false;
      jump = false;
      return out;
    },
  };
}
