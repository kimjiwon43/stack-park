// 채팅 입력: Enter 로 입력창을 열고, Enter 로 보내고 Esc 로 닫는다.
// 보낸 말은 머리 위 말풍선으로 뜨고(HUD), 입력 중에는 게임 이동 입력을 받지 않는다.
import { BALANCE } from '../config/balance';

export interface Chat {
  /** 입력 중인지(입력 중엔 캐릭터가 움직이지 않는다) */
  isOpen(): boolean;
  /** 입력창을 연다(모바일 채팅 버튼) */
  openInput(): void;
  /** 내가 보낼 때 */
  onSend(cb: (text: string) => void): void;
}

const el = (id: string): HTMLElement => {
  const e = document.getElementById(id);
  if (!e) throw new Error(`#${id} 없음`);
  return e;
};

export function createChat(): Chat {
  const input = el('chatInput');
  if (!(input instanceof HTMLInputElement)) throw new Error('#chatInput 은 input 이어야 한다');
  let open = false;
  let send: ((text: string) => void) | null = null;

  const setOpen = (v: boolean): void => {
    open = v;
    input.hidden = !v;
    if (v) {
      input.value = '';
      input.focus();
    } else {
      input.blur();
    }
  };

  const submit = (): void => {
    const text = input.value.trim().slice(0, BALANCE.net.chatTextMax);
    if (text.length > 0 && send) send(text);
    setOpen(false);
  };

  window.addEventListener('keydown', (e) => {
    if (e.code === 'Enter' || e.code === 'NumpadEnter') {
      // 시작 화면의 Enter 는 「시작하기」다(ui/title.ts). 채팅까지 열리면 조작이 막힌다
      if (document.body.classList.contains('title-open')) return;
      e.preventDefault();
      if (open) submit();
      else setOpen(true);
      return;
    }
    if (e.code === 'Escape' && open) {
      e.preventDefault();
      setOpen(false);
    }
  });

  return {
    isOpen: () => open,
    openInput: () => setOpen(true),
    onSend: (cb) => {
      send = cb;
    },
  };
}
