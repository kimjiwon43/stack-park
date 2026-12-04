// 채팅: Enter 로 입력창을 열고, Enter 로 보내고 Esc 로 닫는다.
// 채팅이 열려 있는 동안에는 게임 이동 입력을 받지 않는다.
import { BALANCE } from '../config/balance';

export interface Chat {
  /** 입력 중인지(입력 중엔 캐릭터가 움직이지 않는다) */
  isOpen(): boolean;
  /** 한 줄 보여 주기(다른 사람 메시지·시스템 안내) */
  show(from: string, text: string): void;
  /** 내가 보낼 때 */
  onSend(cb: (text: string) => void): void;
}

const el = (id: string): HTMLElement => {
  const e = document.getElementById(id);
  if (!e) throw new Error(`#${id} 없음`);
  return e;
};

export function createChat(): Chat {
  const root = el('chat');
  const log = el('chatLog');
  const input = el('chatInput');
  if (!(input instanceof HTMLInputElement)) throw new Error('#chatInput 은 input 이어야 한다');
  const lines: HTMLElement[] = [];
  let open = false;
  let send: ((text: string) => void) | null = null;

  const push = (from: string, text: string): void => {
    const line = document.createElement('div');
    line.className = 'msg';
    if (from.length > 0) {
      const who = document.createElement('span');
      who.className = 'who';
      who.textContent = `${from}: `;
      line.appendChild(who);
    } else {
      line.classList.add('sys');
    }
    line.appendChild(document.createTextNode(text));
    log.appendChild(line);
    lines.push(line);
    while (lines.length > BALANCE.net.chatMax) lines.shift()?.remove();
    log.hidden = lines.length === 0;
  };

  const setOpen = (v: boolean): void => {
    open = v;
    root.classList.toggle('open', v);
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
    if (text.length > 0 && send) {
      send(text);
      push('나', text);
    }
    setOpen(false);
  };

  window.addEventListener('keydown', (e) => {
    if (e.code === 'Enter' || e.code === 'NumpadEnter') {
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
    show: push,
    onSend: (cb) => {
      send = cb;
    },
  };
}
