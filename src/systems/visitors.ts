// 방문객 NPC: 길(닫힌 고리)을 따라 느리게 배회하고, 가끔 멈추고, 퍼레이드가 오면 길가로 물러서 구경한다.
import { BALANCE } from '../config/balance';
import type { ModelId } from '../models';
import { approach, approachAngle, facingYaw } from './mathx';
import { samplePath, type PathLine, type PathSample, type Pt } from './path';
import type { Rng } from './rng';

export type VisitorState = 'walk' | 'pause' | 'watch';

export interface Visitor {
  readonly id: number;
  readonly model: ModelId;
  /** 고리 위 거리 */
  s: number;
  dir: 1 | -1;
  speed: number;
  /** 길 중심선에서 고정으로 떨어진 옆 간격 */
  lane: number;
  /** 구경하러 길가로 물러난 정도 */
  offset: number;
  state: VisitorState;
  timer: number;
  x: number;
  y: number;
  yaw: number;
  /** 걷는 동안 증가하는 bob 위상 */
  bob: number;
  moving: boolean;
}

export interface VisitorSpec {
  readonly model: ModelId;
  readonly s: number;
  readonly dir: 1 | -1;
  readonly speed: number;
  readonly lane: number;
}

export interface WatchTarget {
  readonly x: number;
  readonly y: number;
}

export function createVisitors(specs: readonly VisitorSpec[], path: PathLine, rng: Rng): Visitor[] {
  return specs.map((sp, id) => {
    const p = samplePath(path, sp.s, true);
    return {
      id,
      model: sp.model,
      s: sp.s,
      dir: sp.dir,
      speed: sp.speed,
      lane: sp.lane,
      offset: 0,
      state: 'walk' as VisitorState,
      timer: rng.range(BALANCE.visitors.walkMin, BALANCE.visitors.walkMax),
      x: p.x,
      y: p.y,
      yaw: facingYaw(p.dx * sp.dir, p.dy * sp.dir),
      bob: 0,
      moving: true,
    };
  });
}

const scratch: PathSample = { x: 0, y: 0, dx: 0, dy: 1 };

export function tickVisitors(
  list: readonly Visitor[],
  dtSec: number,
  path: PathLine,
  center: Pt,
  watch: (x: number, y: number) => WatchTarget | null,
  rng: Rng,
): void {
  for (const v of list) {
    const target = watch(v.x, v.y);
    if (target) v.state = 'watch';
    else if (v.state === 'watch') {
      v.state = 'walk';
      v.timer = rng.range(BALANCE.visitors.walkMin, BALANCE.visitors.walkMax);
    }

    v.moving = false;
    if (v.state === 'walk') {
      v.s += v.dir * v.speed * dtSec;
      v.moving = true;
      v.bob += v.speed * dtSec * BALANCE.visitors.bobPerUnit;
      v.timer -= dtSec;
      if (v.timer <= 0) {
        v.state = 'pause';
        v.timer = rng.range(BALANCE.visitors.pauseMin, BALANCE.visitors.pauseMax);
      }
    } else if (v.state === 'pause') {
      v.timer -= dtSec;
      if (v.timer <= 0) {
        v.state = 'walk';
        v.timer = rng.range(BALANCE.visitors.walkMin, BALANCE.visitors.walkMax);
      }
    }

    v.offset = approach(v.offset, v.state === 'watch' ? BALANCE.visitors.watchOffset : 0, BALANCE.visitors.offsetEase, dtSec);

    samplePath(path, v.s, true, scratch);
    let ox = scratch.x - center[0];
    let oy = scratch.y - center[1];
    const len = Math.hypot(ox, oy) || 1;
    ox /= len;
    oy /= len;
    const side = v.lane + v.offset;
    v.x = scratch.x + ox * side;
    v.y = scratch.y + oy * side;

    if (v.state === 'watch' && target) {
      v.yaw = approachAngle(v.yaw, facingYaw(target.x - v.x, target.y - v.y), BALANCE.visitors.turnRate, dtSec);
    } else if (v.moving) {
      v.yaw = approachAngle(v.yaw, facingYaw(scratch.dx * v.dir, scratch.dy * v.dir), BALANCE.visitors.turnRate, dtSec);
    }
  }
}
