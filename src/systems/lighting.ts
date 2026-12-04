// 조명 상태: 시간대 목표 색으로 부드럽게 따라간다. 렌더는 이 값으로 multiply·가로등·별을 그린다.
import { BALANCE } from '../config/balance';
import { PALETTE } from '../config/palette';
import type { Phase } from './dayCycle';
import { ease } from './mathx';

export interface Light {
  /** multiply 색(RGB) */
  r: number;
  g: number;
  b: number;
  /** 가로등·발광 세기 0~1 */
  lamp: number;
  /** 별 세기 0~1 */
  stars: number;
  /** 노을·저녁 하늘 그라데이션 세기 0~1 */
  dusk: number;
  night: number;
}

const GRADE: Readonly<Record<Phase, readonly number[]>> = {
  day: PALETTE.gradeDay,
  dusk: PALETTE.gradeDusk,
  night: PALETTE.gradeNight,
};

export function targetLight(phase: Phase): Light {
  const [r = 0, g = 0, b = 0] = GRADE[phase];
  const w = BALANCE.lighting.skyWeight[phase];
  return { r, g, b, lamp: BALANCE.lighting.lamp[phase], stars: BALANCE.lighting.starsLevel[phase], dusk: w.dusk, night: w.night };
}

export const createLight = (phase: Phase): Light => targetLight(phase);

export function stepLight(l: Light, target: Light, dtSec: number): void {
  const k = ease(BALANCE.lighting.easeRate, dtSec);
  l.r += (target.r - l.r) * k;
  l.g += (target.g - l.g) * k;
  l.b += (target.b - l.b) * k;
  l.lamp += (target.lamp - l.lamp) * k;
  l.stars += (target.stars - l.stars) * k;
  l.dusk += (target.dusk - l.dusk) * k;
  l.night += (target.night - l.night) * k;
}
