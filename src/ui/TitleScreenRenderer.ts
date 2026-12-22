import { VIRTUAL_HEIGHT } from '../core/Config';
import { PALETTE } from '../rendering/Palette';
import type { ParallaxBackground } from '../rendering/ParallaxBackground';
import { bakeCanvas, bakeSpriteMatrix, drawBakedSprite, type BakedSprite } from '../rendering/SpriteBaker';

// 5x7 crisp bitmap font glyphs for metallic "PRESS TO START" lettering
const BITMAP_FONT: Readonly<Record<string, readonly string[]>> = {
  P: ['11110', '10001', '10001', '11110', '10000', '10000', '10000'],
  R: ['11110', '10001', '10001', '11110', '10100', '10010', '10001'],
  E: ['11111', '10000', '10000', '11110', '10000', '10000', '11111'],
  S: ['01111', '10000', '10000', '01110', '00001', '00001', '11110'],
  T: ['11111', '00100', '00100', '00100', '00100', '00100', '00100'],
  O: ['01110', '10001', '10001', '10001', '10001', '10001', '01110'],
  A: ['01110', '10001', '10001', '11111', '10001', '10001', '10001'],
  ' ': ['0000', '0000', '0000', '0000', '0000', '0000', '0000'],
};

const FALCON_PALETTE = {
  d: PALETTE.goldCursorDark,
  m: PALETTE.goldCursorMid,
  b: PALETTE.goldCursorBright,
  o: '#000000',
} as const;

const FALCON_MATRIX = [
  '......obbbo......',
  'oo...obbbmbo...oo',
  'obbo.ommmbmo.obbo',
  'ombbbommbmbombbmo',
  '.odmbmmbmbmmbmdo.',
  '..ooddmmmmmddoo..',
  '.....oodmmdoo....',
  '......ombbmo.....',
  '.......oddo......',
];

// Bold chrome block letters for "ONTRA" (each 12x16 grid scaled crisp inside emblem)
const ONTRA_GLYPHS: Readonly<Record<string, readonly string[]>> = {
  O: [
    '..11111111..',
    '.1111111111.',
    '111111111111',
    '1111....1111',
    '1111....1111',
    '1111....1111',
    '1111....1111',
    '1111....1111',
    '1111....1111',
    '1111....1111',
    '1111....1111',
    '111111111111',
    '.1111111111.',
    '..11111111..',
  ],
  N: [
    '1111....1111',
    '11111...1111',
    '111111..1111',
    '1111111.1111',
    '1111.1111111',
    '1111..111111',
    '1111...11111',
    '1111....1111',
    '1111....1111',
    '1111....1111',
    '1111....1111',
    '1111....1111',
    '1111....1111',
    '1111....1111',
  ],
  T: [
    '111111111111',
    '111111111111',
    '111111111111',
    '....1111....',
    '....1111....',
    '....1111....',
    '....1111....',
    '....1111....',
    '....1111....',
    '....1111....',
    '....1111....',
    '....1111....',
    '....1111....',
    '....1111....',
  ],
  R: [
    '1111111111..',
    '11111111111.',
    '111111111111',
    '1111....1111',
    '1111....1111',
    '11111111111.',
    '1111111111..',
    '111111111...',
    '1111..1111..',
    '1111...1111.',
    '1111...1111.',
    '1111....1111',
    '1111....1111',
    '1111....1111',
  ],
  A: [
    '....1111....',
    '...111111...',
    '..11111111..',
    '.1111..1111.',
    '1111....1111',
    '1111....1111',
    '111111111111',
    '111111111111',
    '111111111111',
    '1111....1111',
    '1111....1111',
    '1111....1111',
    '1111....1111',
    '1111....1111',
  ],
};

