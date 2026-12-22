import type { Camera } from '../core/Camera';
import {
  DEBUG_COLORS,
  MAX_VIRTUAL_WIDTH,
  MIN_VIRTUAL_WIDTH,
  STATE_TIMING,
  VIRTUAL_HEIGHT,
  VIRTUAL_WIDTH,
} from '../core/Config';
import type { GameState } from '../core/GameStateMachine';
import type { InputSnapshot } from '../core/InputManager';
import type { AircraftSystem } from '../entities/Aircraft';
import type { BossClearBonus, BossFortress } from '../entities/BossFortress';
import type { BridgeSystem } from '../entities/Bridge';
import type { BunkerSystem } from '../entities/Bunkers';
import type { EnemySystem } from '../entities/Enemies';
import { AIM_VECTORS, type PlayerDebugSnapshot } from '../entities/EntityTypes';
import type { GrenadeSystem } from '../entities/Grenades';
import type { HelicopterSystem } from '../entities/Helicopters';
import {
  getBarrierColor,
  type EquippedWeapon,
  type WeaponEntitiesSystem,
} from '../entities/Weapons';
import type { LevelData, SolidRect } from '../levels/LevelTypes';
import type { ParticleSystem } from '../systems/ParticleSystem';
import type { ProjectileSystem } from '../systems/ProjectileSystem';
import { TitleScreenRenderer } from '../ui/TitleScreenRenderer';
import type { LightingVFX } from './LightingVFX';
import { PALETTE } from './Palette';
import { ParallaxBackground } from './ParallaxBackground';
import { PlayerSpriteSheet } from './PlayerSpriteSheet';
import { drawBakedSprite } from './SpriteBaker';
import { createTileset, type TilesetAssets } from './Tileset';

export type BossClearChoice = 'NEXT_LOOP' | 'PLAY_AGAIN';

export interface RenderFrameData {
  level: LevelData;
  camera: Camera;
  player: PlayerDebugSnapshot;
  gameState: GameState;
  input: InputSnapshot;
  tickCount: number;
  fps: number;
  ticksPerSecond: number;
  stateElapsedTicks: number;
  touchModeActive: boolean;
  titleFlashAlpha: number;
  debugMode: boolean;

  score: number;
  highScore: number;
  isNewHighScore: boolean;
  loopNumber: number;
  equippedWeapon: EquippedWeapon;
  inactiveWeapon: EquippedWeapon | null;
  grenadeCount: number;
  rapidStacks: number;
  barrierTicks: number;
  victoryPose: boolean;
  projectiles: ProjectileSystem;
  particles: ParticleSystem;
  lighting: LightingVFX;
  weaponEntities: WeaponEntitiesSystem;
  grenades: GrenadeSystem;
  bunkers: BunkerSystem;
  helicopters: HelicopterSystem;
  aircraft: AircraftSystem;
  enemies: EnemySystem;
  bridges: BridgeSystem;
  boss: BossFortress;
  bossClearBonus: BossClearBonus | null;
  bossClearChoice: BossClearChoice;
}

// Hand-placed cascading waterfalls carving down Stage 1 cliff faces into the river
const STAGE_WATERFALLS: readonly { x: number; topY: number; bottomY: number }[] = [
  { x: 156, topY: 120, bottomY: 206 },
  { x: 356, topY: 120, bottomY: 206 },
  { x: 1656, topY: 148, bottomY: 206 },
  { x: 2748, topY: 120, bottomY: 206 },
];

// Decorative dangling jungle vines tucked under cliffs and ledges
const STAGE_VINES: readonly { x: number; y: number; variant: number }[] = [
  { x: 118, y: 126, variant: 0 },
  { x: 248, y: 126, variant: 1 },
  { x: 318, y: 126, variant: 2 },
  { x: 432, y: 126, variant: 1 },
  { x: 560, y: 126, variant: 0 },
  { x: 742, y: 126, variant: 1 },
  { x: 966, y: 126, variant: 2 },
  { x: 1472, y: 110, variant: 1 },
  { x: 1756, y: 144, variant: 0 },
  { x: 2376, y: 122, variant: 1 },
  { x: 2612, y: 126, variant: 0 },
];

/**
 * Next-gen 16-bit / Neo-Geo virtual pixel renderer with dynamic ultrawide viewport (426..560 x 240).
 * Eliminates black side bars on modern Android widescreen displays while keeping razor-sharp pixels.
 */
export class PixelRenderer {
  private readonly displayCanvas: HTMLCanvasElement;
  private readonly displayCtx: CanvasRenderingContext2D;
  private readonly offscreenCanvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private readonly resizeObserver: ResizeObserver;

