import { PALETTE } from './Palette';
import { bakeCanvas, bakeSpriteMatrix, type BakedSprite } from './SpriteBaker';

export interface TilesetAssets {
  readonly grassTopVariants: readonly HTMLCanvasElement[];
  readonly ledgeLeft: HTMLCanvasElement;
  readonly ledgeMid: HTMLCanvasElement;
  readonly ledgeRight: HTMLCanvasElement;
  readonly rockVariants: readonly HTMLCanvasElement[];
  readonly rockDarkVariants: readonly HTMLCanvasElement[];
  readonly vineSprites: readonly HTMLCanvasElement[];
  readonly waterfallFrames: readonly HTMLCanvasElement[];
  readonly waterfallMistFrames: readonly HTMLCanvasElement[];
  readonly waterSurfaceFrames: readonly HTMLCanvasElement[];
  readonly waterDeepTile: HTMLCanvasElement;
  readonly bridgeSegment: HTMLCanvasElement;
  readonly weaponPod: BakedSprite;
  readonly lifeMedal: BakedSprite;
  readonly fortressWallTile: HTMLCanvasElement;
  readonly fortressTopTile: HTMLCanvasElement;
  readonly bossCoreSocket: BakedSprite;
}

const WEAPON_POD_PALETTE = {
  o: PALETTE.podShadow,
  d: PALETTE.podDark,
  m: PALETTE.podMid,
  l: PALETTE.podLight,
  w: PALETTE.podWhite,
  r: PALETTE.falconDark,
  f: PALETTE.falconBright,
} as const;

const WEAPON_POD_MATRIX = [
  'wwwwwwwwwwwwwwwwwwwwwwwd',
  'wlllllllllllllllllllllld',
  'wllooooooooooooooooooold',
  'wlowwwwwwwwwwwwwwwwwwold',
  'wlowmmmmmmmmmmmmmmmmwold',
  'wlowmddddddddddddddmwold',
  'wlowmdlllllllllllllmwold',
  'wlowmdlloooolloooolmwold',
  'wlowmdloffffooofffolwold',
  'wlowmdlffrffffrfffolwold',
  'wlowmdlfrrffffrrffolwold',
  'wlowmdloofffffffooolwold',
  'wlowmdllooofffooollmwold',
  'wlowmdllllorrrlllllmwold',
  'wlowmdllloffffollllmwold',
  'wlowmdlllorffrolmmllwold',
  'wlowmdlllllllllllllmwold',
  'wlowmddddddddddddddmwold',
  'wlowmmmmmmmmmmmmmmmmwold',
  'wlowwwwwwwwwwwwwwwwwwold',
  'wllooooooooooooooooooold',
  'wlllllllllllllllllllllld',
  'wddddddddddddddddddddddd',
  'odddddddddddddddddddddoo',
];

const LIFE_MEDAL_PALETTE = {
  b: PALETTE.medalRibbonDark,
  B: PALETTE.medalRibbonBright,
  s: PALETTE.medalSilver,
  d: PALETTE.medalShade,
  o: '#000000',
} as const;

const LIFE_MEDAL_MATRIX = [
  'bBBb..bBBb',
  'bBBb..bBBb',
  '.bBBbbBBb.',
  '.bBBbbBBb.',
  '..bBBBBb..',
  '...sdds...',
  '..sossos..',
  '.soBssBos.',
  '.sossosos.',
  '.soBssBos.',
  '..sossos..',
  '...sdds...',
];

const BOSS_CORE_PALETTE = {
  o: '#000000',
  d: PALETTE.fortDark,
  m: PALETTE.fortMid,
  l: PALETTE.fortLight,
  b: PALETTE.fortBright,
  r: PALETTE.falconDark,
  f: PALETTE.falconBright,
  y: PALETTE.logoYellow,
} as const;

