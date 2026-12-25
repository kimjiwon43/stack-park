// sprite-stacking 렌더러. 저해상도 캔버스에 그린다(정수 배율 확대는 CSS pixelated).
// 순서: 바닥(카메라와 함께 회전) → 그림자 → 물체(z 층을 1px 씩 위로 쌓아 drawImage, 화면 y 로 깊이 정렬)
//       → 조명 그레이딩(multiply) → Glow 층·빛 번짐(가산) → 입자 → 별.
import { BALANCE, LAYOUT, MATH } from '../config/balance';
import { PALETTE } from '../config/palette';
import { createRng } from '../systems/rng';
import type { Game } from '../world/game';
import { ModelBank } from './bake';
import { buildFloor } from './floor';
import { collectItems, collectRings, ItemList, RingList, type RenderItem } from './scene';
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
  private readonly rings = new RingList();
  /** 화면 흔들림(보스 등장·충격파·피격) 오프셋 */
  private shakeX = 0;
  private shakeY = 0;
  private readonly stars: Star[] = [];
  private visible: RenderItem[] = [];
  /** 안쪽(저해상도) 크기와 화면 배율 */
  w: number = BALANCE.view.targetW;
  h: number = BALANCE.view.targetH;
  scale = 1;
  /** 멀리 볼 때만 쓰는 가벼운 그리기 단계. 0 = 원본 그대로, 느린 기기에서만 올라간다 */
  lite = 0;
  private paceAt = 0;
  private paceN = 0;
  private paceSlow = false;
  /** 이번 프레임에 실제로 그린 물체·층 수(성능 측정용) */
  stats = { items: 0, layers: 0 };

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) throw new Error('2D 컨텍스트를 만들 수 없다');
    this.ctx = ctx;
    // 확대할 때 도트를 살짝 부드럽게 보간한다(?soft=0 이면 또렷한 도트)
    const soft = BALANCE.view.softUpscale && new URLSearchParams(window.location.search).get('soft') !== '0';
    canvas.style.imageRendering = soft ? 'auto' : 'pixelated';
    this.floor = buildFloor();
    const rng = createRng(BALANCE.rng.seed);
    for (let i = 0; i < BALANCE.stars.count; i++) {
      this.stars.push({ fx: rng.next(), fy: rng.next(), phase: rng.next() * MATH.tau, big: i % MATH.three === 0, color: rng.pick(PALETTE.starColors) });
    }
  }

  /** 창 크기(CSS px)에 맞춰 정수 배율을 고르고 안쪽 해상도를 정한다 */
  resize(cssW: number, cssH: number, dpr = 1): void {
    // 배율은 '기기 픽셀' 기준 정수로 고른다 — 화면 배율(125%·150%)이 있어도 도트가 고르게 보인다.
    // 가로·세로 중 빡빡한 쪽에 맞춰(울트라와이드에서 세로가 잘리지 않게) 안쪽 해상도는 화면을 넘치게(올림) 잡고, 가장자리는 화면 밖으로 잘려 나가므로 어떤 비율·전체화면에서도 빈틈이 없다.
    const devW = cssW * dpr;
    const devH = cssH * dpr;
    const s = Math.max(BALANCE.view.minScale, Math.round(Math.min(devW / BALANCE.view.targetW, devH / BALANCE.view.targetH)));
    this.scale = s / dpr;
    this.w = Math.ceil(devW / s);
    this.h = Math.ceil(devH / s);
    this.canvas.width = this.w;
    this.canvas.height = this.h;
    this.canvas.style.width = `${(this.w * s) / dpr}px`;
    this.canvas.style.height = `${(this.h * s) / dpr}px`;
  }

  /** 월드 → 안쪽 캔버스 좌표 */
  private toScreen(g: Game, x: number, y: number, out: { x: number; y: number }): void {
    const cam = g.camera;
    const c = Math.cos(cam.yaw);
    const s = Math.sin(cam.yaw);
    const dx = x - cam.x;
    const dy = y - cam.y;
    out.x = Math.round(this.w * MATH.half + this.shakeX + cam.zoom * (dx * c + dy * s));
    out.y = Math.round(this.h * BALANCE.view.centerY + this.shakeY + cam.zoom * (-dx * s + dy * c));
  }

  /** 월드 위치(+높이) → 화면 CSS px (프롬프트 말풍선 위치용) */
  project(g: Game, x: number, y: number, lift: number): { x: number; y: number } {
    const o = { x: 0, y: 0 };
    this.toScreen(g, x, y, o);
    return { x: o.x * this.scale, y: (o.y - lift * BALANCE.render.layerStep * g.camera.zoom) * this.scale };
  }

  /** 멀리 보는 동안 몇 장마다 속도를 재고, 느릴 때만 한 단계 가볍게 한다 */
  private pace(far: boolean): void {
    const P = BALANCE.render.pace;
    const now = performance.now();
    if (!far || this.lite >= P.strides.length - 1 || now - this.paceAt > P.resetMs) {
      this.paceAt = now;
      this.paceN = 0;
      return;
    }
    if (++this.paceN < P.frames) return;
    // 로딩 순간의 끊김에 속지 않게 두 번 이어서 느릴 때만 내린다
    const slow = (now - this.paceAt) / this.paceN > P.slowMs;
    if (slow && this.paceSlow) this.lite++;
    this.paceSlow = slow && !this.paceSlow;
    this.paceAt = now;
    this.paceN = 0;
  }

  render(g: Game): void {
    const ctx = this.ctx;
    const cam = g.camera;
    const zoom = cam.zoom;
    const R = BALANCE.render;
    const sh = g.zombie.shake;
    this.shakeX = sh > 0 ? Math.round(Math.sin(g.timeSec * BALANCE.zombie.fx.shakeHz) * sh) : 0;
    this.shakeY = sh > 0 ? Math.round(Math.cos(g.timeSec * BALANCE.zombie.fx.shakeHz * MATH.half * MATH.three) * sh) : 0;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.imageSmoothingEnabled = false;
    ctx.fillStyle = PALETTE.grass;
    ctx.fillRect(0, 0, this.w, this.h);

    // 바닥
    const cy = Math.cos(cam.yaw);
    const sy = Math.sin(cam.yaw);
    const cx0 = this.w * MATH.half + this.shakeX;
    const cy0 = this.h * BALANCE.view.centerY + this.shakeY;
    const margin = LAYOUT.world.margin;
    ctx.setTransform(zoom * cy, -zoom * sy, zoom * sy, zoom * cy, cx0 - zoom * (cam.x * cy + cam.y * sy), cy0 - zoom * (-cam.x * sy + cam.y * cy));
    // 줌 1 미만(전체 보기)에서 최근접 보간은 층마다 다른 픽셀을 버려 모델이 가루처럼 깨진다 → 그때만 부드러운 보간
    const minify = zoom < 1;
    this.pace(minify);
    ctx.imageSmoothingEnabled = minify;
    ctx.imageSmoothingQuality = this.lite > 0 ? 'low' : 'high';
    ctx.drawImage(this.floor, -margin, -margin);
    // 바닥 원: 가로등 안전지대·충전 링·충격파 예고(같은 변환 위에서 그린다)
    collectRings(g, this.rings);
    this.drawRings(ctx);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.imageSmoothingEnabled = false;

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

    // 그림자: 부드러운 원판 한 장을 타원으로 늘려 그린다(위치는 정수 px, 크기는 소수 허용)
    const shadowSprite = this.sprites.shadow();
    ctx.imageSmoothingEnabled = true;
    for (const it of vis) {
      if (it.shadow <= 0) continue;
      const f = this.bank.frame(it.model, it.anim, it.frame);
      const rx = Math.max(f.w, f.d) * MATH.half * R.shadowRadius * it.shadow * zoom * it.sxy;
      ctx.drawImage(shadowSprite, it.sx - rx, it.sy - rx * R.shadowRy, rx * MATH.two, rx * MATH.two * R.shadowRy);
    }
    ctx.imageSmoothingEnabled = false;

    // 물체: 층을 아래부터 쌓는다
    ctx.imageSmoothingEnabled = minify;
    let layerCount = 0;
    for (const it of vis) layerCount += this.drawItem(ctx, it, g, false);
    ctx.globalAlpha = R.ghostAlpha;
    for (const it of vis) if (it.ghost) this.drawItem(ctx, it, g, false);
    ctx.imageSmoothingEnabled = false;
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
      for (const it of vis) {
        this.drawGlow(ctx, it, g);
        if (it.aura > 0) this.drawAura(ctx, it, g);
      }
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
      // 시티팝 신스웨이브 네온 호라이즌: 위(마젠타)·아래(시안) 가장자리에서 신비롭게 번지는 빛
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = L.night * BALANCE.render.sky.edgeGlow;
      const topG = ctx.createLinearGradient(0, 0, 0, this.h * MATH.half);
      topG.addColorStop(0, PALETTE.bloomPink);
      topG.addColorStop(1, 'transparent');
      ctx.fillStyle = topG;
      ctx.fillRect(0, 0, this.w, this.h * MATH.half);
      const botG = ctx.createLinearGradient(0, this.h * MATH.half, 0, this.h);
      botG.addColorStop(0, 'transparent');
      botG.addColorStop(1, PALETTE.bloomCyan);
      ctx.fillStyle = botG;
      ctx.fillRect(0, this.h * MATH.half, this.w, this.h * MATH.half);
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
    // 멀리 볼 때는 층 간격이 1px 보다 훨씬 좁아 몇 층씩 건너뛰어도 티가 나지 않는다(맨 위층은 꼭 그린다)
    const stride = zoom < 1 ? Math.min(BALANCE.render.pace.strides[this.lite] ?? 1, Math.ceil(1 / zoom)) : 1;
    let n = 0;
    for (let z = 0; z < layers.length; z++) {
      const layer = layers[z];
      if (!layer || (layers.length - 1 - z) % stride !== 0) continue;
      const hz = z * it.sz + it.lift;
      ctx.setTransform(cr, sr, -sr, cr, it.sx + Math.round(leanX * z * it.sz), Math.round(it.sy - hz * step + leanY * z * it.sz));
      ctx.drawImage(layer, ox, oy);
      n++;
    }
    return n;
  }

  /** 바닥 원들(월드 좌표). 호출 전에 월드 변환이 걸려 있어야 한다 */
  private drawRings(ctx: CanvasRenderingContext2D): void {
    const F = BALANCE.zombie.fx;
    ctx.lineWidth = F.ringStroke;
    for (let i = 0; i < this.rings.n; i++) {
      const r = this.rings.items[i];
      if (!r || r.alpha <= 0) continue;
      ctx.strokeStyle = r.color;
      ctx.fillStyle = r.color;
      ctx.beginPath();
      if (r.arc >= 1) ctx.arc(r.x, r.y, Math.max(0, r.r), 0, MATH.tau);
      else ctx.arc(r.x, r.y, r.r, -MATH.halfPi, -MATH.halfPi + MATH.tau * r.arc);
      if (r.fill > 0 && r.arc >= 1) {
        ctx.globalAlpha = r.fill;
        ctx.fill();
      }
      ctx.globalAlpha = Math.min(1, r.alpha);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  /** 좀비 발밑의 초록 번짐 — 어두운 저녁에도 모델이 보이게 */
  private drawAura(ctx: CanvasRenderingContext2D, it: RenderItem, g: Game): void {
    const f = this.bank.frame(it.model, it.anim, it.frame);
    const zoom = g.camera.zoom;
    const size = (f.w + f.d) * zoom * it.sxy * BALANCE.zombie.fx.zombieGlowScale;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.imageSmoothingEnabled = true;
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = g.light.lamp * BALANCE.zombie.fx.zombieGlowAlpha;
    const by = it.sy - f.h * it.sz * MATH.half * BALANCE.render.layerStep * zoom;
    ctx.drawImage(this.sprites.bloom(PALETTE.zombie.glow), it.sx - size * MATH.half, by - size * MATH.half, size, size);
    ctx.imageSmoothingEnabled = false;
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
  }

  private drawGlow(ctx: CanvasRenderingContext2D, it: RenderItem, g: Game): void {
    const f = this.bank.frame(it.model, it.anim, it.frame);
    if (!f.anchor || it.glow <= BALANCE.stars.minLevel) return;
    // 가로등이 꺼지면 발광 층도 번짐도 같이 꺼진다
    ctx.globalAlpha = it.glow;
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
    const shimmer = 1 + Math.sin(g.timeSec * B.shimmerHz * MATH.tau + it.x + it.y) * B.shimmerAmp;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.imageSmoothingEnabled = true; // 번짐은 부드럽게 늘린다(물체 층은 도트 그대로)
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = Math.min(1, g.light.lamp * B.alpha * scale * it.glow * shimmer);
    const size = B.radius * MATH.two * zoom * (MATH.half + MATH.half * scale);
    ctx.drawImage(sprite, bx - size * MATH.half, by - size * MATH.half, size, size);
    if (it.model === 'lamp' || it.model === 'candyCaneLamp' || it.model === 'planetLamp' || it.model === 'lanternPost') {
      const gs = B.groundRadius * MATH.two * zoom;
      ctx.globalAlpha = Math.min(1, g.light.lamp * B.groundAlpha * it.glow * shimmer);
      ctx.drawImage(sprite, it.sx - gs * MATH.half, it.sy - gs * B.groundRy * MATH.half, gs, gs * B.groundRy);
      // 시티팝 네온 2중 후광(마젠타/시안 교차)으로 신비롭고 화려한 야간 조명 연출
      const hs = B.haloRadius * MATH.two * zoom * shimmer;
      const haloColor = Math.floor(it.x + it.y) % MATH.two === 0 ? PALETTE.bloomPink : PALETTE.bloomCyan;
      ctx.globalAlpha = g.light.lamp * B.haloAlpha * it.glow;
      ctx.drawImage(this.sprites.bloom(haloColor), it.sx - hs * MATH.half, it.sy - hs * B.groundRy * MATH.half, hs, hs * B.groundRy);
    }
    ctx.imageSmoothingEnabled = false;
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
        ctx.imageSmoothingEnabled = true;
        ctx.drawImage(this.sprites.bloom(p.color), px - gs * MATH.half, py - gs * MATH.half, gs, gs);
        ctx.imageSmoothingEnabled = false;
        ctx.globalAlpha = alpha * g.light.lamp;
        ctx.fillStyle = p.color;
        ctx.fillRect(px, py, 1, 1);
        ctx.globalCompositeOperation = 'source-over';
        continue;
      }
      if (p.kind === 'mist') {
        // 으스스한 초록·보라 안개: 크고 옅은 번짐
        const M = BALANCE.zombie.fx;
        const gs = BALANCE.render.bloom.radius * MATH.two * zoom * M.mistScale;
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = Math.min(alpha, Math.min(1, p.age)) * M.mistAlpha;
        ctx.imageSmoothingEnabled = true;
        ctx.drawImage(this.sprites.bloom(p.color), px - gs * MATH.half, py - gs * MATH.half, gs, gs);
        ctx.imageSmoothingEnabled = false;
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
