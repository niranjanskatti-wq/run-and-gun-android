import { VIRTUAL_HEIGHT } from '../core/Config';
import { bakeCanvas } from './SpriteBaker';

interface StarPoint {
  x: number;
  y: number;
  phase: number;
  color: string;
}

/**
 * Next-gen 16-bit / Neo-Geo multi-layer atmospheric parallax background:
 * - Midnight navy-to-indigo gradient sky + twinkling stars + crescent moon w/ soft halo
 * - Faint distant amber warzone horizon glow + slow sweeping anti-aircraft searchlights
 * - Non-repeating 480px mountain range (spires, mid ridges, shadow peaks) + blue-teal mist band
 * - Two-layer tropical palm canopy (shadowed back layer + rich mid layer)
 * Adapts seamlessly to any dynamic ultrawide viewport width (426..560px).
 */
export class ParallaxBackground {
  private readonly stars: readonly StarPoint[];
  private readonly moon: HTMLCanvasElement;
  private readonly moonHalo: HTMLCanvasElement;
  private readonly mountainStrip: HTMLCanvasElement;
  private readonly palmBackStrip: HTMLCanvasElement;
  private readonly palmFrontStrip: HTMLCanvasElement;

  private readonly mountainStripWidth = 480;
  private readonly palmBackWidth = 256;
  private readonly palmFrontWidth = 256;

  constructor() {
    this.stars = generateDeterministicStars(88, 560, 148);
    this.moon = bakeCrescentMoon();
    this.moonHalo = bakeMoonHalo();
    this.mountainStrip = bakeMountainRange(this.mountainStripWidth, 74);
    this.palmBackStrip = bakePalmLayer(this.palmBackWidth, 54, true);
    this.palmFrontStrip = bakePalmLayer(this.palmFrontWidth, 58, false);
  }

  drawGameplay(
    ctx: CanvasRenderingContext2D,
    cameraX: number,
    viewWidth: number,
    tickCount: number,
  ): void {
    // 1. Deep midnight navy-to-indigo gradient sky
    this.drawSkyGradient(ctx, viewWidth, VIRTUAL_HEIGHT);

    // 2. Twinkling starfield (0.04x)
    this.drawStars(ctx, cameraX * 0.04, viewWidth, tickCount, 112);

    // 3. Crescent moon + soft halo (0.03x)
    const moonX = Math.round(viewWidth * 0.78 - (cameraX * 0.02) % 60);
    ctx.drawImage(this.moonHalo, moonX - 24, -8);
    ctx.drawImage(this.moon, moonX, 12);

    // 4. Distant amber warzone glow + sweeping AA searchlights on far horizon
    this.drawWarzoneHorizon(ctx, viewWidth, tickCount, 98);

    // 5. Non-repeating multi-tone mountain range (0.18x)
    const mtnScroll =
      ((Math.floor(cameraX * 0.18) % this.mountainStripWidth) + this.mountainStripWidth) %
      this.mountainStripWidth;
    for (let x = -mtnScroll; x < viewWidth; x += this.mountainStripWidth) {
      ctx.drawImage(this.mountainStrip, x, 28);
    }

    // 6. Translucent blue-teal atmospheric mist band separating mountains from jungle
    this.drawMistBand(ctx, viewWidth, 76, 30);

    // 7. Distant shadowed jungle palm layer (0.34x)
    const backScroll =
      ((Math.floor(cameraX * 0.34) % this.palmBackWidth) + this.palmBackWidth) %
      this.palmBackWidth;
    for (let x = -backScroll; x < viewWidth; x += this.palmBackWidth) {
      ctx.drawImage(this.palmBackStrip, x, 72);
    }

    // 8. Rich mid-ground palm treeline & foliage with subtle frond sway (0.52x)
    const sway = Math.round(Math.sin(tickCount * 0.035) * 1.1);
    const frontScroll =
      ((Math.floor(cameraX * 0.52) % this.palmFrontWidth) + this.palmFrontWidth) %
      this.palmFrontWidth;
    for (let x = -frontScroll; x < viewWidth; x += this.palmFrontWidth) {
      ctx.drawImage(this.palmFrontStrip, x + sway, 76);
    }

    // Soft dark separation vignette right behind playable ridge so the hero pops sharply
    ctx.fillStyle = 'rgba(4, 10, 18, 0.32)';
    ctx.fillRect(0, 86, viewWidth, 34);
  }

