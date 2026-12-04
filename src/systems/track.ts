// 트랙(레일·물길): 거리 s → 위치·방향·높이. 롤러코스터·꼬마 기차·백조 보트가 쓴다.
import { createPath, samplePath, type PathLine, type PathSample, type Pt } from './path';

export interface TrackDef {
  readonly pts: readonly Pt[];
  readonly lifts?: readonly number[];
}

export interface Track {
  readonly path: PathLine;
  /** 각 경로 점의 높이(층). 없으면 전부 0 */
  readonly lifts: readonly number[] | null;
}

export interface TrackSample {
  x: number;
  y: number;
  dx: number;
  dy: number;
  lift: number;
}

export const createTrack = (def: TrackDef): Track => ({
  path: createPath(def.pts),
  lifts: def.lifts && def.lifts.length >= def.pts.length ? def.lifts : null,
});

/** 거리 s 지점. wrap=true 면 고리로 감는다 */
export function sampleTrack(track: Track, s: number, wrap: boolean, out: TrackSample): TrackSample {
  const p: PathSample = samplePath(track.path, s, wrap, { x: 0, y: 0, dx: 0, dy: 1 });
  out.x = p.x;
  out.y = p.y;
  out.dx = p.dx;
  out.dy = p.dy;
  out.lift = liftAt(track, s, wrap);
  return out;
}

/** 거리 s 의 높이(경로 점 사이 선형 보간) */
export function liftAt(track: Track, s: number, wrap: boolean): number {
  const lifts = track.lifts;
  if (!lifts) return 0;
  const len = track.path.length;
  const d = wrap ? ((s % len) + len) % len : Math.min(len, Math.max(0, s));
  let i = 1;
  while (i < track.path.cum.length - 1 && (track.path.cum[i] as number) < d) i++;
  const prev = (track.path.cum[i - 1] as number) ?? 0;
  const seg = ((track.path.cum[i] as number) ?? len) - prev;
  const t = seg > 0 ? (d - prev) / seg : 0;
  const a = lifts[i - 1] ?? 0;
  const b = lifts[i] ?? a;
  return a + (b - a) * t;
}

/** (x,y) 에 가장 가까운 경로 거리(정류장 위치 → 트랙 시작 오프셋) */
export function nearestS(path: PathLine, x: number, y: number): number {
  let best = 0;
  let bestD = Infinity;
  for (let i = 1; i < path.pts.length; i++) {
    const a = path.pts[i - 1] as Pt;
    const b = path.pts[i] as Pt;
    const dx = b[0] - a[0];
    const dy = b[1] - a[1];
    const len2 = dx * dx + dy * dy;
    const t = len2 > 0 ? Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / len2)) : 0;
    const px = a[0] + dx * t;
    const py = a[1] + dy * t;
    const d = Math.hypot(x - px, y - py);
    if (d < bestD) {
      bestD = d;
      best = ((path.cum[i - 1] as number) ?? 0) + Math.sqrt(len2) * t;
    }
  }
  return best;
}
