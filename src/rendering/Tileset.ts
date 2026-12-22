import { PALETTE } from './Palette';
import { bakeCanvas, bakeSpriteMatrix, type BakedSprite } from './SpriteBaker';

export interface TilesetAssets {
  readonly grassTopTile: HTMLCanvasElement;
  readonly ledgeLeft: HTMLCanvasElement;
  readonly ledgeMid: HTMLCanvasElement;
  readonly ledgeRight: HTMLCanvasElement;
  readonly rockWallTile: HTMLCanvasElement;
  readonly rockDarkTile: HTMLCanvasElement;
  readonly waterFrames: readonly HTMLCanvasElement[];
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

// 24x24 recessed silver square weapon pod with centered red falcon crest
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
  'blomdorfywwwwwyffrodddld',
  'blomdorfywwwwwyffrodddld',
  'blomdorfyyyyyyyyfrodddld',
  'blomdorffffffffffrodddld',
  'blomdoorrrrrrrrrroodddld',
  'blomddoooollllooooodddld',
  'blomddddddddddddddddddld',
  'blommmmmmmmmmmmmmmmmmmld',
  'bloooooooooooooooooooold',
  'blllllllllllllllllllllld',
  'bddddddddddddddddddddddd',
].map((row) => row.replace(/w/g, 'b').slice(0, 24));

function drawBoulder(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  brightVariant: boolean,
): void {
  const x0 = Math.floor(cx - rx);
  const y0 = Math.floor(cy - ry);
  const x1 = Math.ceil(cx + rx);
  const y1 = Math.ceil(cy + ry);

  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const dx = (x - cx) / rx;
      const dy = (y - cy) / ry;
      const d = dx * dx + dy * dy;
      if (d > 1.0) continue;

      if (d > 0.78) {
        ctx.fillStyle = PALETTE.rockOutline;
      } else if (dy > 0.32 || dx > 0.48) {
        ctx.fillStyle = PALETTE.rockUmber;
      } else if (dy > -0.05 || dx > 0.12) {
        ctx.fillStyle = PALETTE.rockBrown;
      } else if (dy > -0.45 && dx < 0.08) {
        ctx.fillStyle = brightVariant ? PALETTE.rockGold : PALETTE.rockOchre;
      } else {
        ctx.fillStyle = brightVariant ? PALETTE.rockOchre : PALETTE.rockAmber;
      }
      ctx.fillRect(x, y, 1, 1);
    }
  }
}

function bakeGrassCap(width: number, height: number, isEdgeLeft: boolean, isEdgeRight: boolean): HTMLCanvasElement {
  return bakeCanvas(width, height, (ctx) => {
    for (let x = 0; x < width; x++) {
      const bladePhase = (x * 7 + (x % 3) * 5) % 5;
      const topY = x === 0 && isEdgeLeft ? 2 : x === width - 1 && isEdgeRight ? 2 : 0;
      const grassBottom = 7 + (bladePhase >= 3 ? 2 : bladePhase === 1 ? 1 : 0);
      const tuftPeak = (x + 1) % 4 === 0 ? topY : topY + 1;

      // Dark rock shadow underneath overhanging grass lip
      ctx.fillStyle = PALETTE.rockOutline;
      ctx.fillRect(x, grassBottom, 1, height - grassBottom);

      // Grass body layers matching vibrant arcade green
      for (let y = tuftPeak; y < grassBottom; y++) {
        const rel = y - topY;
        if (rel <= 1 && (x % 2 === 0 || (x + y) % 3 === 0)) {
          ctx.fillStyle = PALETTE.grassTip;
        } else if (rel <= 2) {
          ctx.fillStyle = PALETTE.grassBright;
        } else if (rel <= 4) {
          ctx.fillStyle = PALETTE.grassMid;
        } else if (rel <= 6) {
          ctx.fillStyle = PALETTE.grassDark;
        } else {
          ctx.fillStyle = PALETTE.grassShadow;
        }
        ctx.fillRect(x, y, 1, 1);
      }

      // Dithered shadow blades dropping over rock lip
      if (x % 2 === 0 && grassBottom + 1 < height) {
        ctx.fillStyle = PALETTE.grassShadow;
        ctx.fillRect(x, grassBottom, 1, 1);
      }
    }

    if (isEdgeLeft) {
      ctx.fillStyle = PALETTE.rockOutline;
      ctx.fillRect(0, 3, 1, height - 3);
    }
    if (isEdgeRight) {
      ctx.fillStyle = PALETTE.rockOutline;
      ctx.fillRect(width - 1, 3, 1, height - 3);
    }
  });
}

