// 시드 고정 난수(선형 합동). 테스트가 결정적이도록 Math.random 대신 쓴다.
import { BALANCE } from '../config/balance';

export interface Rng {
  next(): number;
  range(lo: number, hi: number): number;
  pick<T>(list: readonly T[]): T;
}

export function createRng(seed: number = BALANCE.rng.seed): Rng {
  let s = seed >>> 0;
  const next = (): number => {
    s = (Math.imul(s, BALANCE.rng.mul) + BALANCE.rng.add) % BALANCE.rng.mod;
    s >>>= 0;
    return s / BALANCE.rng.mod;
  };
  return {
    next,
    range: (lo, hi) => lo + (hi - lo) * next(),
    pick: (list) => list[Math.min(list.length - 1, Math.floor(next() * list.length))] as never,
  };
}
