import type { AimDirection, PlayerDebugSnapshot } from '../entities/EntityTypes';
import { PALETTE } from './Palette';
import { bakeCanvas, bakeSpriteMatrix, drawBakedSprite, type BakedSprite } from './SpriteBaker';

const COMMIT_PALETTE = {
  o: '#08060a',
  h: '#241004',
  H: '#643818',
  r: '#ff281c',
  R: '#b00808',
  q: '#ffa080',
  s: '#f8be8e',
  S: '#d87844',
  d: '#8c3418',
  p: '#5ea0ff',
  b: '#1e54d8',
  B: '#0c2078',
  k: '#1a1c26',
  l: '#98a4bc',
  g: '#eef4ff',
  m: '#8894ac',
  G: '#303646',
  w: '#96501c',
} as const;

/**
 * Heroic 16-bit / Neo-Geo bare-chested commando (34x40 canvas footprint, bottom-aligned to hitbox).
 * Features a 1px dark-ink contour + crisp bright rim highlight on shoulders/headband/rifle so he
 * pops unmistakably against dark palm canopies, misty mountains, and rocky cliffs.
 */
function bakeHeroPose(
  aim: 'E' | 'N' | 'NE' | 'SE',
  legPhase: number,
  bobY: number,
): BakedSprite {
  const width = 34;
  const height = 40;

  const drawInto = (ctx: CanvasRenderingContext2D, flipX: boolean): void => {
    ctx.save();
    if (flipX) {
      ctx.translate(width, 0);
      ctx.scale(-1, 1);
    }

    const ox = 16;
    const oy = 3 + bobY;

    // 1. Hair & sculpted head with crisp dark outline + top rim light
    ctx.fillStyle = '#08060a';
    ctx.fillRect(ox - 5, oy, 10, 11);
    ctx.fillStyle = '#241004';
    ctx.fillRect(ox - 4, oy + 1, 8, 4);
    ctx.fillStyle = '#6c3c18';
    ctx.fillRect(ox - 3, oy + 1, 5, 2);
    ctx.fillStyle = '#a86c34'; // subtle moonlit rim on hair crest
    ctx.fillRect(ox - 2, oy + 1, 3, 1);

    // Glowing crimson headband (pops sharply on dark backgrounds)
    ctx.fillStyle = '#b00808';
    ctx.fillRect(ox - 5, oy + 4, 10, 2);
    ctx.fillStyle = '#ff2a1c';
    ctx.fillRect(ox - 4, oy + 3, 9, 2);
    ctx.fillStyle = '#ffb098'; // bright headband rim highlight
    ctx.fillRect(ox - 2, oy + 3, 6, 1);

    // Chiseled sunlit face + strong jaw
    ctx.fillStyle = '#d87844';
    ctx.fillRect(ox - 3, oy + 5, 7, 5);
    ctx.fillStyle = '#f8be8e';
    ctx.fillRect(ox - 1, oy + 5, 5, 4);
    ctx.fillStyle = '#ffe6cc'; // bright nose/brow rim
    ctx.fillRect(ox + 2, oy + 5, 2, 2);
    ctx.fillStyle = '#08060a';
    ctx.fillRect(ox + 2, oy + 7, 2, 1); // fierce eye
    ctx.fillStyle = '#8c3418';
    ctx.fillRect(ox - 2, oy + 9, 5, 1); // chin shadow

    // 2. Heroic muscular bare torso with rim highlights + dark-ink silhouette
    ctx.fillStyle = '#08060a';
    ctx.fillRect(ox - 6, oy + 10, 12, 11);
    ctx.fillStyle = '#8c3418';
    ctx.fillRect(ox - 5, oy + 11, 10, 9);
    ctx.fillStyle = '#d87844';
    ctx.fillRect(ox - 4, oy + 11, 8, 8);
    ctx.fillStyle = '#f8be8e';
    ctx.fillRect(ox - 3, oy + 11, 7, 5);
    ctx.fillStyle = '#ffe6cc'; // bright moonlit shoulder rim
    ctx.fillRect(ox - 4, oy + 11, 3, 2);
    ctx.fillRect(ox + 1, oy + 12, 3, 2);
    // Pectoral / abs shading lines
    ctx.fillStyle = '#a0421c';
    ctx.fillRect(ox - 1, oy + 14, 4, 1);
    ctx.fillRect(ox - 2, oy + 16, 5, 1);
    ctx.fillRect(ox, oy + 12, 1, 5);

    // 3. Tactical utility belt + brass buckle + ammo pouches
    ctx.fillStyle = '#08060a';
    ctx.fillRect(ox - 5, oy + 20, 10, 3);
    ctx.fillStyle = '#48341c';
    ctx.fillRect(ox - 4, oy + 21, 8, 1);
    ctx.fillStyle = '#ffe058'; // brass buckle
    ctx.fillRect(ox + 1, oy + 20, 2, 2);
    ctx.fillStyle = '#6c502c'; // side pouch
    ctx.fillRect(ox - 4, oy + 20, 2, 2);

    // 4. 6-phase muscular combat legs in crisp royal-blue pants + detailed boots
    const legSets: readonly [number, number, number, number][] = [
      [-3, 35, 3, 35], // idle heroic stance
      [-7, 34, 6, 32], // run 0 wide
      [-3, 35, 3, 31], // run 1 passing
      [0, 35, 2, 34], // run 2 gather
      [-6, 32, 7, 34], // run 3 opposite wide
      [-2, 31, 4, 35], // run 4 passing
      [-1, 34, 1, 35], // run 5 gather
    ];
    const [bx, by, fx, fy] = legSets[legPhase] ?? legSets[0]!;

    const drawLeg = (footX: number, footY: number, back: boolean): void => {
      const hipX = ox + (back ? -2 : 2);
      const hipY = oy + 23;
      const steps = 9;
      for (let s = 0; s <= steps; s++) {
        const t = s / steps;
        const lx = Math.round(hipX + (ox + footX - hipX) * t);
        const ly = Math.round(hipY + (footY - 2 - hipY) * t);
        ctx.fillStyle = '#08060a';
        ctx.fillRect(lx - 2, ly - 1, 6, 4);
        ctx.fillStyle = back ? '#0c2078' : '#1e54d8';
        ctx.fillRect(lx - 1, ly, 4, 2);
        if (!back) {
          ctx.fillStyle = '#64a8ff'; // crisp front leg rim highlight
          ctx.fillRect(lx + 1, ly, 2, 2);
        }
      }
      // Detailed combat boot
      ctx.fillStyle = '#08060a';
      ctx.fillRect(ox + footX - 2, footY - 1, 7, 5);
      ctx.fillStyle = back ? '#282c38' : '#40485c';
      ctx.fillRect(ox + footX - 1, footY, 5, 3);
      ctx.fillStyle = '#9aa8c4'; // boot toe highlight
      ctx.fillRect(ox + footX + 1, footY, 3, 1);
      ctx.fillStyle = '#181a22'; // sole tread
      ctx.fillRect(ox + footX - 1, footY + 2, 5, 1);
    };

    drawLeg(bx, by, true);
    drawLeg(fx, fy, false);

    // 5. Forearm + detailed 16-bit assault rifle aimed cleanly by direction
    if (aim === 'E') {
      ctx.fillStyle = '#08060a';
      ctx.fillRect(ox - 2, oy + 14, 9, 4);
      ctx.fillStyle = '#f8be8e';
      ctx.fillRect(ox - 1, oy + 15, 7, 2);
      // Rifle stock + dark chassis + silver barrel + curved magazine
      ctx.fillStyle = '#96501c';
      ctx.fillRect(ox - 4, oy + 15, 5, 3);
      ctx.fillStyle = '#08060a';
      ctx.fillRect(ox + 1, oy + 12, 16, 5);
      ctx.fillStyle = '#384050';
      ctx.fillRect(ox + 2, oy + 13, 14, 3);
      ctx.fillStyle = '#b4c2d8';
      ctx.fillRect(ox + 3, oy + 13, 12, 1);
      ctx.fillStyle = '#eef4ff'; // crisp specular steel highlight
      ctx.fillRect(ox + 5, oy + 13, 7, 1);
      ctx.fillStyle = '#202430';
      ctx.fillRect(ox + 6, oy + 16, 3, 4); // mag
    } else if (aim === 'N') {
      ctx.fillStyle = '#f8be8e';
      ctx.fillRect(ox + 2, oy + 6, 4, 7);
      ctx.fillStyle = '#08060a';
      ctx.fillRect(ox + 2, oy - 3, 5, 14);
      ctx.fillStyle = '#8894ac';
      ctx.fillRect(ox + 3, oy - 2, 3, 11);
      ctx.fillStyle = '#eef4ff';
      ctx.fillRect(ox + 4, oy - 2, 1, 9);
      ctx.fillStyle = '#96501c';
      ctx.fillRect(ox + 2, oy + 9, 4, 3);
    } else if (aim === 'NE') {
      ctx.fillStyle = '#f8be8e';
      ctx.fillRect(ox + 1, oy + 11, 5, 3);
      for (let i = 0; i < 13; i++) {
        const gx = ox + 2 + i;
        const gy = oy + 13 - i;
        ctx.fillStyle = '#08060a';
        ctx.fillRect(gx - 1, gy - 1, 4, 4);
        ctx.fillStyle = i < 2 ? '#96501c' : i % 2 === 0 ? '#eef4ff' : '#8894ac';
        ctx.fillRect(gx, gy, 2, 2);
      }
    } else {
      ctx.fillStyle = '#f8be8e';
      ctx.fillRect(ox + 1, oy + 14, 5, 3);
      for (let i = 0; i < 12; i++) {
        const gx = ox + 2 + i;
        const gy = oy + 14 + Math.round(i * 0.85);
        ctx.fillStyle = '#08060a';
        ctx.fillRect(gx - 1, gy - 1, 4, 4);
        ctx.fillStyle = i < 2 ? '#96501c' : i % 2 === 0 ? '#eef4ff' : '#8894ac';
        ctx.fillRect(gx, gy, 2, 2);
      }
    }

    ctx.restore();
  };

  return {
    width,
    height,
    normal: bakeCanvas(width, height, (ctx) => drawInto(ctx, false)),
    flippedX: bakeCanvas(width, height, (ctx) => drawInto(ctx, true)),
  };
}