function bakeTitleEmblem(): HTMLCanvasElement {
  return bakeCanvas(196, 80, (ctx) => {
    // 1. Sweeping fiery yellow -> orange -> red curved "C"
    const cx = 42;
    const cy = 40;
    for (let y = 0; y < 80; y++) {
      for (let x = 0; x < 92; x++) {
        const dx = (x - cx) / 36;
        const dy = (y - cy) / 33;
        const dist = Math.hypot(dx, dy);
        const angle = Math.atan2(dy, dx); // -PI..PI

        // Open arc on the right where "ONTRA" sits inside
        const inOpening = angle > -0.68 && angle < 0.72 && x > 46;
        if (inOpening) continue;

        // Taper thickness along the flame sweep
        const outerR = 1.0 - Math.max(0, (x - 42) * 0.005);
        const innerR = 0.62 + Math.max(0, (x - 48) * 0.004);
        if (dist < innerR || dist > outerR) continue;

        // Flame jag along top and bottom tips
        const tipHash = ((x * 23 + y * 31) % 7) / 7;
        if (dist > outerR - 0.1 && tipHash < 0.25 && x > 40) continue;

        // Outline border
        const onEdge = dist < innerR + 0.06 || dist > outerR - 0.06;
        if (onEdge) {
          ctx.fillStyle = PALETTE.logoRed;
          ctx.fillRect(x, y, 1, 1);
          continue;
        }

        // Fiery top-to-bottom gradient with retro dither bands
        const g = y / 80 + (tipHash - 0.5) * 0.12;
        if (g < 0.34) ctx.fillStyle = PALETTE.logoYellow;
        else if (g < 0.54) ctx.fillStyle = PALETTE.logoGold;
        else if (g < 0.74) ctx.fillStyle = PALETTE.logoOrange;
        else ctx.fillStyle = PALETTE.logoRed;
        ctx.fillRect(x, y, 1, 1);
      }
    }

    // Extra flame highlight tongue on top arc of "C"
    for (let x = 24; x < 64; x++) {
      const arcY = Math.round(13 + (x - 40) * (x - 40) * 0.015);
      if (x % 3 !== 0) {
        ctx.fillStyle = PALETTE.chromeWhite;
        ctx.fillRect(x, arcY, 2, 2);
      }
    }

    // 2. Metallic silver + crimson-shadowed "ONTRA" lettering scaled 2x cleanly
    const word = 'ONTRA';
    const scale = 2;
    const startX = 48;
    const startY = 26;
    const letterStep = 28;

    // Pass A: Crimson drop shadow (+2, +2)
    for (let i = 0; i < word.length; i++) {
      const glyph = ONTRA_GLYPHS[word[i]!];
      if (!glyph) continue;
      const gx = startX + i * letterStep;
      ctx.fillStyle = PALETTE.chromeRed;
      for (let row = 0; row < glyph.length; row++) {
        const line = glyph[row]!;
        for (let col = 0; col < line.length; col++) {
          if (line[col] === '1') {
            ctx.fillRect(gx + col * scale + 2, startY + row * scale + 2, scale, scale);
          }
        }
      }
    }

    // Pass B: Black steel contour (+1, +1 & -1, -1)
    for (let i = 0; i < word.length; i++) {
      const glyph = ONTRA_GLYPHS[word[i]!];
      if (!glyph) continue;
      const gx = startX + i * letterStep;
      ctx.fillStyle = PALETTE.chromeDark;
      for (let row = 0; row < glyph.length; row++) {
        const line = glyph[row]!;
        for (let col = 0; col < line.length; col++) {
          if (line[col] === '1') {
            ctx.fillRect(gx + col * scale - 1, startY + row * scale - 1, scale + 2, scale + 2);
          }
        }
      }
    }

    // Pass C: Brushed chrome gradient face
    for (let i = 0; i < word.length; i++) {
      const glyph = ONTRA_GLYPHS[word[i]!];
      if (!glyph) continue;
      const gx = startX + i * letterStep;
      for (let row = 0; row < glyph.length; row++) {
        const line = glyph[row]!;
        let fill: string = PALETTE.chromeLight;
        if (row <= 1) fill = PALETTE.chromeWhite;
        else if (row <= 4) fill = PALETTE.chromeLight;
        else if (row <= 6) fill = PALETTE.chromeMid;
        else if (row === 7) fill = PALETTE.chromeWhite; // crisp horizon glint
        else if (row <= 10) fill = PALETTE.chromeMid;
        else fill = PALETTE.chromeDark;

        ctx.fillStyle = fill;
        for (let col = 0; col < line.length; col++) {
          if (line[col] === '1') {
            ctx.fillRect(gx + col * scale, startY + row * scale, scale, scale);
          }
        }
      }
    }
  });
}