  drawTitleBackdrop(ctx: CanvasRenderingContext2D, viewWidth: number, tickCount: number): void {
    this.drawSkyGradient(ctx, viewWidth, VIRTUAL_HEIGHT);
    this.drawStars(ctx, 0, viewWidth, tickCount, 175);

    ctx.drawImage(this.moonHalo, viewWidth - 110, 0);
    ctx.drawImage(this.moon, viewWidth - 86, 20);
    this.drawWarzoneHorizon(ctx, viewWidth, tickCount, 172);

    for (let x = -20; x < viewWidth; x += this.mountainStripWidth) {
      ctx.drawImage(this.mountainStrip, x, 124);
    }
    this.drawMistBand(ctx, viewWidth, 168, 28);
    for (let x = 0; x < viewWidth; x += this.palmFrontWidth) {
      ctx.drawImage(this.palmFrontStrip, x, 186);
    }
    ctx.fillStyle = '#041c0a';
    ctx.fillRect(0, 236, viewWidth, 4);
  }

  private drawSkyGradient(ctx: CanvasRenderingContext2D, width: number, height: number): void {
    const bands: readonly [number, number, string][] = [
      [0, 24, '#030611'],
      [24, 24, '#050b1c'],
      [48, 26, '#08122b'],
      [74, 26, '#0c1a3a'],
      [100, 28, '#122248'],
      [128, height - 128, '#0b162e'],
    ];
    for (const [y, h, color] of bands) {
      ctx.fillStyle = color;
      ctx.fillRect(0, y, width, h);
    }
  }

  private drawWarzoneHorizon(
    ctx: CanvasRenderingContext2D,
    viewWidth: number,
    tickCount: number,
    horizonY: number,
  ): void {
    // Distant subtle pulsing amber warzone fire glow along far horizon
    const pulse = 0.08 + 0.05 * Math.sin(tickCount * 0.03);
    ctx.fillStyle = `rgba(255, 118, 28, ${pulse.toFixed(3)})`;
    ctx.fillRect(0, horizonY - 26, viewWidth, 26);
    ctx.fillStyle = `rgba(255, 180, 68, ${(pulse * 0.65).toFixed(3)})`;
    ctx.fillRect(0, horizonY - 12, viewWidth, 12);

    // Two slow sweeping anti-aircraft searchlights
    const beams: readonly [number, number, number][] = [
      [viewWidth * 0.24, 0.0085, 0.4],
      [viewWidth * 0.68, -0.0068, 1.9],
    ];
    for (const [bx, speed, phase] of beams) {
      const angle = -Math.PI / 2 + Math.sin(tickCount * speed + phase) * 0.58;
      const tipX = bx + Math.cos(angle) * 140;
      const tipY = horizonY + Math.sin(angle) * 140;
      ctx.fillStyle = 'rgba(180, 232, 255, 0.075)';
      ctx.beginPath();
      ctx.moveTo(bx - 2, horizonY);
      ctx.lineTo(tipX - 18, tipY);
      ctx.lineTo(tipX + 18, tipY);
      ctx.lineTo(bx + 2, horizonY);
      ctx.closePath();
      ctx.fill();
    }
  }

  private drawMistBand(
    ctx: CanvasRenderingContext2D,
    viewWidth: number,
    topY: number,
    height: number,
  ): void {
    const slices = 5;
    const sh = Math.ceil(height / slices);
    for (let i = 0; i < slices; i++) {
      const alpha = (i + 1) / slices * 0.22;
      ctx.fillStyle = `rgba(62, 134, 168, ${alpha.toFixed(3)})`;
      ctx.fillRect(0, topY + i * sh, viewWidth, sh);
    }
  }

  private drawStars(
    ctx: CanvasRenderingContext2D,
    scrollX: number,
    viewWidth: number,
    tickCount: number,
    maxY: number,
  ): void {
    const offset = Math.floor(scrollX);
    for (const star of this.stars) {
      if (star.y > maxY) continue;
      const twinkleCycle = (tickCount + star.phase) % 140;
      if (twinkleCycle < 5) continue;
      const sx = (((star.x - offset) % viewWidth) + viewWidth) % viewWidth;
      ctx.fillStyle = twinkleCycle < 14 ? '#406080' : star.color;
      ctx.fillRect(sx, star.y, 1, 1);
    }
  }
}