const PRONE_MATRIX = [
  '.............oHHHooo............',
  '............orqrrrrro...........',
  '...........oRrssssssso..........',
  '...........osssSSoSSso..oggggmmg',
  '..ooooooo..oSSsSSSSssoogggggggmm',
  '.obbbbbbbooSSSSSSsssowwmmmmGGGmm',
  'okbbbpppbbboSSsssssssooomoGGoo..',
  'olbbbbppbbbooSSSSSSSSooo........',
  'okBBBBbbbbbbosssssSSoo..........',
  '.olBBBBBBBBbosssSSooo...........',
  '..ooooooooooooooo...............',
];

function bakeSomersaultFrame(quarterTurn: number): BakedSprite {
  const size = 24;
  const drawInto = (ctx: CanvasRenderingContext2D, flipX: boolean): void => {
    ctx.save();
    if (flipX) {
      ctx.translate(size, 0);
      ctx.scale(-1, 1);
    }
    ctx.translate(size / 2, size / 2);
    ctx.rotate((quarterTurn * Math.PI) / 2);

    ctx.fillStyle = '#08060a';
    ctx.fillRect(-9, -9, 18, 18);
    ctx.fillStyle = '#1e54d8';
    ctx.fillRect(-7, 1, 14, 7);
    ctx.fillStyle = '#64a8ff';
    ctx.fillRect(-5, 2, 7, 3);
    ctx.fillStyle = '#9aa8c4';
    ctx.fillRect(3, 3, 5, 3);

    ctx.fillStyle = '#d87844';
    ctx.fillRect(-7, -6, 12, 8);
    ctx.fillStyle = '#ffe0c0';
    ctx.fillRect(-5, -5, 6, 4);

    ctx.fillStyle = '#ff2a1c';
    ctx.fillRect(-6, -8, 12, 3);
    ctx.fillStyle = '#ffb098';
    ctx.fillRect(-4, -8, 7, 1);
    ctx.fillStyle = '#241004';
    ctx.fillRect(-8, -6, 3, 5);

    ctx.fillStyle = '#eef4ff';
    ctx.fillRect(-3, -1, 11, 2);
    ctx.fillStyle = '#303646';
    ctx.fillRect(-4, 0, 3, 2);

    ctx.restore();
  };

  return {
    width: size,
    height: size,
    normal: bakeCanvas(size, size, (ctx) => drawInto(ctx, false)),
    flippedX: bakeCanvas(size, size, (ctx) => drawInto(ctx, true)),
  };
}