function drawFilledEllipse(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  color: string,
): void {
  ctx.fillStyle = color;
  for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++) {
    for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++) {
      const dx = (x - cx) / rx;
      const dy = (y - cy) / ry;
      if (dx * dx + dy * dy <= 1) {
        ctx.fillRect(x, y, 1, 1);
      }
    }
  }
}

/**
 * Bakes the classic 16-color pixel-art portrait bust of the two commandos:
 * - Dark/blue-haired soldier angled behind on the left
 * - Blonde flat-top soldier in white tank top with glowing cigar in front
 */
function bakeCommandoBusts(): HTMLCanvasElement {
  return bakeCanvas(88, 76, (ctx) => {
    // === BACK SOLDIER (blue/dark hair, muscular shoulder) ===
    // Shoulder & chest outline
    drawFilledEllipse(ctx, 25, 56, 15, 13, '#000000');
    drawFilledEllipse(ctx, 25, 56, 13, 11, PALETTE.skinShadow);
    drawFilledEllipse(ctx, 23, 53, 10, 8, PALETTE.skinMid);
    drawFilledEllipse(ctx, 20, 50, 7, 5, PALETTE.skinLight);

    // Compact bicep tucked behind blonde soldier
    drawFilledEllipse(ctx, 21, 65, 8, 9, '#000000');
    drawFilledEllipse(ctx, 21, 65, 6, 7, PALETTE.skinMid);
    drawFilledEllipse(ctx, 20, 62, 4, 4, PALETTE.skinLight);

    // Neck
    ctx.fillStyle = PALETTE.skinShadow;
    ctx.fillRect(20, 38, 12, 12);

    // Head outline & face angled left
    drawFilledEllipse(ctx, 25, 29, 11, 12, '#000000');
    drawFilledEllipse(ctx, 24, 30, 9, 10, PALETTE.skinMid);
    drawFilledEllipse(ctx, 22, 29, 7, 8, PALETTE.skinLight);
    // Jaw shadow & nose profile
    ctx.fillStyle = PALETTE.skinShadow;
    ctx.fillRect(22, 36, 9, 3);
    ctx.fillStyle = '#000000';
    ctx.fillRect(19, 28, 3, 2); // intense brow
    ctx.fillRect(19, 31, 2, 1); // eye
    ctx.fillRect(20, 35, 4, 1); // stern mouth

    // Spiky blue hair silhouette
    drawFilledEllipse(ctx, 27, 21, 11, 8, '#000000');
    drawFilledEllipse(ctx, 27, 21, 9, 6, PALETTE.blueHairDark);
    drawFilledEllipse(ctx, 25, 19, 8, 5, PALETTE.blueHairMid);
    ctx.fillStyle = PALETTE.blueHairBright;
    ctx.fillRect(20, 16, 8, 2);
    ctx.fillRect(26, 14, 5, 2);
    ctx.fillRect(17, 20, 4, 3);
    ctx.fillRect(22, 21, 6, 2);

    // === FRONT SOLDIER (blonde flat-top, white tank top, glowing cigar) ===
    // Wide muscular shoulders
    drawFilledEllipse(ctx, 56, 62, 26, 16, '#000000');
    drawFilledEllipse(ctx, 56, 62, 24, 14, PALETTE.skinShadow);
    drawFilledEllipse(ctx, 52, 58, 20, 11, PALETTE.skinMid);
    drawFilledEllipse(ctx, 40, 56, 9, 8, PALETTE.skinLight); // left deltoid
    drawFilledEllipse(ctx, 70, 57, 8, 7, PALETTE.skinLight); // right deltoid

    // Bicep shadow line on left arm
    ctx.fillStyle = PALETTE.skinShadow;
    ctx.fillRect(36, 62, 6, 4);
    drawFilledEllipse(ctx, 36, 68, 9, 8, '#000000');
    drawFilledEllipse(ctx, 36, 68, 7, 6, PALETTE.skinMid);
    drawFilledEllipse(ctx, 35, 65, 5, 4, PALETTE.skinLight);

    // White tank top with muscle folds & cool gray shading
    ctx.fillStyle = '#000000';
    ctx.fillRect(42, 46, 28, 30);
    ctx.fillStyle = PALETTE.tankShade;
    ctx.fillRect(43, 47, 26, 28);
    ctx.fillStyle = PALETTE.tankWhite;
    ctx.fillRect(45, 47, 20, 26);
    // Scoop neckline showing sunlit chest
    drawFilledEllipse(ctx, 56, 48, 8, 6, '#000000');
    drawFilledEllipse(ctx, 56, 47, 7, 5, PALETTE.skinMid);
    drawFilledEllipse(ctx, 54, 46, 4, 3, PALETTE.skinLight);
    // Tank top shading ribs
    ctx.fillStyle = PALETTE.tankShade;
    ctx.fillRect(46, 60, 20, 2);
    ctx.fillRect(50, 64, 12, 1);
    ctx.fillRect(62, 49, 6, 24);
    ctx.fillStyle = PALETTE.tankWhite;
    ctx.fillRect(46, 54, 14, 4);

    // Muscular neck
    ctx.fillStyle = '#000000';
    ctx.fillRect(47, 36, 17, 11);
    ctx.fillStyle = PALETTE.skinShadow;
    ctx.fillRect(48, 37, 15, 9);
    ctx.fillStyle = PALETTE.skinMid;
    ctx.fillRect(49, 37, 10, 8);

    // Square-jawed face facing forward-left
    drawFilledEllipse(ctx, 54, 29, 12, 13, '#000000');
    drawFilledEllipse(ctx, 54, 29, 10, 11, PALETTE.skinMid);
    drawFilledEllipse(ctx, 52, 27, 8, 8, PALETTE.skinLight);
    ctx.fillStyle = PALETTE.skinHighlight;
    ctx.fillRect(48, 22, 6, 2);
    // Cheekbone / jaw contour
    ctx.fillStyle = PALETTE.skinShadow;
    ctx.fillRect(57, 24, 6, 14);
    ctx.fillRect(47, 37, 14, 2);
    // Intense eyes & furrowed brow
    ctx.fillStyle = '#000000';
    ctx.fillRect(47, 24, 5, 2);
    ctx.fillRect(54, 24, 5, 2);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(48, 26, 3, 2);
    ctx.fillRect(55, 26, 3, 2);
    ctx.fillStyle = '#000000';
    ctx.fillRect(48, 26, 2, 2);
    ctx.fillRect(55, 26, 2, 2);
    // Nose & grimace
    ctx.fillStyle = PALETTE.skinShadow;
    ctx.fillRect(51, 27, 2, 5);
    ctx.fillStyle = '#000000';
    ctx.fillRect(48, 34, 9, 1);

    // Cigar clamped on right side of jaw with glowing orange ember!
    ctx.fillStyle = '#000000';
    ctx.fillRect(54, 34, 11, 4);
    ctx.fillStyle = PALETTE.cigarBrown;
    ctx.fillRect(55, 35, 7, 2);
    ctx.fillStyle = PALETTE.cigarEmber;
    ctx.fillRect(62, 35, 2, 2);
    ctx.fillStyle = PALETTE.logoYellow;
    ctx.fillRect(63, 35, 1, 1);

    // Iconic bright blonde flat-top hair
    ctx.fillStyle = '#000000';
    ctx.fillRect(42, 9, 24, 12);
    ctx.fillStyle = PALETTE.blondeDark;
    ctx.fillRect(43, 16, 22, 4);
    ctx.fillStyle = PALETTE.blondeMid;
    ctx.fillRect(43, 12, 22, 5);
    ctx.fillStyle = PALETTE.blondeLight;
    ctx.fillRect(43, 10, 20, 3);
    // Vertical hair bristles
    for (let x = 44; x <= 62; x += 3) {
      ctx.fillStyle = PALETTE.blondeLight;
      ctx.fillRect(x, 8, 2, 3);
    }
    ctx.fillStyle = PALETTE.blondeMid;
    ctx.fillRect(62, 14, 3, 11);
  });
}