  private readonly tileset: TilesetAssets;
  private readonly parallax: ParallaxBackground;
  private readonly playerSprites: PlayerSpriteSheet;
  private readonly titleScreen: TitleScreenRenderer;

  private virtWidth = VIRTUAL_WIDTH;
  private destX = 0;
  private destY = 0;
  private destW = VIRTUAL_WIDTH;
  private destH = VIRTUAL_HEIGHT;

  constructor(displayCanvas: HTMLCanvasElement) {
    this.displayCanvas = displayCanvas;
    const displayCtx = displayCanvas.getContext('2d', { alpha: false });
    if (!displayCtx) throw new Error('Could not initialize 2D display context');
    this.displayCtx = displayCtx;

    this.offscreenCanvas = document.createElement('canvas');
    this.offscreenCanvas.width = VIRTUAL_WIDTH;
    this.offscreenCanvas.height = VIRTUAL_HEIGHT;

    const offscreenCtx = this.offscreenCanvas.getContext('2d', { alpha: false });
    if (!offscreenCtx) throw new Error('Could not initialize 2D offscreen context');
    this.ctx = offscreenCtx;
    this.ctx.imageSmoothingEnabled = false;
    this.displayCtx.imageSmoothingEnabled = false;

    this.tileset = createTileset();
    this.parallax = new ParallaxBackground();
    this.playerSprites = new PlayerSpriteSheet();
    this.titleScreen = new TitleScreenRenderer();

    this.handleResize();
    window.addEventListener('resize', this.handleResize);
    this.resizeObserver = new ResizeObserver(this.handleResize);
    if (displayCanvas.parentElement) {
      this.resizeObserver.observe(displayCanvas.parentElement);
    }
  }

  get virtualWidth(): number {
    return this.virtWidth;
  }

  destroy(): void {
    window.removeEventListener('resize', this.handleResize);
    this.resizeObserver.disconnect();
  }

  clientToVirtual(clientX: number, clientY: number): { x: number; y: number } {
    const rect = this.displayCanvas.getBoundingClientRect();
    const dprX = this.displayCanvas.width / Math.max(1, rect.width);
    const dprY = this.displayCanvas.height / Math.max(1, rect.height);
    const px = (clientX - rect.left) * dprX;
    const py = (clientY - rect.top) * dprY;
    return {
      x: ((px - this.destX) / Math.max(1, this.destW)) * this.virtWidth,
      y: ((py - this.destY) / Math.max(1, this.destH)) * VIRTUAL_HEIGHT,
    };
  }

  render(data: RenderFrameData): void {
    const ctx = this.ctx;
    ctx.imageSmoothingEnabled = false;

    if (data.gameState === 'TITLE') {
      this.titleScreen.render(
        ctx,
        this.parallax,
        this.virtWidth,
        data.tickCount,
        data.touchModeActive,
        data.titleFlashAlpha,
      );
    } else {
      this.drawGameplayScene(ctx, data);
    }

    const dctx = this.displayCtx;
    dctx.imageSmoothingEnabled = false;
    dctx.fillStyle = '#000000';
    dctx.fillRect(0, 0, this.displayCanvas.width, this.displayCanvas.height);
    dctx.drawImage(
      this.offscreenCanvas,
      0,
      0,
      this.virtWidth,
      VIRTUAL_HEIGHT,
      this.destX,
      this.destY,
      this.destW,
      this.destH,
    );
  }

