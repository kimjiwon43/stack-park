// 튜토리얼: 플레이 속 단계식 안내(tutorial-required). 하단 띠(말풍선) + 단계 점 + 건너뛰기 + 깜빡이는 링. 다시 보기는 설정 창.
// 게임은 멈추지 않는다. 완료는 게임 이벤트(bus)·이동 거리로 판정한다. 첫 실행에만 자동 시작하고, 끝내거나 건너뛰면 저장한다(G-16).
// 위쪽은 순수 상태 기계(테스트 대상), 아래쪽이 DOM. 탭·클릭은 Button.ts 만 받는다(G-11), 색은 CSS 변수만(G-07).
import { BALANCE } from '../config/balance';
import { TUTORIAL_STEPS, type TutorialStep, type TutorialStepId } from '../config/tutorial';
import { onLang, tr } from '../i18n';
import type { Game, GameEvent, RideState } from '../world/game';
import { headingTo, type GoalPlace } from '../systems/goal';
import { createButton, type PadButton } from './Button';

// ── 상태 기계(DOM 없음) ──────────────────────────────

export interface TutorialRun {
  /** 현재 단계 번호. TUTORIAL_STEPS.length 이면 모두 끝(축하 중) */
  index: number;
  /** 현재 단계에서 걸은 거리 */
  moved: number;
  /** 축하 문구가 남은 시간(초). 0 이하이면 끝 */
  celebrate: number;
  /** 읽고 닫는 단계를 띄워 둔 시간(초) */
  shown: number;
}

export const createRun = (): TutorialRun => ({ index: 0, moved: 0, celebrate: 0, shown: 0 });

export const currentStep = (run: TutorialRun): TutorialStep | null => TUTORIAL_STEPS[run.index] ?? null;

/** 모든 단계를 마치고 축하까지 끝났다 */
export const runFinished = (run: TutorialRun): boolean => run.index >= TUTORIAL_STEPS.length && run.celebrate <= 0;

const advance = (run: TutorialRun): void => {
  run.index += 1;
  run.moved = 0;
  run.shown = 0;
  if (run.index >= TUTORIAL_STEPS.length) run.celebrate = BALANCE.tutorial.celebrateSec;
};

/** 게임 이벤트가 현재 단계의 완료 조건이면 다음으로. 넘어갔으면 true */
export function feedEvent(run: TutorialRun, type: GameEvent['type']): boolean {
  const step = currentStep(run);
  if (!step || step.done.kind !== 'event' || step.done.event !== type) return false;
  advance(run);
  return true;
}

/** 걸은 거리를 더한다. 순간이동(한 프레임에 너무 멂)은 세지 않는다 */
export function feedMove(run: TutorialRun, dist: number): boolean {
  const step = currentStep(run);
  if (!step || step.done.kind !== 'move' || dist > BALANCE.tutorial.moveJumpMax) return false;
  run.moved += dist;
  if (run.moved < BALANCE.tutorial.moveDistance) return false;
  advance(run);
  return true;
}

/** 「알겠어요」 탭: 탭으로 닫는 단계만 넘긴다 */
export function feedTap(run: TutorialRun): boolean {
  const step = currentStep(run);
  if (!step || step.done.kind !== 'tap') return false;
  advance(run);
  return true;
}

/** 읽고 닫는 단계는 오래 두면 스스로 넘어간다 */
export function feedWait(run: TutorialRun, dtSec: number): boolean {
  if (currentStep(run)?.done.kind !== 'tap') return false;
  run.shown += dtSec;
  return run.shown >= BALANCE.tutorial.tapAutoSec && feedTap(run);
}

export function tickRun(run: TutorialRun, dtSec: number): void {
  if (run.index >= TUTORIAL_STEPS.length && run.celebrate > 0) run.celebrate -= dtSec;
}

// ── 저장(버전 + 읽을 때 검사, G-16) ───────────────────

export const serializeTutorial = (done: boolean): string => JSON.stringify({ v: BALANCE.tutorial.storageVersion, done });

