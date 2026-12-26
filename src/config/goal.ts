// 「다음 할 일」과 「오늘의 할 일」 수치 표. 규칙은 systems/goal.ts·systems/daily.ts, 글은 i18n 의 goal.

export const GOAL = {
  /** 도장이 이만큼 모이면(첫 선물) 한밤의 소동을 권한다 */
  mayhemAt: 4,
  /** 지금 목표보다 이만큼 배로 가까운 곳이 있을 때만 바꾼다(화살표가 흔들리지 않게) */
  stickRatio: 2.5,
  /** 화면에 보여 줄 거리: 월드 단위 → 걸음 */
  stepLen: 10,
  /** 월드에 띄우는 화살표 높이(복셀)와 화면 가장자리 여백(px) */
  markLift: 30,
  markMargin: 40,
} as const;

export const DAILY = {
  key: 'stack-park.daily',
  version: 1,
  /** 하루 할 일 수: 놀이기구 2 + 그 밖의 것 1 */
  rides: 2,
  others: ['cottonCandy', 'iceCream', 'balloon', 'meal', 'snack', 'deer', 'sheep', 'goat', 'feed', 'friend'],
  /** 다 했을 때 터지는 불꽃 수 */
  shells: 10,
  /** 월·일 자릿수 */
  pad: 2,
  /** 날짜 글자를 씨앗 숫자로 바꾸는 곱수 */
  hashMul: 31,
} as const;

/** 한밤의 소동 최고 기록 저장(G-16) */
export const MAYHEM_BEST = { key: 'stack-park.mayhem', version: 1 } as const;
