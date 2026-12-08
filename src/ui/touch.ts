// 모바일 터치 조작: 화면에 버튼 없이 손가락만으로(꾹=이동, 톡=타기/점프, 다른 손가락 꾹=사격, 두 번 탭=대시).
// 키보드 입력(ui/input.ts)과 같은 Intent 모양을 만들어 게임은 입력 출처를 구분하지 않는다.
import { noIntent, type Intent } from '../systems/intent';
import { bindTouchGestures } from './Button';

export interface TouchPad {
  /** 이번 프레임의 의도(엣지 입력은 읽은 뒤 비운다) */
  read(nowMs: number): Intent;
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

/** 버튼 없는 터치 조작(ui/Button.ts 의 bindTouchGestures 가 손가락을 읽는다) */
export function createTouch(root: HTMLElement): TouchPad {
  const canvas = root.querySelector('#game');
  if (!(canvas instanceof HTMLElement)) throw new Error('#game 캔버스 없음');
  const g = bindTouchGestures(canvas);
  return {
    read(nowMs: number): Intent {
      const m = g.move(nowMs);
      return { ...noIntent(), moveX: m.x, moveY: m.y, interact: g.takeTap(), dash: g.takeDash(), fire: g.fire(nowMs) };
    },
  };
}
