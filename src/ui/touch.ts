// 모바일 터치 조작: 왼쪽 가상 조이스틱 + 오른쪽 동작 버튼.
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
  };
}

export function createTouch(root: HTMLElement, openChat: () => void): TouchPad {
  const t = BALANCE.touch;
  const pad = document.createElement('div');
  pad.id = 'pad';

  const stick = document.createElement('div');
  stick.id = 'stick';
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
  let rotate = 0;
  let interact = false;
  let skipTime = false;
  let overview = false;
  let invite = false;
  let accept = false;
  let decline = false;

  const setKnob = (dx: number, dy: number): void => {
    knob.style.transform = `translate(${dx}px, ${dy}px)`;
  };

  const moveStick = (e: PointerEvent): void => {
    const r = stick.getBoundingClientRect();
    const cx = r.left + r.width * MATH.half;
    const cy = r.top + r.height * MATH.half;
    const max = r.width * MATH.half * t.knobFrac;
    let dx = e.clientX - cx;
    let dy = e.clientY - cy;
    const len = Math.hypot(dx, dy);
    if (len > max && len > 0) {
      dx = (dx / len) * max;
      dy = (dy / len) * max;
    }
    setKnob(dx, dy);
    const nx = dx / max;
    const ny = dy / max;
    const mag = Math.hypot(nx, ny);
    if (mag <= t.deadZone) {
      moveX = 0;
      moveY = 0;
      return;
    }
    // 데드존을 뺀 나머지를 0..1 로 다시 편다
    const k = (mag - t.deadZone) / (1 - t.deadZone) / mag;
    moveX = nx * k;
    moveY = ny * k;
  };

  bindDrag(stick, {
    onMove: (e: PointerEvent): void => moveStick(e),
    onEnd: (): void => {
      moveX = 0;
      moveY = 0;
      setKnob(0, 0);
    },
  });

  const hold = (dir: number): { onHold: (held: boolean) => void } => ({
    onHold: (held: boolean): void => {
      if (held) rotate = dir;
      else if (rotate === dir) rotate = 0;
    },
  });

  createButton(actions, '타기', { onTap: () => (interact = true) });
  createButton(actions, '↺', hold(-1), 'small');
  createButton(actions, '↻', hold(1), 'small');
  createButton(actions, '시간', { onTap: () => (skipTime = true) });
  createButton(actions, '전체', { onTap: () => (overview = true) });
  createButton(actions, '같이', { onTap: () => (invite = true) });
  createButton(actions, '대화', { onTap: () => openChat() });
  createButton(actions, '수락', { onTap: () => (accept = true) }, 'small');
  createButton(actions, '거절', { onTap: () => (decline = true) }, 'small');

  return {
    read(): Intent {
      const out: Intent = {
        ...noIntent(),
        moveX,
        moveY,
        rotate,
        interact,
        skipTime,
        invite,
        accept,
        decline,
        overview,
      };
      interact = false;
      skipTime = false;
      invite = false;
      accept = false;
      decline = false;
      overview = false;
      return out;
    },
  };
}
