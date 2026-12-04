// 입력 의도(키보드 → 게임). DOM 은 ui/input.ts 만 안다.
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
}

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
});