function bakeRockWall32(darker: boolean): HTMLCanvasElement {
  return bakeCanvas(32, 32, (ctx) => {
    ctx.fillStyle = PALETTE.rockOutline;
    ctx.fillRect(0, 0, 32, 32);

    // Tight cluster of vertical ochre/brown boulders mimicking Image 1 cliff face
    const boulders: readonly [number, number, number, number, boolean][] = [
      [5, 7, 6, 8, !darker],
      [16, 6, 6, 7, !darker],
      [27, 8, 6, 9, false],
      [1, 19, 6, 9, false],
      [11, 18, 6, 9, !darker],
      [22, 19, 6, 9, !darker],
      [31, 18, 5, 8, false],
      [6, 29, 6, 7, false],
      [17, 29, 7, 7, !darker],
      [27, 29, 6, 7, false],
      // Wrapping helpers so 32x32 tiles cleanly seamlessly
      [5, -3, 6, 7, false],
      [17, -3, 7, 7, false],
      [27, -3, 6, 7, false],
    ];

    for (const [cx, cy, rx, ry, bright] of boulders) {
      drawBoulder(ctx, cx, cy, rx, ry, bright);
    }

    if (darker) {
      ctx.fillStyle = 'rgba(0, 0, 0, 0.34)';
      ctx.fillRect(0, 0, 32, 32);
    }
  });
}

function bakeWaterSurfaceFrame(frameIdx: number): HTMLCanvasElement {
  return bakeCanvas(16, 16, (ctx) => {
    // Royal blue water body
    ctx.fillStyle = PALETTE.waterMid;
    ctx.fillRect(0, 0, 16, 16);

    // Deeper band toward bottom
    ctx.fillStyle = PALETTE.waterDeep;
    ctx.fillRect(0, 11, 16, 5);

    // Bright cyan highlights near surface
    ctx.fillStyle = PALETTE.waterBright;
    ctx.fillRect(0, 2, 16, 3);

    // Animated looping pixel surf crest
    const shift = frameIdx * 4;
    for (let x = 0; x < 16; x++) {
      const wave = (x + shift) % 16;
      if (wave < 6 || (wave >= 9 && wave < 12)) {
        ctx.fillStyle = PALETTE.foamWhite;
        ctx.fillRect(x, 0, 1, 2);
        ctx.fillStyle = PALETTE.foamLight;
        ctx.fillRect(x, 2, 1, 1);
      } else if (wave === 6 || wave === 12) {
        ctx.fillStyle = PALETTE.waterCyan;
        ctx.fillRect(x, 1, 1, 1);
      } else {
        ctx.fillStyle = PALETTE.waterBright;
        ctx.fillRect(x, 0, 1, 1);
      }

      // Secondary shimmer flecks underneath
      const fleck = (x + shift * 2) % 16;
      if (fleck === 2 || fleck === 10) {
        ctx.fillStyle = PALETTE.foamLight;
        ctx.fillRect(x, 6 + (frameIdx % 2), 2, 1);
      }
      if (fleck === 6) {
        ctx.fillStyle = PALETTE.waterCyan;
        ctx.fillRect(x, 10, 2, 1);
      }
    }
  });
}

function bakeWaterDeepTile(): HTMLCanvasElement {
  return bakeCanvas(16, 16, (ctx) => {
    ctx.fillStyle = PALETTE.waterMid;
    ctx.fillRect(0, 0, 16, 16);
    ctx.fillStyle = PALETTE.waterDeep;
    ctx.fillRect(0, 8, 16, 8);
    ctx.fillStyle = PALETTE.waterBright;
    ctx.fillRect(2, 2, 3, 1);
    ctx.fillRect(10, 5, 2, 1);
    ctx.fillStyle = PALETTE.waterCyan;
    ctx.fillRect(6, 11, 2, 1);
  });
}

function bakeBridgeSegment(): HTMLCanvasElement {
  return bakeCanvas(32, 16, (ctx) => {
    // Deck surface
    ctx.fillStyle = PALETTE.bridgeHighlight;
    ctx.fillRect(0, 0, 32, 1);
    ctx.fillStyle = PALETTE.bridgeLight;
    ctx.fillRect(0, 1, 32, 2);
    ctx.fillStyle = PALETTE.bridgeDark;
    ctx.fillRect(0, 3, 32, 2);

    // Timber slats / rivets
    ctx.fillStyle = PALETTE.bridgeRust;
    for (let x = 2; x < 32; x += 6) {
      ctx.fillRect(x, 1, 1, 2);
    }

    // Steel truss diagonals underneath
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

    // Vertical end posts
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

    // Armor plating blocks with rivets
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

      // Corner rivets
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
    for (let x = 2; x < 16; x += 8) {
      ctx.fillRect(x, 6, 4, 2);
    }
  });
}

/**
 * Compiles and caches all Stage 1 environment tiles and prop sprites once at startup.
 */
export function createTileset(): TilesetAssets {
  return {
    grassTopTile: bakeGrassCap(16, 12, false, false),
    ledgeLeft: bakeGrassCap(16, 12, true, false),
    ledgeMid: bakeGrassCap(16, 12, false, false),
    ledgeRight: bakeGrassCap(16, 12, false, true),
    rockWallTile: bakeRockWall32(false),
    rockDarkTile: bakeRockWall32(true),
    waterFrames: [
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