const BOSS_CORE_MATRIX = [
  'bbbbbbbbbbbbbbbbbbbbbbbd',
  'blllllllllllllllllllllld',
  'bloooooooooooooooooooold',
  'blommmmmmmmmmmmmmmmmmmld',
  'blomddddddddddddddddddld',
  'blomddoooollllooooodddld',
  'blomdoorrrrrrrrrroodddld',
  'blomdorffffffffffrodddld',
  'blomdorfyyyyyyyyfrodddld',
  'blomdorfybbbbbyffrodddld',
  'blomdorfybbbbbyffrodddld',
  'blomdorfyyyyyyyyfrodddld',
  'blomdorffffffffffrodddld',
  'blomdoorrrrrrrrrroodddld',
  'blomddoooollllooooodddld',
  'blomddddddddddddddddddld',
  'blommmmmmmmmmmmmmmmmmmld',
  'bloooooooooooooooooooold',
  'blllllllllllllllllllllld',
  'bddddddddddddddddddddddd',
];

function hash2d(x: number, y: number, seed: number): number {
  let n = (x * 374761393 + y * 668265263 + seed * 1442695041) | 0;
  n = ((n ^ (n >> 13)) * 1274126177) | 0;
  return ((n ^ (n >> 16)) >>> 0) / 0xffffffff;
}

/**
 * Generates an organic 16-bit fractured cliff rock tile (64x64) with irregular strata,
 * mossy crevices, dark shadow cracks, embedded twisting jungle roots, and warm sunlit bevels.
 * No uniform repeating brick grid!
 */
function bakeOrganicRockVariant(variantSeed: number, darker: boolean): HTMLCanvasElement {
  const size = 64;
  return bakeCanvas(size, size, (ctx) => {
    // Deep warm-umber base shadow rock
    ctx.fillStyle = darker ? '#120a08' : '#1f120b';
    ctx.fillRect(0, 0, size, size);

    // 1. Large organic irregular polygonal rock plates (Voronoi-like cells)
    const cells: { x: number; y: number; tone: number; mossy: boolean }[] = [];
    for (let i = 0; i < 14; i++) {
      cells.push({
        x: Math.floor(hash2d(i, 1, variantSeed) * size),
        y: Math.floor(hash2d(i, 2, variantSeed) * size),
        tone: hash2d(i, 3, variantSeed),
        mossy: hash2d(i, 4, variantSeed) > 0.68,
      });
    }

    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        // Compute toroidal distance to nearest & second nearest rock plate
        let d1 = 9999;
        let d2 = 9999;
        let closest = cells[0]!;
        let relX = 0;
        let relY = 0;

        for (const c of cells) {
          let dx = x - c.x;
          let dy = y - c.y;
          if (dx > size / 2) dx -= size;
          if (dx < -size / 2) dx += size;
          if (dy > size / 2) dy -= size;
          if (dy < -size / 2) dy += size;
          // Stretch slightly horizontally for natural sedimentary cliff strata
          const dist = Math.hypot(dx * 0.85, dy * 1.18);
          if (dist < d1) {
            d2 = d1;
            d1 = dist;
            closest = c;
            relX = dx;
            relY = dy;
          } else if (dist < d2) {
            d2 = dist;
          }
        }

        const grain = hash2d(x, y, variantSeed + 99);
        const edgeDelta = d2 - d1;
        const jitter = (grain - 0.5) * 1.3;

        if (edgeDelta + jitter < 1.35) {
          // Deep fractured crevice outline
          ctx.fillStyle = darker ? '#090607' : '#0f0805';
          ctx.fillRect(x, y, 1, 1);
          continue;
        }

        // Top-left bevel highlight vs bottom-right shadow strata
        const bevel = -relY * 0.14 - relX * 0.06 + (closest.tone - 0.5) * 0.55 + (grain - 0.5) * 0.28;
        let color: string;
        if (edgeDelta < 2.6 && relY < 0 && bevel > 0.15) {
          color = darker ? '#4a3628' : closest.tone > 0.5 ? '#c88836' : '#a86e28';
        } else if (bevel > 0.42) {
          color = darker ? '#3c2a1f' : '#9c6222';
        } else if (bevel > 0.12) {
          color = darker ? '#2e2017' : '#764618';
        } else if (bevel > -0.2) {
          color = darker ? '#221712' : '#522e12';
        } else {
          color = darker ? '#18100d' : '#351c0c';
        }

        // Subtle cool-moss crevices tucked into upper shaded rock ledges
        if (!darker && closest.mossy && relY < -2 && edgeDelta < 3.4 && grain > 0.42) {
          color = grain > 0.72 ? '#2c7a24' : '#184a18';
        }

        ctx.fillStyle = color;
        ctx.fillRect(x, y, 1, 1);
      }
    }

    // 2. Embedded twisting jungle root streak on selected variants
    if (!darker && variantSeed % 2 === 1) {
      let rx = Math.floor(hash2d(7, 8, variantSeed) * 44) + 10;
      for (let y = 0; y < size; y++) {
        rx += Math.round(Math.sin(y * 0.22 + variantSeed) * 0.7);
        const cx = ((rx % size) + size) % size;
        ctx.fillStyle = '#1a0e06';
        ctx.fillRect(cx - 1, y, 4, 1);
        ctx.fillStyle = '#5c381c';
        ctx.fillRect(cx, y, 2, 1);
        if (y % 4 === 0) {
          ctx.fillStyle = '#84542c';
          ctx.fillRect(cx, y, 1, 1);
        }
      }
    }

    // 3. Tiny horizontal dark strata micro-cracks
    for (let i = 0; i < 6; i++) {
      const cx = Math.floor(hash2d(i, 12, variantSeed) * size);
      const cy = Math.floor(hash2d(i, 13, variantSeed) * size);
      const len = 5 + Math.floor(hash2d(i, 14, variantSeed) * 10);
      ctx.fillStyle = '#0d0704';
      for (let dx = 0; dx < len; dx++) {
        ctx.fillRect((cx + dx) % size, (cy + (dx % 3 === 0 ? 1 : 0)) % size, 1, 1);
      }
    }
  });
}