function generateDeterministicStars(count: number, maxW: number, maxY: number): StarPoint[] {
  const stars: StarPoint[] = [];
  let seed = 0x1a2b3c4d;
  const next = (): number => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 0xffffffff;
  };
  for (let i = 0; i < count; i++) {
    const r = next();
    const color = r < 0.45 ? '#88eeff' : r < 0.8 ? '#f4faff' : '#5882a8';
    stars.push({
      x: Math.floor(next() * maxW),
      y: Math.floor(next() * maxY) + 3,
      phase: Math.floor(next() * 140),
      color,
    });
  }
  return stars;
}

function bakeMoonHalo(): HTMLCanvasElement {
  return bakeCanvas(76, 76, (ctx) => {
    const grad = ctx.createRadialGradient(38, 38, 6, 38, 38, 38);
    grad.addColorStop(0, 'rgba(200, 232, 255, 0.34)');
    grad.addColorStop(0.45, 'rgba(88, 152, 224, 0.14)');
    grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 76, 76);
  });
}

function bakeCrescentMoon(): HTMLCanvasElement {
  return bakeCanvas(28, 28, (ctx) => {
    for (let y = 0; y < 28; y++) {
      for (let x = 0; x < 28; x++) {
        const dMain = Math.hypot(x - 14, y - 14);
        const dCut = Math.hypot(x - 19, y - 12);
        if (dMain > 10.5) continue;
        if (dCut < 8.4) continue;
        if (dMain > 9.3) ctx.fillStyle = '#a8cce8';
        else if (x < 10 && y < 14) ctx.fillStyle = '#ffffff';
        else ctx.fillStyle = '#dceeff';
        ctx.fillRect(x, y, 1, 1);
      }
    }
  });
}

function drawVariedPeak(
  ctx: CanvasRenderingContext2D,
  cx: number,
  baseY: number,
  halfW: number,
  height: number,
  distant: boolean,
): void {
  for (let row = 0; row < height; row++) {
    const y = baseY - height + row;
    const p = row / height;
    const jag = Math.round(Math.sin(row * 0.45 + cx * 0.13) * 1.4);
    const span = Math.max(1, Math.round(halfW * Math.pow(p, 0.88) + jag));

    for (let x = cx - span; x <= cx + span; x++) {
      const rel = (x - cx) / Math.max(1, span);
      const hash = ((x * 37 + y * 91) & 15) / 15;
      if (distant) {
        ctx.fillStyle = rel < -0.1 ? '#263a5c' : '#182640';
        if (p < 0.32 && hash > 0.35) ctx.fillStyle = '#3a5478';
        ctx.fillRect(x, y, 1, 1);
        continue;
      }

      const snowLine = 0.48 - Math.abs(rel) * 0.18 + (hash - 0.5) * 0.16;
      if (p < snowLine) {
        ctx.fillStyle = rel < -0.15 ? '#f8fcff' : rel < 0.25 ? '#c4d8ec' : '#7a98b8';
      } else if (p < 0.82) {
        ctx.fillStyle = rel < -0.1 ? '#3c5474' : '#202e46';
        if (hash > 0.72 && rel < 0.1) ctx.fillStyle = '#607a9c';
      } else {
        ctx.fillStyle = hash > 0.5 ? '#162238' : '#10182a';
      }
      ctx.fillRect(x, y, 1, 1);
    }
  }
}

function bakeMountainRange(width: number, height: number): HTMLCanvasElement {
  return bakeCanvas(width, height, (ctx) => {
    // Back distant shadowed ridges (no repeat feel across 480px)
    const farPeaks: readonly [number, number, number][] = [
      [34, 48, 38],
      [118, 56, 44],
      [208, 44, 34],
      [298, 58, 46],
      [388, 52, 42],
      [458, 44, 36],
    ];
    for (const [cx, hw, h] of farPeaks) drawVariedPeak(ctx, cx, height, hw, h, true);

    // Foreground snow-capped jagged spires & ridges wrapping seamlessly at 0/480
    const nearPeaks: readonly [number, number, number][] = [
      [0, 34, 52],
      [68, 42, 64],
      [134, 30, 44],
      [196, 46, 68],
      [268, 36, 52],
      [336, 44, 62],
      [414, 38, 54],
      [480, 34, 52],
    ];
    for (const [cx, hw, h] of nearPeaks) drawVariedPeak(ctx, cx, height, hw, h, false);
  });
}

