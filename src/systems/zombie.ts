// 한밤의 소동 진행자: 모드 상태 머신 + 스폰·추격·사격·가로등·필살기·방문객을 한 프레임에 엮는다. DOM·캔버스 없음.
import { BALANCE, type RideKind, type ThreatLevel } from '../config/balance';
import type { Phase } from './dayCycle';
import {
  createDropPool, createEnemyPool, createShotPool, hostileCount, isHostile, pickKind, pickSpawnPoint, spawnDrop, spawnEnemy, tickDrops, tickEnemies, tickFire, tickShots,
} from './zombieEnemies';
import { createLamps, shuffleLamps, tickLamps, type LampSpot } from './zombieLamps';
import { beginDawn, createFlow, isActive, pressToggle, tickFlow, waveAt, type ToggleResult } from './zombieMode';
import { createFighter, tickPlayer, triggerDash, type PlayerRef } from './zombiePlayer';
import { computeResult } from './zombieResult';
import { emptyUlt, type ZCtx, type ZFx, type ZombieGame, type ZombieStats } from './zombieState';
import { createCharges, resetCharges, tickCharges, tickUltimate } from './zombieUlt';
import { catchVisitors, createVisitorZ, releaseVisitor, resetVisitors, tickZombieVisitors } from './zombieVisitors';
import type { Rng } from './rng';

export { dismissCard } from './zombieMode';

const Z = BALANCE.zombie;

export interface ZombieInit {
  readonly rng: Rng;
  readonly rides: readonly { id: string; kind: RideKind; x: number; y: number }[];
  readonly lamps: readonly LampSpot[];
  readonly visitorCount: number;
  readonly revive: { readonly x: number; readonly y: number };
}

const freshStats = (): ZombieStats => ({ purified: 0, faints: 0, hurts: 0, ultimates: 0, bossDown: false, combo: 0, comboT: 0, bestCombo: 0, score: 0, recycled: 0, crisisT: BALANCE.zombie.visitors.crisisFirstSec });

export function createZombieGame(init: ZombieInit): ZombieGame {
  const lamps = createLamps(init.lamps, init.rng, init.revive);
  return {
    flow: createFlow(),
    fighter: createFighter(),
    enemies: createEnemyPool(),
    shots: createShotPool(),
    drops: createDropPool(),
    lamps,
    lampById: new Map(lamps.map((l) => [l.id, l])),
    walkers: [],
    charges: createCharges(init.rides),
    ult: emptyUlt(),
    vis: createVisitorZ(init.visitorCount, init.rng),
    stats: freshStats(),
    spawnT: 0,
    wave: 0,
    bossSpawned: false,
    bossIdx: -1,
    result: null,
    shake: 0,
    threat: 0,
    mistT: 0,
    dawnPurged: false,
    noticeT: 0,
    twistIdx: 0,
  };
}

/** 효과 훅이 없는 테스트용 fx */
export const silentFx: ZFx = { heart: () => undefined, star: () => undefined, puff: () => undefined, shake: () => undefined };

/** 판 시작 준비: 이전 판의 흔적을 지운다(G-02) */
function beginRun(z: ZombieGame, ctx: ZCtx): void {
  z.fighter = createFighter();
  for (const e of z.enemies) e.alive = false;
  for (const s of z.shots) s.alive = false;
  for (const d of z.drops) d.alive = false;
  shuffleLamps(z.lamps, ctx.rng);
  resetCharges(z.charges, ctx.rng);
  resetVisitors(z, ctx.rng);
  z.stats = freshStats();
  z.ult = emptyUlt();
  z.spawnT = 0;
  z.wave = 0;
  z.bossSpawned = false;
  z.bossIdx = -1;
  z.result = null;
  z.dawnPurged = false;
  z.twistIdx = 0;
  ctx.emit({ type: 'zombieStart' });
}

/** 판이 끝났다(새벽 카드 닫기·중단): 남은 좀비·투사체를 치운다. 방문객은 길로 돌아간다 */
export function endRun(z: ZombieGame): void {
  for (const e of z.enemies) e.alive = false;
  for (const s of z.shots) s.alive = false;
  for (const d of z.drops) d.alive = false;
  z.ult = emptyUlt();
  z.wave = 0;
  z.bossIdx = -1;
  z.fighter.invulT = 0;
  z.fighter.faintT = 0;
  z.fighter.kx = 0;
  z.fighter.ky = 0;
  z.shake = 0;
  z.threat = 0;
}