/**
 * Rich 16-bit layered grass overhang cap with uneven blades, tiny ferns, and wildflowers.
 */
function bakeGrassCap16(
  width: number,
  height: number,
  seed: number,
  isEdgeLeft: boolean,
  isEdgeRight: boolean,
): HTMLCanvasElement {
  return bakeCanvas(width, height, (ctx) => {
    for (let x = 0; x < width; x++) {
      const h1 = hash2d(x, 1, seed);
      const h2 = hash2d(x, 2, seed);
      const topY = x === 0 && isEdgeLeft ? 2 : x === width - 1 && isEdgeRight ? 2 : h1 > 0.72 ? 0 : 1;
      const hangLen = 7 + (h2 > 0.78 ? 4 : h2 > 0.48 ? 2 : h2 > 0.2 ? 1 : 0);

      // Soft dark umber lip shadow under grass overhang
      ctx.fillStyle = 'rgba(0, 0, 0, 0.75)';
      ctx.fillRect(x, hangLen, 1, Math.min(height - hangLen, 3));

      for (let y = topY; y < Math.min(height, hangLen); y++) {
        const rel = y - topY;
        if (rel === 0 && h1 > 0.35) ctx.fillStyle = '#c8ff78';
        else if (rel <= 1) ctx.fillStyle = '#6cf430';
        else if (rel <= 3) ctx.fillStyle = '#24c41c';
        else if (rel <= 5) ctx.fillStyle = '#0c8814';
        else ctx.fillStyle = '#064c0c';
        ctx.fillRect(x, y, 1, 1);
      }

      // Highlighted hanging grass blades
      if (h2 > 0.7 && hangLen + 1 < height) {
        ctx.fillStyle = '#186812';
        ctx.fillRect(x, hangLen, 1, 1);
      }
    }

    // Tiny lush fern tufts & rare wildflowers
    if (seed % 3 === 1 && !isEdgeLeft && !isEdgeRight) {
      ctx.fillStyle = '#fff078';
      ctx.fillRect(6, 0, 2, 1);
      ctx.fillStyle = '#ff687c';
      ctx.fillRect(19, 1, 2, 1);
    }

    if (isEdgeLeft) {
      ctx.fillStyle = '#0a0806';
      ctx.fillRect(0, 3, 1, height - 3);
    }
    if (isEdgeRight) {
      ctx.fillStyle = '#0a0806';
      ctx.fillRect(width - 1, 3, 1, height - 3);
    }
  });
}

