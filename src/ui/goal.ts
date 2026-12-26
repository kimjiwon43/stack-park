// 「다음 할 일」 알림판: 위쪽 가운데 작은 띠 하나 + 갈 곳 위에 뜨는 화살표. 누르면 다른 할 일로 넘긴다.
// 무엇을 권할지는 systems/goal.ts 가 정한다. 소동 중·창이 열린 동안에는 숨는다.
import { GOAL } from '../config/goal';
import { MATH } from '../config/balance';
import { REWARDS, STAMPS, type StampId } from '../config/stamps';
import { onLang, tr } from '../i18n';
import type { Renderer } from '../render/renderer';
import { headingTo, isNightGoal, pickGoal, type Goal, type GoalPlace } from '../systems/goal';
import { holdsSnack, type Game } from '../world/game';
import { PARK } from '../world/layout';
import { createButton } from './Button';
import { stampName, type StampBook } from './stampBook';

export interface GoalBar {
  /** show=false 면 띠를 숨긴다(튜토리얼 중). lead 는 튜토리얼이 가리키는 곳 */
  update(g: Game, r: Renderer, show: boolean, lead: GoalPlace | null): void;
}

export interface GoalOptions {
  book: StampBook;
  click(): void;
}

export function createGoalBar(root: HTMLElement, opts: GoalOptions): GoalBar {
  const { book } = opts;
  const skipped = new Set<StampId>();
  let goal: Goal | null = null;
  let sig = '';

  const btn = createButton(root, '', {
    onTap: () => {
      if (!goal) return;
      opts.click();
      skipped.add(goal.id);
      goal = null;
    },
  }, 'small');
  btn.el.id = 'goal';
  btn.el.hidden = true;
  const part = (cls: string): HTMLSpanElement => {
    const e = document.createElement('span');
    e.className = cls;
    btn.el.appendChild(e);
    return e;
  };
  const arrow = part('goal-arrow');
  const text = part('goal-text');
  const next = part('goal-next');
  arrow.textContent = '⬆';
  next.textContent = '↻';
  arrow.setAttribute('aria-hidden', 'true');
  next.setAttribute('aria-hidden', 'true');
  const main = document.createElement('b');
  const sub = document.createElement('small');
  text.append(main, sub);

  const mark = document.createElement('div');
  mark.id = 'goalMark';
  mark.hidden = true;
  mark.textContent = '▼';
  root.appendChild(mark);

  onLang(() => {
    sig = '';
  });

  /** 띠 아랫줄: 소동 안내 → 다음 선물까지 → 오늘의 할 일 */
  const subText = (id: StampId | null): string => {
    const t = tr().goal;
    if (id && isNightGoal(id)) return t.mayhemHow;
    const daily = book.daily();
    if (id && daily.left.includes(id)) return t.today(daily.total - daily.left.length, daily.total);
    const n = book.got().size;
    const gift = REWARDS.find((r) => r.at > n);
    return gift ? t.toGift(tr().book.rewardNames[gift.id], gift.at - n) : '';
  };

  const place = (el: HTMLElement, g: Game, r: Renderer, to: GoalPlace | null): void => {
    const p = to ? r.project(g, to.x, to.y, GOAL.markLift) : null;
    const m = GOAL.markMargin;
    const on = p !== null && p.x > m && p.y > m * MATH.two && p.x < window.innerWidth - m && p.y < window.innerHeight - m;
    el.hidden = !on;
    if (on) {
      el.style.left = `${p.x}px`;
      el.style.top = `${p.y}px`;
    }
  };

  return {
    update(g, r, show, lead) {
      const free = g.zombie.flow.mode === 'off' && g.titleZoom <= 0;
      const walking = g.mode.kind === 'walking';
      if (!free || !show) {
        btn.setHidden(true);
        document.body.classList.remove('goal-mayhem');
        place(mark, g, r, free && walking ? lead : null);
        return;
      }
      const p = g.player;
      const daily = book.daily();
      const ctx = {
        x: p.x,
        y: p.y,
        phase: g.cycle.phase,
        online: g.netOn,
        parade: g.paradeMembers[0] ?? null,
        snack: holdsSnack(g),
        feed: g.feed,
        got: book.got(),
        daily: daily.left,
        skipped,
        places: PARK.interactables,
      };
      goal = pickGoal(ctx, goal?.id ?? null);
      if (!goal && skipped.size > 0) {
        // 한 바퀴 다 넘겼으면 처음부터 다시 권한다
        skipped.clear();
        goal = pickGoal(ctx, null);
      }
      const to = goal?.place ?? null;
      const d = to ? Math.hypot(to.x - p.x, to.y - p.y) : 0;
      const steps = to && walking && d > (to.reach ?? 0) ? Math.max(1, Math.round((d - (to.reach ?? 0)) / GOAL.stepLen)) : 0;
      const riding = g.mode.kind === 'riding';
      const key = `${goal?.id ?? ''}|${steps}|${riding}|${book.got().size}|${daily.left.length}`;
      if (key !== sig) {
        sig = key;
        const t = tr().goal;
        const def = STAMPS.find((s) => s.id === goal?.id);
        main.textContent = riding ? t.riding : def ? `${def.icon} ${stampName(def)[1]}${steps > 0 ? ` · ${t.steps(steps)}` : ''}` : t.allDone(STAMPS.length === book.got().size);
        sub.textContent = subText(goal?.id ?? null);
        sub.hidden = sub.textContent.length === 0;
        btn.el.setAttribute('aria-label', `${t.label}: ${main.textContent}`);
        next.hidden = !goal || riding;
        arrow.hidden = steps === 0;
      }
      if (to && steps > 0) arrow.style.transform = `rotate(${headingTo(p.x, p.y, g.camera.yaw, to)}rad)`;
      btn.setHidden(false);
      document.body.classList.toggle('goal-mayhem', goal !== null && isNightGoal(goal.id));
      place(mark, g, r, walking ? to : null);
    },
  };
}
