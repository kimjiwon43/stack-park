// 오른쪽 위 짧은 알림(도장·안내). 화면 가운데를 가리지 않고, 게임 시간이 아니라 화면 시간으로 사라진다(G-04: boot 가 dt 를 준다).
import { BALANCE } from '../config/balance';

export interface Toasts {
  /** 도장·선물: 차례대로 하나씩 */
  stamp(text: string): void;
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
  box.append(stampEl, noticeEl);
  root.appendChild(box);
  const queue: string[] = [];
  let stampT = 0;
  let noticeT = 0;
  const show = (el: HTMLElement, text: string): void => {
    el.textContent = text;
    el.hidden = false;
    el.classList.remove('show');
    void el.offsetWidth; // 애니메이션 재시작
    el.classList.add('show');
  };
  return {
    stamp(text) {
      queue.push(text);
    },
    notice(text) {
      noticeT = BALANCE.hud.toastSec;
      show(noticeEl, text);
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
        show(stampEl, next);
      }
    },
  };
}
