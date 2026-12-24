// 모바일 터치 조작: 왼쪽 조이스틱 + 오른쪽 엄지 자리 행동 버튼.
// 키보드 입력(ui/input.ts)과 같은 Intent 모양을 만들어 게임은 입력 출처를 구분하지 않는다.
import { BALANCE, MATH } from '../config/balance';
import { onLang, tr } from '../i18n';
import { noIntent, type Intent } from '../systems/intent';
import { bindDrag, bindTap, createButton } from './Button';

export interface TouchPad {
  /** 이번 프레임의 의도(엣지 입력은 읽은 뒤 비운다) */
  read(): Intent;
  /** 놀이기구·음식 말풍선을 눌러도 「타기/받기」가 되게 한다 */
  attachPrompt(el: HTMLElement): void;
}

/** 손가락(거친 포인터) 기기인지 — 터치 패드를 띄울지 결정한다.
 *  ?touch=1 / ?touch=0 으로 강제할 수 있다(태블릿·데스크톱 테스트용) */
export const isTouchDevice = (): boolean => {
  if (typeof window === 'undefined') return false;
  const forced = new URLSearchParams(window.location.search).get('touch') || __FORCE_TOUCH__;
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
    ...(b.phase ? { phase: b.phase } : a.phase ? { phase: a.phase } : {}),
    ...(a.noBounce || b.noBounce ? { noBounce: true } : {}),
  };
}

/** 모바일 게임 손맛: 왼쪽 아래 조이스틱(▲▼◀▶) + 오른쪽 아래 엄지 자리의 큰 행동 버튼(Space 대신)과 사격·대시.
 *  오른쪽 버튼은 엄지가 쉬는 모서리에서 부채꼴로 놓는다(CSS .pad-actions). 사격·대시는 한밤의 소동 중에만 보인다 */
export function createTouch(root: HTMLElement, openChat: () => void): TouchPad {
  const t = BALANCE.touch;
  const pad = document.createElement('div');
  pad.id = 'pad';
  const stick = document.createElement('div');
  stick.id = 'stick';
  for (const [cls, ch] of [['up', '▲'], ['down', '▼'], ['left', '◀'], ['right', '▶']] as const) {
    const a = document.createElement('span');
    a.className = `arrow ${cls}`;
    a.textContent = ch;
    stick.appendChild(a);
  }
  const knob = document.createElement('div');
  knob.className = 'knob';
  stick.appendChild(knob);
  pad.appendChild(stick);
  const actions = document.createElement('div');
  actions.className = 'pad-actions';
  pad.appendChild(actions);
  root.appendChild(pad);

  let moveX = 0;
  let moveY = 0;
  let interact = false;
  let dash = false;
  let jump = false;
  let fire = false;
  let invite = false;
  let accept = false;
  let decline = false;
  let overview = false;

  const moveStick = (e: PointerEvent): void => {
    const r = stick.getBoundingClientRect();
    const max = r.width * MATH.half * t.knobFrac;
    let dx = e.clientX - (r.left + r.width * MATH.half);
    let dy = e.clientY - (r.top + r.height * MATH.half);
    const len = Math.hypot(dx, dy);
    if (len > max && len > 0) {
      dx = (dx / len) * max;
      dy = (dy / len) * max;
    }
    knob.style.transform = `translate(${dx}px, ${dy}px)`;
    const nx = dx / max;
    const ny = dy / max;
    const mag = Math.hypot(nx, ny);
    if (mag <= t.deadZone) {
      moveX = 0;
      moveY = 0;
      return;
    }
    const k = (mag - t.deadZone) / (1 - t.deadZone) / mag;
    moveX = nx * k;
    moveY = ny * k;
  };
  bindDrag(stick, {
    onMove: moveStick,
    onEnd: (): void => {
      moveX = 0;
      moveY = 0;
      knob.style.transform = '';
    },
  });

  const add = (key: 'act' | 'fire' | 'dash' | 'jump' | 'invite', opts: Parameters<typeof createButton>[2]): void => {
    const b = createButton(actions, '', opts);
    b.el.dataset.k = key;
    onLang(() => b.setLabel(tr().touch[key]));
  };
  add('act', { onTap: () => (interact = true) });
  add('fire', { onHold: (held) => (fire = held) });
  add('dash', { onTap: () => (dash = true) });
  add('jump', { onTap: () => (jump = true) });
  add('invite', { onTap: () => (invite = true) });

  // 더보기(⋯): 같이 타기 · 수락/거절 · 전체 보기 · 대화. 평소엔 접어 둬서 화면이 깔끔하다
  const menu = document.createElement('div');
  menu.className = 'pad-menu';
  menu.hidden = true;
  const toggle = createButton(actions, '⋯', { onTap: () => (menu.hidden = !menu.hidden) });
  toggle.el.dataset.k = 'more';
  const close = (): void => {
    menu.hidden = true;
  };
  const item = (key: 'accept' | 'decline' | 'overview' | 'chat', run: () => void): void => {
    const b = createButton(menu, '', {
      onTap: () => {
        run();
        close();
      },
    });
    b.el.className = 'pad-btn menu-item';
    onLang(() => b.setLabel(tr().touch[key]));
  };
  item('accept', () => (accept = true));
  item('decline', () => (decline = true));
  item('overview', () => (overview = true));
  item('chat', openChat);
  pad.appendChild(menu);

  return {
    read(): Intent {
      const out: Intent = { ...noIntent(), moveX, moveY, interact, dash, jump, fire, invite, accept, decline, overview, noBounce: true };
      interact = false;
      dash = false;
      jump = false;
      invite = false;
      accept = false;
      decline = false;
      overview = false;
      return out;
    },
    attachPrompt(el: HTMLElement): void {
      bindTap(el, () => (interact = true));
    },
  };
}