/** 형식·버전이 맞지 않으면 "아직 안 봄"(false) 으로 시작한다 */
export function parseTutorialDone(raw: string | null): boolean {
  if (raw === null) return false;
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return false;
  }
  if (typeof data !== 'object' || data === null) return false;
  const rec = data as Record<string, unknown>;
  return rec['v'] === BALANCE.tutorial.storageVersion && rec['done'] === true;
}

export function loadTutorialDone(): boolean {
  if (typeof localStorage === 'undefined') return false;
  return parseTutorialDone(localStorage.getItem(BALANCE.tutorial.storageKey));
}

export function saveTutorialDone(): void {
  if (typeof localStorage === 'undefined') return;
  localStorage.setItem(BALANCE.tutorial.storageKey, serializeTutorial(true));
}

/** 가장 가까운 놀이기구의 이름과 화면에서의 방향(라디안, 0 = 위, 시계 방향). 카메라가 돌아가 있으면 그만큼 되돌린다 */
export function rideGuide(px: number, py: number, yaw: number, rides: readonly Pick<RideState, 'kind' | 'x' | 'y'>[]): { label: string; rad: number; x: number; y: number } | null {
  let best: Pick<RideState, 'kind' | 'x' | 'y'> | null = null;
  let bestD = Infinity;
  for (const r of rides) {
    const d = Math.hypot(r.x - px, r.y - py);
    if (d < bestD) {
      best = r;
      bestD = d;
    }
  }
  if (!best) return null;
  return { label: tr().rides[best.kind], rad: headingTo(px, py, yaw, best), x: best.x, y: best.y };
}

// ── DOM ────────────────────────────────────────────

export interface Tutorial {
  /** 플레이가 시작됐다(타이틀을 닫은 뒤). 첫 실행이면 튜토리얼 시작, 아니면 「?」 만 보인다 */
  begin(): void;
  /** 설정의 「다시 보기」: 처음부터 */
  replay(): void;
  /** 게임 이벤트(bus '*') */
  onEvent(e: GameEvent): void;
  /** 매 프레임: 이동 판정, 한밤의 소동·온라인 중 숨김 */
  update(g: Game, dtSec: number): void;
  /** 안내가 진행 중인가 */
  active(): boolean;
  /** 배우는 단계가 떠 있어 「다음 할 일」을 아직 숨겨야 하는가 */
  guiding(): boolean;
  /** 지금 가리키는 놀이기구 */
  target(): GoalPlace | null;
}

export interface TutorialOptions {
  touch: boolean;
  /** 버튼 눌림 소리 훅 */
  onClick?: () => void;
  /** 단계를 마치거나 건너뛸 때(플레이 지표) */
  onStep?: (step: TutorialStepId, result: 'done' | 'skip') => void;
}

