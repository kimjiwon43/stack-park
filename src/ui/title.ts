// 시작 화면: 공원 위에 제목과 「시작하기」를 얹는다. 시작을 누르기 전에는 게임 시간·입력이 멈춘다.
// 모양은 body[data-title] 값(a|b|c)으로 바뀐다(style.css). 탭·클릭은 Button.ts 만 받는다(G-11).
import { createButton } from './Button';

export type TitleStyle = 'a' | 'b' | 'c';

export interface TitleScreen {
  /** 시작 화면이 떠 있는 동안 true */
  isOpen(): boolean;
}

export const TITLE_TEXT = {
  name: '스택 파크',
  sub: '낮부터 밤까지, 놀이공원 산책',
  start: '시작하기',
  hintTouch: '조이스틱으로 걷고 「타기」로 놀이기구를 타요',
  hintKey: 'WASD 걷기 · Space 타기/받기',
  loading: '공원 문을 여는 중…',
} as const;

export function parseTitleStyle(value: string | null): TitleStyle {
  return value === 'b' || value === 'c' ? value : 'a';
}

/** onStart 는 시작 버튼(또는 Enter/Space)을 눌렀을 때 한 번 불린다 */
export function createTitle(root: HTMLElement, style: TitleStyle, touch: boolean, onStart: () => void): TitleScreen {
  let open = true;
  document.body.dataset.title = style;
  document.body.classList.add('title-open');
  const el = document.createElement('div');
  el.id = 'title';
  el.dataset.style = style;

  const sign = document.createElement('div');
  sign.className = 'title-sign';
  const name = document.createElement('div');
  name.className = 'title-name retro';
  name.textContent = TITLE_TEXT.name;
  const sub = document.createElement('div');
  sub.className = 'title-sub';
  sub.textContent = TITLE_TEXT.sub;
  sign.append(name, sub);

  const hint = document.createElement('div');
  hint.className = 'title-hint';
  hint.textContent = touch ? TITLE_TEXT.hintTouch : TITLE_TEXT.hintKey;

  el.append(sign);
  const bottom = document.createElement('div');
  bottom.className = 'title-bottom';
  const go = (): void => {
    if (!open) return;
    open = false;
    el.classList.add('leaving');
    window.removeEventListener('keydown', onKey);
    document.body.classList.remove('title-open');
    delete document.body.dataset.title;
    onStart();
  };
  const btn = createButton(bottom, TITLE_TEXT.start, { onTap: go });
  btn.el.classList.add('title-start');
  bottom.append(hint);
  el.append(bottom);
  root.appendChild(el);

  const onKey = (e: KeyboardEvent): void => {
    if (e.code === 'Enter' || e.code === 'Space') {
      e.preventDefault();
      go();
    }
  };
  window.addEventListener('keydown', onKey);

  return { isOpen: () => open };
}
