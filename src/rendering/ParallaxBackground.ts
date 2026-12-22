import { VIRTUAL_HEIGHT, VIRTUAL_WIDTH } from '../core/Config';
import { PALETTE } from './Palette';
import { bakeCanvas } from './SpriteBaker';

interface StarPoint {
  x: number;
  y: number;
  phase: number;
  color: string;
}

/**
 * Multi-layer retro arcade parallax background matching the art bible:
 * - Layer 0 (0.05x): Pitch-black sky with twinkling cyan/white stars
 * - Layer 1 (0.20x): Jagged snow-capped white-and-charcoal mountain peaks
 * - Layer 2 (0.50x): Repeating tropical palm-tree treeline with rounded jungle bushes
 */
export class ParallaxBackground {
  private readonly stars: readonly StarPoint[];
  private readonly mountainStrip: HTMLCanvasElement;
  private readonly palmStrip: HTMLCanvasElement;
  private readonly mountainStripWidth = 288;
  private readonly palmStripWidth = 192;

  constructor() {
    this.stars = generateDeterministicStars(68, VIRTUAL_WIDTH, 185);
    this.mountainStrip = bakeMountainStrip(this.mountainStripWidth, 64);
    this.palmStrip = bakePalmTreelineStrip(this.palmStripWidth, 56);
  }

  /**
   * Gameplay backdrop framed with mountains and palm canopy meeting the cliff top (~y=128).
   */
  drawGameplay(ctx: CanvasRenderingContext2D, cameraX: number, tickCount: number): void {
    ctx.fillStyle = PALETTE.skyBlack;
    ctx.fillRect(0, 0, VIRTUAL_WIDTH, VIRTUAL_HEIGHT);

    // Layer 0 (0.05x): twinkling stars across upper sky
    this.drawStars(ctx, cameraX * 0.05, tickCount, 118);

    // Layer 1 (0.20x): snow-capped mountain range
    const mtnScroll = ((Math.floor(cameraX * 0.2) % this.mountainStripWidth) + this.mountainStripWidth) % this.mountainStripWidth;
    for (let x = -mtnScroll; x < VIRTUAL_WIDTH; x += this.mountainStripWidth) {
      ctx.drawImage(this.mountainStrip, x, 30);
    }

    // Layer 2 (0.50x): dense tropical palm-tree treeline behind the playable ridge
    const palmScroll = ((Math.floor(cameraX * 0.5) % this.palmStripWidth) + this.palmStripWidth) % this.palmStripWidth;
    for (let x = -palmScroll; x < VIRTUAL_WIDTH; x += this.palmStripWidth) {
      ctx.drawImage(this.palmStrip, x, 80);
    }
  }

  /**
   * Title Screen backdrop matching the reference composition:
   * stars overhead, continuous row of snow-capped peaks lower down, palm canopy along bottom border.
   */
  drawTitleBackdrop(ctx: CanvasRenderingContext2D, tickCount: number): void {
    ctx.fillStyle = PALETTE.skyBlack;
    ctx.fillRect(0, 0, VIRTUAL_WIDTH, VIRTUAL_HEIGHT);

    // Stars filling the full night sky above the mountain range
    this.drawStars(ctx, 0, tickCount, 178);

    // Snow-capped mountain range anchored cleanly across lower third
    for (let x = -18; x < VIRTUAL_WIDTH; x += this.mountainStripWidth) {
      ctx.drawImage(this.mountainStrip, x, 134);
    }

    // Lush green palm canopy cropping the bottom border
    for (let x = 0; x < VIRTUAL_WIDTH; x += this.palmStripWidth) {
      ctx.drawImage(this.palmStrip, x, 190);
    }
    ctx.fillStyle = PALETTE.palmDeep;
    ctx.fillRect(0, 236, VIRTUAL_WIDTH, 4);
  }

