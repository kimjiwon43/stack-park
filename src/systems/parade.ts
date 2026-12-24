// 퍼레이드: 저녁(night)에만 열린다. 밤이 될 때마다 테마 3종을 번갈아 한 번씩 돈다.
// 낮·노을에는 퍼레이드가 없다. (운영 규칙: 퍼레이드는 저녁 이벤트)
import { BALANCE, type ParadeTheme } from '../config/balance';
import type { ModelId } from '../models';
import { tr } from '../i18n';
import type { Phase } from './dayCycle';
import { samplePath, type PathLine, type PathSample } from './path';

export interface LineupEntry {
  readonly model: ModelId;
  readonly gap: number;
  readonly kind: 'float' | 'mascot';
}

export interface Parade {
  state: 'idle' | 'active';
  /** 선두의 경로 거리 */
  head: number;
  /** idle 일 때 다음 시작까지 남은 초 */
  waitSec: number;
  /** 길 한가운데에서 공연 중인지 */
  showing: boolean;
  /** 공연 남은 초 */
  showT: number;
  /** 이번 퍼레이드에서 공연을 이미 했는지 */
  showDone: boolean;
  /** 지금 도는 테마(활성일 때만) */
  theme: ParadeTheme | null;
  /** 다음에 출발할 테마 */
  pending: ParadeTheme | null;
  /** 지금 시간대 */
  phase: Phase;
  /** 지금까지 몇 번째 밤 퍼레이드인지(테마 순환용) */
  cycle: number;
  readonly path: PathLine;
  lineup: readonly LineupEntry[];
  /** 각 멤버의 선두로부터의 거리 */
  offsets: readonly number[];
}

export interface ParadeMember {
  index: number;
  model: ModelId;
  kind: 'float' | 'mascot';
  x: number;
  y: number;
  dx: number;
  dy: number;
  /** 경로 거리(0 이상) */
  s: number;
  /** 등장 직후 0 → 1 (팝 연출용) */
  pop: number;
}

export type ParadeEvent = 'start' | 'show' | 'end';

const THEMES = BALANCE.parade.themes;
/** 밤마다 번갈아 도는 테마 순서 */
const CYCLE: readonly ParadeTheme[] = ['candy', 'ocean', 'electric'];

const offsetsOf = (lineup: readonly LineupEntry[]): readonly number[] => {
  const out: number[] = [];
  let acc = 0;
  for (const e of lineup) {
    acc += e.gap;
    out.push(acc);
  }
  return out;
};

export function createParade(path: PathLine): Parade {
  return {
    state: 'idle',
    head: 0,
    waitSec: 0,
    showing: false,
    showT: 0,
    showDone: false,
    theme: null,
    pending: null,
    phase: 'day',
    cycle: 0,
    path,
    lineup: [],
    offsets: [],
  };
}

/** 다음 밤 퍼레이드를 예약한다(테마는 순환). 낮·노을이면 예약하지 않는다 */
function scheduleNight(p: Parade, first: boolean): void {
  if (p.phase !== 'night') return;
  const theme = CYCLE[p.cycle % CYCLE.length] ?? 'candy';
  p.pending = theme;
  // 저녁 첫 퍼레이드는 곧, 그 뒤로는 15분마다
  p.waitSec = first ? THEMES[theme].delaySec : BALANCE.parade.everySec;
}

/** 마지막 멤버가 경로 끝을 지나야 한 바퀴가 끝난다 */
export const paradeTotal = (p: Parade): number => p.path.length + (p.offsets[p.offsets.length - 1] ?? 0);

/** 지금 테마의 이름(없으면 빈 문자열) */
export const paradeLabel = (theme: ParadeTheme | null): string => (theme ? tr().parades[theme] : '');

export function tickParade(p: Parade, dtSec: number, phase: Phase): ParadeEvent | null {
  if (phase !== p.phase) {
    p.phase = phase;
    if (phase === 'night') {
      // 저녁이 되면 퍼레이드가 열린다. 이미 돌고 있으면 끝난 뒤(다음 밤)에나 예약된다
      if (p.state === 'idle' && !p.pending) scheduleNight(p, true);
    } else if (p.state === 'idle') {
      p.pending = null;
    }
  }

  if (p.state === 'idle') {
    if (!p.pending) {
      // 밤이 이어지는 동안 15분마다 다시 연다(로드 직후 첫 밤은 곧)
      scheduleNight(p, p.cycle === 0);
      return null;
    }
    const t = p.pending;
    if (!t) return null;
    p.waitSec -= dtSec;
    if (p.waitSec > 0) return null;
    p.theme = t;
    p.lineup = THEMES[t].lineup;
    p.offsets = offsetsOf(p.lineup);
    p.state = 'active';
    p.head = 0;
    p.pending = null;
    p.showing = false;
    p.showT = 0;
    p.showDone = false;
    p.cycle += 1;
    return 'start';
  }

  // 길 중간에서 멈춰 인사·서커스 공연을 하고 다시 출발한다
  if (p.showing) {
    p.showT -= dtSec;
    if (p.showT <= 0) p.showing = false;
    return null;
  }
  if (!p.showDone && p.head >= p.path.length * BALANCE.parade.showAt) {
    p.showing = true;
    p.showT = BALANCE.parade.showSec;
    p.showDone = true;
    return 'show';
  }

  p.head += BALANCE.parade.speed * dtSec;
  if (p.head >= paradeTotal(p)) {
    p.state = 'idle';
    p.head = 0;
    p.theme = null;
    // 끝나면 다음 퍼레이드를 15분 뒤로 예약한다(밤이 이어지는 동안)
    p.pending = null;
    scheduleNight(p, false);
    return 'end';
  }
  return null;
}

/** 공연(인사·서커스) 중인지 */
export const paradeShowing = (p: Parade): boolean => p.showing;

/** 지금 길 위에 있는 멤버들(활성이 아니면 빈 배열) */
export function paradeMembers(p: Parade): ParadeMember[] {
  const out: ParadeMember[] = [];
  if (p.state !== 'active') return out;
  const tmp: PathSample = { x: 0, y: 0, dx: 0, dy: 1 };
  p.lineup.forEach((e, index) => {
    const s = p.head - (p.offsets[index] as number);
    if (s < 0 || s > p.path.length) return;
    samplePath(p.path, s, false, tmp);
    const pop = Math.min(1, s / BALANCE.parade.speed / BALANCE.parade.popSec);
    out.push({ index, model: e.model, kind: e.kind, x: tmp.x, y: tmp.y, dx: tmp.dx, dy: tmp.dy, s, pop });
  });
  return out;
}
