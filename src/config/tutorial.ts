// 튜토리얼 단계 표(tutorial-required). 플레이 속에서 해 보면 다음 단계로 넘어간다.
// 완료 조건은 게임 이벤트(GameEvent['type']) 또는 이동 거리·탭이다. 수치는 balance.ts 의 tutorial 절.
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
  readonly text: PerInput<string>;
  readonly done: TutorialDone;
  /** 깜빡이는 링을 줄 요소의 CSS 선택자(없으면 링 없음) */
  readonly focus: PerInput<string | null>;
  /** true 면 가장 가까운 놀이기구의 방향과 이름을 함께 보여 준다 */
  readonly guide?: true;
}

export const TUTORIAL_STEPS: readonly TutorialStep[] = [
  {
    id: 'move',
    text: { desktop: 'WASD 또는 방향키로 걸어 보세요', touch: '왼쪽 아래 조이스틱을 밀어 걸어 보세요' },
    done: { kind: 'move' },
    focus: { desktop: null, touch: '#stick' },
  },
  {
    id: 'phase',
    text: {
      desktop: '위쪽 「오전·노을·저녁」 버튼(또는 1·2·3 키)으로 시간대를 바꿔 보세요. 저녁엔 퍼레이드와 불꽃놀이가 열려요',
      touch: '위쪽 「오전·노을·저녁」 버튼을 눌러 보세요. 저녁엔 퍼레이드와 불꽃놀이가 열려요',
    },
    done: { kind: 'event', event: 'phase' },
    focus: { desktop: '#tsel .pad-btn', touch: '#tsel .pad-btn' },
  },
  {
    id: 'board',
    text: {
      desktop: '놀이기구 가까이 가서 Space 로 타 보세요. 내릴 때도 Space 예요',
      touch: '놀이기구 가까이 가서 오른쪽 아래 「타기」 버튼을 눌러 보세요. 내릴 때도 같은 버튼이에요',
    },
    done: { kind: 'event', event: 'board' },
    guide: true,
    focus: { desktop: '#prompt', touch: '.pad-btn[data-k="act"]' },
  },
  {
    id: 'partyJoin',
    text: {
      desktop: '방문객에게 다가가 C 키로 「같이 탈래요?」 동행을 모아 보세요. 동행은 몇 명이든 모을 수 있지만 놀이기구 정원만큼만 탈 수 있어요',
      touch: '방문객에게 다가가 「같이 탈래요?」 버튼을 눌러 동행을 모아 보세요. 동행은 몇 명이든 모을 수 있지만 놀이기구 정원만큼만 탈 수 있어요',
    },
    done: { kind: 'event', event: 'partyJoin' },
    focus: { desktop: null, touch: '.pad-btn[data-k="invite"]' },
  },
  {
    id: 'partyBoard',
    text: {
      desktop: '동행과 함께 놀이기구에 다가가 Space 로 같이 타 보세요',
      touch: '동행과 함께 놀이기구에 다가가 「타기」 버튼으로 같이 타 보세요',
    },
    done: { kind: 'event', event: 'partyBoard' },
    guide: true,
    focus: { desktop: '#prompt', touch: '.pad-btn[data-k="act"]' },
  },
  {
    id: 'extras',
    text: {
      desktop: '푸드트럭에서 간식도 사 먹어 보세요. 「한밤의 소동」 버튼은 게임 속 좀비 모드예요',
      touch: '푸드트럭에서 간식도 사 먹어 보세요. 「한밤의 소동」 버튼은 게임 속 좀비 모드예요',
    },
    done: { kind: 'tap' },
    focus: { desktop: '#zstart', touch: '#zstart' },
  },
];

export const TUTORIAL_TEXT = {
  skip: '건너뛰기',
  next: '알겠어요',
  replay: '튜토리얼 다시 보기',
  nearRide: (label: string): string => `가까운 놀이기구: ${label}`,
  replayMark: '?',
  finish: '🎉 튜토리얼 끝! 이제 마음껏 놀아 보세요',
  /** 단계 점 읽기용: "2 / 6" */
  stepOf: (n: number, total: number): string => `${n} / ${total}`,
} as const;