  private drawStars(
    ctx: CanvasRenderingContext2D,
    scrollX: number,
    tickCount: number,
    maxY: number,
  ): void {
    const offset = Math.floor(scrollX);
    for (const star of this.stars) {
      if (star.y > maxY) continue;
      const twinkleCycle = (tickCount + star.phase) % 140;
      if (twinkleCycle < 5) continue;

      const sx = (((star.x - offset) % VIRTUAL_WIDTH) + VIRTUAL_WIDTH) % VIRTUAL_WIDTH;
      ctx.fillStyle = twinkleCycle < 14 ? PALETTE.starDim : star.color;
      ctx.fillRect(sx, star.y, 1, 1);
    }
  }
}

function generateDeterministicStars(count: number, width: number, maxY: number): StarPoint[] {
  const stars: StarPoint[] = [];
  let seed = 0x1a2b3c4d;
  const next = (): number => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 0xffffffff;
  };

  for (let i = 0; i < count; i++) {
    const r = next();
    const color =
      r < 0.5 ? PALETTE.starCyan : r < 0.8 ? PALETTE.starWhite : PALETTE.starDim;
    stars.push({
      x: Math.floor(next() * width),
      y: Math.floor(next() * maxY) + 3,
      phase: Math.floor(next() * 140),
      color,
    });
  }
  return stars;
}

function drawJaggedPeak(
  ctx: CanvasRenderingContext2D,
  centerX: number,
  baseY: number,
  halfWidth: number,
  height: number,
): void {
  for (let row = 0; row < height; row++) {
    const y = baseY - height + row;
    const progress = row / height;
    const ridgeNoise = ((row * 13 + centerX * 7) % 5) - 2;
    const span = Math.max(1, Math.round(halfWidth * Math.pow(progress, 0.92) + ridgeNoise * 0.45));

    const leftX = centerX - span;
    const rightX = centerX + span;

    for (let x = leftX; x <= rightX; x++) {
      const relX = (x - centerX) / Math.max(1, span);
      const hash = ((x * 37 + y * 91) & 15) / 15;

      // Upper summit snow cap with crisp 8-bit checkerboard/stipple melt into charcoal base
      const snowBoundary = 0.52 - Math.abs(relX) * 0.14 + (hash - 0.5) * 0.18;
      if (progress < snowBoundary) {
        if (relX < -0.18 || (relX < 0.08 && hash < 0.6)) {
          ctx.fillStyle = PALETTE.mtnWhite;
        } else if (relX < 0.35) {
          ctx.fillStyle = hash < 0.5 ? PALETTE.mtnSilver : PALETTE.mtnWhite;
        } else {
          ctx.fillStyle = hash < 0.5 ? PALETTE.mtnSlate : PALETTE.mtnSilver;
        }
        ctx.fillRect(x, y, 1, 1);
      } else if (progress < 0.84) {
        const slopeFade = (progress - snowBoundary) / Math.max(0.01, 0.84 - snowBoundary);
        if (slopeFade < hash) {
          ctx.fillStyle = relX < 0 ? PALETTE.mtnSilver : PALETTE.mtnSlate;
          ctx.fillRect(x, y, 1, 1);
        } else if (hash > 0.38) {
          ctx.fillStyle = PALETTE.mtnCharcoal;
          ctx.fillRect(x, y, 1, 1);
        }
      } else {
        // Dotted fade into deep night black at base
        if (hash > 0.68 + (progress - 0.84) * 1.6) {
          ctx.fillStyle = PALETTE.mtnCharcoal;
          ctx.fillRect(x, y, 1, 1);
        }
      }
    }
  }
}

function bakeMountainStrip(width: number, height: number): HTMLCanvasElement {
  return bakeCanvas(width, height, (ctx) => {
    const peaks: readonly [number, number, number][] = [
      [0, 26, 46],
      [48, 28, 54],
      [96, 24, 42],
      [144, 30, 56],
      [192, 26, 48],
      [240, 28, 52],
      [288, 26, 46],
    ];
    for (const [cx, halfW, h] of peaks) {
      drawJaggedPeak(ctx, cx, height, halfW, h);
    }
  });
}

