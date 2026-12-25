// 튜토리얼 단계 표(tutorial-required). 플레이 속에서 해 보면 다음 단계로 넘어간다.
// 완료 조건은 게임 이벤트(GameEvent['type']) 또는 이동 거리·탭이다. 수치는 balance.ts 의 tutorial 절, 글은 i18n 의 tutorial.steps.
import type { GameEvent } from '../world/game';

export type TutorialStepId = 'move' | 'phase' | 'board' | 'partyJoin' | 'partyBoard' | 'extras';

/** event: 그 이벤트가 오면 완료 / move: BALANCE.tutorial.moveDistance 만큼 걸으면 완료 / tap: 안내를 눌러 닫으면 완료 */
export type TutorialDone = { readonly kind: 'event'; readonly event: GameEvent['type'] } | { readonly kind: 'move' } | { readonly kind: 'tap' };

/** 조작 방식별 값 — 데스크톱은 키 이름, 터치는 화면 버튼 위치 */
export interface PerInput<T> {
  readonly desktop: T;
  readonly touch: T;
}

export interface TutorialStep {
  readonly id: TutorialStepId;
  readonly done: TutorialDone;
  /** 깜빡이는 링을 줄 요소의 CSS 선택자(없으면 링 없음) */
  readonly focus: PerInput<string | null>;
  /** true 면 가장 가까운 놀이기구의 방향과 이름을 함께 보여 준다 */
  readonly guide?: true;
}

export const TUTORIAL_STEPS: readonly TutorialStep[] = [
  { id: 'move', done: { kind: 'move' }, guide: true, focus: { desktop: null, touch: '#stick' } },
  // 걸은 다음 바로 타게 한다: 시간대부터 안내하면 먼저 타 버린 사람에게 타기를 또 시킨다
  { id: 'board', done: { kind: 'event', event: 'board' }, guide: true, focus: { desktop: '#prompt', touch: '.pad-btn[data-k="act"]' } },
  { id: 'phase', done: { kind: 'event', event: 'phase' }, focus: { desktop: '#tsel .pad-btn', touch: '#tsel .pad-btn' } },
  { id: 'partyJoin', done: { kind: 'event', event: 'partyJoin' }, focus: { desktop: null, touch: '.pad-btn[data-k="invite"]' } },
  { id: 'partyBoard', done: { kind: 'event', event: 'partyBoard' }, guide: true, focus: { desktop: '#prompt', touch: '.pad-btn[data-k="act"]' } },
  { id: 'extras', done: { kind: 'tap' }, focus: { desktop: '#stampChip', touch: '#stampChip' } },
];