export function createTutorial(root: HTMLElement, opts: TutorialOptions): Tutorial {
  const mode = opts.touch ? 'touch' : 'desktop';
  const box = document.createElement('div');
  box.id = 'tutorial';
  box.hidden = true;
  box.setAttribute('role', 'status');
  const dots = document.createElement('div');
  dots.className = 'tut-dots';
  const text = document.createElement('div');
  text.className = 'tut-text';
  const guide = document.createElement('div');
  guide.className = 'tut-guide';
  const arrow = document.createElement('span');
  arrow.className = 'tut-arrow';
  arrow.textContent = '⬆';
  arrow.setAttribute('aria-hidden', 'true');
  const guideText = document.createElement('span');
  guide.append(arrow, guideText);
  guide.hidden = true;
  const row = document.createElement('div');
  row.className = 'tut-row';
  box.append(dots, text, guide, row);
  root.appendChild(box);

  let run: TutorialRun | null = null;
  let ready = false;
  let suppressed = false;
  let sig = '';
  let ringed: Element[] = [];
  let lead: GoalPlace | null = null;
  let lastX = Number.NaN;
  let lastY = Number.NaN;

  const finish = (): void => {
    run = null;
    saveTutorialDone();
    sig = '';
    render();
  };
  const click = (): void => opts.onClick?.();
  /** 단계를 넘기는 시도. 넘어갔으면 알리고 다시 그린다 */
  const step = (feed: (r: TutorialRun) => boolean): void => {
    const at = run && currentStep(run);
    if (!run || !at || !feed(run)) return;
    opts.onStep?.(at.id, 'done');
    render();
  };
  const skipBtn: PadButton = createButton(row, '', {
    onTap: () => {
      click();
      const at = run && currentStep(run);
      if (at) opts.onStep?.(at.id, 'skip');
      finish();
    },
  }, 'small');
  skipBtn.el.classList.add('tut-skip');
  const okBtn: PadButton = createButton(row, '', {
    onTap: () => {
      click();
      step(feedTap);
    },
  }, 'small');
  okBtn.el.classList.add('tut-ok');

  const setRings = (selector: string | null): void => {
    for (const el of ringed) el.classList.remove('tut-ring');
    ringed = selector ? Array.from(document.querySelectorAll(selector)) : [];
    for (const el of ringed) el.classList.add('tut-ring');
  };

  function render(): void {
    const shown = run !== null && !suppressed;
    const step = run ? currentStep(run) : null;
    const key = `${shown}|${run?.index ?? -1}|${(run?.celebrate ?? 0) > 0}`;
    if (key === sig) return;
    sig = key;
    box.hidden = !shown;
    if (!run || !shown) {
      setRings(null);
      return;
    }
    const total = TUTORIAL_STEPS.length;
    const at = run.index;
    box.classList.toggle('celebrate', step === null);
    if (step) {
      dots.textContent = TUTORIAL_STEPS.map((_, i) => (i < at ? '●' : i === at ? '◉' : '○')).join(' ');
      dots.setAttribute('aria-label', tr().tutorial.stepOf(at + 1, total));
      text.textContent = tr().tutorial.steps[step.id][mode];
      okBtn.setHidden(step.done.kind !== 'tap');
      skipBtn.setHidden(false);
      setRings(step.focus[mode]);
    } else {
      dots.textContent = TUTORIAL_STEPS.map(() => '●').join(' ');
      text.textContent = tr().tutorial.finish;
      okBtn.setHidden(true);
      skipBtn.setHidden(true);
      setRings(null);
    }
  }

  const start = (): void => {
    run = createRun();
    lastX = Number.NaN;
    sig = '';
    render();
  };

  const api: Tutorial = {
    begin() {
      ready = true;
      if (!loadTutorialDone()) start();
      else render();
    },
    replay() {
      if (!ready) return;
      start();
    },
    onEvent(e) {
      if (!run || suppressed) return;
      step((r) => feedEvent(r, e.type));
    },
    update(g, dtSec) {
      const off = g.zombie.flow.mode !== 'off' || g.netOn;
      if (off !== suppressed) {
        suppressed = off;
        lastX = Number.NaN;
        render();
      }
      lead = null;
      if (!run || suppressed) return;
      step((r) => feedWait(r, dtSec));
      if (!Number.isNaN(lastX)) step((r) => feedMove(r, Math.hypot(g.player.x - lastX, g.player.y - lastY)));
      const near = currentStep(run)?.guide && g.mode.kind === 'walking' ? rideGuide(g.player.x, g.player.y, g.camera.yaw, g.rides) : null;
      lead = near;
      guide.hidden = near === null;
      if (near) {
        arrow.style.transform = `rotate(${near.rad}rad)`;
        guideText.textContent = tr().tutorial.nearRide(near.label);
      }
      lastX = g.player.x;
      lastY = g.player.y;
      if (run.index >= TUTORIAL_STEPS.length) {
        tickRun(run, dtSec);
        if (runFinished(run)) finish();
      }
    },
    active: () => run !== null && !suppressed,
    guiding: () => run !== null && !suppressed && currentStep(run) !== null && currentStep(run)?.done.kind !== 'tap',
    target: () => lead,
  };
  onLang(() => {
    skipBtn.setLabel(tr().tutorial.skip);
    okBtn.setLabel(tr().tutorial.next);
    sig = '';
    render();
  });
  return api;
}
