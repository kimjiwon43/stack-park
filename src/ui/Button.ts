// 탭·클릭 입력은 이 파일에서만 받는다(G-11). 버튼은 최소 44px, 연타 잠금.
// 모바일 터치 패드와 앞으로의 UI 버튼이 모두 이 함수를 쓴다.
import { BALANCE } from '../config/balance';

export interface PadButton {
  readonly el: HTMLButtonElement;
  setLabel(text: string): void;
  setHidden(hidden: boolean): void;
}

export interface DragHandlers {
  /** false 를 돌려주면 이 누름은 받지 않는다 */
  accept?: (e: PointerEvent) => boolean;
  onStart?: (e: PointerEvent) => void;
  onMove: (e: PointerEvent) => void;
  onEnd?: (e: PointerEvent) => void;
}

/** 드래그 표면(가상 조이스틱 등)의 포인터 추적. 탭·포인터 처리는 이 파일에서만(G-11) */
export function bindDrag(el: HTMLElement, h: DragHandlers): void {
  let pointer: number | null = null;
  el.addEventListener('pointerdown', (e) => {
    if (h.accept && !h.accept(e)) return;
    e.preventDefault();
    pointer = e.pointerId;
    el.setPointerCapture(e.pointerId);
    h.onStart?.(e);
    h.onMove(e);
  });
  el.addEventListener('pointermove', (e) => {
    if (pointer !== e.pointerId) return;
    e.preventDefault();
    h.onMove(e);
  });
  const end = (e: PointerEvent): void => {
    if (pointer !== e.pointerId) return;
    pointer = null;
    h.onEnd?.(e);
  };
  el.addEventListener('pointerup', end);
  el.addEventListener('pointercancel', end);
  el.addEventListener('lostpointercapture', end);
}

/** 캔버스 등 표면을 누르고 있는 동안 true(수동 사격용, G-11) */
export function bindHold(el: HTMLElement, onHold: (held: boolean) => void): void {
  let down = false;
  el.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 || e.pointerType !== 'mouse') return;
    down = true;
    onHold(true);
  });
  const end = (): void => {
    if (!down) return;
    down = false;
    onHold(false);
  };
  el.addEventListener('pointerup', end);
  el.addEventListener('pointercancel', end);
  el.addEventListener('pointerleave', end);
}

/** 요소를 톡 누르면 onTap (말풍선 같은 비버튼 요소를 눌리게 할 때). 탭·포인터는 이 파일에서만(G-11) */
export function bindTap(el: HTMLElement, onTap: () => void): void {
  el.addEventListener('pointerdown', (e) => e.preventDefault());
  el.addEventListener('pointerup', (e) => {
    e.preventDefault();
    onTap();
  });
}

export interface ButtonOptions {
  /** 한 번 누를 때(짧게 떼면) 호출 */
  onTap?: () => void;
  /** 누르고 있는 동안 true / 떼면 false (회전처럼 계속 눌러야 하는 입력) */
  onHold?: (held: boolean) => void;
}

export function createButton(parent: HTMLElement, label: string, opts: ButtonOptions = {}, variant: 'big' | 'small' = 'big'): PadButton {
  const el = document.createElement('button');
  el.type = 'button';
  el.className = variant === 'small' ? 'pad-btn small' : 'pad-btn';
  el.textContent = label;
  let down = false;
  let lastTap = -Infinity;

  const press = (e: PointerEvent): void => {
    e.preventDefault();
    el.setPointerCapture(e.pointerId);
    down = true;
    el.classList.add('on');
    opts.onHold?.(true);
    // 손맛: 손가락이 닿는 순간 바로 반응(떼기를 기다리지 않는다) + 짧은 진동
    if (opts.onTap && e.timeStamp - lastTap >= BALANCE.touch.tapLockMs) {
      lastTap = e.timeStamp;
      if (typeof navigator.vibrate === 'function') navigator.vibrate(BALANCE.touch.hapticMs);
      opts.onTap();
    }
  };
  const release = (e: PointerEvent): void => {
    if (!down) return;
    e.preventDefault();
    down = false;
    el.classList.remove('on');
    opts.onHold?.(false);
  };

  el.addEventListener('pointerdown', press);
  el.addEventListener('pointerup', release);
  el.addEventListener('pointercancel', release);
  el.addEventListener('lostpointercapture', release);
  // 브라우저 기본 클릭(중복)은 막는다
  el.addEventListener('contextmenu', (e) => e.preventDefault());

  parent.appendChild(el);
  return {
    el,
    setLabel(text: string): void {
      el.textContent = text;
    },
    setHidden(hidden: boolean): void {
      el.hidden = hidden;
    },
  };
}