function drawPalmTree(ctx: CanvasRenderingContext2D, baseX: number, baseY: number, height: number, lean: number): void {
  const crownX = baseX + lean;
  const crownY = baseY - height;

  // Curved segmented bark trunk
  for (let i = 0; i < height; i++) {
    const t = i / height;
    const tx = Math.round(baseX + lean * t * t);
    const ty = baseY - i;
    ctx.fillStyle = PALETTE.trunkDark;
    ctx.fillRect(tx - 2, ty, 4, 1);
    ctx.fillStyle = i % 3 === 0 ? PALETTE.trunkLight : PALETTE.trunkMid;
    ctx.fillRect(tx - 1, ty, 2, 1);
  }

  // Radiating layered palm fronds
  const fronds: readonly [number, number, number, number][] = [
    [-16, -2, -12, 8],
    [-12, -8, -14, 1],
    [-6, -12, -9, -4],
    [0, -13, 0, -4],
    [6, -12, 9, -4],
    [12, -8, 14, 1],
    [16, -2, 12, 8],
    [-10, 4, -8, 10],
    [10, 4, 8, 10],
  ];

  for (const [dx, dy, midX, midY] of fronds) {
    const steps = 12;
    for (let s = 0; s <= steps; s++) {
      const t = s / steps;
      const omt = 1 - t;
      const fx = Math.round(crownX + 2 * omt * t * midX + t * t * dx);
      const fy = Math.round(crownY + 2 * omt * t * midY + t * t * dy);
      ctx.fillStyle = PALETTE.palmDeep;
      ctx.fillRect(fx - 1, fy + 1, 3, 2);
      ctx.fillStyle = s < 4 ? PALETTE.palmLight : s < 8 ? PALETTE.palmBright : PALETTE.palmMid;
      ctx.fillRect(fx - 1, fy, 2, 2);
      if (s < 3) {
        ctx.fillStyle = PALETTE.palmLight;
        ctx.fillRect(fx, fy - 1, 1, 1);
      }
    }
  }
}

function drawBushCluster(ctx: CanvasRenderingContext2D, cx: number, cy: number, rx: number, ry: number): void {
  for (let y = cy - ry; y <= cy + ry; y++) {
    for (let x = cx - rx; x <= cx + rx; x++) {
      const dx = (x - cx) / rx;
      const dy = (y - cy) / ry;
      const d = dx * dx + dy * dy;
      if (d > 1.0) continue;
      if (dy > 0.35 || d > 0.85) {
        ctx.fillStyle = PALETTE.palmDeep;
      } else if (dy > -0.1) {
        ctx.fillStyle = PALETTE.palmDark;
      } else if (dy > -0.55) {
        ctx.fillStyle = PALETTE.palmMid;
      } else {
        ctx.fillStyle = PALETTE.palmBright;
      }
      ctx.fillRect(x, y, 1, 1);
    }
  }
}

function bakePalmTreelineStrip(width: number, height: number): HTMLCanvasElement {
  return bakeCanvas(width, height, (ctx) => {
    // Dense dark canopy mass behind individual palms
    ctx.fillStyle = PALETTE.palmDeep;
    ctx.fillRect(0, 26, width, height - 26);

    // Background row of rounded tree crowns
    for (let x = 0; x < width + 24; x += 24) {
      drawBushCluster(ctx, x, 28, 15, 13);
    }

    // Distinct tropical palms repeating seamlessly across strip width
    const palms: readonly [number, number, number][] = [
      [14, 42, -3],
      [42, 46, 3],
      [70, 40, -2],
      [98, 45, 2],
      [126, 43, -3],
      [154, 47, 2],
      [182, 41, -1],
    ];
    for (const [px, h, lean] of palms) {
      drawPalmTree(ctx, px, height - 2, h, lean);
    }

    // Lower rounded jungle bushes along bottom horizon
    for (let x = 4; x < width + 16; x += 18) {
      drawBushCluster(ctx, x, height - 7, 11, 9);
      drawBushCluster(ctx, x + 9, height - 5, 9, 7);
    }

    // Crisp dark undergrowth base band
    ctx.fillStyle = PALETTE.palmDeep;
    ctx.fillRect(0, height - 3, width, 3);
  });
}