function bakeVineSprite(length: number, seed: number): HTMLCanvasElement {
  return bakeCanvas(10, length, (ctx) => {
    let vx = 4;
    for (let y = 0; y < length; y++) {
      vx = 4 + Math.round(Math.sin(y * 0.25 + seed) * 1.4);
      ctx.fillStyle = '#082008';
      ctx.fillRect(vx - 1, y, 3, 1);
      ctx.fillStyle = '#207418';
      ctx.fillRect(vx, y, 1, 1);

      if (y > 4 && y % 6 === 0) {
        const side = (y / 6) % 2 === 0 ? 1 : -1;
        ctx.fillStyle = '#0c3c0e';
        ctx.fillRect(vx + side * 2, y, 3, 2);
        ctx.fillStyle = '#4cd028';
        ctx.fillRect(vx + side * 2, y, 2, 1);
      }
    }
  });
}

function bakeWaterfallFrame(frameIdx: number): HTMLCanvasElement {
  const w = 24;
  const h = 32;
  return bakeCanvas(w, h, (ctx) => {
    // Deep sapphire rushing backing
    ctx.fillStyle = '#084ca8';
    ctx.fillRect(0, 0, w, h);

    // Side shadow border hugging cliff rock
    ctx.fillStyle = '#042258';
    ctx.fillRect(0, 0, 2, h);
    ctx.fillRect(w - 2, 0, 2, h);

    const shift = frameIdx * 8;
    for (let y = 0; y < h; y++) {
      const yy = (y + shift) % h;
      for (let x = 2; x < w - 2; x++) {
        const colNoise = hash2d(x, Math.floor(yy / 4), 77);
        if (colNoise > 0.72 || x === 5 || x === 12 || x === 18) {
          ctx.fillStyle = colNoise > 0.86 ? '#ffffff' : '#9eeeff';
        } else if (colNoise > 0.42) {
          ctx.fillStyle = '#38a8ff';
        } else {
          ctx.fillStyle = '#0c68cc';
        }
        ctx.fillRect(x, y, 1, 1);
      }
    }
  });
}

function bakeWaterfallMistFrame(frameIdx: number): HTMLCanvasElement {
  const w = 44;
  const h = 18;
  return bakeCanvas(w, h, (ctx) => {
    const cx = w / 2;
    for (let i = 0; i < 9; i++) {
      const ox = (i - 4) * 4.2 + Math.sin(frameIdx * 1.4 + i) * 1.6;
      const oy = 9 + Math.cos(frameIdx * 1.2 + i * 1.7) * 2.2;
      const r = 4 + (i % 3) + (frameIdx % 2);
      ctx.fillStyle = i % 2 === 0 ? 'rgba(255, 255, 255, 0.85)' : 'rgba(180, 240, 255, 0.65)';
      ctx.fillRect(Math.round(cx + ox - r), Math.round(oy - r * 0.5), r * 2, r);
    }
  });
}

/**
 * Multi-band living tropical water surface (32x18) with sine-wave horizontal shimmer,
 * translucent moonlit reflections, and organic frothy shoreline surf.
 */
