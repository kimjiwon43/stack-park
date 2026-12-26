// 한밤의 소동 최고 점수(순수): 저장 형식과 갱신 판정(G-16).
import { MAYHEM_BEST } from '../config/goal';

export interface MayhemRecord {
  best: number;
  /** 새벽까지 버틴 판 수 */
  runs: number;
}

export interface RecordResult {
  readonly score: number;
  readonly best: number;
  /** 두 번째 판부터 최고 점수를 넘었을 때 */
  readonly isNew: boolean;
  /** 처음 버틴 판 */
  readonly isFirst: boolean;
}

export function recordRun(r: MayhemRecord, score: number): RecordResult {
  const isFirst = r.runs === 0;
  const isNew = !isFirst && score > r.best;
  r.runs += 1;
  r.best = Math.max(r.best, score);
  return { score, best: r.best, isNew, isFirst };
}

export const serializeRecord = (r: MayhemRecord): string => JSON.stringify({ v: MAYHEM_BEST.version, best: r.best, runs: r.runs });

export function parseRecord(raw: string | null): MayhemRecord {
  const none: MayhemRecord = { best: 0, runs: 0 };
  if (raw === null) return none;
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return none;
  }
  if (typeof data !== 'object' || data === null) return none;
  const rec = data as Record<string, unknown>;
  const ok = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v >= 0;
  return rec['v'] === MAYHEM_BEST.version && ok(rec['best']) && ok(rec['runs']) ? { best: rec['best'], runs: rec['runs'] } : none;
}
