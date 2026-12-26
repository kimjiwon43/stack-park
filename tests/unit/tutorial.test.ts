import { describe, expect, it } from 'vitest';
import { BALANCE } from '../../src/config/balance';
import { en } from '../../src/i18n/en';
import { ko } from '../../src/i18n/ko';
import { TUTORIAL_STEPS, type TutorialStepId } from '../../src/config/tutorial';
import {
  createRun,
  currentStep,
  feedEvent,
  feedMove,
  feedTap,
  feedWait,
  parseTutorialDone,
  rideGuide,
  runFinished,
  serializeTutorial,
  tickRun,
} from '../../src/ui/tutorial';
import type { GameEvent } from '../../src/world/game';

// GameEvent 의 모든 type 키. 새 이벤트가 생기면 이 표가 컴파일 오류를 내서 알려 준다(G-22)
const EVENT_TYPES: Record<GameEvent['type'], true> = {
  phase: true, paradeStart: true, paradeEnd: true, paradeShow: true, fireworkLaunch: true, fireworkBurst: true,
  board: true, seated: true, alight: true, landed: true, stand: true, order: true, eat: true, pet: true, feed: true, bump: true,
  netInvite: true, netAccept: true, netDecline: true, partyJoin: true, partyBoard: true, notice: true,
  zombieStart: true, waveStart: true, zombieHit: true, purify: true, playerHurt: true, faint: true, revive: true, ultimate: true,
  bossSpawn: true, bossStomp: true, dawn: true, dash: true, pickup: true, fever: true, relight: true, crit: true, rescue: true, rideSave: true, twist: true,
};

describe('튜토리얼 단계 표', () => {
  it('단계는 3~7개이고 id 가 겹치지 않는다', () => {
    expect(TUTORIAL_STEPS.length).toBeGreaterThanOrEqual(3);
    expect(TUTORIAL_STEPS.length).toBeLessThanOrEqual(7);
    expect(new Set(TUTORIAL_STEPS.map((s) => s.id)).size).toBe(TUTORIAL_STEPS.length);
  });

  it('핵심 행동(걷기·타기·시간대)까지 닿는다', () => {
    const ids: TutorialStepId[] = TUTORIAL_STEPS.map((s) => s.id);
    expect(ids).toEqual(expect.arrayContaining(['move', 'phase', 'board']));
  });

  it('이벤트로 끝나는 단계는 실제 GameEvent 키를 쓴다', () => {
    for (const s of TUTORIAL_STEPS) {
      if (s.done.kind === 'event') expect(EVENT_TYPES[s.done.event], `${s.id}: ${s.done.event}`).toBe(true);
    }
  });

  it('모든 단계에 데스크톱·터치 안내문이 따로 있다', () => {
    for (const table of [ko, en]) {
      for (const s of TUTORIAL_STEPS) {
        expect(table.tutorial.steps[s.id].desktop.length).toBeGreaterThan(0);
        expect(table.tutorial.steps[s.id].touch.length).toBeGreaterThan(0);
      }
    }
    const move = ko.tutorial.steps.move;
    expect(move.desktop).toMatch(/WASD/);
    expect(move.touch).toMatch(/조이스틱/);
    expect(move.touch).not.toBe(move.desktop);
  });
});

/** 한 프레임에 1 씩 걸어서 1단계를 끝낸다 */
const walkAll = (run: ReturnType<typeof createRun>): boolean => {
  for (let i = 0; i < BALANCE.tutorial.moveDistance; i++) if (feedMove(run, 1)) return true;
  return false;
};

