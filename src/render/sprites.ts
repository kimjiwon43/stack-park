// 작은 스프라이트: 빛 번짐(가산 혼합용 동심원)과 하트·별·음표 픽셀 도형. 색별로 한 번만 만든다.
import { BALANCE, MATH } from '../config/balance';

type Glyph = keyof typeof BALANCE.sprites;

function canvas(w: number, h: number): { c: HTMLCanvasElement; ctx: CanvasRenderingContext2D } {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  if (!ctx) throw new Error('2D 컨텍스트를 만들 수 없다');
  return { c, ctx };
}

export class Sprites {
  private readonly blooms = new Map<string, HTMLCanvasElement>();
  private readonly glyphs = new Map<string, HTMLCanvasElement>();

  /** 동심원 몇 겹을 겹쳐 그린 계단식 번짐(도트 느낌). 반지름 = bloom.radius */
  bloom(color: string): HTMLCanvasElement {
    let s = this.blooms.get(color);
    if (!s) {
      const b = BALANCE.render.bloom;
      const size = b.radius + b.radius;
      const { c, ctx } = canvas(size, size);
      ctx.fillStyle = color;
      ctx.globalAlpha = b.ringAlpha;
      for (const f of b.rings) {
        ctx.beginPath();
        ctx.arc(b.radius, b.radius, b.radius * f, 0, MATH.tau);
        ctx.fill();
      }
      s = c;
      this.blooms.set(color, s);
    }
    return s;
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