function bakeMetallicText(text: string): HTMLCanvasElement {
  const scale = 2;
  const charAdvance = 12;
  const width = text.length * charAdvance + 2;
  const height = 16;

  return bakeCanvas(width, height, (ctx) => {
    for (let i = 0; i < text.length; i++) {
      const ch = text[i]!;
      const glyph = BITMAP_FONT[ch];
      if (!glyph) continue;
      const gx = i * charAdvance;

      for (let r = 0; r < glyph.length; r++) {
        const line = glyph[r]!;
        for (let c = 0; c < line.length; c++) {
          if (line[c] !== '1') continue;
          const px = gx + c * scale;
          const py = r * scale;
          ctx.fillStyle = PALETTE.chromeDark;
          ctx.fillRect(px + 1, py + 1, scale, scale);
        }
      }

      for (let r = 0; r < glyph.length; r++) {
        const line = glyph[r]!;
        let color: string = PALETTE.chromeLight;
        if (r === 0 || r === 1) color = PALETTE.chromeWhite;
        else if (r === 3) color = PALETTE.chromeMid;
        else if (r === 4) color = PALETTE.chromeLight;
        else if (r >= 5) color = PALETTE.chromeMid;

        ctx.fillStyle = color;
        for (let c = 0; c < line.length; c++) {
          if (line[c] === '1') {
            ctx.fillRect(gx + c * scale, r * scale, scale, scale);
          }
        }
      }
    }
  });
}