function bakeWaterSurfaceFrame(frameIdx: number): HTMLCanvasElement {
  const w = 32;
  const h = 18;
  return bakeCanvas(w, h, (ctx) => {
    for (let y = 0; y < h; y++) {
      if (y < 2) ctx.fillStyle = '#4cc8ff';
      else if (y < 5) ctx.fillStyle = '#1888e8';
      else if (y < 10) ctx.fillStyle = '#0c5cc0';
      else if (y < 14) ctx.fillStyle = '#063c90';
      else ctx.fillStyle = '#042668';
      ctx.fillRect(0, y, w, 1);
    }

    const phase = (frameIdx / 4) * Math.PI * 2;
    for (let x = 0; x < w; x++) {
      const wave = Math.sin((x / w) * Math.PI * 2 + phase);
      const crestH = wave > 0.35 ? 2 : 1;
      // Bright frothy top wave crest
      if (wave > -0.2) {
        ctx.fillStyle = wave > 0.45 ? '#ffffff' : '#c8f4ff';
        ctx.fillRect(x, 0, 1, crestH);
      }

      // Sine-wave shimmering horizontal glints
      const s1 = Math.sin((x * 0.35) + phase);
      if (s1 > 0.62) {
        ctx.fillStyle = '#a8ecff';
        ctx.fillRect(x, 4, 2, 1);
      }
      const s2 = Math.sin((x * 0.25) - phase + 1.2);
      if (s2 > 0.68) {
        ctx.fillStyle = '#58c0ff';
        ctx.fillRect(x, 8 + (frameIdx % 2), 3, 1);
      }
      const s3 = Math.sin((x * 0.42) + phase + 2.4);
      if (s3 > 0.72) {
        ctx.fillStyle = '#3898e8';
        ctx.fillRect(x, 13, 3, 1);
      }
    }
  });
}

function bakeWaterDeepTile(): HTMLCanvasElement {
  return bakeCanvas(32, 24, (ctx) => {
    for (let y = 0; y < 24; y++) {
      if (y < 6) ctx.fillStyle = '#063c90';
      else if (y < 14) ctx.fillStyle = '#04286c';
      else ctx.fillStyle = '#021a4c';
      ctx.fillRect(0, y, 32, 1);
    }
    ctx.fillStyle = '#1460b8';
    ctx.fillRect(3, 3, 6, 1);
    ctx.fillRect(19, 8, 8, 1);
    ctx.fillRect(10, 15, 5, 1);
  });
}

function bakeBridgeSegment(): HTMLCanvasElement {
  return bakeCanvas(32, 16, (ctx) => {
    ctx.fillStyle = PALETTE.bridgeHighlight;
    ctx.fillRect(0, 0, 32, 1);
    ctx.fillStyle = PALETTE.bridgeLight;
    ctx.fillRect(0, 1, 32, 2);
    ctx.fillStyle = PALETTE.bridgeDark;
    ctx.fillRect(0, 3, 32, 2);
    ctx.fillStyle = PALETTE.bridgeRust;
    for (let x = 2; x < 32; x += 6) ctx.fillRect(x, 1, 1, 2);
    ctx.fillStyle = PALETTE.bridgeDark;
    ctx.fillRect(0, 13, 32, 3);
    ctx.fillStyle = PALETTE.bridgeMid;
    ctx.fillRect(0, 13, 32, 1);
    for (let i = 0; i < 8; i++) {
      ctx.fillStyle = PALETTE.bridgeMid;
      ctx.fillRect(i * 2, 5 + i, 2, 2);
      ctx.fillRect(30 - i * 2, 5 + i, 2, 2);
      ctx.fillStyle = PALETTE.bridgeLight;
      ctx.fillRect(i * 2, 5 + i, 1, 1);
    }
    ctx.fillStyle = PALETTE.bridgeDark;
    ctx.fillRect(0, 3, 2, 13);
    ctx.fillRect(30, 3, 2, 13);
    ctx.fillStyle = PALETTE.bridgeLight;
    ctx.fillRect(1, 3, 1, 10);
  });
}

