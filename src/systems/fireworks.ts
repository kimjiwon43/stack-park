// 불꽃놀이: 화면 공간 입자(안쪽 캔버스 픽셀 좌표). 발사 꼬리(올라가는 점) → 터짐(원·하트·별) → 중력·감속·깜빡이며 소멸.
// 개수는 BALANCE.fireworks 의 상한을 넘지 않는다(G-13).
import { BALANCE, MATH } from '../config/balance';
import { PALETTE } from '../config/palette';
import type { Rng } from './rng';

export type FwShape = 'ring' | 'heart' | 'star';

export interface Shell {
  alive: boolean;
  x: number;
  y: number;
  vy: number;
  targetY: number;
  color: string;
  shape: FwShape;
  tailT: number;
}

export interface Spark {
  alive: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  age: number;
  life: number;
  color: string;
  tail: boolean;
  phase: number;
}

export interface FireworkShow {
  readonly shells: Shell[];
  readonly sparks: Spark[];
  /** 다음 발사까지 */
  timer: number;
  /** 예약된 피날레 발사 수 */
  queued: number;
  queueTimer: number;
  /** 입자 칸 탐색 시작 위치 */
  cursor: number;
  /** 스탬프북 선물: 금빛 불꽃 */
  gold?: boolean;
}

export interface FwView {
  readonly w: number;
  readonly h: number;
}

export interface FwResult {
  launches: number;
  bursts: number;
}

export function createFireworks(): FireworkShow {
  const F = BALANCE.fireworks;
  const shells: Shell[] = [];
  for (let i = 0; i < F.maxShells; i++) shells.push({ alive: false, x: 0, y: 0, vy: 0, targetY: 0, color: '', shape: 'ring', tailT: 0 });
  const sparks: Spark[] = [];
  for (let i = 0; i < F.maxSparks; i++) sparks.push({ alive: false, x: 0, y: 0, vx: 0, vy: 0, age: 0, life: 1, color: '', tail: false, phase: 0 });
  return { shells, sparks, timer: 0, queued: 0, queueTimer: 0, cursor: 0 };
}

export const sparkCount = (s: FireworkShow): number => s.sparks.reduce((n, p) => n + (p.alive ? 1 : 0), 0);
export const shellCount = (s: FireworkShow): number => s.shells.reduce((n, p) => n + (p.alive ? 1 : 0), 0);

function addSpark(show: FireworkShow, rng: Rng, x: number, y: number, vx: number, vy: number, life: number, color: string, tail: boolean): void {
  // 빈 칸 우선, 없으면 건너뛰며 덮어쓴다(상한 유지)
  const n = show.sparks.length;
  let idx = show.cursor % n;
  for (let i = 0; i < n; i++) {
    const k = (show.cursor + i) % n;
    if (!(show.sparks[k] as Spark).alive) {
      idx = k;
      break;
    }
  }
  show.cursor = idx + 1;
  const p = show.sparks[idx] as Spark;
  p.alive = true;
  p.x = x;
  p.y = y;
  p.vx = vx;
  p.vy = vy;
  p.age = 0;
  p.life = life;
  p.color = color;
  p.tail = tail;
  p.phase = rng.next() * MATH.tau;
}

function pickShape(rng: Rng): FwShape {
  const F = BALANCE.fireworks;
  const r = rng.next();
  if (r < F.heartChance) return 'heart';
  if (r < F.heartChance + F.starChance) return 'star';
  return 'ring';
}

/** 한 발 발사. 빈 포탄 칸이 없으면 false */
export function launchShell(show: FireworkShow, rng: Rng, view: FwView): boolean {
  const F = BALANCE.fireworks;
  const shell = show.shells.find((s) => !s.alive);
  if (!shell) return false;
  shell.alive = true;
  shell.x = view.w * rng.range(F.xMin, F.xMax);
  shell.y = view.h * F.launchY;
  shell.vy = -F.riseSpeed * rng.range(MATH.half + MATH.half * MATH.half, 1);
  shell.targetY = view.h * rng.range(F.burstYMin, F.burstYMax);
  shell.color = rng.pick(show.gold ? PALETTE.fireworksGold : PALETTE.fireworks);
  shell.shape = pickShape(rng);
  shell.tailT = 0;
  return true;
}

