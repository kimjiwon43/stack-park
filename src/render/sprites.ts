// 작은 스프라이트: 빛 번짐(가산 혼합용 방사형 그라데이션)·그림자와 하트·별·음표 픽셀 도형. 색별로 한 번만 만든다.
import { BALANCE } from '../config/balance';
import { PALETTE } from '../config/palette';

type Glyph = keyof typeof BALANCE.sprites;

function canvas(w: number, h: number): { c: HTMLCanvasElement; ctx: CanvasRenderingContext2D } {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  if (!ctx) throw new Error('2D 컨텍스트를 만들 수 없다');
  return { c, ctx };
}

/** 단색 원판에 방사형 알파 마스크를 씌운 부드러운 스프라이트. 마스크는 알파만 쓰므로 RGB 보간 번짐(어두운 테두리)이 없다 */
function softDisc(color: string, radius: number, peak: number, stops: readonly (readonly [number, number])[]): HTMLCanvasElement {
  const size = radius + radius;
  const { c, ctx } = canvas(size, size);
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, size, size);
  const gr = ctx.createRadialGradient(radius, radius, 0, radius, radius, radius);
  for (const [t, a] of stops) gr.addColorStop(t, `rgba(0,0,0,${a * peak})`);
  ctx.globalCompositeOperation = 'destination-in';
  ctx.fillStyle = gr;
  ctx.fillRect(0, 0, size, size);
  return c;
}

export class Sprites {
  private readonly blooms = new Map<string, HTMLCanvasElement>();
  private readonly glyphs = new Map<string, HTMLCanvasElement>();
  private shadowSprite: HTMLCanvasElement | null = null;

  /** 부드럽게 퍼지는 빛 번짐(가산 혼합용). 반지름 = bloom.radius. 그릴 때 imageSmoothing 을 켠다 */
  bloom(color: string): HTMLCanvasElement {
    let s = this.blooms.get(color);
    if (!s) {
      const b = BALANCE.render.bloom;
      s = softDisc(color, b.radius, b.peak, b.falloff);
      this.blooms.set(color, s);
    }
    return s;
  }

  /** 부드러운 그림자 원판(타원은 그릴 때 늘려서) */
  shadow(): HTMLCanvasElement {
    if (!this.shadowSprite) {
      const sh = BALANCE.render.shadow;
      this.shadowSprite = softDisc(PALETTE.shadowTint, sh.radius, sh.peak, sh.falloff);
    }
    return this.shadowSprite;
  }

  glyph(kind: Glyph, color: string): HTMLCanvasElement {
    const key = `${kind}:${color}`;
    let s = this.glyphs.get(key);
    if (!s) {
      const rows = BALANCE.sprites[kind];
      const w = rows[0]?.length ?? 1;
      const { c, ctx } = canvas(w, rows.length);
      ctx.fillStyle = color;
      rows.forEach((row, y) => {
        for (let x = 0; x < row.length; x++) if (row[x] === '1') ctx.fillRect(x, y, 1, 1);
      });
      s = c;
      this.glyphs.set(key, s);
    }
    return s;
  }
}