describe('튜토리얼 진행', () => {
  it('걷기 → 타기 → 시간대 → 안내 닫기 순서로 끝난다', () => {
    const run = createRun();
    expect(currentStep(run)?.id).toBe('move');
    expect(feedEvent(run, 'partyJoin')).toBe(false); // 다른 이벤트는 무시
    expect(walkAll(run)).toBe(true);
    expect(feedEvent(run, 'board')).toBe(true);
    expect(feedEvent(run, 'phase')).toBe(true);
    expect(currentStep(run)?.id).toBe('extras');
    expect(feedEvent(run, 'phase')).toBe(false); // 탭으로 닫는 단계는 이벤트로 안 끝난다
    expect(feedTap(run)).toBe(true);
    expect(currentStep(run)).toBeNull();
    expect(runFinished(run)).toBe(false); // 축하 중
    tickRun(run, BALANCE.tutorial.celebrateSec + 1);
    expect(runFinished(run)).toBe(true);
  });

  it('조금씩 걸어도 거리가 쌓이고, 순간이동은 세지 않는다', () => {
    const run = createRun();
    expect(feedMove(run, BALANCE.tutorial.moveJumpMax + 1)).toBe(false);
    expect(run.moved).toBe(0);
    let done = false;
    for (let i = 0; i < BALANCE.tutorial.moveDistance && !done; i++) done = feedMove(run, 1);
    expect(done).toBe(true);
  });

  it('읽고 닫는 단계는 누르지 않아도 시간이 지나면 넘어간다', () => {
    const run = createRun();
    expect(feedWait(run, BALANCE.tutorial.tapAutoSec)).toBe(false); // 걷기 단계는 기다린다고 넘어가지 않는다
    walkAll(run);
    feedEvent(run, 'board');
    feedEvent(run, 'phase');
    expect(feedWait(run, BALANCE.tutorial.tapAutoSec - 1)).toBe(false);
    expect(feedWait(run, 1)).toBe(true);
    expect(currentStep(run)).toBeNull();
  });

  it('탭은 탭 단계에서만 통한다', () => {
    const run = createRun();
    expect(feedTap(run)).toBe(false);
  });
});

describe('튜토리얼 저장(G-16)', () => {
  it('저장한 뒤에는 다시 띄우지 않는다', () => {
    expect(parseTutorialDone(serializeTutorial(true))).toBe(true);
  });
  it('저장이 없거나 깨졌거나 버전이 다르면 처음으로 본다', () => {
    expect(parseTutorialDone(null)).toBe(false);
    expect(parseTutorialDone('not json')).toBe(false);
    expect(parseTutorialDone('"x"')).toBe(false);
    expect(parseTutorialDone(JSON.stringify({ v: BALANCE.tutorial.storageVersion + 1, done: true }))).toBe(false);
    expect(parseTutorialDone(JSON.stringify({ v: BALANCE.tutorial.storageVersion, done: 'yes' }))).toBe(false);
    expect(parseTutorialDone(serializeTutorial(false))).toBe(false);
  });
});

describe('건너뛰기·다시 보기', () => {
  it('다시 보기는 처음 단계부터 새로 시작한다(run 을 새로 만든다)', () => {
    const run = createRun();
    walkAll(run);
    expect(currentStep(run)?.id).toBe('board');
    const again = createRun();
    expect(currentStep(again)?.id).toBe('move');
    expect(again.moved).toBe(0);
  });
});

describe('안내 문구와 길 안내', () => {
  it('퍼레이드는 저녁이라고 알려 준다(parade.ts 는 밤에만 연다)', () => {
    const phase = ko.tutorial.steps.phase;
    for (const t of [phase.desktop, phase.touch]) {
      expect(t).toMatch(/저녁엔 퍼레이드/);
      expect(t).not.toMatch(/노을엔 퍼레이드/);
    }
  });

  it('가장 가까운 놀이기구를 화면 방향으로 가리킨다', () => {
    const rides = [
      { kind: 'ferris', x: 100, y: 0 },
      { kind: 'carousel', x: 0, y: -50 },
    ] as const;
    expect(rideGuide(0, 0, 0, rides)?.rad).toBeCloseTo(0);
    expect(rideGuide(90, 0, 0, rides)?.rad).toBeCloseTo(Math.PI / 2);
    // 카메라를 90도 돌리면 위쪽(-y) 물체는 화면 왼쪽(-90도)에 보인다
    expect(rideGuide(0, 0, Math.PI / 2, rides)?.rad).toBeCloseTo(-Math.PI / 2);
    expect(rideGuide(0, 0, 0, [])).toBeNull();
  });
});