function bakeSwimPose(aim: 'E' | 'N' | 'NE', bobFrame: number, ducking: boolean): BakedSprite {
  const width = 28;
  const height = 22;

  const drawInto = (ctx: CanvasRenderingContext2D, flipX: boolean): void => {
    ctx.save();
    if (flipX) {
      ctx.translate(width, 0);
      ctx.scale(-1, 1);
    }

    const ox = 12;
    const oy = ducking ? 10 : 4 + bobFrame;

    ctx.fillStyle = '#08060a';
    ctx.fillRect(ox - 5, oy, 10, 9);
    ctx.fillStyle = '#241004';
    ctx.fillRect(ox - 4, oy + 1, 8, 2);
    ctx.fillStyle = '#ff2a1c';
    ctx.fillRect(ox - 5, oy + 3, 10, 2);
    ctx.fillStyle = '#ffb098';
    ctx.fillRect(ox - 3, oy + 3, 6, 1);
    ctx.fillStyle = '#f8be8e';
    ctx.fillRect(ox - 2, oy + 5, 6, 3);
    ctx.fillStyle = '#08060a';
    ctx.fillRect(ox + 2, oy + 6, 1, 1);

    if (!ducking) {
      ctx.fillStyle = '#08060a';
      ctx.fillRect(ox - 6, oy + 9, 12, 7);
      ctx.fillStyle = '#d87844';
      ctx.fillRect(ox - 5, oy + 10, 10, 5);
      ctx.fillStyle = '#ffe0c0';
      ctx.fillRect(ox - 3, oy + 10, 6, 3);

      if (aim === 'E') {
        ctx.fillStyle = '#08060a';
        ctx.fillRect(ox + 1, oy + 10, 14, 4);
        ctx.fillStyle = '#8894ac';
        ctx.fillRect(ox + 2, oy + 11, 12, 2);
        ctx.fillStyle = '#eef4ff';
        ctx.fillRect(ox + 4, oy + 11, 8, 1);
      } else if (aim === 'N') {
        ctx.fillStyle = '#08060a';
        ctx.fillRect(ox + 3, oy - 3, 5, 12);
        ctx.fillStyle = '#eef4ff';
        ctx.fillRect(ox + 5, oy - 2, 2, 9);
      } else {
        for (let i = 0; i < 10; i++) {
          ctx.fillStyle = '#08060a';
          ctx.fillRect(ox + 2 + i - 1, oy + 10 - i - 1, 3, 3);
          ctx.fillStyle = i % 2 === 0 ? '#eef4ff' : '#8894ac';
          ctx.fillRect(ox + 2 + i, oy + 10 - i, 2, 2);
        }
      }
    } else {
      ctx.fillStyle = PALETTE.foamWhite;
      ctx.fillRect(ox + 5, oy - 2, 2, 2);
      ctx.fillRect(ox - 4, oy - 1, 1, 1);
    }

    ctx.restore();
  };

  return {
    width,
    height,
    normal: bakeCanvas(width, height, (ctx) => drawInto(ctx, false)),
    flippedX: bakeCanvas(width, height, (ctx) => drawInto(ctx, true)),
  };
}

