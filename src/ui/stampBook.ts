// 스탬프북: 게임 이벤트에 도장을 찍고(systems/stamps), 진행 칩·책 화면·선물 착용을 보여 준다.
import { BALANCE, MATH } from '../config/balance';
import { PALETTE } from '../config/palette';
import { REWARDS, STAMPS, STAMP_STORAGE, type StampDef, type StampGroup, type StampId } from '../config/stamps';
import { onLang, tr } from '../i18n';
import { DAILY } from '../config/goal';
import { dailyLeft, dailyTasks, dayKey, feedDaily, parseDaily, rollDay, serializeDaily } from '../systems/daily';
import { queueFinale } from '../systems/fireworks';
import { pop } from '../systems/particles';
import { collect, lookOf, parseStamps, serializeStamps, stampsFor, toggleReward, unlocked } from '../systems/stamps';
import type { Game, GameEvent } from '../world/game';
import { createButton } from './Button';
import { createPanel, type Panel } from './panel';
import type { Toasts } from './toasts';

export interface StampBook {
  readonly panel: Panel;
  onEvent(e: GameEvent): void;
  /** 매 프레임: 퍼레이드를 가까이서 봤는지 */
  update(g: Game): void;
  got(): ReadonlySet<StampId>;
  /** 오늘의 할 일: 남은 것과 전체 수 */
  daily(): { readonly left: readonly StampId[]; readonly total: number };
  /** 시작 화면에 띄울 한 줄(처음 온 사람에게는 빈 글) */
  titleNote(): string;
}

export interface StampBookOptions {
  game: Game;
  toasts: Toasts;
  sfx(key: 'stamp' | 'dawn' | 'uiTap'): void;
  today(): Date;
}

export function stampName(d: StampDef): readonly [string, string] {
  const b = tr().book;
  if (d.group === 'rides') {
    const ride = tr().rides[d.id.slice('ride_'.length) as keyof ReturnType<typeof tr>['rides']];
    return [ride, b.rideHow(ride)];
  }
  const [name, how] = b.stamps[d.id as keyof typeof b.stamps];
  return [name ?? d.id, how ?? ''];
}

const div = (parent: HTMLElement, cls: string, text = ''): HTMLDivElement => {
  const e = document.createElement('div');
  e.className = cls;
  e.textContent = text;
  parent.appendChild(e);
  return e;
};

