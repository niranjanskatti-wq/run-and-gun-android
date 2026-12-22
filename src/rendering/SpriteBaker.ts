import type { PaletteMap } from './Palette';

export interface BakedSprite {
  readonly width: number;
  readonly height: number;
  readonly normal: HTMLCanvasElement;
  readonly flippedX: HTMLCanvasElement;
}

/**
 * Compiles ASCII string-grid pixel matrices into cached offscreen canvases
 * (both normal and horizontally flipped) at startup so runtime rendering has
 * zero per-pixel drawing and zero external image dependencies.
 */
export function bakeSpriteMatrix(rows: readonly string[], palette: PaletteMap): BakedSprite {
  const height = rows.length;
  const width = rows.reduce((max, row) => Math.max(max, row.length), 0);

  const normal = createPixelCanvas(width, height);
  const flippedX = createPixelCanvas(width, height);

  const nCtx = normal.getContext('2d');
  const fCtx = flippedX.getContext('2d');
  if (!nCtx || !fCtx) {
    throw new Error('Failed to create offscreen sprite canvas context');
  }

  for (let y = 0; y < height; y++) {
    const row = rows[y] ?? '';
    for (let x = 0; x < row.length; x++) {
      const symbol = row[x];
      if (!symbol || symbol === '.' || symbol === ' ') continue;
      const color = palette[symbol];
      if (!color) continue;
      nCtx.fillStyle = color;
      nCtx.fillRect(x, y, 1, 1);
      fCtx.fillStyle = color;
      fCtx.fillRect(width - 1 - x, y, 1, 1);
    }
  }

  return { width, height, normal, flippedX };
}

export function createPixelCanvas(width: number, height: number): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(width));
  canvas.height = Math.max(1, Math.round(height));
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.imageSmoothingEnabled = false;
  }
  return canvas;
}

/**
 * Draws a baked sprite onto a context with crisp integer-snapped coordinates.
 */
export function drawBakedSprite(
  ctx: CanvasRenderingContext2D,
  sprite: BakedSprite,
  x: number,
  y: number,
  flipX = false,
): void {
  const source = flipX ? sprite.flippedX : sprite.normal;
  ctx.drawImage(source, Math.round(x), Math.round(y));
}

/**
 * Bakes a 1-frame canvas via a callback once at startup for larger procedural art
 * (parallax mountain ranges, palm canopies, rocky cliff walls, bold title logo).
 */
export function bakeCanvas(
  width: number,
  height: number,
  draw: (ctx: CanvasRenderingContext2D) => void,
): HTMLCanvasElement {
  const canvas = createPixelCanvas(width, height);
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Failed to create offscreen bake canvas context');
  }
  ctx.imageSmoothingEnabled = false;
  draw(ctx);
  return canvas;
}
