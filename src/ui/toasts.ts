// 짧은 알림: 도장·선물은 화면 위쪽 가운데에 쾅 찍히고(소동 중에는 구석), 안내는 오른쪽 위에.
// 게임 시간이 아니라 화면 시간으로 사라진다(G-04: boot 가 dt 를 준다).
import { BALANCE } from '../config/balance';

export interface Toasts {
  /** 도장·선물: 차례대로 하나씩 */
  stamp(text: string, icon?: string, sub?: string): void;
  /** 안내: 새 것이 오면 바로 바꾼다 */
  notice(text: string): void;
  update(dtSec: number): void;
}

export function createToasts(root: HTMLElement): Toasts {
  const box = document.createElement('div');
  box.id = 'toasts';
  const stampEl = document.createElement('div');
  stampEl.className = 'toast stamp';
  const noticeEl = document.createElement('div');
  noticeEl.className = 'toast notice';
  stampEl.hidden = noticeEl.hidden = true;
  const seal = document.createElement('span');
  seal.className = 'seal';
  const words = document.createElement('span');
  const title = document.createElement('b');
  const small = document.createElement('small');
  words.append(title, small);
  stampEl.append(seal, words);
  box.append(noticeEl);
  root.append(box, stampEl);
  const queue: { text: string; icon: string; sub: string }[] = [];
  let stampT = 0;
  let noticeT = 0;
  const show = (el: HTMLElement): void => {
    el.hidden = false;
    el.classList.remove('show');
    void el.offsetWidth; // 애니메이션 재시작
    el.classList.add('show');
  };
  return {
    stamp(text, icon = '', sub = '') {
      queue.push({ text, icon, sub });
    },
    notice(text) {
      noticeT = BALANCE.hud.toastSec;
      noticeEl.textContent = text;
      show(noticeEl);
    },
    update(dtSec) {
      // 밀린 도장이 있으면 앞의 것을 빨리 넘긴다
      stampT -= dtSec * (1 + queue.length);
      noticeT -= dtSec;
      if (noticeT <= 0) noticeEl.hidden = true;
      if (stampT > 0) return;
      const next = queue.shift();
      if (next === undefined) stampEl.hidden = true;
      else {
        stampT = BALANCE.hud.toastSec;
        seal.textContent = next.icon;
        seal.hidden = next.icon.length === 0;
        title.textContent = next.text;
        small.textContent = next.sub;
        show(stampEl);
      }
    },
  };
}