export function createStampBook(root: HTMLElement, corner: HTMLElement, opts: StampBookOptions): StampBook {
  const { game, toasts } = opts;
  const storage = typeof localStorage === 'undefined' ? null : localStorage;
  const state = parseStamps(storage?.getItem(STAMP_STORAGE.key) ?? null);
  const save = (): void => storage?.setItem(STAMP_STORAGE.key, serializeStamps(state));
  game.look = lookOf(state);
  const daily = parseDaily(storage?.getItem(DAILY.key) ?? null, dayKey(opts.today()));
  const saveDaily = (): void => storage?.setItem(DAILY.key, serializeDaily(daily));
  let left = dailyLeft(daily);
  const total = dailyTasks(daily.day).length;
  const defOf = (id: StampId): StampDef | undefined => STAMPS.find((d) => d.id === id);

  const chip = createButton(corner, '', { onTap: () => { opts.sfx('uiTap'); panel.toggle(); } }, 'small');
  chip.el.id = 'stampChip';

  const render = (): void => {
    const b = tr().book;
    panel.setText(b.title, b.close);
    const body = panel.body;
    body.textContent = '';
    div(body, 'book-progress', b.progress(state.got.size, STAMPS.length));
    div(div(body, 'book-bar'), 'book-fill').style.width = `${(state.got.size / STAMPS.length) * BALANCE.zombie.hud.percent}%`;
    // 오늘의 할 일
    div(body, 'book-group', b.today(total - left.length, total));
    const today = div(body, 'book-grid');
    for (const id of dailyTasks(daily.day)) {
      const d = defOf(id);
      if (!d) continue;
      const [name, how] = stampName(d);
      const cell = div(today, `cell${left.includes(id) ? '' : ' got'}`);
      div(cell, 'seal', d.icon);
      div(cell, 'cell-name', name);
      div(cell, 'cell-how', how);
    }
    div(body, 'book-note', left.length > 0 ? b.todayNote(daily.days) : b.todayDays(daily.days));
    // 선물
    div(body, 'book-group', b.rewards);
    const gifts = div(body, 'book-gifts');
    for (const r of REWARDS) {
      const open = unlocked(state, r.id);
      const card = div(gifts, `gift${open ? ' open' : ''}`);
      div(card, 'gift-icon', r.icon);
      div(card, 'gift-name', b.rewardNames[r.id]);
      if (!open) {
        div(card, 'gift-lock', b.locked(r.at));
        continue;
      }
      const on = state.worn.has(r.id);
      const btn = createButton(card, on ? b.worn : b.wear, {
        onTap: () => {
          opts.sfx('uiTap');
          toggleReward(state, r.id);
          game.look = lookOf(state);
          save();
          render();
        },
      }, 'small');
      btn.el.classList.toggle('cur', on);
      btn.el.dataset.gift = r.id;
    }
    // 도장
    for (const group of Object.keys(b.groups) as StampGroup[]) {
      div(body, 'book-group', b.groups[group]);
      const grid = div(body, 'book-grid');
      for (const d of STAMPS) {
        if (d.group !== group) continue;
        const got = state.got.has(d.id);
        const [name, how] = stampName(d);
        const cell = div(grid, `cell${got ? ' got' : ''}`);
        cell.dataset.stamp = d.id;
        div(cell, 'seal', d.icon);
        div(cell, 'cell-name', name);
        if (!got) div(cell, 'cell-how', how);
      }
    }
  };
  const panel = createPanel(root, 'book', render, () => opts.sfx('uiTap'));

  const label = (): void => chip.setLabel(tr().book.chip(state.got.size, STAMPS.length));
  onLang(() => {
    label();
    chip.el.setAttribute('aria-label', tr().book.title);
    if (panel.isOpen()) render();
  });

  window.addEventListener('keydown', (e) => {
    if (e.code === 'KeyB' && !e.repeat && !(e.target instanceof HTMLInputElement) && !document.body.classList.contains('title-open')) panel.toggle();
  });

  const stampNow = (id: StampId): void => {
    const res = collect(state, id);
    if (!res) return;
    const def = STAMPS.find((d) => d.id === id);
    if (!def) return;
    save();
    label();
    const b = tr().book;
    opts.sfx('stamp');
    const n = state.got.size;
    const gift = REWARDS.find((r) => r.at > n);
    toasts.stamp(b.stamped(stampName(def)[0], n, STAMPS.length), def.icon, gift && res.rewards.length === 0 ? tr().goal.toGift(b.rewardNames[gift.id], gift.at - n) : '');
    chip.el.classList.remove('bump');
    void chip.el.offsetWidth;
    chip.el.classList.add('bump');
    const p = game.player;
    pop(game.particles, game.rng, 'star', PALETTE.fxStar, p.x, p.y, p.lift + BALANCE.player.hopArc * MATH.two);
    if (res.rewards.length > 0) {
      game.look = lookOf(state);
      for (const r of REWARDS) if (res.rewards.includes(r.id)) toasts.stamp(b.unlocked(b.rewardNames[r.id]), r.icon, b.giftOn);
      pop(game.particles, game.rng, 'confetti', PALETTE.fxConfetti, p.x, p.y, p.lift);
    }
    if (res.completed) {
      opts.sfx('dawn');
      toasts.stamp(b.complete);
      queueFinale(game.fireworks, BALANCE.stamps.completeShells);
      pop(game.particles, game.rng, 'confetti', PALETTE.fxConfetti, p.x, p.y, p.lift);
      pop(game.particles, game.rng, 'heart', PALETTE.fxHeart, p.x, p.y, p.lift);
    }
  };

  const dailyNow = (id: StampId): void => {
    if (rollDay(daily, dayKey(opts.today()))) left = dailyLeft(daily);
    const res = feedDaily(daily, id);
    if (!res) return;
    left = dailyLeft(daily);
    saveDaily();
    if (!res.completed) return;
    const b = tr().book;
    opts.sfx('dawn');
    toasts.stamp(b.todayDone, '🎆', b.todayDays(daily.days));
    queueFinale(game.fireworks, DAILY.shells);
    pop(game.particles, game.rng, 'confetti', PALETTE.fxConfetti, game.player.x, game.player.y, game.player.lift);
  };

  return {
    panel,
    onEvent(e) {
      for (const id of stampsFor(e)) {
        stampNow(id);
        dailyNow(id);
      }
    },
    got: () => state.got,
    daily: () => ({ left, total }),
    titleNote() {
      if (state.got.size === 0) return '';
      const b = tr().book;
      const icons = left.map((id) => defOf(id)?.icon ?? '').join(' ');
      return left.length > 0 ? b.titleToday(icons, state.got.size, STAMPS.length) : b.titleDone(state.got.size, STAMPS.length);
    },
    update(g) {
      if (state.got.has('parade') || g.titleZoom > 0) return;
      const R = BALANCE.stamps.paradeNear;
      if (g.paradeMembers.some((m) => Math.hypot(m.x - g.player.x, m.y - g.player.y) <= R)) stampNow('parade');
    },
  };
}