function bakeFortressWallTile(): HTMLCanvasElement {
  return bakeCanvas(32, 32, (ctx) => {
    ctx.fillStyle = PALETTE.fortDark;
    ctx.fillRect(0, 0, 32, 32);
    for (const [bx, by] of [
      [1, 1],
      [17, 1],
      [1, 17],
      [17, 17],
    ] as const) {
      ctx.fillStyle = PALETTE.fortMid;
      ctx.fillRect(bx, by, 14, 14);
      ctx.fillStyle = PALETTE.fortLight;
      ctx.fillRect(bx, by, 14, 1);
      ctx.fillRect(bx, by, 1, 14);
      ctx.fillStyle = PALETTE.fortDark;
      ctx.fillRect(bx, by + 13, 14, 1);
      ctx.fillRect(bx + 13, by, 1, 14);
      ctx.fillStyle = PALETTE.fortBright;
      ctx.fillRect(bx + 2, by + 2, 1, 1);
      ctx.fillRect(bx + 11, by + 2, 1, 1);
      ctx.fillRect(bx + 2, by + 11, 1, 1);
      ctx.fillRect(bx + 11, by + 11, 1, 1);
    }
  });
}

function bakeFortressTopTile(): HTMLCanvasElement {
  return bakeCanvas(16, 12, (ctx) => {
    ctx.fillStyle = PALETTE.fortBright;
    ctx.fillRect(0, 0, 16, 2);
    ctx.fillStyle = PALETTE.fortLight;
    ctx.fillRect(0, 2, 16, 3);
    ctx.fillStyle = PALETTE.fortMid;
    ctx.fillRect(0, 5, 16, 5);
    ctx.fillStyle = PALETTE.fortDark;
    ctx.fillRect(0, 10, 16, 2);
    ctx.fillStyle = PALETTE.fortWarn;
    for (let x = 2; x < 16; x += 8) ctx.fillRect(x, 6, 4, 2);
  });
}

export function createTileset(): TilesetAssets {
  return {
    grassTopVariants: [
      bakeGrassCap16(32, 14, 11, false, false),
      bakeGrassCap16(32, 14, 22, false, false),
      bakeGrassCap16(32, 14, 33, false, false),
    ],
    ledgeLeft: bakeGrassCap16(16, 14, 41, true, false),
    ledgeMid: bakeGrassCap16(16, 14, 42, false, false),
    ledgeRight: bakeGrassCap16(16, 14, 43, false, true),
    rockVariants: [
      bakeOrganicRockVariant(101, false),
      bakeOrganicRockVariant(202, false),
      bakeOrganicRockVariant(303, false),
      bakeOrganicRockVariant(404, false),
      bakeOrganicRockVariant(505, false),
      bakeOrganicRockVariant(606, false),
    ],
    rockDarkVariants: [
      bakeOrganicRockVariant(707, true),
      bakeOrganicRockVariant(808, true),
    ],
    vineSprites: [
      bakeVineSprite(26, 1),
      bakeVineSprite(38, 2),
      bakeVineSprite(20, 3),
    ],
    waterfallFrames: [
      bakeWaterfallFrame(0),
      bakeWaterfallFrame(1),
      bakeWaterfallFrame(2),
      bakeWaterfallFrame(3),
    ],
    waterfallMistFrames: [
      bakeWaterfallMistFrame(0),
      bakeWaterfallMistFrame(1),
      bakeWaterfallMistFrame(2),
      bakeWaterfallMistFrame(3),
    ],
    waterSurfaceFrames: [
      bakeWaterSurfaceFrame(0),
      bakeWaterSurfaceFrame(1),
      bakeWaterSurfaceFrame(2),
      bakeWaterSurfaceFrame(3),
    ],
    waterDeepTile: bakeWaterDeepTile(),
    bridgeSegment: bakeBridgeSegment(),
    weaponPod: bakeSpriteMatrix(WEAPON_POD_MATRIX, WEAPON_POD_PALETTE),
    lifeMedal: bakeSpriteMatrix(LIFE_MEDAL_MATRIX, LIFE_MEDAL_PALETTE),
    fortressWallTile: bakeFortressWallTile(),
    fortressTopTile: bakeFortressTopTile(),
    bossCoreSocket: bakeSpriteMatrix(BOSS_CORE_MATRIX, BOSS_CORE_PALETTE),
  };
}
