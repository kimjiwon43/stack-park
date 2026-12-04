// 온라인 동시 접속: 서버가 보내 준 다른 플레이어 상태를 게임 데이터로 맞추는 순수 로직.
// 소켓 통신은 net/online.ts, 표시는 render/scene.ts · ui/hud.ts 가 맡는다.
import { BALANCE } from '../config/balance';
import type { ModelId } from '../models';
import { approachAngle } from './mathx';

export type RemoteAnim = 'idle' | 'walk' | 'sit';

/** 다른 사람 한 명(화면에 그릴 위치는 보간으로 따라간다) */
export interface RemotePlayer {
  readonly id: string;
  name: string;
  model: ModelId;
  x: number;
  y: number;
  yaw: number;
  lift: number;
  /** 서버가 알려 준 목표 위치 */
  tx: number;
  ty: number;
  tyaw: number;
  anim: RemoteAnim;
  /** 타고 있는 놀이기구 id(없으면 빈 문자열) */
  ride: string;
  /** 머리 위 말풍선 내용·남은 시간 */
  say: string;
  sayT: number;
}

/** 서버 → 클라이언트로 오는 한 명의 상태 */
export interface NetPlayer {
  readonly id: string;
  readonly name: string;
  readonly model: ModelId;
  readonly x: number;
  readonly y: number;
  readonly yaw: number;
  readonly lift: number;
  readonly anim: RemoteAnim;
  readonly ride?: string;
}

export function createRemote(p: NetPlayer): RemotePlayer {
  return {
    id: p.id,
    name: p.name,
    model: p.model,
    x: p.x,
    y: p.y,
    yaw: p.yaw,
    lift: p.lift,
    tx: p.x,
    ty: p.y,
    tyaw: p.yaw,
    anim: p.anim,
    ride: p.ride ?? '',
    say: '',
    sayT: 0,
  };
}

/**
 * 서버 상태로 원격 목록을 갱신한다(최대 인원까지). 없어진 사람은 목록에서 빠진다.
 * 위치는 목표만 갱신하고 실제 좌표는 tickRemotes 가 부드럽게 따라간다.
 */
export function syncRemotes(remotes: RemotePlayer[], players: readonly NetPlayer[]): void {
  const seen = new Set<string>();
  const limit = BALANCE.net.maxRemotes;
  for (const p of players) {
    if (remotes.length >= limit && !remotes.some((r) => r.id === p.id)) break;
    seen.add(p.id);
    const r = remotes.find((x) => x.id === p.id);
    if (!r) {
      remotes.push(createRemote(p));
      continue;
    }
    r.name = p.name;
    r.model = p.model;
    r.tx = p.x;
    r.ty = p.y;
    r.tyaw = p.yaw;
    r.lift = p.lift;
    r.anim = p.anim;
    r.ride = p.ride ?? '';
  }
  for (let i = remotes.length - 1; i >= 0; i--) {
    const r = remotes[i] as RemotePlayer;
    if (!seen.has(r.id)) remotes.splice(i, 1);
  }
}

/** 원격 위치를 목표 쪽으로 부드럽게 이동(끊김 없는 이동) */
export function tickRemotes(remotes: readonly RemotePlayer[], dtSec: number): void {
  const k = Math.min(1, BALANCE.net.lerpRate * dtSec);
  for (const r of remotes) {
    r.x += (r.tx - r.x) * k;
    r.y += (r.ty - r.y) * k;
    r.yaw = approachAngle(r.yaw, r.tyaw, BALANCE.player.turnRate, dtSec);
    if (r.sayT > 0) {
      r.sayT -= dtSec;
      if (r.sayT <= 0) r.say = '';
    }
  }
}