/**
 * Renders the pixel-art Title Screen matching the art-bible reference:
 * starry sky, mountain row, bottom palm canopy, sweeping C + metallic ONTRA emblem,
 * dual commando portrait busts on right, and centered metallic PRESS TO START with golden falcon cursor.
 */
export class TitleScreenRenderer {
  private readonly emblem = bakeTitleEmblem();
  private readonly busts = bakeCommandoBusts();
  private readonly pressStart = bakeMetallicText('PRESS TO START');
  private readonly falcon: BakedSprite = bakeSpriteMatrix(FALCON_MATRIX, FALCON_PALETTE);

  render(
    ctx: CanvasRenderingContext2D,
    parallax: ParallaxBackground,
    viewWidth: number,
    tickCount: number,
    touchModeActive: boolean,
    transitionFlashAlpha: number,
  ): void {
    // 1. Atmospheric midnight sky + moon + warzone horizon + mountains + palms
    parallax.drawTitleBackdrop(ctx, viewWidth, tickCount);

    // Center the logo+busts pair cleanly on any 16:9 or 20:9+ ultrawide phone
    const groupOffsetX = Math.round((viewWidth - 426) / 2);

    // 2. Bold fiery "C" + chrome "ONTRA" emblem on upper-left/center
    ctx.drawImage(this.emblem, 72 + groupOffsetX, 18);

    // 3. Two action commando portrait busts on upper-right
    ctx.drawImage(this.busts, 276 + groupOffsetX, 16);

    // 4. Centered metallic "PRESS TO START" + pulsing golden falcon cursor immediately left
    const textX = Math.round((viewWidth - this.pressStart.width) / 2) + 8;
    const textY = 122;

    const pulseVisible = Math.floor(tickCount / 18) % 2 === 0;
    if (pulseVisible || transitionFlashAlpha > 0) {
      ctx.drawImage(this.pressStart, textX, textY);
    }

    const falconBob = Math.round(Math.sin(tickCount * 0.16) * 1.2);
    drawBakedSprite(ctx, this.falcon, textX - 24, textY + 3 + falconBob, false);

    if (!touchModeActive) {
      ctx.font = '6px monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'bottom';
      ctx.fillStyle = 'rgba(200, 224, 240, 0.52)';
      ctx.fillText('ENTER / SPACE TO START   •   ?debug=1 FOR HITBOXES', viewWidth / 2, VIRTUAL_HEIGHT - 2);
      ctx.textAlign = 'left';
    }

    if (transitionFlashAlpha > 0) {
      const prevAlpha = ctx.globalAlpha;
      ctx.globalAlpha = Math.min(1, transitionFlashAlpha);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, viewWidth, VIRTUAL_HEIGHT);
      ctx.globalAlpha = prevAlpha;
    }
  }
}