const DEATH_MATRIX = [
  '.........oHHHooo..........',
  '........orqrrrrro.........',
  '...oo..oRrssssssso...oo...',
  '..osso.osssSSoSSso..osso..',
  '...oss.oSSsSSSSsso.osso...',
  '....oss.oSSSSSSso.osso....',
  '.....oss.oSSssso.osso.....',
  '......oooobbbbboooo.......',
  '.......obbbbbbbbbo........',
  '......obbbpppbbbbbo.......',
  '.....obbbbp.opbbbbbo......',
  '....okBBBB...okBBBBbo.....',
  '...olBBBB.....olBBBBlo....',
  '..okkkko.......okkkkko....',
];

export class PlayerSpriteSheet {
  private readonly idleE = bakeHeroPose('E', 0, 0);
  private readonly idleN = bakeHeroPose('N', 0, 0);
  private readonly idleNE = bakeHeroPose('NE', 0, 0);

  private readonly runE: readonly BakedSprite[] = [
    bakeHeroPose('E', 1, 0),
    bakeHeroPose('E', 2, -1),
    bakeHeroPose('E', 3, 0),
    bakeHeroPose('E', 4, 0),
    bakeHeroPose('E', 5, -1),
    bakeHeroPose('E', 6, 0),
  ];

  private readonly runNE: readonly BakedSprite[] = [
    bakeHeroPose('NE', 1, 0),
    bakeHeroPose('NE', 2, -1),
    bakeHeroPose('NE', 3, 0),
    bakeHeroPose('NE', 4, 0),
    bakeHeroPose('NE', 5, -1),
    bakeHeroPose('NE', 6, 0),
  ];