  private drawGameplayScene(ctx: CanvasRenderingContext2D, data: RenderFrameData): void {
    const { level, camera, player, tickCount, debugMode } = data;
    const vw = camera.width;

    // 1. Atmospheric midnight gradient sky + crescent moon + warzone glow + searchlights + mountains + 2-layer palms
    this.parallax.drawGameplay(ctx, camera.renderX, vw, tickCount);

    // 2. Multi-variant organic fractured cliff rock walls & steel boss fortress facade
    this.drawDecorBlocks(ctx, level, camera);

    // 3. Cascading animated waterfalls spilling down rock face
    this.drawWaterfalls(ctx, camera, tickCount);

    // 4. Persistent explosion scorch marks stamped onto rock/fortress surfaces
    data.lighting.renderScorchDecals(ctx, camera);

    // 5. Dangling jungle vines under cliff edges
    this.drawVines(ctx, camera);

    // 6. Solid organic cliffs & fortress structures
    this.drawSolids(ctx, level, camera);

    // 7. Cast drop-shadows beneath floating ledges directly onto cliff rock wall
    this.drawLedgeShadows(ctx, level, camera);

    // 8. One-way floating lush grass ledges & fortress balconies
    this.drawOneWayLedges(ctx, level, camera);

    // 9. Exploding suspended jungle bridges
    data.bridges.render(ctx, camera, tickCount);

    // 9.5 Destructible pillbox bunkers, collapsible watchtowers, volatile red fuel barrels
    data.bunkers.render(ctx, camera, tickCount);

    // 10. Armored Wall Weapon Pods, Flying Capsules, Bouncing Winged Falcon Badges
    data.weaponEntities.render(ctx, camera, tickCount);

    // 11. Stage 1 Fortress Boss
    data.boss.render(ctx, camera, tickCount);

    // 12. Enemy roster
    data.enemies.render(ctx, camera, tickCount);

    // 12.5 Attack & Transport Helicopters + Paratroopers
    data.helicopters.render(ctx, camera, tickCount);

    // 13. Spinning brass shell casings ejecting onto ground
    data.lighting.renderShellCasings(ctx, camera);

    // 14. Heroic 16-bit commando sprite (outline + rim light + flowing red headband)
    const barrierColor = getBarrierColor(data.barrierTicks, tickCount);
    const playerScreenX = camera.worldToScreenX(player.visualBounds.x + player.visualBounds.w / 2);
    const playerScreenBottomY = camera.worldToScreenY(player.visualBounds.y + player.visualBounds.h);
    if (player.state !== 'RESPAWNING' || player.visible || player.invincibleTicks > 0) {
      this.playerSprites.draw(
        ctx,
        player,
        playerScreenX,
        playerScreenBottomY,
        tickCount,
        barrierColor,
        data.victoryPose,
      );
    }

    // 14.5 Active flying/bouncing hand grenades
    data.grenades.render(ctx, camera);

    // 15. Multi-band living shimmering water surface drawn over submerged feet
    this.drawWaterZones(ctx, level, camera, tickCount);

    // 16. Waterfall churning base mist clouds
    this.drawWaterfallMist(ctx, camera, tickCount);

    // 16.5 Supersonic Fighter Jets, Supply Cargo Planes, Parachute Crates, Airstrike Warning
    data.aircraft.render(ctx, camera, tickCount);

    // 17. Pooled projectiles & multi-stage heavy explosions w/ shockwave rings
    data.projectiles.render(ctx, camera, tickCount);
    data.particles.render(ctx, camera);

    // 18. Lightweight additive glow bloom layer + fireflies + drifting ash embers
    data.lighting.renderAdditiveGlow(
      ctx,
      camera,
      data.projectiles,
      data.weaponEntities,
      data.boss,
      tickCount,
    );

    if (debugMode) {
      this.drawDebugOverlays(ctx, data);
    }

    // 19. Exact HUD (purple-ribbon medals + tucked SC/HI/WPN)
    this.drawHud(ctx, data);

    // 20. Polished metallic Stage banner & end screens
    this.drawStateOverlay(ctx, data);

    if (data.titleFlashAlpha > 0) {
      const prevAlpha = ctx.globalAlpha;
      ctx.globalAlpha = Math.min(1, data.titleFlashAlpha);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, vw, VIRTUAL_HEIGHT);
      ctx.globalAlpha = prevAlpha;
    }
  }

  private drawDecorBlocks(ctx: CanvasRenderingContext2D, level: LevelData, camera: Camera): void {
    for (const block of level.decorBlocks) {
      const sx = camera.worldToScreenX(block.x);
      const sy = camera.worldToScreenY(block.y);
      if (sx + block.w < 0 || sx > camera.width) continue;

      if (block.kind === 'fortress') {
        this.drawTiledChunk(ctx, this.tileset.fortressWallTile, sx, sy, block.w, block.h, block.x, block.y);
        continue;
      }

      const pool = block.kind === 'rockDark' ? this.tileset.rockDarkVariants : this.tileset.rockVariants;
      this.drawVariedRockRegion(ctx, pool, sx, sy, block.w, block.h, block.x, block.y);
    }
  }

  private drawVariedRockRegion(
    ctx: CanvasRenderingContext2D,
    variants: readonly HTMLCanvasElement[],
    destX: number,
    destY: number,
    width: number,
    height: number,
    worldX: number,
    worldY: number,
  ): void {
    const cell = 64;
    const startCellX = Math.floor(worldX / cell);
    const endCellX = Math.floor((worldX + width - 1) / cell);
    const startCellY = Math.floor(worldY / cell);
    const endCellY = Math.floor((worldY + height - 1) / cell);

    for (let cy = startCellY; cy <= endCellY; cy++) {
      for (let cx = startCellX; cx <= endCellX; cx++) {
        const hash = Math.abs((cx * 73856093) ^ (cy * 19349663));
        const tile = variants[hash % variants.length]!;
        const tx0 = Math.max(worldX, cx * cell);
        const ty0 = Math.max(worldY, cy * cell);
        const tx1 = Math.min(worldX + width, (cx + 1) * cell);
        const ty1 = Math.min(worldY + height, (cy + 1) * cell);
        const dw = tx1 - tx0;
        const dh = ty1 - ty0;
        if (dw <= 0 || dh <= 0) continue;
        ctx.drawImage(
          tile,
          tx0 - cx * cell,
          ty0 - cy * cell,
          dw,
          dh,
          destX + (tx0 - worldX),
          destY + (ty0 - worldY),
          dw,
          dh,
        );
      }
    }
  }

  private drawWaterfalls(ctx: CanvasRenderingContext2D, camera: Camera, tickCount: number): void {
    const frame = this.tileset.waterfallFrames[Math.floor(tickCount / 4) % this.tileset.waterfallFrames.length]!;
    for (const wf of STAGE_WATERFALLS) {
      const sx = camera.worldToScreenX(wf.x);
      if (sx + 24 < 0 || sx > camera.width) continue;
      for (let wy = wf.topY; wy < wf.bottomY; wy += frame.height) {
        const drawH = Math.min(frame.height, wf.bottomY - wy);
        ctx.drawImage(frame, 0, 0, frame.width, drawH, sx, camera.worldToScreenY(wy), frame.width, drawH);
      }
    }
  }

  private drawWaterfallMist(ctx: CanvasRenderingContext2D, camera: Camera, tickCount: number): void {
    const mist =
      this.tileset.waterfallMistFrames[Math.floor(tickCount / 6) % this.tileset.waterfallMistFrames.length]!;
    for (const wf of STAGE_WATERFALLS) {
      const sx = camera.worldToScreenX(wf.x - 10);
      if (sx + 44 < 0 || sx > camera.width) continue;
      ctx.drawImage(mist, sx, camera.worldToScreenY(wf.bottomY - 12));
    }
  }

  private drawVines(ctx: CanvasRenderingContext2D, camera: Camera): void {
    for (const v of STAGE_VINES) {
      const sx = camera.worldToScreenX(v.x);
      if (sx < -12 || sx > camera.width + 12) continue;
      const sprite = this.tileset.vineSprites[v.variant % this.tileset.vineSprites.length]!;
      ctx.drawImage(sprite, sx, camera.worldToScreenY(v.y));
    }
  }

  private drawLedgeShadows(ctx: CanvasRenderingContext2D, level: LevelData, camera: Camera): void {
    ctx.fillStyle = 'rgba(0, 0, 0, 0.42)';
    for (const ledge of level.oneWayLedges) {
      if (ledge.style === 'bridge') continue;
      const sx = camera.worldToScreenX(ledge.x);
      const sy = camera.worldToScreenY(ledge.y);
      if (sx + ledge.w < 0 || sx > camera.width) continue;
      ctx.fillRect(sx + 2, sy + 8, Math.max(0, ledge.w - 2), 6);
    }
  }

  private drawSolids(ctx: CanvasRenderingContext2D, level: LevelData, camera: Camera): void {
    for (const solid of level.solids) {
      const sx = camera.worldToScreenX(solid.x);
      const sy = camera.worldToScreenY(solid.y);
      if (sx + solid.w < 0 || sx > camera.width) continue;

      if (solid.style === 'fortress') {
        this.drawTiledChunk(ctx, this.tileset.fortressWallTile, sx, sy, solid.w, solid.h, solid.x, solid.y);
        if (solid.w > 16) {
          this.drawHorizontalStrip(ctx, this.tileset.fortressTopTile, sx, sy, solid.w);
        }
      } else {
        this.drawVariedRockRegion(ctx, this.tileset.rockVariants, sx, sy, solid.w, solid.h, solid.x, solid.y);
        this.drawGrassEdge(ctx, sx, sy, solid);
      }
    }
  }

  private drawGrassEdge(ctx: CanvasRenderingContext2D, sx: number, sy: number, solid: SolidRect): void {
    const vars = this.tileset.grassTopVariants;
    for (let dx = 0; dx < solid.w; dx += 32) {
      const tile = vars[Math.abs(Math.floor((solid.x + dx) / 32)) % vars.length]!;
      const drawW = Math.min(32, solid.w - dx);
      ctx.drawImage(tile, 0, 0, drawW, tile.height, sx + dx, sy - 2, drawW, tile.height);
    }
  }

  private drawOneWayLedges(ctx: CanvasRenderingContext2D, level: LevelData, camera: Camera): void {
    for (const ledge of level.oneWayLedges) {
      if (ledge.style === 'bridge') continue;
      const sx = camera.worldToScreenX(ledge.x);
      const sy = camera.worldToScreenY(ledge.y);
      if (sx + ledge.w < 0 || sx > camera.width) continue;

      if (ledge.style === 'fortress') {
        this.drawHorizontalStrip(ctx, this.tileset.fortressTopTile, sx, sy, ledge.w);
        continue;
      }

      const tileW = 16;
      for (let dx = 0; dx < ledge.w; dx += tileW) {
        const remaining = ledge.w - dx;
        const isFirst = dx === 0;
        const isLast = remaining <= tileW;
        const src = isFirst ? this.tileset.ledgeLeft : isLast ? this.tileset.ledgeRight : this.tileset.ledgeMid;
        const drawW = Math.min(tileW, remaining);
        ctx.drawImage(src, 0, 0, drawW, src.height, sx + dx, sy - 2, drawW, src.height);
      }
    }
  }

  private drawWaterZones(
    ctx: CanvasRenderingContext2D,
    level: LevelData,
    camera: Camera,
    tickCount: number,
  ): void {
    const frameIdx = Math.floor(tickCount / 7) % this.tileset.waterSurfaceFrames.length;
    const surfaceTile = this.tileset.waterSurfaceFrames[frameIdx]!;

    for (const water of level.waterZones) {
      const sx = camera.worldToScreenX(water.x);
      const sy = camera.worldToScreenY(water.y);
      if (sx + water.w < 0 || sx > camera.width) continue;

      this.drawHorizontalStrip(ctx, surfaceTile, sx, sy, water.w);

      if (water.h > surfaceTile.height) {
        this.drawTiledChunk(
          ctx,
          this.tileset.waterDeepTile,
          sx,
          sy + surfaceTile.height,
          water.w,
          water.h - surfaceTile.height,
          water.x,
          water.y + surfaceTile.height,
        );
      }

      // Organic frothy shoreline surf wrapping left & right cliff edges
      const pulse = Math.floor(tickCount / 6) % 2;
      ctx.fillStyle = '#d4f6ff';
      ctx.fillRect(sx, sy - 1, 5 + pulse, 2);
      ctx.fillRect(sx + water.w - (5 + pulse), sy - 1, 5 + pulse, 2);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(sx, sy - 1, 3 + pulse, 1);
      ctx.fillRect(sx + water.w - (3 + pulse), sy - 1, 3 + pulse, 1);
    }
  }

  private drawHud(ctx: CanvasRenderingContext2D, data: RenderFrameData): void {
    const vw = data.camera.width;
    const slotCount = Math.max(5, data.player.lives);
    for (let i = 0; i < slotCount; i++) {
      const mx = vw - 16 - (slotCount - 1 - i) * 13;
      const alive = i < data.player.lives;
      if (!alive) {
        const prevAlpha = ctx.globalAlpha;
        ctx.globalAlpha = 0.22;
        drawBakedSprite(ctx, this.tileset.lifeMedal, mx, 6, false);
        ctx.globalAlpha = prevAlpha;
      } else {
        drawBakedSprite(ctx, this.tileset.lifeMedal, mx, 6, false);
      }
    }

    ctx.textAlign = 'right';
    ctx.textBaseline = 'top';
    ctx.font = 'bold 6px monospace';
    const scoreStr = `SC ${String(data.score).padStart(6, '0')}  HI ${String(data.highScore).padStart(6, '0')}`;
    ctx.fillStyle = 'rgba(0,0,0,0.75)';
    ctx.fillText(scoreStr, vw - 5, 22);
    ctx.fillStyle = PALETTE.logoYellow;
    ctx.fillText(scoreStr, vw - 6, 21);

    const wLabel = data.equippedWeapon === 'DEFAULT' ? 'RIFLE' : data.equippedWeapon;
    const rapidText = data.rapidStacks > 0 ? ` R+${data.rapidStacks}` : '';
    const loopText = data.loopNumber > 1 ? ` L${data.loopNumber}` : '';
    const secLabel = data.inactiveWeapon ? ` [${data.inactiveWeapon === 'DEFAULT' ? 'RFL' : data.inactiveWeapon}]` : '';
    const wStr = `${wLabel}${rapidText}${secLabel}${loopText}`;
    ctx.fillStyle = 'rgba(0,0,0,0.75)';
    ctx.fillText(wStr, vw - 5, 30);
    ctx.fillStyle = PALETTE.starCyan;
    ctx.fillText(wStr, vw - 6, 29);

    // Compact pixel grenade icon + count tucked immediately beneath weapon line
    const gx = vw - 29;
    const gy = 39;
    ctx.fillStyle = '#08060a';
    ctx.fillRect(gx, gy, 7, 8);
    ctx.fillStyle = data.grenadeCount > 0 ? '#508a38' : '#404448';
    ctx.fillRect(gx + 1, gy + 2, 5, 5);
    ctx.fillStyle = '#ffe058';
    ctx.fillRect(gx + 2, gy, 3, 2);
    ctx.fillStyle = 'rgba(0,0,0,0.75)';
    ctx.fillText(`x${data.grenadeCount}`, vw - 5, gy + 1);
    ctx.fillStyle = data.grenadeCount > 0 ? '#ffaa38' : '#80848c';
    ctx.fillText(`x${data.grenadeCount}`, vw - 6, gy);
    ctx.textAlign = 'left';

    if (!data.debugMode) return;

    ctx.fillStyle = DEBUG_COLORS.hudPanel;
    ctx.fillRect(4, 34, 210, 22);
    ctx.strokeStyle = DEBUG_COLORS.hudBorder;
    ctx.lineWidth = 1;
    ctx.strokeRect(4.5, 34.5, 209, 21);
    ctx.font = '6px monospace';
    ctx.fillStyle = DEBUG_COLORS.hudAccent;
    ctx.fillText(
      `ST:${data.gameState} FPS:${data.fps} ${vw}x${VIRTUAL_HEIGHT} CAM:${Math.round(data.camera.x)}`,
      8,
      38,
    );
    ctx.fillStyle = DEBUG_COLORS.hudText;
    ctx.fillText(
      `P:${data.player.state} AIM:${data.player.aimDir} BOSS:${data.boss.phase} HP:${data.boss.coreHp}`,
      8,
      47,
    );
  }

  private drawDebugOverlays(ctx: CanvasRenderingContext2D, data: RenderFrameData): void {
    const { level, camera, player } = data;
    ctx.lineWidth = 1;
    for (const abyss of level.abyssZones) {
      const sx = camera.worldToScreenX(abyss.x);
      const sy = camera.worldToScreenY(abyss.y);
      if (sx + abyss.w < 0 || sx > camera.width) continue;
      ctx.fillStyle = 'rgba(255, 60, 72, 0.25)';
      ctx.fillRect(sx, sy, abyss.w, abyss.h);
      ctx.strokeStyle = DEBUG_COLORS.abyssBorder;
      ctx.strokeRect(sx + 0.5, sy + 0.5, abyss.w - 1, abyss.h - 1);
    }

    if (camera.isBossLocked) {
      ctx.strokeStyle = DEBUG_COLORS.bossLockLine;
      ctx.strokeRect(0.5, 0.5, camera.width - 1, VIRTUAL_HEIGHT - 1);
    }

    const vx = camera.worldToScreenX(player.visualBounds.x);
    const vy = camera.worldToScreenY(player.visualBounds.y);
    const hx = camera.worldToScreenX(player.hurtbox.x);
    const hy = camera.worldToScreenY(player.hurtbox.y);
    ctx.strokeStyle = DEBUG_COLORS.visualStroke;
    ctx.strokeRect(vx + 0.5, vy + 0.5, Math.round(player.visualBounds.w) - 1, Math.round(player.visualBounds.h) - 1);
    ctx.strokeStyle = DEBUG_COLORS.hurtboxStroke;
    ctx.strokeRect(hx + 0.5, hy + 0.5, Math.round(player.hurtbox.w) - 1, Math.round(player.hurtbox.h) - 1);

    const originX = camera.worldToScreenX(player.aimOriginX);
    const originY = camera.worldToScreenY(player.aimOriginY);
    const vec = AIM_VECTORS[player.aimDir];
    ctx.strokeStyle = DEBUG_COLORS.aimLine;
    ctx.beginPath();
    ctx.moveTo(originX, originY);
    ctx.lineTo(Math.round(originX + vec.x * 26), Math.round(originY + vec.y * 26));
    ctx.stroke();
  }

  private drawStateOverlay(ctx: CanvasRenderingContext2D, data: RenderFrameData): void {
    const state = data.gameState;
    const vw = data.camera.width;
    if (state === 'PLAYING' || state === 'TITLE' || state === 'PAUSED') return;

    if (state === 'STAGE_INTRO') {
      // Polished sleek arcade ribbon with metallic shine sweep & smooth slide-in/out
      const total = STATE_TIMING.stageIntroFrames;
      const t = data.stateElapsedTicks / total;
      let offsetY = 0;
      if (t < 0.2) offsetY = -Math.round((1 - t / 0.2) * 38);
      else if (t > 0.82) offsetY = Math.round(((t - 0.82) / 0.18) * 38);

      const bannerY = 58 + offsetY;
      const bannerH = 38;
      const ribbonW = Math.min(vw - 44, 240);
      const rx = Math.round((vw - ribbonW) / 2);

      // Subtle translucent dark ribbon so hero standing on ridge below remains fully visible!
      ctx.fillStyle = 'rgba(6, 10, 22, 0.82)';
      ctx.fillRect(rx, bannerY, ribbonW, bannerH);
      ctx.fillStyle = '#ffe058';
      ctx.fillRect(rx, bannerY, ribbonW, 2);
      ctx.fillRect(rx, bannerY + bannerH - 2, ribbonW, 2);
      ctx.fillStyle = '#b86810';
      ctx.fillRect(rx, bannerY + 2, ribbonW, 1);
      ctx.fillRect(rx, bannerY + bannerH - 3, ribbonW, 1);

      // Animated diagonal metallic sheen sweeping across ribbon
      const sweepX = rx - 24 + Math.round(t * (ribbonW + 48));
      ctx.save();
      ctx.beginPath();
      ctx.rect(rx, bannerY + 2, ribbonW, bannerH - 4);
      ctx.clip();
      ctx.fillStyle = 'rgba(255, 255, 255, 0.14)';
      ctx.beginPath();
      ctx.moveTo(sweepX, bannerY);
      ctx.lineTo(sweepX + 18, bannerY);
      ctx.lineTo(sweepX + 4, bannerY + bannerH);
      ctx.lineTo(sweepX - 14, bannerY + bannerH);
      ctx.closePath();
      ctx.fill();
      ctx.restore();

      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = 'bold 12px monospace';
      const loopTag = data.loopNumber > 1 ? ` — L${data.loopNumber}` : '';
      const title = `${data.level.name}${loopTag}`;
      ctx.fillStyle = '#000000';
      ctx.fillText(title, vw / 2 + 1, bannerY + 14);
      ctx.fillStyle = '#fff058';
      ctx.fillText(title, vw / 2, bannerY + 13);

      ctx.font = 'bold 7px monospace';
      ctx.fillStyle = '#70e8ff';
      ctx.fillText('STAGE START', vw / 2, bannerY + 27);
      ctx.textAlign = 'left';
      return;
    }

    if (state === 'BOSS_CLEAR') {
      const boxW = Math.min(vw - 80, 318);
      const bx = Math.round((vw - boxW) / 2);
      ctx.fillStyle = 'rgba(0, 0, 0, 0.82)';
      ctx.fillRect(bx, 28, boxW, 184);
      ctx.strokeStyle = PALETTE.logoYellow;
      ctx.lineWidth = 2;
      ctx.strokeRect(bx + 1, 29, boxW - 2, 182);
      ctx.lineWidth = 1;

      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      ctx.fillStyle = PALETTE.grassBright;
      ctx.font = 'bold 13px monospace';
      ctx.fillText(`STAGE 1 CLEAR! (LOOP ${data.loopNumber})`, vw / 2, 39);

      if (data.isNewHighScore) {
        ctx.fillStyle = PALETTE.starCyan;
        ctx.font = 'bold 7px monospace';
        ctx.fillText('★ NEW HI-SCORE! ★', vw / 2, 56);
      }

      if (data.bossClearBonus) {
        const b = data.bossClearBonus;
        ctx.font = '8px monospace';
        const lx = bx + 36;
        const rx = bx + boxW - 36;
        const row = (y: number, label: string, val: number, color = '#eef5ff'): void => {
          ctx.fillStyle = color;
          ctx.textAlign = 'left';
          ctx.fillText(label, lx, y);
          ctx.textAlign = 'right';
          ctx.fillText(`+${val}`, rx, y);
        };
        row(72, 'STAGE CLEAR BONUS', b.stageBonus);
        row(86, 'NO-DEATH BONUS', b.noDeathBonus, b.noDeathBonus > 0 ? PALETTE.starCyan : PALETTE.mtnSlate);
        row(100, 'CANNONS BONUS', b.cannonsBonus);
        row(114, 'LIVES BONUS', b.livesBonus);
        row(132, 'TOTAL SCORE', data.score, PALETTE.logoYellow);
      }

      const drawBtn = (y: number, label: string, selected: boolean): void => {
        const btnX = Math.round(vw / 2 - 85);
        ctx.fillStyle = selected ? PALETTE.logoRed : '#181c28';
        ctx.fillRect(btnX, y, 170, 18);
        ctx.strokeStyle = selected ? PALETTE.logoYellow : PALETTE.podMid;
        ctx.strokeRect(btnX + 0.5, y + 0.5, 169, 17);
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = selected ? '#ffffff' : PALETTE.podLight;
        ctx.font = 'bold 8px monospace';
        ctx.fillText(selected ? `> ${label} <` : label, vw / 2, y + 9);
      };

      drawBtn(158, 'NEXT LOOP (HARD)', data.bossClearChoice === 'NEXT_LOOP');
      drawBtn(180, 'PLAY AGAIN', data.bossClearChoice === 'PLAY_AGAIN');
      ctx.textAlign = 'left';
      return;
    }

    if (state === 'GAME_OVER') {
      ctx.fillStyle = 'rgba(0, 0, 0, 0.78)';
      ctx.fillRect(0, 0, vw, VIRTUAL_HEIGHT);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = PALETTE.bandBright;
      ctx.font = 'bold 16px monospace';
      ctx.fillText(`GAME OVER (LOOP ${data.loopNumber})`, vw / 2, 86);
      ctx.fillStyle = PALETTE.logoYellow;
      ctx.font = '9px monospace';
      ctx.fillText(`FINAL SCORE: ${data.score}`, vw / 2, 110);
      if (data.isNewHighScore) {
        ctx.fillStyle = PALETTE.starCyan;
        ctx.font = 'bold 8px monospace';
        ctx.fillText('★ NEW HI-SCORE! ★', vw / 2, 126);
      }
      if (data.stateElapsedTicks > 15) {
        ctx.fillStyle = '#ffffff';
        ctx.font = '8px monospace';
        ctx.fillText(
          data.touchModeActive ? 'TAP SCREEN TO RETRY' : 'PRESS ENTER / SPACE TO RETRY',
          vw / 2,
          152,
        );
      }
      ctx.textAlign = 'left';
    }
  }

  private drawTiledChunk(
    ctx: CanvasRenderingContext2D,
    tile: HTMLCanvasElement,
    destX: number,
    destY: number,
    width: number,
    height: number,
    worldX: number,
    worldY: number,
  ): void {
    const tw = tile.width;
    const th = tile.height;
    const startOffsetX = ((worldX % tw) + tw) % tw;
    const startOffsetY = ((worldY % th) + th) % th;
    for (let dy = 0; dy < height; ) {
      const sy = dy === 0 ? startOffsetY : 0;
      const drawH = Math.min(th - sy, height - dy);
      for (let dx = 0; dx < width; ) {
        const sx = dx === 0 ? startOffsetX : 0;
        const drawW = Math.min(tw - sx, width - dx);
        ctx.drawImage(tile, sx, sy, drawW, drawH, destX + dx, destY + dy, drawW, drawH);
        dx += drawW;
      }
      dy += drawH;
    }
  }

  private drawHorizontalStrip(
    ctx: CanvasRenderingContext2D,
    tile: HTMLCanvasElement,
    destX: number,
    destY: number,
    width: number,
  ): void {
    const tw = tile.width;
    const th = tile.height;
    for (let dx = 0; dx < width; dx += tw) {
      const drawW = Math.min(tw, width - dx);
      ctx.drawImage(tile, 0, 0, drawW, th, destX + dx, destY, drawW, th);
    }
  }

  private readonly handleResize = (): void => {
    const parent = this.displayCanvas.parentElement;
    const cssWidth = parent ? parent.clientWidth : window.innerWidth;
    const cssHeight = parent ? parent.clientHeight : window.innerHeight;
    const dpr = Math.max(1, Math.min(window.devicePixelRatio || 1, 3));

    const pixelW = Math.max(1, Math.round(cssWidth * dpr));
    const pixelH = Math.max(1, Math.round(cssHeight * dpr));

    if (this.displayCanvas.width !== pixelW || this.displayCanvas.height !== pixelH) {
      this.displayCanvas.width = pixelW;
      this.displayCanvas.height = pixelH;
    }

    // Dynamic horizontal virtual width fills widescreen & 20:9 Android displays edge-to-edge!
    const aspect = cssWidth / Math.max(1, cssHeight);
    const nextVirtW = Math.max(
      MIN_VIRTUAL_WIDTH,
      Math.min(MAX_VIRTUAL_WIDTH, Math.round(aspect * VIRTUAL_HEIGHT)),
    );
    if (nextVirtW !== this.virtWidth) {
      this.virtWidth = nextVirtW;
      this.offscreenCanvas.width = nextVirtW;
      this.offscreenCanvas.height = VIRTUAL_HEIGHT;
      this.ctx.imageSmoothingEnabled = false;
    }

    const scale = Math.min(pixelW / this.virtWidth, pixelH / VIRTUAL_HEIGHT);
    this.destW = Math.floor(this.virtWidth * scale);
    this.destH = Math.floor(VIRTUAL_HEIGHT * scale);
    this.destX = Math.floor((pixelW - this.destW) / 2);
    this.destY = Math.floor((pixelH - this.destH) / 2);
  };
}
