// 바닥: 잔디·랜드별 테마 바닥·트랙(레일/물길)·길·물을 월드 좌표에 한 번 그려 둔 큰 캔버스.
// 캔버스 좌표 = 월드 좌표 + margin.
import { BALANCE, LAYOUT, MATH, RIDES, TRACKS, type Pt, type ToneId } from '../config/balance';
import { PALETTE } from '../config/palette';
import { queueSlots } from '../systems/queue';
import { createRng } from '../systems/rng';

interface LandDisc {
  readonly x: number;
  readonly y: number;
  readonly r: number;
  readonly tone: ToneId;
}

/** 랜드 바닥: 색 테마 + 무늬 + 테두리 */
function drawLand(ctx: CanvasRenderingContext2D, land: LandDisc, tile: number, rng: { next: () => number }, F: { landPlank: number; landGrid: number; mossDivisor: number; landEdge: number }): void {
  const pal = PALETTE.land[land.tone];
  const d = land.r * MATH.two;
  ctx.save();
  ctx.beginPath();
  ctx.arc(land.x, land.y, land.r, 0, MATH.tau);
  ctx.clip();
  ctx.fillStyle = pal.base;
  ctx.fillRect(land.x - land.r, land.y - land.r, d, d);
  ctx.fillStyle = pal.alt;
  if (land.tone === 'deck') {
    for (let y = land.y - land.r; y < land.y + land.r; y += tile) ctx.fillRect(land.x - land.r, y, d, F.landPlank);
  } else if (land.tone === 'neon') {
    for (let y = land.y - land.r; y < land.y + land.r; y += tile * F.landGrid) ctx.fillRect(land.x - land.r, y, d, 1);
    for (let x = land.x - land.r; x < land.x + land.r; x += tile * F.landGrid) ctx.fillRect(x, land.y - land.r, 1, d);
  } else if (land.tone === 'moss') {
    for (let i = 0; i < land.r * land.r / F.mossDivisor; i++) {
      const a = rng.next() * MATH.tau;
      const rr = Math.sqrt(rng.next()) * land.r;
      ctx.fillRect(Math.round(land.x + Math.cos(a) * rr), Math.round(land.y + Math.sin(a) * rr), MATH.two, 1);
    }
  } else {
    for (let y = land.y - land.r; y < land.y + land.r; y += tile) {
      for (let x = land.x - land.r; x < land.x + land.r; x += tile) {
        if ((Math.floor(x / tile) + Math.floor(y / tile)) % MATH.two === 0) ctx.fillRect(x, y, tile, tile);
      }
    }
  }
  ctx.restore();
  ctx.strokeStyle = pal.edge;
  ctx.lineWidth = F.landEdge;
  ctx.beginPath();
  ctx.arc(land.x, land.y, land.r - 1, 0, MATH.tau);
  ctx.stroke();
}

function stroke(ctx: CanvasRenderingContext2D, pts: readonly Pt[], width: number, color: string): void {
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.beginPath();
  pts.forEach((p, i) => (i === 0 ? ctx.moveTo(p[0], p[1]) : ctx.lineTo(p[0], p[1])));
  ctx.stroke();
}

