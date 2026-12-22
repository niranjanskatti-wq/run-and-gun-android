import type { AimDirection, PlayerDebugSnapshot } from '../entities/EntityTypes';
import { PALETTE } from './Palette';
import { bakeCanvas, bakeSpriteMatrix, drawBakedSprite, type BakedSprite } from './SpriteBaker';

const COMMIT_PALETTE = {
  o: '#000000',
  h: PALETTE.hairDark,
  H: PALETTE.hairMid,
  r: PALETTE.bandBright,
  R: PALETTE.bandDark,
  s: PALETTE.skinLight,
  S: PALETTE.skinMid,
  d: PALETTE.skinShadow,
  p: PALETTE.pantsBright,
  b: PALETTE.pantsMid,
  B: PALETTE.pantsDark,
  k: PALETTE.bootDark,
  l: PALETTE.bootLight,
  g: PALETTE.gunLight,
  m: PALETTE.gunMid,
  G: PALETTE.gunDark,
  w: PALETTE.gunStock,
} as const;

// Clean 24x32 bare-chested commando builder drawn once into offscreen canvases (normal + flipX)
function bakeStandingPose(
  aim: 'E' | 'N' | 'NE' | 'SE',
  legPhase: number,
  bobY: number,
): BakedSprite {
  const width = 28;
  const height = 34;

  const drawInto = (ctx: CanvasRenderingContext2D, flipX: boolean): void => {
    ctx.save();
    if (flipX) {
      ctx.translate(width, 0);
      ctx.scale(-1, 1);
    }

    const ox = 14; // torso centerline
    const oy = 2 + bobY;

    // Headband trailing tail (flutters behind head)
    const tailShift = legPhase % 2 === 0 ? 0 : 1;
    ctx.fillStyle = PALETTE.bandDark;
    ctx.fillRect(ox - 8, oy + 5 + tailShift, 4, 2);
    ctx.fillStyle = PALETTE.bandBright;
    ctx.fillRect(ox - 7, oy + 4, 3, 2);

    // Hair & head outline
    ctx.fillStyle = '#000000';
    ctx.fillRect(ox - 4, oy, 8, 9);
    ctx.fillStyle = PALETTE.hairDark;
    ctx.fillRect(ox - 3, oy + 1, 6, 3);
    ctx.fillStyle = PALETTE.hairMid;
    ctx.fillRect(ox - 2, oy + 1, 3, 2);

    // Red headband
    ctx.fillStyle = PALETTE.bandBright;
    ctx.fillRect(ox - 4, oy + 3, 8, 2);
    ctx.fillStyle = PALETTE.bandDark;
    ctx.fillRect(ox - 4, oy + 4, 2, 1);

    // Sunlit face
    ctx.fillStyle = PALETTE.skinLight;
    ctx.fillRect(ox - 2, oy + 5, 6, 3);
    ctx.fillStyle = PALETTE.skinMid;
    ctx.fillRect(ox - 3, oy + 5, 2, 3);
    ctx.fillStyle = '#000000';
    ctx.fillRect(ox + 2, oy + 6, 1, 1); // eye
    ctx.fillStyle = PALETTE.skinShadow;
    ctx.fillRect(ox - 1, oy + 8, 4, 1); // jaw

    // Bare muscular chest & shoulders
    ctx.fillStyle = '#000000';
    ctx.fillRect(ox - 5, oy + 9, 10, 9);
    ctx.fillStyle = PALETTE.skinMid;
    ctx.fillRect(ox - 4, oy + 9, 8, 8);
    ctx.fillStyle = PALETTE.skinLight;
    ctx.fillRect(ox - 2, oy + 10, 6, 4);
    ctx.fillStyle = PALETTE.skinShadow;
    ctx.fillRect(ox - 4, oy + 14, 8, 2);
    ctx.fillStyle = PALETTE.skinHighlight;
    ctx.fillRect(ox + 1, oy + 10, 2, 2);

    // Belt buckle
    ctx.fillStyle = PALETTE.gunDark;
    ctx.fillRect(ox - 4, oy + 17, 8, 2);
    ctx.fillStyle = PALETTE.logoGold;
    ctx.fillRect(ox + 1, oy + 17, 2, 2);

    // 6-phase animated combat legs & boots
    const legSets: readonly [number, number, number, number][] = [
      // [backFootX, backFootY, frontFootX, frontFootY]
      [-3, 31, 2, 31], // idle
      [-6, 30, 5, 29], // run 0 stride wide
      [-3, 31, 3, 28], // run 1 passing
      [0, 31, 1, 30], // run 2 gather
      [-5, 29, 6, 30], // run 3 opposite wide
      [-2, 28, 3, 31], // run 4 passing
      [-1, 30, 0, 31], // run 5 gather
    ];
    const [bx, by, fx, fy] = legSets[legPhase] ?? legSets[0]!;

    const drawLeg = (footX: number, footY: number, back: boolean): void => {
      const hipX = ox + (back ? -2 : 1);
      const hipY = oy + 19;
      const steps = 8;
      for (let s = 0; s <= steps; s++) {
        const t = s / steps;
        const lx = Math.round(hipX + (ox + footX - hipX) * t);
        const ly = Math.round(hipY + (footY - 2 - hipY) * t);
        ctx.fillStyle = '#000000';
        ctx.fillRect(lx - 2, ly - 1, 5, 3);
        ctx.fillStyle = back ? PALETTE.pantsDark : PALETTE.pantsMid;
        ctx.fillRect(lx - 1, ly, 3, 2);
        if (!back && s > 1 && s < 6) {
          ctx.fillStyle = PALETTE.pantsBright;
          ctx.fillRect(lx, ly, 1, 2);
        }
      }
      // Boot
      ctx.fillStyle = '#000000';
      ctx.fillRect(ox + footX - 2, footY - 1, 6, 4);
      ctx.fillStyle = back ? PALETTE.bootDark : PALETTE.bootLight;
      ctx.fillRect(ox + footX - 1, footY, 4, 2);
    };

    drawLeg(bx, by, true);
    drawLeg(fx, fy, false);

    // Arms & assault rifle aimed cleanly by direction
    if (aim === 'E') {
      // Forearm gripping rifle
      ctx.fillStyle = PALETTE.skinMid;
      ctx.fillRect(ox - 1, oy + 12, 6, 3);
      ctx.fillStyle = PALETTE.skinLight;
      ctx.fillRect(ox, oy + 12, 4, 2);
      // Rifle
      ctx.fillStyle = PALETTE.gunStock;
      ctx.fillRect(ox - 3, oy + 13, 4, 3);
      ctx.fillStyle = '#000000';
      ctx.fillRect(ox + 1, oy + 11, 13, 4);
      ctx.fillStyle = PALETTE.gunMid;
      ctx.fillRect(ox + 1, oy + 12, 11, 2);
      ctx.fillStyle = PALETTE.gunLight;
      ctx.fillRect(ox + 3, oy + 12, 8, 1);
      ctx.fillStyle = PALETTE.gunDark;
      ctx.fillRect(ox + 5, oy + 14, 2, 3); // magazine
    } else if (aim === 'N') {
      // Raised arms + vertical rifle
      ctx.fillStyle = PALETTE.skinLight;
      ctx.fillRect(ox + 2, oy + 5, 3, 6);
      ctx.fillStyle = '#000000';
      ctx.fillRect(ox + 2, oy - 3, 4, 12);
      ctx.fillStyle = PALETTE.gunMid;
      ctx.fillRect(ox + 3, oy - 2, 2, 10);
      ctx.fillStyle = PALETTE.gunLight;
      ctx.fillRect(ox + 3, oy - 2, 1, 8);
      ctx.fillStyle = PALETTE.gunStock;
      ctx.fillRect(ox + 2, oy + 8, 3, 3);
    } else if (aim === 'NE') {
      // Diagonal up-right rifle
      ctx.fillStyle = PALETTE.skinLight;
      ctx.fillRect(ox + 1, oy + 9, 4, 3);
      for (let i = 0; i < 11; i++) {
        const gx = ox + 2 + i;
        const gy = oy + 11 - i;
        ctx.fillStyle = '#000000';
        ctx.fillRect(gx - 1, gy - 1, 3, 3);
        ctx.fillStyle = i < 2 ? PALETTE.gunStock : i % 2 === 0 ? PALETTE.gunLight : PALETTE.gunMid;
        ctx.fillRect(gx, gy, 2, 2);
      }
    } else {
      // SE diagonal down-right rifle
      ctx.fillStyle = PALETTE.skinLight;
      ctx.fillRect(ox + 1, oy + 12, 4, 3);
      for (let i = 0; i < 10; i++) {
        const gx = ox + 2 + i;
        const gy = oy + 13 + Math.round(i * 0.85);
        ctx.fillStyle = '#000000';
        ctx.fillRect(gx - 1, gy - 1, 3, 3);
        ctx.fillStyle = i < 2 ? PALETTE.gunStock : i % 2 === 0 ? PALETTE.gunLight : PALETTE.gunMid;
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

// 30x14 flat prone firing pose (headband, muscled back, blue combat pants, extended rifle)
const PRONE_MATRIX = [
  '.............oHHHooo..........',
  '............orrrrrrro.........',
  '...........oRrssssssso........',
  '...........osssSSoSSso..oggmmg',
  '..ooooooo..oSSsSSSSssooggggggm',
  '.obbbbbbbooSSSSSSsssowwmmmmGGm',
  'okbbbpppbbboSSsssssssooomoGGoo',
  'olbbbbppbbbooSSSSSSSSooo......',
  'okBBBBbbbbbbosssssSSoo........',
  '.olBBBBBBBBbosssSSooo.........',
  '..ooooooooooooooo.............',
];

// 4 tight tucked somersault spin frames (20x20)
function bakeSomersaultFrame(quarterTurn: number): BakedSprite {
  const size = 22;
  const drawInto = (ctx: CanvasRenderingContext2D, flipX: boolean): void => {
    ctx.save();
    if (flipX) {
      ctx.translate(size, 0);
      ctx.scale(-1, 1);
    }
    ctx.translate(size / 2, size / 2);
    ctx.rotate((quarterTurn * Math.PI) / 2);

    // Outer tucked silhouette
    ctx.fillStyle = '#000000';
    ctx.fillRect(-8, -8, 16, 16);

    // Blue pants lower arc
    ctx.fillStyle = PALETTE.pantsMid;
    ctx.fillRect(-6, 1, 12, 6);
    ctx.fillStyle = PALETTE.pantsBright;
    ctx.fillRect(-4, 2, 6, 3);
    ctx.fillStyle = PALETTE.bootLight;
    ctx.fillRect(3, 3, 4, 3);

    // Bare torso + skin core
    ctx.fillStyle = PALETTE.skinMid;
    ctx.fillRect(-6, -5, 11, 7);
    ctx.fillStyle = PALETTE.skinLight;
    ctx.fillRect(-4, -4, 6, 4);

    // Bright red headband flash arc
    ctx.fillStyle = PALETTE.bandBright;
    ctx.fillRect(-5, -7, 10, 3);
    ctx.fillStyle = PALETTE.hairDark;
    ctx.fillRect(-7, -5, 3, 4);

    // Rifle tucked across center
    ctx.fillStyle = PALETTE.gunLight;
    ctx.fillRect(-3, -1, 10, 2);
    ctx.fillStyle = PALETTE.gunDark;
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
  const width = 26;
  const height = 20;

  const drawInto = (ctx: CanvasRenderingContext2D, flipX: boolean): void => {
    ctx.save();
    if (flipX) {
      ctx.translate(width, 0);
      ctx.scale(-1, 1);
    }

    const ox = 11;
    const oy = ducking ? 9 : 4 + bobFrame;

    // Headband tail
    ctx.fillStyle = PALETTE.bandBright;
    ctx.fillRect(ox - 7, oy + 3, 4, 2);

    // Head
    ctx.fillStyle = '#000000';
    ctx.fillRect(ox - 4, oy, 8, 8);
    ctx.fillStyle = PALETTE.hairDark;
    ctx.fillRect(ox - 3, oy + 1, 6, 2);
    ctx.fillStyle = PALETTE.bandBright;
    ctx.fillRect(ox - 4, oy + 3, 8, 2);
    ctx.fillStyle = PALETTE.skinLight;
    ctx.fillRect(ox - 2, oy + 5, 6, 2);
    ctx.fillStyle = '#000000';
    ctx.fillRect(ox + 2, oy + 5, 1, 1);

    if (!ducking) {
      // Bare shoulders peeking above water surface
      ctx.fillStyle = '#000000';
      ctx.fillRect(ox - 5, oy + 8, 10, 6);
      ctx.fillStyle = PALETTE.skinMid;
      ctx.fillRect(ox - 4, oy + 8, 8, 5);
      ctx.fillStyle = PALETTE.skinLight;
      ctx.fillRect(ox - 2, oy + 9, 5, 3);

      // Rifle aimed above surf
      if (aim === 'E') {
        ctx.fillStyle = '#000000';
        ctx.fillRect(ox + 1, oy + 9, 12, 4);
        ctx.fillStyle = PALETTE.gunMid;
        ctx.fillRect(ox + 1, oy + 10, 10, 2);
        ctx.fillStyle = PALETTE.gunLight;
        ctx.fillRect(ox + 3, oy + 10, 7, 1);
      } else if (aim === 'N') {
        ctx.fillStyle = '#000000';
        ctx.fillRect(ox + 3, oy - 3, 4, 11);
        ctx.fillStyle = PALETTE.gunLight;
        ctx.fillRect(ox + 4, oy - 2, 2, 9);
      } else {
        for (let i = 0; i < 9; i++) {
          ctx.fillStyle = '#000000';
          ctx.fillRect(ox + 2 + i - 1, oy + 9 - i - 1, 3, 3);
          ctx.fillStyle = i % 2 === 0 ? PALETTE.gunLight : PALETTE.gunMid;
          ctx.fillRect(ox + 2 + i, oy + 9 - i, 2, 2);
        }
      }
    } else {
      // Tiny foam bubble hint when submerged ducking
      ctx.fillStyle = PALETTE.foamLight;
      ctx.fillRect(ox + 4, oy - 2, 2, 2);
      ctx.fillRect(ox - 3, oy - 1, 1, 1);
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

// 26x24 dramatic death knockback fall pose
const DEATH_MATRIX = [
  '.........oHHHooo..........',
  '........orrrrrrro.........',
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
  private readonly idleE = bakeStandingPose('E', 0, 0);
  private readonly idleN = bakeStandingPose('N', 0, 0);
  private readonly idleNE = bakeStandingPose('NE', 0, 0);

  private readonly runE: readonly BakedSprite[] = [
    bakeStandingPose('E', 1, 0),
    bakeStandingPose('E', 2, -1),
    bakeStandingPose('E', 3, 0),
    bakeStandingPose('E', 4, 0),
    bakeStandingPose('E', 5, -1),
    bakeStandingPose('E', 6, 0),
  ];

  private readonly runNE: readonly BakedSprite[] = [
    bakeStandingPose('NE', 1, 0),
    bakeStandingPose('NE', 2, -1),
    bakeStandingPose('NE', 3, 0),
    bakeStandingPose('NE', 4, 0),
    bakeStandingPose('NE', 5, -1),
    bakeStandingPose('NE', 6, 0),
  ];

  private readonly runSE: readonly BakedSprite[] = [
    bakeStandingPose('SE', 1, 0),
    bakeStandingPose('SE', 2, -1),
    bakeStandingPose('SE', 3, 0),
    bakeStandingPose('SE', 4, 0),
    bakeStandingPose('SE', 5, -1),
    bakeStandingPose('SE', 6, 0),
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

  draw(
    ctx: CanvasRenderingContext2D,
    player: PlayerDebugSnapshot,
    screenCenterX: number,
    screenBottomY: number,
    tickCount: number,
    barrierColor: string | null = null,
    victoryPose = false,
  ): void {
    // Shimmering rainbow Barrier aura behind player silhouette
    if (barrierColor !== null) {
      ctx.strokeStyle = barrierColor;
      ctx.lineWidth = 2;
      const bw = player.state === 'PRONE' ? 32 : 24;
      const bh = player.state === 'PRONE' ? 18 : 34;
      ctx.strokeRect(
        Math.round(screenCenterX - bw / 2),
        Math.round(screenBottomY - bh),
        bw,
        bh,
      );
      ctx.lineWidth = 1;
    }

    // Respawn invincibility subtle alpha blink (never vanishes completely on death drop)
    const invBlink = player.invincibleTicks > 0 && Math.floor(tickCount / 3) % 2 === 1;
    const prevAlpha = ctx.globalAlpha;
    if (invBlink) {
      ctx.globalAlpha = 0.35;
    }

    const flipX = player.facing === -1;

    if (victoryPose) {
      const sprite = this.idleN;
      drawBakedSprite(
        ctx,
        sprite,
        screenCenterX - sprite.width / 2,
        screenBottomY - sprite.height - (Math.floor(tickCount / 16) % 2),
        flipX,
      );
      ctx.globalAlpha = prevAlpha;
      return;
    }

    if (player.state === 'RESPAWNING') {
      // Drop-in death/respawn knockback silhouette before landing
      const sprite = player.vy > 0 && !player.grounded ? this.somersault[Math.floor(tickCount / 4) % 4]! : this.death;
      drawBakedSprite(ctx, sprite, screenCenterX - sprite.width / 2, screenBottomY - sprite.height, flipX);
      ctx.globalAlpha = prevAlpha;
      return;
    }

    if (player.state === 'PRONE') {
      drawBakedSprite(
        ctx,
        this.prone,
        screenCenterX - this.prone.width / 2,
        screenBottomY - this.prone.height + 1,
        flipX,
      );
      ctx.globalAlpha = prevAlpha;
      return;
    }

    if (player.state === 'SWIMMING') {
      const bob = Math.floor(tickCount / 14) % 2;
      let sprite: BakedSprite;
      if (player.submergedDucking) {
        sprite = this.swimDuck;
      } else if (player.aimDir === 'N') {
        sprite = this.swimN[bob]!;
      } else if (player.aimDir === 'NE' || player.aimDir === 'NW') {
        sprite = this.swimNE[bob]!;
      } else {
        sprite = this.swimE[bob]!;
      }
      drawBakedSprite(
        ctx,
        sprite,
        screenCenterX - sprite.width / 2,
        screenBottomY - sprite.height + 1,
        flipX,
      );
      ctx.globalAlpha = prevAlpha;
      return;
    }

    if (player.state === 'JUMP' || player.state === 'FALL') {
      const spinFrame = Math.floor(tickCount / 4) % 4;
      const sprite = this.somersault[spinFrame]!;
      drawBakedSprite(
        ctx,
        sprite,
        screenCenterX - sprite.width / 2,
        screenBottomY - sprite.height - 3,
        flipX,
      );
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
      drawBakedSprite(ctx, sprite, screenCenterX - sprite.width / 2, screenBottomY - sprite.height, flipX);
      ctx.globalAlpha = prevAlpha;
      return;
    }

    // IDLE
    const idleSprite =
      aim === 'N'
        ? this.idleN
        : aim === 'NE' || aim === 'NW'
          ? this.idleNE
          : this.idleE;
    drawBakedSprite(
      ctx,
      idleSprite,
      screenCenterX - idleSprite.width / 2,
      screenBottomY - idleSprite.height,
      flipX,
    );

    ctx.globalAlpha = prevAlpha;
  }

  drawDeathFrame(ctx: CanvasRenderingContext2D, screenCenterX: number, screenBottomY: number, flipX: boolean): void {
    drawBakedSprite(
      ctx,
      this.death,
      screenCenterX - this.death.width / 2,
      screenBottomY - this.death.height,
      flipX,
    );
  }
}