function drawDetailedPalm(
  ctx: CanvasRenderingContext2D,
  baseX: number,
  baseY: number,
  height: number,
  lean: number,
  darkLayer: boolean,
): void {
  const crownX = baseX + lean;
  const crownY = baseY - height;

  for (let i = 0; i < height; i++) {
    const t = i / height;
    const tx = Math.round(baseX + lean * t * t);
    const ty = baseY - i;
    ctx.fillStyle = darkLayer ? '#0c1814' : '#2c1608';
    ctx.fillRect(tx - 2, ty, 5, 1);
    ctx.fillStyle = darkLayer ? '#18281c' : i % 3 === 0 ? '#6e3a16' : '#4a240c';
    ctx.fillRect(tx - 1, ty, 3, 1);
  }

  const fronds: readonly [number, number, number, number][] = [
    [-19, 1, -13, 10],
    [-16, -7, -15, 2],
    [-9, -13, -10, -4],
    [0, -14, 0, -5],
    [9, -13, 10, -4],
    [16, -7, 15, 2],
    [19, 1, 13, 10],
    [-12, 6, -9, 12],
    [12, 6, 9, 12],
  ];

  for (const [dx, dy, midX, midY] of fronds) {
    for (let s = 0; s <= 12; s++) {
      const t = s / 12;
      const omt = 1 - t;
      const fx = Math.round(crownX + 2 * omt * t * midX + t * t * dx);
      const fy = Math.round(crownY + 2 * omt * t * midY + t * t * dy);
      ctx.fillStyle = darkLayer ? '#071c12' : '#042a0a';
      ctx.fillRect(fx - 1, fy + 1, 3, 2);
      ctx.fillStyle = darkLayer
        ? s < 5
          ? '#16442a'
          : '#0e301e'
        : s < 4
          ? '#409e2a'
          : s < 8
            ? '#1e6e1c'
            : '#0c4814';
      ctx.fillRect(fx - 1, fy, 2, 2);
    }
  }
}

function drawFoliageMound(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  darkLayer: boolean,
): void {
  for (let y = cy - ry; y <= cy + ry; y++) {
    for (let x = cx - rx; x <= cx + rx; x++) {
      const dx = (x - cx) / rx;
      const dy = (y - cy) / ry;
      const d = dx * dx + dy * dy;
      if (d > 1) continue;
      if (darkLayer) {
        ctx.fillStyle = dy > 0.25 ? '#061812' : dy > -0.25 ? '#0c281c' : '#163c28';
      } else {
        ctx.fillStyle =
          dy > 0.35 || d > 0.85 ? '#04220a' : dy > -0.05 ? '#0a3e12' : dy > -0.45 ? '#16641a' : '#2a8e24';
      }
      ctx.fillRect(x, y, 1, 1);
    }
  }
}

function bakePalmLayer(width: number, height: number, darkLayer: boolean): HTMLCanvasElement {
  return bakeCanvas(width, height, (ctx) => {
    ctx.fillStyle = darkLayer ? '#071812' : '#041c0a';
    ctx.fillRect(0, 28, width, height - 28);

    for (let x = 0; x < width + 28; x += 28) {
      drawFoliageMound(ctx, x, darkLayer ? 29 : 31, 18, 13, darkLayer);
    }

    const palms: readonly [number, number, number][] = darkLayer
      ? [
          [18, 40, -4],
          [66, 46, 3],
          [116, 42, -2],
          [170, 48, 4],
          [222, 41, -3],
        ]
      : [
          [28, 44, 3],
          [78, 39, -3],
          [128, 46, 2],
          [182, 41, -4],
          [232, 45, 2],
        ];
    for (const [px, h, lean] of palms) {
      drawDetailedPalm(ctx, px, height - 2, h, lean, darkLayer);
    }

    for (let x = 6; x < width + 20; x += 20) {
      drawFoliageMound(ctx, x, height - 7, 13, 9, darkLayer);
    }
  });
}
