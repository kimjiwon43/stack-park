// 입력 의도(키보드 → 게임). DOM 은 ui/input.ts 만 안다.
import type { Phase } from './dayCycle';

export interface Intent {
  /** 화면 기준 이동 -1..1 (x: 오른쪽, y: 아래) */
  moveX: number;
  moveY: number;
  /** -1(Q) .. 1(E) */
  rotate: number;
  /** 이번 프레임에 눌림(엣지) */
  interact: boolean;
  skipTime: boolean;
  /** C: 지금 앞의 놀이기구를 같이 타자고 요청 */
  invite: boolean;
  /** Y: 같이타기 요청 수락 */
  accept: boolean;
  /** N: 같이타기 요청 거절 */
  decline: boolean;
  /** F: 공원 전체 보기(퍼레이드 관람) 토글 */
  overview: boolean;
  /** Z: 한밤의 소동 시작·모드 켜기/끄기 */
  zombie: boolean;
  /** Shift: 한밤의 소동 중 별사탕 대시 */
  dash?: boolean;
  /** J: 방방 점프(빈 공간에서는 Space 도 점프) */
  jump?: boolean;
  /** 모바일 메뉴: 시간대를 바로 고른다(낮·노을·저녁). 저녁은 좀비 없이 시작한다 */
  phase?: Phase;
  /** 모바일 「타기/받기」: 빈 곳에서는 점프하지 않는다(점프는 따로 버튼) */
  noBounce?: boolean;
  /** X / K / 마우스 클릭: 직접 발사 — 눌러야만 나간다(가까운 좀비가 있으면 그쪽, 없으면 바라보는 방향) */
  fire?: boolean;
}

/** 누르고 있는 입력만 남긴다(한 프레임을 나눠 계산할 때 둘째 조각부터) */
export const heldOnly = (i: Intent): Intent => ({ ...noIntent(), moveX: i.moveX, moveY: i.moveY, rotate: i.rotate, ...(i.fire ? { fire: true } : {}) });

export const noIntent = (): Intent => ({
  moveX: 0,
  moveY: 0,
  rotate: 0,
  interact: false,
  skipTime: false,
  invite: false,
  accept: false,
  decline: false,
  overview: false,
  zombie: false,
  dash: false,
  jump: false,
  fire: false,
});