export function buildFloor(): HTMLCanvasElement {
  const { w, h, margin } = LAYOUT.world;
  const c = document.createElement('canvas');
  c.width = w + margin + margin;
  c.height = h + margin + margin;
  const ctx = c.getContext('2d');
  if (!ctx) throw new Error('2D 컨텍스트를 만들 수 없다');
  const rng = createRng(LAYOUT.scatter.seed);
  const F = BALANCE.floor;

  ctx.fillStyle = PALETTE.grass;
  ctx.fillRect(0, 0, c.width, c.height);

  // 잔디 무늬(진한 풀 점)와 작은 꽃
  ctx.fillStyle = PALETTE.grassDark;
  for (let i = 0; i < F.tuftCount; i++) {
    const x = Math.floor(rng.next() * c.width);
    const y = Math.floor(rng.next() * c.height);
    ctx.fillRect(x, y, F.tuftW, F.tuftH);
    ctx.fillRect(x + 1, y - 1, 1, 1);
  }
  const flowerColors = [PALETTE.flowerA, PALETTE.flowerB, PALETTE.flowerC];
  for (let i = 0; i < F.flowerCount; i++) {
    ctx.fillStyle = rng.pick(flowerColors);
    ctx.fillRect(Math.floor(rng.next() * c.width), Math.floor(rng.next() * c.height), 1, 1);
  }
  for (let i = 0; i < F.flowerCluster; i++) {
    const cx = Math.floor(rng.next() * c.width);
    const cy = Math.floor(rng.next() * c.height);
    ctx.fillStyle = rng.pick(flowerColors);
    for (let k = 0; k < MATH.three + MATH.two; k++) ctx.fillRect(cx + Math.floor(rng.next() * MATH.four), cy + Math.floor(rng.next() * MATH.three), 1, 1);
  }

  ctx.translate(margin, margin);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // 랜드별 바닥 테마
  for (const land of LAYOUT.lands) drawLand(ctx, land, F.landTile, rng, F);

  // 트랙 바닥: 기차는 자갈 레일, 보트는 물길
  for (const def of Object.values(TRACKS)) {
    if (!def.floor) continue;
    if (def.floor === 'water') {
      stroke(ctx, def.pts, def.width + F.edge + F.edge, PALETTE.shore);
      stroke(ctx, def.pts, def.width, PALETTE.water);
      stroke(ctx, def.pts, def.width * MATH.half, PALETTE.waterLight);
      continue;
    }
    stroke(ctx, def.pts, def.width + F.railPad, PALETTE.railTie);
    stroke(ctx, def.pts, def.width, PALETTE.rail);
    // 침목
    ctx.fillStyle = PALETTE.railTie;
    for (let i = 1; i < def.pts.length; i++) {
      const a = def.pts[i - 1] as Pt;
      const b = def.pts[i] as Pt;
      const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (len <= 0) continue;
      const nx = (b[1] - a[1]) / len;
      const ny = -(b[0] - a[0]) / len;
      for (let d = 0; d < len; d += F.stripe) {
        const x = a[0] + ((b[0] - a[0]) * d) / len;
        const y = a[1] + ((b[1] - a[1]) * d) / len;
        ctx.fillRect(Math.round(x - nx * def.width * MATH.half), Math.round(y - ny * def.width * MATH.half), 1, 1);
        ctx.fillRect(Math.round(x + nx * def.width * MATH.half), Math.round(y + ny * def.width * MATH.half), 1, 1);
      }
    }
  }

  // 연못
  for (const p of LAYOUT.ponds) {
    ctx.fillStyle = PALETTE.shore;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.r + F.shoreExtra, 0, MATH.tau);
    ctx.fill();
    ctx.fillStyle = PALETTE.water;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.r, 0, MATH.tau);
    ctx.fill();
    ctx.strokeStyle = PALETTE.waterLight;
    ctx.lineWidth = 1;
    for (let i = 1; i <= F.pondRipples; i++) {
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r - i * F.rippleStep, MATH.pi * MATH.half * i, MATH.pi * (MATH.half * i + MATH.half + MATH.half));
      ctx.stroke();
    }
  }

  // 길: 테두리 → 본체 순서로(겹치는 곳이 이어지도록)
  for (const r of LAYOUT.roads) stroke(ctx, r.pts, r.width + F.edge + F.edge, PALETTE.pathEdge);
  for (const d of LAYOUT.discs) {
    if (d.kind !== 'path') continue;
    ctx.fillStyle = PALETTE.pathEdge;
    ctx.beginPath();
    ctx.arc(d.x, d.y, d.r + F.edge, 0, MATH.tau);
    ctx.fill();
  }
  for (const r of LAYOUT.roads) stroke(ctx, r.pts, r.width, PALETTE.path);
  for (const d of LAYOUT.discs) {
    if (d.kind !== 'path') continue;
    ctx.fillStyle = PALETTE.path;
    ctx.beginPath();
    ctx.arc(d.x, d.y, d.r, 0, MATH.tau);
    ctx.fill();
  }

  // 길 타일 무늬: 길 모양 마스크에 벽돌 줄눈을 source-in 으로 입혀 겹쳐 그린다
  const mask = document.createElement('canvas');
  mask.width = c.width;
  mask.height = c.height;
  const mctx = mask.getContext('2d');
  const tile = document.createElement('canvas');
  tile.width = F.tile + F.tile;
  tile.height = F.tile + F.tile;
  const tctx = tile.getContext('2d');
  if (mctx && tctx) {
    tctx.fillStyle = PALETTE.pathTile;
    tctx.fillRect(0, 0, tile.width, 1);
    tctx.fillRect(0, F.tile, tile.width, 1);
    tctx.fillRect(0, 0, 1, F.tile);
    tctx.fillRect(F.tile, F.tile, 1, F.tile);
    mctx.translate(margin, margin);
    mctx.lineCap = 'round';
    mctx.lineJoin = 'round';
    mctx.strokeStyle = PALETTE.path;
    mctx.fillStyle = PALETTE.path;
    for (const r of LAYOUT.roads) stroke(mctx, r.pts, r.width, PALETTE.path);
    for (const d of LAYOUT.discs) {
      if (d.kind !== 'path') continue;
      mctx.beginPath();
      mctx.arc(d.x, d.y, d.r, 0, MATH.tau);
      mctx.fill();
    }
    mctx.setTransform(1, 0, 0, 1, 0, 0);
    mctx.globalCompositeOperation = 'source-in';
    const pat = mctx.createPattern(tile, 'repeat');
    if (pat) {
      mctx.fillStyle = pat;
      mctx.fillRect(0, 0, mask.width, mask.height);
    }
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = F.tileAlpha;
    ctx.drawImage(mask, 0, 0);
    ctx.restore();
  }

  // 길 위 작은 점
  ctx.fillStyle = PALETTE.pathSpeck;
  for (const r of LAYOUT.roads) {
    for (let i = 1; i < r.pts.length; i++) {
      const a = r.pts[i - 1];
      const b = r.pts[i];
      if (!a || !b) continue;
      const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
      const nx = (b[1] - a[1]) / (len || 1);
      const ny = -(b[0] - a[0]) / (len || 1);
      const count = Math.floor(len * r.width * F.speckPerRoad);
      for (let k = 0; k < count; k++) {
        const t = rng.next();
        const side = (rng.next() - MATH.half) * r.width;
        ctx.fillRect(Math.floor(a[0] + (b[0] - a[0]) * t + nx * side), Math.floor(a[1] + (b[1] - a[1]) * t + ny * side), 1, 1);
      }
    }
  }

  // 물(분수·연못)
  for (const d of LAYOUT.discs) {
    if (d.kind !== 'water') continue;
    ctx.fillStyle = PALETTE.shore;
    ctx.beginPath();
    ctx.arc(d.x, d.y, d.r + F.shoreExtra, 0, MATH.tau);
    ctx.fill();
    ctx.fillStyle = PALETTE.water;
    ctx.beginPath();
    ctx.arc(d.x, d.y, d.r, 0, MATH.tau);
    ctx.fill();
    ctx.strokeStyle = PALETTE.waterLight;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(d.x, d.y, d.r - F.rippleStep * MATH.half, 0, MATH.tau);
    ctx.stroke();
  }

  // 대기 줄: 놀이기구 앞에 줄 설 수 있는 칸을 그려 둔다
  ctx.lineCap = 'round';
  for (const ride of RIDES) {
    const slots = queueSlots(ride, ride.kind);
    for (let i = 0; i < slots.length; i++) {
      const s = slots[i] as { x: number; y: number };
      const prev = slots[i - 1];
      if (prev) {
        ctx.strokeStyle = PALETTE.rail;
        ctx.lineWidth = BALANCE.queue.slotR * MATH.half;
        ctx.beginPath();
        ctx.moveTo(prev.x, prev.y);
        ctx.lineTo(s.x, s.y);
        ctx.stroke();
      }
      ctx.fillStyle = PALETTE.shore;
      ctx.beginPath();
      ctx.arc(s.x, s.y, BALANCE.queue.slotR, 0, MATH.tau);
      ctx.fill();
      ctx.strokeStyle = PALETTE.rail;
      ctx.lineWidth = BALANCE.queue.slotR * MATH.half;
      ctx.beginPath();
      ctx.arc(s.x, s.y, BALANCE.queue.slotR, 0, MATH.tau);
      ctx.stroke();
    }
  }
  return c;
}
