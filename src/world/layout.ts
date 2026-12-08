// 공원 배치 조립: config 의 LAYOUT 표(손으로 놓은 것) + 규칙으로 만든 것(울타리·가로등·나무·덤불·레일)을 한 목록으로.
import { BALANCE, FOOD_SPOTS, LAYOUT, MATH, RIDES, TRACKS, ZOO, type PlacedObject, type TrackId } from '../config/balance';
import { MODELS, type ModelId } from '../models';
import { queueSlots } from '../systems/queue';
import type { Circle } from '../systems/collision';
import type { Interactable } from '../systems/interact';
import { facingYaw } from '../systems/mathx';
import { createPath, type PathLine, type Pt } from '../systems/path';
import { createRng } from '../systems/rng';
import { createTrack, liftAt, sampleTrack, type Track, type TrackSample } from '../systems/track';

export interface Park {
  readonly objects: readonly PlacedObject[];
  readonly colliders: readonly Circle[];
  readonly interactables: readonly Interactable[];
  readonly loop: PathLine;
  readonly paradePath: PathLine;
  /** 놀이기구 트랙(레일·물길·기차 순환로) */
  readonly tracks: Readonly<Record<TrackId, Track>>;
}

function distToPolyline(x: number, y: number, pts: readonly Pt[]): number {
  let best = Infinity;
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1] as Pt;
    const b = pts[i] as Pt;
    const dx = b[0] - a[0];
    const dy = b[1] - a[1];
    const len2 = dx * dx + dy * dy;
    const t = len2 > 0 ? Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / len2)) : 0;
    best = Math.min(best, Math.hypot(x - (a[0] + dx * t), y - (a[1] + dy * t)));
  }
  return best;
}

const TRACK_IDS: readonly TrackId[] = ['coaster', 'kiddieCoaster', 'train', 'boat', 'waterslide'];

/** r 이 0 이어도 걸어 들어갈 수 없는 소품 */
const SOLID_PROPS: ReadonlySet<ModelId> = new Set<ModelId>([
  'lamp',
  'lanternPost',
  'cafeTable',
  'picnicTable',
  'stringLightPole',
  'candyCaneLamp',
  'neonSign',
  'planetLamp',
]);

/** 소품 스프라이트 크기로 충돌 반지름을 잡는다(r 이 0 인 것만) */
function solidRadius(model: ModelId): number {
  if (!SOLID_PROPS.has(model)) return 0;
  const def = MODELS[model].frames[0];
  if (!def) return 0;
  const raw = Math.max(def.w, def.d) * BALANCE.props.solidFactor;
  return Math.min(BALANCE.props.maxSolidR, Math.max(BALANCE.props.minSolidR, raw));
}

