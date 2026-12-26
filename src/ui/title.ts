// 시작 화면: 공원 위에 제목과 「시작하기」를 얹는다. 시작을 누르기 전에는 게임 시간·입력이 멈춘다.
// 뒤에서는 실제 저녁 퍼레이드가 움직인다(game.beginTitleScene). 탭·클릭은 Button.ts 만 받는다(G-11).
import { onLang, tr } from '../i18n';
import { createButton } from './Button';
import { panelOpen } from './panel';

export interface TitleScreen {
  /** 시작 화면이 떠 있는 동안 true */
  isOpen(): boolean;
}

/** onStart 는 시작 버튼(또는 Enter/Space)을 눌렀을 때 한 번 불린다 */
export function createTitle(root: HTMLElement, touch: boolean, note: () => string, onStart: () => void): TitleScreen {
  let open = true;
  document.body.classList.add('title-open');
  const el = document.createElement('div');
  el.id = 'title';

  const sign = document.createElement('div');
  sign.className = 'title-sign';
  const name = document.createElement('div');
  name.className = 'title-name retro';
  const sub = document.createElement('div');
  sub.className = 'title-sub';
  sign.append(name, sub);

  const hint = document.createElement('div');
  hint.className = 'title-hint';

  el.append(sign);
  const bottom = document.createElement('div');
  bottom.className = 'title-bottom';
  const go = (): void => {
    if (!open) return;
    open = false;
    el.classList.add('leaving');
    window.removeEventListener('keydown', onKey);
    document.body.classList.remove('title-open');
    onStart();
  };
  const btn = createButton(bottom, '', { onTap: go });
  btn.el.classList.add('title-start');
  const news = document.createElement('div');
  news.className = 'title-news';
  bottom.append(news, hint);
  el.append(bottom);
  root.appendChild(el);
  onLang(() => {
    const t = tr().title;
    name.textContent = t.name;
    sub.textContent = t.sub;
    btn.setLabel(t.start);
    news.textContent = note();
    news.hidden = news.textContent.length === 0;
    hint.textContent = touch ? t.hintTouch : t.hintKey;
  });

  const onKey = (e: KeyboardEvent): void => {
    if ((e.code === 'Enter' || e.code === 'Space') && !panelOpen()) {
      e.preventDefault();
      go();
    }
  };
  window.addEventListener('keydown', onKey);

  return { isOpen: () => open };
}
