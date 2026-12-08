// 탭·클릭 입력은 이 파일에서만 받는다(G-11). 버튼은 최소 44px, 연타 잠금.
// 모바일 터치 패드와 앞으로의 UI 버튼이 모두 이 함수를 쓴다.
import { BALANCE, MATH } from '../config/balance';

export interface PadButton {
  readonly el: HTMLButtonElement;
  setLabel(text: string): void;
  setHidden(hidden: boolean): void;
}

export interface DragHandlers {
  onStart?: (e: PointerEvent) => void;
  onMove: (e: PointerEvent) => void;
  onEnd?: (e: PointerEvent) => void;
}

/** 드래그 표면(가상 조이스틱 등)의 포인터 추적. 탭·포인터 처리는 이 파일에서만(G-11) */
export function bindDrag(el: HTMLElement, h: DragHandlers): void {
  let pointer: number | null = null;
  el.addEventListener('pointerdown', (e) => {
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
    if (e.button !== 0 || e.pointerType !== 'mouse') return; // 손가락은 bindTouchGestures 가 맡는다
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

export interface TouchGestures {
  /** 이번 프레임의 이동 방향(화면 기준, 길이 0..1) */
  move(nowMs: number): { x: number; y: number };
  /** 사격을 누르고 있는가 */
  fire(nowMs: number): boolean;
  /** 톡(타기/점프) — 읽으면 비운다 */
  takeTap(): boolean;
  /** 두 번 탭(대시) — 읽으면 비운다 */
  takeDash(): boolean;
}

/** 버튼 없는 화면 터치 조작. 손가락 위치는 화면의 캐릭터 자리(가로 가운데, 세로 centerY)를 기준으로 방향이 된다 */
export function bindTouchGestures(el: HTMLElement): TouchGestures {
  const c = BALANCE.touch.gesture;
  interface Finger { id: number; x: number; y: number; t0: number; moved: boolean; second: boolean }
  let primary: Finger | null = null;
  let extra = 0;
  let lastTapEnd = -Infinity;
  let tap = false;
  let dash = false;
  const rel = (e: PointerEvent): { x: number; y: number } => ({ x: e.clientX, y: e.clientY });

  el.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'mouse') return;
    e.preventDefault();
    el.setPointerCapture(e.pointerId);
    if (primary) {
      extra += 1;
      return;
    }
    primary = { id: e.pointerId, ...rel(e), t0: e.timeStamp, moved: false, second: e.timeStamp - lastTapEnd < c.doubleTapMs };
  });
  el.addEventListener('pointermove', (e) => {
    if (!primary || primary.id !== e.pointerId) return;
    const p = rel(e);
    if (Math.hypot(p.x - primary.x, p.y - primary.y) > c.tapSlopPx) primary.moved = true;
    primary.x = p.x;
    primary.y = p.y;
  });
  const end = (e: PointerEvent): void => {
    if (e.pointerType === 'mouse') return;
    if (!primary || primary.id !== e.pointerId) {
      if (extra > 0) extra -= 1;
      return;
    }
    const dur = e.timeStamp - primary.t0;
    if (!primary.moved && dur < c.tapMs) {
      if (primary.second) dash = true;
      else tap = true;
      lastTapEnd = e.timeStamp;
    }
    primary = null;
  };
  el.addEventListener('pointerup', end);
  el.addEventListener('pointercancel', end);

  const doubleHold = (f: Finger, nowMs: number): boolean => f.second && !f.moved && nowMs - f.t0 > c.fireHoldMs;
  return {
    move(nowMs) {
      const f = primary;
      if (!f || (f.second && !f.moved) || nowMs - f.t0 < c.moveDelayMs) return { x: 0, y: 0 };
      const r = el.getBoundingClientRect();
      const dx = f.x - (r.left + r.width * MATH.half);
      const dy = f.y - (r.top + r.height * BALANCE.view.centerY);
      const len = Math.hypot(dx, dy);
      if (len <= c.deadPx) return { x: 0, y: 0 };
      const mag = Math.min(1, len / c.fullRadiusPx);
      return { x: (dx / len) * mag, y: (dy / len) * mag };
    },
    fire(nowMs) {
      return extra > 0 || (primary !== null && doubleHold(primary, nowMs));
    },
    takeTap() {
      const v = tap;
      tap = false;
      return v;
    },
    takeDash() {
      const v = dash;
      dash = false;
      return v;
    },
  };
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
  };
  const release = (e: PointerEvent): void => {
    if (!down) return;
    e.preventDefault();
    down = false;
    el.classList.remove('on');
    opts.onHold?.(false);
    if (!opts.onTap) return;
    // 연타 잠금: 같은 손가락이 아주 빠르게 두 번 눌러도 한 번만 처리
    if (e.timeStamp - lastTap < BALANCE.touch.tapLockMs) return;
    lastTap = e.timeStamp;
    opts.onTap();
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