export function buildPark(): Park {
  const objects: PlacedObject[] = [...LAYOUT.objects];
  const add = (o: PlacedObject): void => {
    objects.push(o);
  };
  const f = LAYOUT.fence;

  // 대기 줄 자리: 이 둘레에는 꽃·나무를 심지 않는다
  const queueZones = RIDES.flatMap((r) =>
    queueSlots(r, r.kind).map((s) => ({ x: s.x, y: s.y, r: BALANCE.queue.slotR + BALANCE.queue.zonePad })),
  );

  // ── 트랙(레일·물길) ──────────────────────────────────
  const tracks = Object.fromEntries(TRACK_IDS.map((id) => [id, createTrack(TRACKS[id])])) as Record<TrackId, Track>;
  /** 레일·물길에 너무 가까운지(소품이 선로를 가리지 않게) */
  const nearTrack = (x: number, y: number, pad: number): boolean =>
    TRACK_IDS.some((id) => distToPolyline(x, y, tracks[id].path.pts) < TRACKS[id].width * MATH.half + LAYOUT.scatter.trackClear + pad);
  /** 퍼레이드가 지나갈 길(꽃차 폭 이상)인지 — 이 안에는 소품을 두지 않는다 */
  const nearParade = (x: number, y: number, pad: number): boolean =>
    distToPolyline(x, y, LAYOUT.paradePath) < BALANCE.parade.clearPad + pad;

  // 롤러코스터 레일·지지 기둥: 트랙을 따라 조각을 이어 붙인다
  const rail: TrackSample = { x: 0, y: 0, dx: 0, dy: 1, lift: 0 };
  const T = BALANCE.track;
  const buildTrackModels = (id: TrackId): void => {
    const railModel = TRACKS[id].rail;
    if (!railModel) return;
    const track = tracks[id];
    const len = track.path.length;
    let n = 0;
    for (let s = 0; s < len; s += T.railLen) {
      sampleTrack(track, s + T.railLen * MATH.half, false, rail);
      add({ id: `${id}Rail${n}`, model: railModel, x: rail.x, y: rail.y, yaw: facingYaw(rail.dx, rail.dy), r: 0, lift: rail.lift });
      n++;
    }
    if (!TRACKS[id].pillars) return;
    n = 0;
    for (let s = 0; s < len; s += T.pillarStep) {
      sampleTrack(track, s, false, rail);
      const top = liftAt(track, s, false);
      for (let z = 0; z + MATH.two <= top; z += T.pillarSeg) {
        add({ id: `${id}Pillar${n}_${z}`, model: 'coasterPillar', x: rail.x, y: rail.y, yaw: 0, r: 0, lift: z });
      }
      n++;
    }
  };
  buildTrackModels('coaster');
  buildTrackModels('kiddieCoaster');
  buildTrackModels('waterslide');

  // ── 동물 목장 울타리 ────────────────────────────────
  const zf = ZOO.fence;
  let zn = 0;
  for (let x = zf.x0; x <= zf.x1; x += zf.step) {
    add({ id: `zooFenceN${zn}`, model: 'fence', x, y: zf.y0, yaw: 0, r: zf.r });
    // 남쪽 벽은 입구(게이트)를 비워 둔다
    if (Math.abs(x - zf.gateX) > zf.gateHalf) add({ id: `zooFenceS${zn}`, model: 'fence', x, y: zf.y1, yaw: 0, r: zf.r });
    zn++;
  }
  // 입구 먹이통(먹이 체험)
  add({ id: 'feedStand', model: 'feedBucket', x: ZOO.feed.x, y: ZOO.feed.y, yaw: 0, r: ZOO.feed.r, interact: 'feed' });
  zn = 0;
  for (let y = zf.y0 + zf.step; y < zf.y1; y += zf.step) {
    add({ id: `zooFenceW${zn}`, model: 'fence', x: zf.x0, y, yaw: MATH.halfPi, r: zf.r });
    add({ id: `zooFenceE${zn}`, model: 'fence', x: zf.x1, y, yaw: MATH.halfPi, r: zf.r });
    zn++;
  }

  // ── 울타리 ──────────────────────────────────────────
  let n = 0;
  for (let x = f.x0; x <= f.x1; x += f.step) {
    add({ id: `fenceT${n}`, model: 'fence', x, y: f.y0, yaw: 0, r: f.r });
    if (Math.abs(x - f.gateX) > f.gateHalf) add({ id: `fenceB${n}`, model: 'fence', x, y: f.y1, yaw: 0, r: f.r });
    n++;
  }
  n = 0;
  for (let y = f.y0 + f.step; y < f.y1; y += f.step) {
    add({ id: `fenceL${n}`, model: 'fence', x: f.x0, y, yaw: MATH.halfPi, r: f.r });
    add({ id: `fenceR${n}`, model: 'fence', x: f.x1, y, yaw: MATH.halfPi, r: f.r });
    n++;
  }

  // ── 가로등 ──────────────────────────────────────────
  const [rx0, ry0, rx1, ry1] = LAYOUT.lamps.rect;
  const lampPts: Pt[] = [...LAYOUT.lamps.extra];
  const st = LAYOUT.lamps.step;
  for (let x = rx0; x <= rx1; x += st) {
    lampPts.push([x, ry0], [x, ry1]);
  }
  for (let y = ry0 + st; y < ry1; y += st) {
    lampPts.push([rx0, y], [rx1, y]);
  }
  // 다른 소품·놀이기구와 겹치는 자리에는 가로등을 세우지 않는다
  const occupied = (x: number, y: number, pad: number): boolean => {
    for (const ob of objects) {
      const def = MODELS[ob.model].frames[0];
      if (!def) continue;
      if (Math.hypot(x - ob.x, y - ob.y) < Math.max(def.w, def.d) * MATH.half + pad) return true;
    }
    for (const q of queueZones) if (Math.hypot(x - q.x, y - q.y) < q.r + pad) return true;
    if (nearTrack(x, y, pad)) return true;
    if (nearParade(x, y, pad)) return true;
    return false;
  };
  lampPts.forEach((p, i) => {
    if (occupied(p[0], p[1], LAYOUT.lamps.clear)) return;
    add({ id: `lamp${i}`, model: 'lamp', x: p[0], y: p[1], yaw: 0, r: 0 });
  });

  // ── 흩뿌린 나무·덤불·꽃밭 ──────────────────────────
  const sc = LAYOUT.scatter;
  const rng = createRng(sc.seed);
  const clearOf = (x: number, y: number, extra: number): boolean => {
    for (const r of LAYOUT.roads) if (distToPolyline(x, y, r.pts) < r.width * MATH.half + sc.roadClear + extra) return false;
    for (const d of LAYOUT.discs) if (Math.hypot(x - d.x, y - d.y) < d.r + extra) return false;
    for (const p of LAYOUT.ponds) if (Math.hypot(x - p.x, y - p.y) < p.r + extra) return false;
    for (const q of queueZones) if (Math.hypot(x - q.x, y - q.y) < q.r + extra) return false;
    if (nearTrack(x, y, extra)) return false;
    if (nearParade(x, y, extra)) return false;
    for (const o of objects) {
      const def = MODELS[o.model].frames[0];
      if (!def) continue;
      const half = Math.max(def.w, def.d) * MATH.half;
      if (o.id.startsWith('fence')) continue;
      if (Math.hypot(x - o.x, y - o.y) < half + sc.objClear * MATH.half + extra) return false;
    }
    return true;
  };
  const [sx0, sy0, sx1, sy1] = sc.region;
  const scatter = (count: number, model: 'tree' | 'bush' | 'flowerBed', r: number, tag: string): void => {
    let placed = 0;
    let tries = 0;
    while (placed < count && tries < count * sc.tries) {
      tries++;
      const x = rng.range(sx0, sx1);
      const y = rng.range(sy0, sy1);
      if (!clearOf(x, y, r)) continue;
      add({ id: `${tag}${placed}`, model, x, y, yaw: 0, r });
      placed++;
    }
  };
  scatter(sc.trees, 'tree', sc.treeR, 'tree');
  scatter(sc.bushes, 'bush', sc.bushR, 'bush');
  scatter(sc.flowers, 'flowerBed', 0, 'flowers');

  // ── 길가 꽃밭·덤불 띠 ──────────────────────────────
  const [bx0, by0, bx1, by1] = sc.region;
  const edge = LAYOUT.edging;
  const placedSmall: Pt[] = [];
  const freeSpot = (x: number, y: number, gap: number): boolean => {
    if (x < bx0 || x > bx1 || y < by0 || y > by1) return false;
    for (const r of LAYOUT.roads) if (distToPolyline(x, y, r.pts) < r.width * MATH.half + gap) return false;
    for (const d of LAYOUT.discs) if (Math.hypot(x - d.x, y - d.y) < d.r + gap) return false;
    for (const p of LAYOUT.ponds) if (Math.hypot(x - p.x, y - p.y) < p.r + gap) return false;
    for (const q of queueZones) if (Math.hypot(x - q.x, y - q.y) < q.r + gap) return false;
    if (nearTrack(x, y, gap)) return false;
    if (nearParade(x, y, gap)) return false;
    for (const o of objects) {
      if (o.id.startsWith('fence')) continue;
      const def = MODELS[o.model].frames[0];
      if (def && Math.hypot(x - o.x, y - o.y) < Math.max(def.w, def.d) * MATH.half + gap) return false;
    }
    for (const q of placedSmall) if (Math.hypot(x - q[0], y - q[1]) < edge.minGap) return false;
    return true;
  };
  let eIdx = 0;
  for (const road of LAYOUT.roads) {
    for (let i = 1; i < road.pts.length; i++) {
      const a = road.pts[i - 1] as Pt;
      const b = road.pts[i] as Pt;
      const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (len <= 0) continue;
      const nx = (b[1] - a[1]) / len;
      const ny = -(b[0] - a[0]) / len;
      for (let d = edge.step * MATH.half; d < len; d += edge.step) {
        for (const side of [-1, 1]) {
          const off = road.width * MATH.half + edge.offset * (MATH.half + rng.next() * MATH.half);
          const x = a[0] + ((b[0] - a[0]) * d) / len + nx * off * side;
          const y = a[1] + ((b[1] - a[1]) * d) / len + ny * off * side;
          if (!freeSpot(x, y, edge.clear)) continue;
          const model = eIdx % MATH.three === 0 ? 'bush' : 'flowerBed';
          add({ id: `edge${eIdx}`, model, x, y, yaw: 0, r: 0 });
          placedSmall.push([x, y]);
          eIdx++;
        }
      }
    }
  }

  // 벤치 옆에는 나무 한 그루와 덤불
  for (const o of [...objects]) {
    if (o.model !== 'bench') continue;
    const tx = o.x + Math.cos(o.yaw) * edge.benchTree;
    const ty = o.y + Math.sin(o.yaw) * edge.benchTree;
    if (freeSpot(tx, ty, sc.treeR)) {
      add({ id: `${o.id}Tree`, model: 'tree', x: tx, y: ty, yaw: 0, r: sc.treeR });
      placedSmall.push([tx, ty]);
    }
    const bxp = o.x - Math.cos(o.yaw) * edge.benchBush;
    const byp = o.y - Math.sin(o.yaw) * edge.benchBush;
    if (freeSpot(bxp, byp, edge.clear)) add({ id: `${o.id}Bush`, model: 'bush', x: bxp, y: byp, yaw: 0, r: 0 });
  }

  // 작은 소품 군집: 나무 한 그루 둘레에 꽃밭·덤불
  const cl = LAYOUT.clusters;
  for (let c = 0, tries = 0; c < cl.count && tries < cl.count * sc.tries; tries++) {
    const cx = rng.range(sx0, sx1);
    const cy = rng.range(sy0, sy1);
    if (!clearOf(cx, cy, sc.treeR)) continue;
    add({ id: `clTree${c}`, model: 'tree', x: cx, y: cy, yaw: 0, r: sc.treeR });
    for (let k = 0; k < cl.flowers + cl.bushes; k++) {
      const ang = (k / (cl.flowers + cl.bushes)) * MATH.tau + rng.next();
      const px = cx + Math.cos(ang) * cl.spread;
      const py = cy + Math.sin(ang) * cl.spread;
      if (!freeSpot(px, py, 1)) continue;
      add({ id: `cl${c}_${k}`, model: k < cl.flowers ? 'flowerBed' : 'bush', x: px, y: py, yaw: 0, r: 0 });
    }
    c++;
  }

  // 울타리 바깥 나무 둘레(구경거리·경계)
  let o = 0;
  const outer = (x: number, y: number): void => {
    add({ id: `outer${o++}`, model: 'tree', x: x + rng.range(-sc.outerJitter, sc.outerJitter), y: y + rng.range(-sc.outerJitter, sc.outerJitter), yaw: 0, r: 0 });
  };
  for (let x = f.x0 - sc.outerDist; x <= f.x1 + sc.outerDist; x += sc.outerStep) {
    outer(x, f.y0 - sc.outerDist);
    outer(x, f.y1 + sc.outerDist);
  }
  for (let y = f.y0; y <= f.y1; y += sc.outerStep) {
    outer(f.x0 - sc.outerDist, y);
    outer(f.x1 + sc.outerDist, y);
  }

  // 묘비: 한밤의 소동 때 좀비가 깨어나는 가장자리 수풀 쪽 스폰 지점(평소에는 귀여운 장식)
  BALANCE.zombie.spawn.graves.forEach((g, i) => {
    add({ id: `grave${i}`, model: 'gravestone', x: g[0], y: g[1], yaw: facingYaw(LAYOUT.loopCenter[0] - g[0], LAYOUT.loopCenter[1] - g[1]), r: 0 });
  });

  // 퍼레이드가 지나갈 길에 서 있는 장식 소품(벤치·화분·등)은 걷어낸다.
  // 놀이기구·상호작용되는 설비는 옮기지 않는다(길이 그쪽을 피해 간다).
  const rideIds = new Set<ModelId>(RIDES.map((r) => r.model));
  const inLane = (ob: PlacedObject): boolean =>
    !rideIds.has(ob.model) && !ob.interact && distToPolyline(ob.x, ob.y, LAYOUT.paradePath) < BALANCE.parade.clearPad;
  const kept = objects.filter((ob) => !inLane(ob));
  objects.length = 0;
  objects.push(...kept);

  const colliders: Circle[] = [...LAYOUT.blockers];
  const interactables: Interactable[] = [];
  for (const ob of objects) {
    const cr = ob.r > 0 ? ob.r : solidRadius(ob.model);
    if (cr > 0) colliders.push({ x: ob.x, y: ob.y, r: cr });
    if (ob.interact) {
      interactables.push({ id: ob.id, kind: ob.interact, x: ob.x, y: ob.y, reach: ob.r + BALANCE.player.interactReach });
    }
  }
  // 음식 상호작용 지점(카운터·창구·피크닉 테이블) — 오브젝트와 별개 좌표
  for (const s of FOOD_SPOTS) interactables.push({ id: s.id, kind: s.kind, x: s.x, y: s.y, reach: s.reach });
  // 동물 목장 관람 지점(울타리 밖)과 우리 안 동물(먹이 주기)
  for (const s of ZOO.spots) interactables.push({ id: s.id, kind: 'animal', x: s.x, y: s.y, reach: s.reach });
  for (const a of ZOO.animals) interactables.push({ id: a.id, kind: 'animal', x: a.x, y: a.y, reach: ZOO.animalReach });

  return {
    objects,
    colliders,
    interactables,
    loop: createPath(LAYOUT.loop),
    paradePath: createPath(LAYOUT.paradePath),
    tracks,
  };
}

export const PARK: Park = buildPark();
