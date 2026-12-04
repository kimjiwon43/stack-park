// 폴리라인 경로: 길이·거리 → 위치/방향. 퍼레이드·방문객이 길을 따라가는 데 쓴다.
export type Pt = readonly [number, number];

export interface PathLine {
  readonly pts: readonly Pt[];
  /** cum[i] = pts[0] 에서 pts[i] 까지 누적 거리 */
  readonly cum: readonly number[];
  readonly length: number;
}

export interface PathSample {
  x: number;
  y: number;
  /** 단위 진행 방향 */
  dx: number;
  dy: number;
}

export function createPath(pts: readonly Pt[]): PathLine {
  const cum: number[] = [0];
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1] as Pt;
    const b = pts[i] as Pt;
    cum.push((cum[i - 1] as number) + Math.hypot(b[0] - a[0], b[1] - a[1]));
  }
  return { pts, cum, length: cum[cum.length - 1] as number };
}

/** 거리 s 의 위치. wrap=true 면 s 를 길이로 감는다(닫힌 고리). 아니면 양끝으로 자른다. */
export function samplePath(path: PathLine, s: number, wrap: boolean, out: PathSample = { x: 0, y: 0, dx: 0, dy: 1 }): PathSample {
  const len = path.length;
  let d = wrap ? ((s % len) + len) % len : Math.min(len, Math.max(0, s));
  let i = 1;
  while (i < path.pts.length - 1 && (path.cum[i] as number) < d) i++;
  const a = path.pts[i - 1] as Pt;
  const b = path.pts[i] as Pt;
  const segLen = (path.cum[i] as number) - (path.cum[i - 1] as number);
  d -= path.cum[i - 1] as number;
  const t = segLen > 0 ? d / segLen : 0;
  out.x = a[0] + (b[0] - a[0]) * t;
  out.y = a[1] + (b[1] - a[1]) * t;
  out.dx = segLen > 0 ? (b[0] - a[0]) / segLen : 0;
  out.dy = segLen > 0 ? (b[1] - a[1]) / segLen : 1;
  return out;
}
