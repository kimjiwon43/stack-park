// 새벽 결과: 구한 방문객·정화 수·기절 횟수로 점수를 내고 별 1~3개를 준다(기절은 감점).
import { BALANCE } from '../config/balance';
import { savedCount, scaredTotal } from './zombieVisitors';
import type { ZombieGame, ZombieResult } from './zombieState';

export function scoreOf(saved: number, purified: number, faints: number, bossDown: boolean, bestCombo: number): number {
  const R = BALANCE.zombie.result;
  return saved * R.savedPts + purified * R.purifyPts + (bossDown ? R.bossPts : 0) + faints * R.faintPts + bestCombo * BALANCE.zombie.ult.comboPts;
}

/** 별 개수: 새벽까지 버티면 1개, 점수가 넘으면 2·3개 */
export function starsOf(score: number): number {
  return 1 + BALANCE.zombie.result.starAt.filter((t) => score >= t).length;
}

export function computeResult(z: ZombieGame): ZombieResult {
  const S = z.stats;
  const saved = savedCount(z);
  const score = scoreOf(saved, S.purified, S.faints, S.bossDown, S.bestCombo);
  return { saved, total: scaredTotal(z), purified: S.purified, faints: S.faints, bossDown: S.bossDown, score, stars: starsOf(score) };
}