function onDawn(z: ZombieGame, ctx: ZCtx): void {
  z.result = computeResult(z);
  z.ult.active = false;
  z.ult.lift = 0;
  for (const s of z.shots) s.alive = false;
  let k = 0;
  for (const e of z.enemies) {
    if (!isHostile(e)) continue;
    k += 1;
    e.purifyIn = k * Z.dawn.purifyStaggerSec;
  }
  ctx.emit({ type: 'dawn', result: z.result });
}

/** Z 키. 시작·중단·켜기·끄기를 처리하고 안내 문구를 이벤트로 낸다 */
export function zombieToggle(z: ZombieGame, ctx: ZCtx, phase: Phase, netOn: boolean): ToggleResult {
  const r = pressToggle(z.flow, phase, netOn);
  if (r === 'start') beginRun(z, ctx);
  else if (r === 'abort') {
    endRun(z);
    ctx.emit({ type: 'notice', text: '한밤의 소동을 껐어요 · 평화로운 저녁 (Z: 다시 켜기)' });
  } else if (r === 'enable') ctx.emit({ type: 'notice', text: '좀비 모드 켜짐 · 저녁에 한밤의 소동이 열려요 (저녁에 Z: 바로 시작)' });
  else if (r === 'disable') ctx.emit({ type: 'notice', text: '좀비 모드 꺼짐 · 평화로운 저녁이에요 (Z: 켜기)' });
  else if (r === 'net') ctx.emit({ type: 'notice', text: '온라인 접속 중에는 한밤의 소동을 열 수 없어요' });
  return r;
}

const nonBossHostile = (z: ZombieGame): number => hostileCount(z) - (z.bossIdx >= 0 ? 1 : 0);

function spawnWaveUnit(z: ZombieGame, ctx: ZCtx, p: PlayerRef): void {
  const w = waveAt(z.flow.t);
  const pt = pickSpawnPoint(ctx.rng, p.x, p.y, ctx.screenR);
  spawnEnemy(z, ctx, pickKind(ctx.rng, w.mix), pt.x, pt.y);
}

function tickSpawns(z: ZombieGame, ctx: ZCtx, dtSec: number, p: PlayerRef): void {
  const w = waveAt(z.flow.t);
  if (w.id !== z.wave) {
    z.wave = w.id;
    if (w.id < Z.waves.length) ctx.emit({ type: 'waveStart', wave: w.id });
    for (let i = 0; i < w.burst; i++) if (nonBossHostile(z) < w.cap) spawnWaveUnit(z, ctx, p);
  }
  if (z.flow.t >= Z.bossAtSec && !z.bossSpawned) {
    z.bossSpawned = true;
    const pt = pickSpawnPoint(ctx.rng, p.x, p.y, ctx.screenR);
    const e = spawnEnemy(z, ctx, 'boss', pt.x, pt.y, { force: true });
    z.bossIdx = e ? z.enemies.indexOf(e) : -1;
    ctx.emit({ type: 'bossSpawn' });
    ctx.fx.shake(Z.fx.bossSpawnShake);
  }
  z.spawnT -= dtSec;
  if (z.spawnT > 0) return;
  z.spawnT = w.spawnEverySec * ctx.rng.range(Z.spawn.jitterMin, Z.spawn.jitterMax);
  if (nonBossHostile(z) < w.cap) spawnWaveUnit(z, ctx, p);
}

const TWIST_ORDER = ['rush', 'blackout', 'shower'] as const;

/** 밤 도중 터지는 돌발 변칙 이벤트(별사탕 비 · 깜짝 러시 · 네온 블랙아웃) */
function tickTwists(z: ZombieGame, ctx: ZCtx, p: PlayerRef): void {
  const T = Z.twists;
  const at = T.atSec[z.twistIdx];
  if (at === undefined || z.flow.t < at) return;
  const kind = TWIST_ORDER[z.twistIdx % TWIST_ORDER.length] ?? 'shower';
  z.twistIdx += 1;
  ctx.emit({ type: 'twist', kind });
  if (kind === 'shower') {
    for (let i = 0; i < T.showerCount; i++) {
      const ang = (i / T.showerCount) * Math.PI * (1 + 1) + ctx.rng.next();
      spawnDrop(z, ctx.rng, p.x + Math.cos(ang) * T.showerRadius, p.y + Math.sin(ang) * T.showerRadius);
    }
    for (const c of z.charges) c.charge = Math.min(c.chargeSec, c.charge + c.chargeSec * T.showerChargeFrac);
    ctx.fx.heart(p.x, p.y, 0, true);
  } else if (kind === 'rush') {
    const w = waveAt(z.flow.t);
    for (let i = 0; i < T.rushCount; i++) {
      if (nonBossHostile(z) >= w.cap) break;
      const pt = pickSpawnPoint(ctx.rng, p.x, p.y, ctx.screenR);
      spawnEnemy(z, ctx, i % (1 + 1) === 0 ? 'bomber' : 'cat', pt.x, pt.y);
    }
    ctx.fx.shake(Z.fx.hurtShake);
  } else {
    // 네온 블랙아웃: 켜진 가로등 일부가 깜빡 꺼지는 대신 보너스 드롭 2개 등장!
    let dimmed = 0;
    for (const l of z.lamps) {
      if (l.keep || l.offAt <= z.flow.t || l.relightT > 0) continue;
      l.offAt = z.flow.t;
      dimmed += 1;
      if (dimmed >= T.showerCount) break;
    }
    for (let i = 0; i < T.showerCount - 1; i++) {
      const ang = ctx.rng.next() * Math.PI * (1 + 1);
      spawnDrop(z, ctx.rng, p.x + Math.cos(ang) * T.showerRadius, p.y + Math.sin(ang) * T.showerRadius);
    }
    ctx.fx.shake(Z.fx.hurtShake);
  }
}

