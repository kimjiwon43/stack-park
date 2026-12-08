// 입자 풀: 하트·별·색종이·음표·반딧불. 개수는 cap 으로 고정(오래된 것부터 덮어쓴다).
import { BALANCE, MATH } from '../config/balance';
import type { Rng } from './rng';

export type ParticleKind = 'heart' | 'star' | 'confetti' | 'note' | 'firefly' | 'mist';
export type PopId = keyof typeof BALANCE.particles.pops;

export interface Particle {
  alive: boolean;
  kind: ParticleKind;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  age: number;
  life: number;
  /** PALETTE 색 문자열 */
  color: string;
  phase: number;
}

export interface ParticlePool {
  readonly list: Particle[];
  cursor: number;
}

export function createParticles(cap: number = BALANCE.particles.cap): ParticlePool {
  const list: Particle[] = [];
  for (let i = 0; i < cap; i++) {
    list.push({ alive: false, kind: 'star', x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, age: 0, life: 1, color: '', phase: 0 });
  }
  return { list, cursor: 0 };
}

export const aliveCount = (pool: ParticlePool): number => pool.list.reduce((n, p) => n + (p.alive ? 1 : 0), 0);

/** 빈 칸을 찾고, 없으면 다음 칸을 덮어쓴다 */
function acquire(pool: ParticlePool): Particle {
  const n = pool.list.length;
  for (let i = 0; i < n; i++) {
    const idx = (pool.cursor + i) % n;
    const p = pool.list[idx] as Particle;
    if (!p.alive) {
      pool.cursor = (idx + 1) % n;
      return p;
    }
  }
  const p = pool.list[pool.cursor] as Particle;
  pool.cursor = (pool.cursor + 1) % n;
  return p;
}

export function spawn(
  pool: ParticlePool,
  rng: Rng,
  kind: ParticleKind,
  color: string,
  x: number,
  y: number,
  z: number,
  vx: number,
  vy: number,
  vz: number,
): Particle {
  const k = BALANCE.particles.kinds[kind];
  const p = acquire(pool);
  p.alive = true;
  p.kind = kind;
  p.x = x;
  p.y = y;
  p.z = z;
  p.vx = vx;
  p.vy = vy;
  p.vz = vz;
  p.age = 0;
  p.life = rng.range(k.lifeMin, k.lifeMax);
  p.color = color;
  p.phase = rng.next() * MATH.tau;
  return p;
}

/** 팝 연출 한 번(하트·별·색종이) */
export function pop(pool: ParticlePool, rng: Rng, id: PopId, colors: readonly string[], x: number, y: number, extraLift = 0): void {
  const cfg = BALANCE.particles.pops[id];
  for (let i = 0; i < cfg.count; i++) {
    const a = rng.next() * MATH.tau;
    const sp = cfg.speed * (MATH.half + rng.next() * MATH.half);
    spawn(pool, rng, cfg.kind, rng.pick(colors), x, y, cfg.lift + extraLift, Math.cos(a) * sp, Math.sin(a) * sp, cfg.up * (MATH.half + rng.next()));
  }
}

export function tickParticles(pool: ParticlePool, dtSec: number): void {
  for (const p of pool.list) {
    if (!p.alive) continue;
    p.age += dtSec;
    if (p.age >= p.life) {
      p.alive = false;
      continue;
    }
    const k = BALANCE.particles.kinds[p.kind];
    const drag = Math.max(0, 1 - k.drag * dtSec);
    if (p.kind === 'firefly') {
      p.phase += dtSec;
      p.vx = Math.cos(p.phase * MATH.two + p.life) * BALANCE.particles.fireflyWander;
      p.vy = Math.sin(p.phase * MATH.three + p.life) * BALANCE.particles.fireflyWander;
      p.vz = Math.sin(p.phase) * BALANCE.particles.fireflyWander * MATH.half;
    } else {
      p.vx *= drag;
      p.vy *= drag;
      p.vz = (p.vz - k.gravity * dtSec) * drag;
    }
    p.x += p.vx * dtSec;
    p.y += p.vy * dtSec;
    p.z += p.vz * dtSec;
    if (p.z < 0 && p.kind !== 'firefly') {
      p.z = 0;
      p.vz = 0;
      p.vx *= MATH.half;
      p.vy *= MATH.half;
    }
  }
}