function burst(show: FireworkShow, rng: Rng, s: Shell): void {
  const F = BALANCE.fireworks;
  const n = Math.floor(rng.range(F.ringMin, F.ringMax));
  const life = (): number => rng.range(F.lifeMin, F.lifeMax);
  const pal = show.gold ? PALETTE.fireworksGold : PALETTE.fireworks;
  if (s.shape === 'ring') {
    const second = rng.pick(pal);
    for (let i = 0; i < n; i++) {
      const a = (i / n) * MATH.tau;
      const sp = F.burstSpeed * (1 - F.speedJitter * rng.next());
      addSpark(show, rng, s.x, s.y, Math.cos(a) * sp, Math.sin(a) * sp, life(), i % MATH.two === 0 ? s.color : second, false);
    }
  } else if (s.shape === 'heart') {
    const [a16, b13, c5, d2, e1] = F.heart;
    for (let i = 0; i < n; i++) {
      const t = (i / n) * MATH.tau;
      const hx = a16 * Math.sin(t) ** MATH.three;
      const hy = -(b13 * Math.cos(t) - c5 * Math.cos(MATH.two * t) - d2 * Math.cos(MATH.three * t) - e1 * Math.cos(MATH.four * t));
      const k = F.burstSpeed / a16;
      addSpark(show, rng, s.x, s.y, hx * k, hy * k, life(), s.color, false);
    }
  } else {
    const verts = F.starPoints * MATH.two;
    for (let i = 0; i < n; i++) {
      const u = (i / n) * verts;
      const seg = Math.floor(u);
      const f = u - seg;
      const ang = (id: number): number => (id / verts) * MATH.tau - MATH.halfPi;
      const rad = (id: number): number => (id % MATH.two === 0 ? 1 : F.starInner);
      const x0 = Math.cos(ang(seg)) * rad(seg);
      const y0 = Math.sin(ang(seg)) * rad(seg);
      const x1 = Math.cos(ang(seg + 1)) * rad(seg + 1);
      const y1 = Math.sin(ang(seg + 1)) * rad(seg + 1);
      addSpark(show, rng, s.x, s.y, (x0 + (x1 - x0) * f) * F.burstSpeed, (y0 + (y1 - y0) * f) * F.burstSpeed, life(), s.color, false);
    }
  }
}

/** 피날레: n 발을 짧은 간격으로 연속 발사하도록 예약 */
export function queueFinale(show: FireworkShow, n: number = BALANCE.fireworks.finaleShells): void {
  show.queued += n;
}

/**
 * dt 진행. rate = 초당 발사 수(0 이면 자동 발사 없음). 피날레 예약은 rate 와 무관하게 발사된다.
 */
export function tickFireworks(show: FireworkShow, dtSec: number, rng: Rng, view: FwView, rate: number): FwResult {
  const F = BALANCE.fireworks;
  const res: FwResult = { launches: 0, bursts: 0 };
  if (rate > 0) {
    show.timer -= dtSec;
    if (show.timer <= 0) {
      if (launchShell(show, rng, view)) res.launches++;
      show.timer = (1 / rate) * rng.range(MATH.half + MATH.half * MATH.half, MATH.half + MATH.half + MATH.half * MATH.half);
    }
  }
  if (show.queued > 0) {
    show.queueTimer -= dtSec;
    if (show.queueTimer <= 0) {
      if (launchShell(show, rng, view)) res.launches++;
      show.queued--;
      show.queueTimer = F.finaleEverySec;
    }
  }
  for (const s of show.shells) {
    if (!s.alive) continue;
    s.y += s.vy * dtSec;
    s.tailT -= dtSec;
    if (s.tailT <= 0) {
      s.tailT = F.tailEverySec;
      addSpark(show, rng, s.x + rng.range(-MATH.half, MATH.half), s.y, 0, F.tailDrift, F.tailLife, s.color, true);
    }
    if (s.y <= s.targetY) {
      s.alive = false;
      burst(show, rng, s);
      res.bursts++;
    }
  }
  const drag = Math.max(0, 1 - F.drag * dtSec);
  for (const p of show.sparks) {
    if (!p.alive) continue;
    p.age += dtSec;
    if (p.age >= p.life) {
      p.alive = false;
      continue;
    }
    if (!p.tail) {
      p.vx *= drag;
      p.vy = p.vy * drag + F.gravity * dtSec;
    }
    p.x += p.vx * dtSec;
    p.y += p.vy * dtSec;
  }
  return res;
}