export interface ZombieTick {
  /** 필살 중이면 이동 배율(1 = 평소), 기절·제자리 필살이면 0 */
  moveMul: number;
  /** 필살 중 플레이어 회전(rad/s) */
  spin: number;
  fainted: boolean;
  /** 이번 프레임 모드가 바뀐 단계(월드가 후처리) */
  step: ReturnType<typeof tickFlow>;
}

/** 한 프레임. p 는 가변 위치(넉백·부활이 직접 옮긴다) */
export function tickZombie(
  z: ZombieGame,
  ctx: ZCtx,
  dtSec: number,
  p: PlayerRef,
  phase: Phase,
  netOn: boolean,
  candy: boolean,
  dash?: { readonly pressed: boolean; readonly dx: number; readonly dy: number },
  fire?: { readonly pressed: boolean; readonly aimYaw?: number },
): ZombieTick {
  const step = tickFlow(z.flow, dtSec, phase, netOn);
  if (step === 'start') beginRun(z, ctx);
  else if (step === 'dawn') onDawn(z, ctx);
  else if (step === 'abort' || step === 'end') endRun(z);

  const mode = z.flow.mode;
  tickLamps(z.lamps, dtSec, mode, z.flow.t);
  const S = z.stats;
  S.comboT = Math.max(0, S.comboT - dtSec);
  if (S.comboT <= 0) S.combo = 0;
  z.shake = Math.max(0, z.shake - Z.fx.shakeDecay * dtSec);

  let moveMul = 1;
  let spin = 0;
  let fainted = false;
  if (mode !== 'off') {
    if (mode === 'night' && dash?.pressed) triggerDash(z, ctx, p, dash.dx, dash.dy);
    fainted = tickPlayer(z, ctx, dtSec, p);
    if (z.fighter.speedT > 0) moveMul *= Z.drops.speedMul;
    if (z.fighter.feverT > 0) moveMul *= Z.fever.speedMul;
    if (mode === 'night') {
      tickCharges(z, dtSec);
      const ctl = tickUltimate(z, ctx, dtSec, p);
      if (z.ult.active) {
        moveMul = ctl.moveMul;
        spin = ctl.spin;
      }
      tickSpawns(z, ctx, dtSec, p);
      tickTwists(z, ctx, p);
      tickDrops(z, ctx, dtSec, p);
      tickFire(z, dtSec, p, candy, fire ? fire.pressed : true, fire?.aimYaw);
    }
    tickShots(z, ctx, dtSec);
    // 방문객이 변한 좀비가 만세를 마치면 원래 방문객으로 돌아온다
    tickEnemies(z, ctx, dtSec, p, { onCatch: (e) => catchVisitors(z, ctx, e), onCheerEnd: (e) => releaseVisitor(z, ctx, e) });
    // 보스를 쓰러뜨리면 바로 새벽
    if (mode === 'night' && S.bossDown) {
      beginDawn(z.flow);
      onDawn(z, ctx);
    }
  }
  if (fainted || z.fighter.dashT > 0) moveMul = 0;
  // 방문객(겁먹은 방문객은 따로 움직이고, 나머지는 z.walkers 로 평소처럼 걷는다)
  tickZombieVisitors(z, ctx, dtSec, p);

  const boss = z.enemies[z.bossIdx];
  const bossAlive = !!boss && isHostile(boss) && boss.kind === 'boss';
  const t: ThreatLevel = z.flow.mode === 'night' && bossAlive ? Z.threat.boss : isActive(z.flow) ? Z.threat.fight : Z.threat.calm;
  z.threat = t;
  return { moveMul, spin, fainted, step };
}
