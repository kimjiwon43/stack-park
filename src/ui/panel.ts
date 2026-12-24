// 설정·스탬프북이 쓰는 창 하나. 한 번에 하나만 열리고, 열려 있는 동안 boot 가 게임을 멈춘다.
import { createButton } from './Button';

export interface Panel {
  readonly body: HTMLElement;
  open(): void;
  close(): void;
  toggle(): void;
  isOpen(): boolean;
  setText(title: string, close: string): void;
}

const all = new Set<Panel>();
export const panelOpen = (): boolean => [...all].some((p) => p.isOpen());

export function createPanel(root: HTMLElement, id: string, onOpen: () => void, onClick: () => void): Panel {
  const shade = document.createElement('div');
  shade.id = id;
  shade.className = 'panel-shade';
  shade.hidden = true;
  const box = document.createElement('div');
  box.className = 'panel';
  box.setAttribute('role', 'dialog');
  const head = document.createElement('div');
  head.className = 'panel-head';
  const title = document.createElement('div');
  title.className = 'panel-title';
  head.appendChild(title);
  const body = document.createElement('div');
  body.className = 'panel-body';
  box.append(head, body);
  shade.appendChild(box);
  root.appendChild(shade);

  const api: Panel = {
    body,
    open() {
      for (const p of all) if (p !== api) p.close();
      onOpen();
      shade.hidden = false;
    },
    close() {
      shade.hidden = true;
    },
    toggle() {
      if (shade.hidden) api.open();
      else api.close();
    },
    isOpen: () => !shade.hidden,
    setText(t, c) {
      title.textContent = t;
      closeBtn.setLabel('✕');
      closeBtn.el.setAttribute('aria-label', c);
    },
  };
  const closeBtn = createButton(head, '✕', { onTap: () => { onClick(); api.close(); } }, 'small');
  closeBtn.el.classList.add('panel-close');
  window.addEventListener('keydown', (e) => {
    if (e.code === 'Escape' && api.isOpen()) api.close();
  });
  all.add(api);
  return api;
}