  private readonly runSE: readonly BakedSprite[] = [
    bakeHeroPose('SE', 1, 0),
    bakeHeroPose('SE', 2, -1),
    bakeHeroPose('SE', 3, 0),
    bakeHeroPose('SE', 4, 0),
    bakeHeroPose('SE', 5, -1),
    bakeHeroPose('SE', 6, 0),
  ];

  private readonly prone = bakeSpriteMatrix(PRONE_MATRIX, COMMIT_PALETTE);
  private readonly somersault: readonly BakedSprite[] = [
    bakeSomersaultFrame(0),
    bakeSomersaultFrame(1),
    bakeSomersaultFrame(2),
    bakeSomersaultFrame(3),
  ];

  private readonly swimE: readonly BakedSprite[] = [bakeSwimPose('E', 0, false), bakeSwimPose('E', 1, false)];
  private readonly swimN: readonly BakedSprite[] = [bakeSwimPose('N', 0, false), bakeSwimPose('N', 1, false)];
  private readonly swimNE: readonly BakedSprite[] = [bakeSwimPose('NE', 0, false), bakeSwimPose('NE', 1, false)];
  private readonly swimDuck = bakeSwimPose('E', 0, true);
  private readonly death = bakeSpriteMatrix(DEATH_MATRIX, COMMIT_PALETTE);

  private drawHeadbandRibbon(
    ctx: CanvasRenderingContext2D,
    screenCenterX: number,
    headY: number,
    facing: -1 | 1,
    tickCount: number,
    movingFast: boolean,
  ): void {
    const dir = -facing;
    const waveSpeed = movingFast ? 0.45 : 0.16;
    const segLen = movingFast ? 11 : 7;
    for (let i = 1; i <= segLen; i++) {
      const rx = Math.round(screenCenterX + dir * (4 + i));
      const ry = Math.round(headY + Math.sin(tickCount * waveSpeed - i * 0.55) * (movingFast ? 2.2 : 1.1) + i * 0.18);
      ctx.fillStyle = '#08060a';
      ctx.fillRect(rx - 1, ry - 1, 3, 4);
      ctx.fillStyle = i < 4 ? '#ff2a1c' : '#d01010';
      ctx.fillRect(rx, ry, 2, 2);
      if (i % 3 === 1) {
        ctx.fillStyle = '#ffb098';
        ctx.fillRect(rx, ry, 1, 1);
      }
    }
  }

