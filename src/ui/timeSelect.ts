// 시간대 고르기: 화면 왼쪽 위 「오전 · 노을 · 저녁」 버튼(컴퓨터·모바일 공통). 키보드는 1·2·3(ui/input.ts).
// 한밤의 소동 중에는 잠긴다(판이 끝나야 다시 고를 수 있다). 저녁은 좀비 없이 시작한다. 한밤의 소동은 오른쪽 위 「🧟 한밤의 소동」 버튼.
import type { Phase } from '../systems/dayCycle';
import { onLang, tr } from '../i18n';
import { createButton } from './Button';

const CHOICES: readonly Phase[] = ['day', 'dusk', 'night'];

export interface TimeSelect {
  /** 눌린 시간대를 한 번 돌려주고 비운다 */
  take(): Phase | undefined;
  /** 현재 시간대를 표시 */
  update(phase: Phase, locked: boolean): void;
}

export function createTimeSelect(root: HTMLElement): TimeSelect {
  const box = document.createElement('div');
  box.id = 'tsel';
  root.appendChild(box);
  let picked: Phase | undefined;
  let shown: Phase | null = null;
  let wasLocked = false;
  const btns = CHOICES.map((phase) => {
    const b = createButton(box, '', { onTap: () => (picked = phase) });
    b.el.dataset.phase = phase;
    return b;
  });
  onLang(() => btns.forEach((b, i) => b.setLabel(tr().timeButtons[CHOICES[i] as Phase])));
  return {
    take() {
      const p = picked;
      picked = undefined;
      return p;
    },
    update(phase, locked) {
      if (locked !== wasLocked) {
        wasLocked = locked;
        box.classList.toggle('locked', locked);
        btns.forEach((b) => (b.el.disabled = locked));
      }
      if (phase === shown) return;
      shown = phase;
      btns.forEach((b) => b.el.classList.toggle('cur', b.el.dataset.phase === phase));
    },
  };
}
