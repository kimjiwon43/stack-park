// sprite-stacking 렌더러. 저해상도 캔버스에 그린다(정수 배율 확대는 CSS pixelated).
// 순서: 바닥(카메라와 함께 회전) → 그림자 → 물체(z 층을 1px 씩 위로 쌓아 drawImage, 화면 y 로 깊이 정렬)
//       → 조명 그레이딩(multiply) → Glow 층·빛 번짐(가산) → 입자 → 별.
import { BALANCE, LAYOUT, MATH } from '../config/balance';
import { PALETTE } from '../config/palette';
import { createRng } from '../systems/rng';
import type { Game } from '../world/game';
import { ModelBank } from './bake';
import { buildFloor } from './floor';
import { collectItems, ItemList, type RenderItem } from './scene';
import { Sprites } from './sprites';

interface Star {
  readonly fx: number;
  readonly fy: number;
  readonly phase: number;
  readonly big: boolean;
  readonly color: string;
}

export class Renderer {
  readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private readonly bank = new ModelBank();
  private readonly sprites = new Sprites();
  private readonly floor: HTMLCanvasElement;
  private readonly list = new ItemList();
  private readonly stars: Star[] = [];
  private visible: RenderItem[] = [];
  /** 안쪽(저해상도) 크기와 화면 배율 */
  w: number = BALANCE.view.targetW;
  h: number = BALANCE.view.targetH;
  scale = 1;
  /** 이번 프레임에 실제로 그린 물체·층 수(성능 측정용) */
  stats = { items: 0, layers: 0 };

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) throw new Error('2D 컨텍스트를 만들 수 없다');
    this.ctx = ctx;
    this.floor = buildFloor();
    const rng = createRng(BALANCE.rng.seed);
    for (let i = 0; i < BALANCE.stars.count; i++) {
      this.stars.push({ fx: rng.next(), fy: rng.next(), phase: rng.next() * MATH.tau, big: i % MATH.three === 0, color: rng.pick(PALETTE.starColors) });
    }
  }

  /** 창 크기(CSS px)에 맞춰 정수 배율을 고르고 안쪽 해상도를 정한다 */
  resize(cssW: number, cssH: number): void {
    const s = Math.max(BALANCE.view.minScale, Math.round(cssW / BALANCE.view.targetW));
    this.scale = s;
    this.w = Math.ceil(cssW / s);
    this.h = Math.ceil(cssH / s);
    this.canvas.width = this.w;
    this.canvas.height = this.h;
    this.canvas.style.width = `${this.w * s}px`;
    this.canvas.style.height = `${this.h * s}px`;
  }

  /** 월드 → 안쪽 캔버스 좌표 */
  private toScreen(g: Game, x: number, y: number, out: { x: number; y: number }): void {
    const cam = g.camera;
    const c = Math.cos(cam.yaw);
    const s = Math.sin(cam.yaw);
    const dx = x - cam.x;
    const dy = y - cam.y;
    out.x = Math.round(this.w * MATH.half + cam.zoom * (dx * c + dy * s));
    out.y = Math.round(this.h * BALANCE.view.centerY + cam.zoom * (-dx * s + dy * c));
  }

  /** 월드 위치(+높이) → 화면 CSS px (프롬프트 말풍선 위치용) */
  project(g: Game, x: number, y: number, lift: number): { x: number; y: number } {
    const o = { x: 0, y: 0 };
    this.toScreen(g, x, y, o);
    return { x: o.x * this.scale, y: (o.y - lift * BALANCE.render.layerStep * g.camera.zoom) * this.scale };
  }

  render(g: Game): void {
    const ctx = this.ctx;
    const cam = g.camera;
    const zoom = cam.zoom;
    const R = BALANCE.render;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.imageSmoothingEnabled = false;
    ctx.fillStyle = PALETTE.grass;
    ctx.fillRect(0, 0, this.w, this.h);

    // 바닥
    const cy = Math.cos(cam.yaw);
    const sy = Math.sin(cam.yaw);
    const cx0 = this.w * MATH.half;
    const cy0 = this.h * BALANCE.view.centerY;
    const margin = LAYOUT.world.margin;
    ctx.setTransform(zoom * cy, -zoom * sy, zoom * sy, zoom * cy, cx0 - zoom * (cam.x * cy + cam.y * sy), cy0 - zoom * (-cam.x * sy + cam.y * cy));
    ctx.drawImage(this.floor, -margin, -margin);
    ctx.setTransform(1, 0, 0, 1, 0, 0);

    // 물체 수집·컬링·정렬
    collectItems(g, this.list);
    const vis = this.visible;
    vis.length = 0;
    const tmp = { x: 0, y: 0 };
    for (let i = 0; i < this.list.n; i++) {
      const it = this.list.items[i] as RenderItem;
      it.frame = it.frameOverride >= 0 ? it.frameOverride : this.bank.frameAt(it.model, it.anim, it.animT);
      const f = this.bank.frame(it.model, it.anim, it.frame);
      this.toScreen(g, it.x, it.y, tmp);
      it.sx = tmp.x;
      it.sy = tmp.y;
      const reach = Math.max(f.w, f.d) * zoom * it.sxy;
      const top = (f.h * it.sz + it.lift) * R.layerStep * zoom;
      if (it.sx < -reach - R.cullMargin || it.sx > this.w + reach + R.cullMargin) continue;
      if (it.sy + reach < -R.cullMargin || it.sy - top > this.h + R.cullMargin) continue;
      this.toScreen(g, it.ax, it.ay, tmp);
      it.sortY = tmp.y + it.bias;
      vis.push(it);
    }
    vis.sort((a, b) => a.sortY - b.sortY);

    // 그림자
    ctx.fillStyle = PALETTE.shadow;
    for (const it of vis) {
      if (it.shadow <= 0) continue;
      const f = this.bank.frame(it.model, it.anim, it.frame);
      const rx = Math.max(f.w, f.d) * MATH.half * R.shadowRadius * it.shadow * zoom * it.sxy;
      for (const ring of R.shadowRings) {
        ctx.beginPath();
        ctx.ellipse(it.sx, it.sy, rx * ring, rx * ring * R.shadowRy, 0, 0, MATH.tau);
        ctx.fill();
      }
    }

    // 물체: 층을 아래부터 쌓는다
    let layerCount = 0;
    for (const it of vis) layerCount += this.drawItem(ctx, it, g, false);
    ctx.globalAlpha = R.ghostAlpha;
    for (const it of vis) if (it.ghost) this.drawItem(ctx, it, g, false);
    ctx.globalAlpha = 1;
    this.stats.items = vis.length;
    this.stats.layers = layerCount;

    // 조명 그레이딩(Glow 는 아래에서 다시 밝게 그린다). drawItem 이 남긴 변환을 먼저 푼다
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    const L = g.light;
    ctx.globalCompositeOperation = 'multiply';
    ctx.fillStyle = `rgb(${Math.round(L.r)},${Math.round(L.g)},${Math.round(L.b)})`;
    ctx.fillRect(0, 0, this.w, this.h);
    this.drawSky(ctx, g);
    ctx.globalCompositeOperation = 'source-over';

    // Glow 층 + 빛 번짐(가산)
    if (L.lamp > BALANCE.stars.minLevel) {
      for (const it of vis) this.drawGlow(ctx, it, g);
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';

    this.drawParticles(ctx, g);
    this.drawStars(ctx, g);
    this.drawFireworks(ctx, g);
  }

  /** 시티팝 하늘 그라데이션: 위에서 아래로 번지는 multiply 오버레이 */
  private drawSky(ctx: CanvasRenderingContext2D, g: Game): void {
    const L = g.light;
    ctx.globalCompositeOperation = 'screen'; // 밝은 색안개를 얹어 풀색이 탁해지지 않게
    const mk = (top: string, mid: string | null, bot: string): CanvasGradient => {
      const gr = ctx.createLinearGradient(0, 0, 0, this.h);
      gr.addColorStop(0, top);
      if (mid) gr.addColorStop(MATH.half, mid);
      gr.addColorStop(1, bot);
      return gr;
    };
    if (L.dusk > BALANCE.stars.minLevel) {
      ctx.globalAlpha = L.dusk * BALANCE.render.sky.dusk;
      ctx.fillStyle = mk(PALETTE.duskTop, PALETTE.duskMid, PALETTE.duskBot);
      ctx.fillRect(0, 0, this.w, this.h);
    }
    if (L.night > BALANCE.stars.minLevel) {
      ctx.globalAlpha = L.night * BALANCE.render.sky.night;
      ctx.fillStyle = mk(PALETTE.nightTop, null, PALETTE.nightBot);
      ctx.fillRect(0, 0, this.w, this.h);
    }
    ctx.globalAlpha = 1;
  }

  private drawItem(ctx: CanvasRenderingContext2D, it: RenderItem, g: Game, glowOnly: boolean): number {
    const f = this.bank.frame(it.model, it.anim, it.frame);
    const layers = glowOnly ? f.glow : f.layers;
    const zoom = g.camera.zoom;
    const rel = it.yaw - g.camera.yaw;
    const zs = zoom * it.sxy;
    const cr = Math.cos(rel) * zs;
    const sr = Math.sin(rel) * zs;
    const pad = BALANCE.render.outlinePad;
    const ox = -(f.w * MATH.half + pad);
    const oy = -(f.d * MATH.half + pad);
    const step = BALANCE.render.layerStep * zoom;
    // 기울기: 층당 월드 벡터를 화면 벡터로
    const cc = Math.cos(g.camera.yaw);
    const ss = Math.sin(g.camera.yaw);
    const leanX = (it.lx * cc + it.ly * ss) * zoom;
    const leanY = (-it.lx * ss + it.ly * cc) * zoom;
    let n = 0;
    for (let z = 0; z < layers.length; z++) {
      const layer = layers[z];
      if (!layer) continue;
      const hz = z * it.sz + it.lift;
      ctx.setTransform(cr, sr, -sr, cr, it.sx + Math.round(leanX * z * it.sz), Math.round(it.sy - hz * step + leanY * z * it.sz));
      ctx.drawImage(layer, ox, oy);
      n++;
    }
    return n;
  }

  private drawGlow(ctx: CanvasRenderingContext2D, it: RenderItem, g: Game): void {
    const f = this.bank.frame(it.model, it.anim, it.frame);
    if (!f.anchor) return;
    this.drawItem(ctx, it, g, true);
    // 번짐
    const zoom = g.camera.zoom;
    const rel = it.yaw - g.camera.yaw;
    const c = Math.cos(rel);
    const s = Math.sin(rel);
    const a = f.anchor;
    const bx = it.sx + (c * a.x - s * a.y) * zoom * it.sxy;
    const by = it.sy + (s * a.x + c * a.y) * zoom * it.sxy - (a.z * it.sz + it.lift) * BALANCE.render.layerStep * zoom;
    const B = BALANCE.render.bloom;
    const scale = B.modelScale[it.model] ?? 1;
    const sprite = this.sprites.bloom(a.color);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = g.light.lamp * B.alpha * scale;
    const size = B.radius * MATH.two * zoom * (MATH.half + MATH.half * scale);
    ctx.drawImage(sprite, bx - size * MATH.half, by - size * MATH.half, size, size);
    if (it.model === 'lamp') {
      const gs = B.groundRadius * MATH.two * zoom;
      ctx.globalAlpha = g.light.lamp * B.groundAlpha;
      ctx.drawImage(sprite, it.sx - gs * MATH.half, it.sy - gs * B.groundRy * MATH.half, gs, gs * B.groundRy);
    }
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
  }

  private drawParticles(ctx: CanvasRenderingContext2D, g: Game): void {
    const zoom = g.camera.zoom;
    const tmp = { x: 0, y: 0 };
    const P = BALANCE.particles;
    for (const p of g.particles.list) {
      if (!p.alive) continue;
      this.toScreen(g, p.x, p.y, tmp);
      const px = tmp.x;
      const py = Math.round(tmp.y - p.z * BALANCE.render.layerStep * zoom);
      if (px < -BALANCE.render.cullMargin || px > this.w + BALANCE.render.cullMargin || py < -BALANCE.render.cullMargin || py > this.h + BALANCE.render.cullMargin) continue;
      const left = p.life - p.age;
      let alpha = Math.min(1, left / (p.life * P.fadeFrac));
      if (p.kind === 'firefly') {
        alpha = Math.min(alpha, Math.min(1, p.age)) * (MATH.half + MATH.half * Math.sin(g.timeSec * P.fireflyBlinkHz * MATH.tau + p.phase));
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = alpha * g.light.lamp;
        const gs = BALANCE.render.bloom.radius * MATH.half;
        ctx.drawImage(this.sprites.bloom(p.color), px - gs * MATH.half, py - gs * MATH.half, gs, gs);
        ctx.globalAlpha = alpha * g.light.lamp;
        ctx.fillStyle = p.color;
        ctx.fillRect(px, py, 1, 1);
        ctx.globalCompositeOperation = 'source-over';
        continue;
      }
      ctx.globalAlpha = alpha;
      if (p.kind === 'confetti') {
        ctx.fillStyle = p.color;
        const flip = Math.sin(p.phase + p.age * MATH.tau) > 0;
        ctx.fillRect(px, py, flip ? P.confettiW : P.confettiH, flip ? P.confettiH : P.confettiW);
      } else {
        const sp = this.sprites.glyph(p.kind, p.color);
        ctx.drawImage(sp, Math.round(px - sp.width * MATH.half), Math.round(py - sp.height * MATH.half));
      }
    }
    ctx.globalAlpha = 1;
  }

  /** 불꽃놀이: 화면 공간, 가산 혼합. 갓 터진 점은 크게 */
  private drawFireworks(ctx: CanvasRenderingContext2D, g: Game): void {
    const F = BALANCE.fireworks;
    ctx.globalCompositeOperation = 'lighter';
    for (const p of g.fireworks.sparks) {
      if (!p.alive) continue;
      const fade = 1 - p.age / p.life;
      // 처음엔 꽉 찬 빛, 수명 후반에만 깜빡이며 사라진다
      const late = p.age / p.life > F.twinkleAfter;
      const tw = p.tail || !late ? 1 : MATH.half + MATH.half * Math.sin(g.timeSec * F.twinkleHz * MATH.tau + p.phase);
      ctx.fillStyle = p.color;
      const sz = !p.tail && p.age < F.freshSec ? F.freshSize : F.size;
      const px = Math.round(p.x);
      const py = Math.round(p.y);
      if (!p.tail) {
        ctx.globalAlpha = F.haloAlpha * fade;
        ctx.fillRect(px - F.haloPad, py - F.haloPad, sz + F.haloPad + F.haloPad, sz + F.haloPad + F.haloPad);
      }
      ctx.globalAlpha = F.alpha * fade * tw;
      ctx.fillRect(px, py, sz, sz);
    }
    ctx.globalAlpha = 1;
    for (const s of g.fireworks.shells) {
      if (!s.alive) continue;
      ctx.fillStyle = s.color;
      ctx.fillRect(Math.round(s.x), Math.round(s.y), F.freshSize, F.freshSize);
    }
    ctx.globalCompositeOperation = 'source-over';
  }

  private drawStars(ctx: CanvasRenderingContext2D, g: Game): void {
    if (g.light.stars < BALANCE.stars.minLevel) return;
    for (const s of this.stars) {
      ctx.fillStyle = s.color;
      const tw = MATH.half + MATH.half * Math.sin(g.timeSec * BALANCE.stars.twinkleHz * MATH.tau + s.phase);
      ctx.globalAlpha = g.light.stars * (BALANCE.render.starAlphaMin + (1 - BALANCE.render.starAlphaMin) * tw);
      const x = Math.floor(s.fx * this.w);
      const y = Math.floor(s.fy * this.h);
      ctx.fillRect(x, y, BALANCE.stars.size, BALANCE.stars.size);
      if (s.big && tw > MATH.half) {
        ctx.fillRect(x - 1, y, BALANCE.stars.bigSize, 1);
        ctx.fillRect(x, y - 1, 1, BALANCE.stars.bigSize);
      }
    }
    ctx.globalAlpha = 1;
  }
}