  draw(
    ctx: CanvasRenderingContext2D,
    player: PlayerDebugSnapshot,
    screenCenterX: number,
    screenBottomY: number,
    tickCount: number,
    barrierColor: string | null = null,
    victoryPose = false,
  ): void {
    // Shimmering rainbow Barrier aura
    if (barrierColor !== null) {
      ctx.strokeStyle = barrierColor;
      ctx.lineWidth = 2;
      const bw = player.state === 'PRONE' ? 36 : 28;
      const bh = player.state === 'PRONE' ? 18 : 38;
      ctx.strokeRect(
        Math.round(screenCenterX - bw / 2),
        Math.round(screenBottomY - bh),
        bw,
        bh,
      );
      ctx.lineWidth = 1;
    }

    // Subtle ground contact shadow beneath hero feet on solid/one-way ledges
    if (player.grounded && !player.inWater && player.state !== 'RESPAWNING') {
      ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
      ctx.fillRect(Math.round(screenCenterX - 9), Math.round(screenBottomY - 1), 18, 3);
    }

    const invBlink = player.invincibleTicks > 0 && Math.floor(tickCount / 3) % 2 === 1;
    const prevAlpha = ctx.globalAlpha;
    if (invBlink) {
      ctx.globalAlpha = 0.35;
    }

    const flipX = player.facing === -1;

    if (victoryPose) {
      const sprite = this.idleN;
      const bob = Math.floor(tickCount / 16) % 2;
      this.drawHeadbandRibbon(ctx, screenCenterX, screenBottomY - 31 - bob, player.facing, tickCount, false);
      drawBakedSprite(ctx, sprite, screenCenterX - sprite.width / 2, screenBottomY - sprite.height - bob, flipX);
      ctx.globalAlpha = prevAlpha;
      return;
    }

    if (player.state === 'RESPAWNING') {
      const sprite = player.vy > 0 && !player.grounded ? this.somersault[Math.floor(tickCount / 4) % 4]! : this.death;
      drawBakedSprite(ctx, sprite, screenCenterX - sprite.width / 2, screenBottomY - sprite.height, flipX);
      ctx.globalAlpha = prevAlpha;
      return;
    }

    if (player.state === 'PRONE') {
      this.drawHeadbandRibbon(ctx, screenCenterX, screenBottomY - 10, player.facing, tickCount, false);
      drawBakedSprite(ctx, this.prone, screenCenterX - this.prone.width / 2, screenBottomY - this.prone.height + 1, flipX);
      ctx.globalAlpha = prevAlpha;
      return;
    }

    if (player.state === 'SWIMMING') {
      const bob = Math.floor(tickCount / 14) % 2;
      let sprite: BakedSprite;
      if (player.submergedDucking) sprite = this.swimDuck;
      else if (player.aimDir === 'N') sprite = this.swimN[bob]!;
      else if (player.aimDir === 'NE' || player.aimDir === 'NW') sprite = this.swimNE[bob]!;
      else sprite = this.swimE[bob]!;
      if (!player.submergedDucking) {
        this.drawHeadbandRibbon(ctx, screenCenterX, screenBottomY - 14 + bob, player.facing, tickCount, Math.abs(player.vx) > 5);
      }
      drawBakedSprite(ctx, sprite, screenCenterX - sprite.width / 2, screenBottomY - sprite.height + 1, flipX);
      ctx.globalAlpha = prevAlpha;
      return;
    }

    if (player.state === 'JUMP' || player.state === 'FALL') {
      const spinFrame = Math.floor(tickCount / 4) % 4;
      const sprite = this.somersault[spinFrame]!;
      this.drawHeadbandRibbon(ctx, screenCenterX, screenBottomY - 19, player.facing, tickCount, true);
      drawBakedSprite(ctx, sprite, screenCenterX - sprite.width / 2, screenBottomY - sprite.height - 3, flipX);
      ctx.globalAlpha = prevAlpha;
      return;
    }

    const aim: AimDirection = player.aimDir;
    if (player.state === 'RUN') {
      const runIdx = Math.floor(tickCount / 5) % 6;
      const bank =
        aim === 'NE' || aim === 'NW'
          ? this.runNE
          : aim === 'SE' || aim === 'SW'
            ? this.runSE
            : this.runE;
      const sprite = bank[runIdx]!;
      this.drawHeadbandRibbon(ctx, screenCenterX, screenBottomY - 31, player.facing, tickCount, true);
      drawBakedSprite(ctx, sprite, screenCenterX - sprite.width / 2, screenBottomY - sprite.height, flipX);
      ctx.globalAlpha = prevAlpha;
      return;
    }

    // IDLE
    const idleSprite =
      aim === 'N' ? this.idleN : aim === 'NE' || aim === 'NW' ? this.idleNE : this.idleE;
    this.drawHeadbandRibbon(ctx, screenCenterX, screenBottomY - 31, player.facing, tickCount, false);
    drawBakedSprite(ctx, idleSprite, screenCenterX - idleSprite.width / 2, screenBottomY - idleSprite.height, flipX);
    ctx.globalAlpha = prevAlpha;
  }
}
