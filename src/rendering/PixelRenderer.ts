import type { Camera } from '../core/Camera';
import { DEBUG_COLORS, VIRTUAL_HEIGHT, VIRTUAL_WIDTH } from '../core/Config';
import type { GameState } from '../core/GameStateMachine';
import type { InputSnapshot } from '../core/InputManager';
import type { BossClearBonus, BossFortress } from '../entities/BossFortress';
import type { BridgeSystem } from '../entities/Bridge';
import type { EnemySystem } from '../entities/Enemies';
import { AIM_VECTORS, type PlayerDebugSnapshot } from '../entities/EntityTypes';
import {
  getBarrierColor,
  type EquippedWeapon,
  type WeaponEntitiesSystem,
} from '../entities/Weapons';
import type { LevelData, SolidRect } from '../levels/LevelTypes';
import type { ParticleSystem } from '../systems/ParticleSystem';
import type { ProjectileSystem } from '../systems/ProjectileSystem';
import { TitleScreenRenderer } from '../ui/TitleScreenRenderer';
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

  // Phase 3 / 4 combat & HUD state
  score: number;
  highScore: number;
  isNewHighScore: boolean;
  loopNumber: number;
  equippedWeapon: EquippedWeapon;
  rapidStacks: number;
  barrierTicks: number;
  victoryPose: boolean;
  projectiles: ProjectileSystem;
  particles: ParticleSystem;
  weaponEntities: WeaponEntitiesSystem;
  enemies: EnemySystem;
  bridges: BridgeSystem;
  boss: BossFortress;
  bossClearBonus: BossClearBonus | null;
  bossClearChoice: BossClearChoice;
}

/**
 * Virtual 426x240 retro pixel renderer scaled crisply to fill the viewport with letterboxing.
 * Renders full Phase 3 combat stack (parallax, tiles, exploding bridges, pods, enemies,
 * fortress boss, projectiles, explosions, score popups, and clean arcade HUD).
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

  private destX = 0;
  private destY = 0;
  private destW = VIRTUAL_WIDTH;
  private destH = VIRTUAL_HEIGHT;

  constructor(displayCanvas: HTMLCanvasElement) {
    this.displayCanvas = displayCanvas;
    const displayCtx = displayCanvas.getContext('2d', { alpha: false });
    if (!displayCtx) {
      throw new Error('Could not initialize 2D display context');
    }
    this.displayCtx = displayCtx;

    this.offscreenCanvas = document.createElement('canvas');
    this.offscreenCanvas.width = VIRTUAL_WIDTH;
    this.offscreenCanvas.height = VIRTUAL_HEIGHT;

    const offscreenCtx = this.offscreenCanvas.getContext('2d', { alpha: false });
    if (!offscreenCtx) {
      throw new Error('Could not initialize 2D offscreen context');
    }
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

  destroy(): void {
    window.removeEventListener('resize', this.handleResize);
    this.resizeObserver.disconnect();
  }

  /**
   * Converts client pointer coordinates to virtual 426x240 canvas coordinates.
   */
  clientToVirtual(clientX: number, clientY: number): { x: number; y: number } {
    const rect = this.displayCanvas.getBoundingClientRect();
    const dprX = this.displayCanvas.width / Math.max(1, rect.width);
    const dprY = this.displayCanvas.height / Math.max(1, rect.height);
    const px = (clientX - rect.left) * dprX;
    const py = (clientY - rect.top) * dprY;
    return {
      x: ((px - this.destX) / Math.max(1, this.destW)) * VIRTUAL_WIDTH,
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
      VIRTUAL_WIDTH,
      VIRTUAL_HEIGHT,
      this.destX,
      this.destY,
      this.destW,
      this.destH,
    );
  }

  private drawGameplayScene(ctx: CanvasRenderingContext2D, data: RenderFrameData): void {
    const { level, camera, player, tickCount, debugMode } = data;

    // 1. Multi-layer parallax night sky, mountains, and palm treeline
    this.parallax.drawGameplay(ctx, camera.renderX, tickCount);

    // 2. Background rock cliff walls & steel boss fortress facade
    this.drawDecorBlocks(ctx, level, camera);

    // 3. Solid ground cliffs & fortress structures
    this.drawSolids(ctx, level, camera);

    // 4. One-way floating grass ledges & fortress balconies (bridges drawn by BridgeSystem)
    this.drawOneWayLedges(ctx, level, camera);

    // 5. Exploding suspended jungle bridges
    data.bridges.render(ctx, camera, tickCount);

    // 6. Armored Wall Weapon Pods, Flying Capsules, Bouncing Winged Falcon Badges
    data.weaponEntities.render(ctx, camera, tickCount);

    // 7. Stage 1 Fortress Boss (parapet, twin rotating cannons, armored core reactor)
    data.boss.render(ctx, camera, tickCount);

    // 8. Enemy roster (Red Foot Soldiers, Snipers, 12-angle Turrets/Cannons)
    data.enemies.render(ctx, camera, tickCount);

    // 9. Player commando sprite (animated pixel art + Barrier aura + alpha blink + victory pose)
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

    // 10. Animated royal-blue water surface drawn over feet so swimming looks half-submerged
    this.drawWaterZones(ctx, level, camera, tickCount);

    // 11. Pooled player & high-contrast enemy projectiles
    data.projectiles.render(ctx, camera, tickCount);

    // 12. Pooled explosions, bridge fire pillars, splashes, sparks, debris, score popups
    data.particles.render(ctx, camera);

    // 13. Debug overlays only when `?debug=1`
    if (debugMode) {
      this.drawDebugOverlays(ctx, data);
    }

    // 14. Clean retro arcade HUD
    this.drawHud(ctx, data);

    // 15. Stage intro / pause / boss clear / game over banners
    this.drawStateOverlay(ctx, data);

    // 16. Smooth white flash leaving TITLE / starting new loop
    if (data.titleFlashAlpha > 0) {
      const prevAlpha = ctx.globalAlpha;
      ctx.globalAlpha = Math.min(1, data.titleFlashAlpha);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, VIRTUAL_WIDTH, VIRTUAL_HEIGHT);
      ctx.globalAlpha = prevAlpha;
    }
  }

  private drawDecorBlocks(
    ctx: CanvasRenderingContext2D,
    level: LevelData,
    camera: Camera,
  ): void {
    for (const block of level.decorBlocks) {
      const sx = camera.worldToScreenX(block.x);
      const sy = camera.worldToScreenY(block.y);
      if (sx + block.w < 0 || sx > VIRTUAL_WIDTH) continue;

      const tile =
        block.kind === 'fortress'
          ? this.tileset.fortressWallTile
          : block.kind === 'rockDark'
            ? this.tileset.rockDarkTile
            : this.tileset.rockWallTile;

      this.drawTiledRegion(ctx, tile, sx, sy, block.w, block.h, block.x, block.y);
    }
  }

  private drawSolids(ctx: CanvasRenderingContext2D, level: LevelData, camera: Camera): void {
    for (const solid of level.solids) {
      const sx = camera.worldToScreenX(solid.x);
      const sy = camera.worldToScreenY(solid.y);
      if (sx + solid.w < 0 || sx > VIRTUAL_WIDTH) continue;

      if (solid.style === 'fortress') {
        this.drawTiledRegion(
          ctx,
          this.tileset.fortressWallTile,
          sx,
          sy,
          solid.w,
          solid.h,
          solid.x,
          solid.y,
        );
        if (solid.w > 16) {
          this.drawHorizontalStrip(ctx, this.tileset.fortressTopTile, sx, sy, solid.w);
        }
      } else {
        this.drawTiledRegion(
          ctx,
          this.tileset.rockWallTile,
          sx,
          sy,
          solid.w,
          solid.h,
          solid.x,
          solid.y,
        );
        this.drawGrassEdge(ctx, sx, sy, solid);
      }
    }
  }

  private drawGrassEdge(
    ctx: CanvasRenderingContext2D,
    sx: number,
    sy: number,
    solid: SolidRect,
  ): void {
    this.drawHorizontalStrip(ctx, this.tileset.grassTopTile, sx, sy - 1, solid.w);
  }

  private drawOneWayLedges(
    ctx: CanvasRenderingContext2D,
    level: LevelData,
    camera: Camera,
  ): void {
    for (const ledge of level.oneWayLedges) {
      if (ledge.style === 'bridge') {
        continue; // Rendered live with fusing/collapse state by BridgeSystem
      }
      const sx = camera.worldToScreenX(ledge.x);
      const sy = camera.worldToScreenY(ledge.y);
      if (sx + ledge.w < 0 || sx > VIRTUAL_WIDTH) continue;

      if (ledge.style === 'fortress') {
        this.drawHorizontalStrip(ctx, this.tileset.fortressTopTile, sx, sy, ledge.w);
        continue;
      }

      const tileW = 16;
      for (let dx = 0; dx < ledge.w; dx += tileW) {
        const remaining = ledge.w - dx;
        const isFirst = dx === 0;
        const isLast = remaining <= tileW;
        const src = isFirst
          ? this.tileset.ledgeLeft
          : isLast
            ? this.tileset.ledgeRight
            : this.tileset.ledgeMid;
        const drawW = Math.min(tileW, remaining);
        ctx.drawImage(src, 0, 0, drawW, src.height, sx + dx, sy - 1, drawW, src.height);
      }
    }
  }

  private drawWaterZones(
    ctx: CanvasRenderingContext2D,
    level: LevelData,
    camera: Camera,
    tickCount: number,
  ): void {
    const frameIdx = Math.floor(tickCount / 8) % this.tileset.waterFrames.length;
    const surfaceTile = this.tileset.waterFrames[frameIdx]!;

    for (const water of level.waterZones) {
      const sx = camera.worldToScreenX(water.x);
      const sy = camera.worldToScreenY(water.y);
      if (sx + water.w < 0 || sx > VIRTUAL_WIDTH) continue;

      this.drawHorizontalStrip(ctx, surfaceTile, sx, sy, water.w);

      if (water.h > 16) {
        this.drawTiledRegion(
          ctx,
          this.tileset.waterDeepTile,
          sx,
          sy + 16,
          water.w,
          water.h - 16,
          water.x,
          water.y + 16,
        );
      }

      ctx.fillStyle = PALETTE.foamWhite;
      const sprayOffset = Math.floor(tickCount / 6) % 2;
      ctx.fillRect(sx, sy - 1, 3 + sprayOffset, 2);
      ctx.fillRect(sx + water.w - (3 + sprayOffset), sy - 1, 3 + sprayOffset, 2);
    }
  }

  private drawHud(ctx: CanvasRenderingContext2D, data: RenderFrameData): void {
    // Top-right purple-ribbon silver life medals (up to 6 on 1UP, dimmed when lost)
    const slotCount = Math.max(5, data.player.lives);
    for (let i = 0; i < slotCount; i++) {
      const mx = VIRTUAL_WIDTH - 16 - (slotCount - 1 - i) * 13;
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

    // Subtle tucked SCORE / HI / WPN readout beneath medals (zero visual competition)
    ctx.textAlign = 'right';
    ctx.textBaseline = 'top';
    ctx.font = 'bold 6px monospace';
    const scoreStr = `SC ${String(data.score).padStart(6, '0')}  HI ${String(data.highScore).padStart(6, '0')}`;
    ctx.fillStyle = 'rgba(0,0,0,0.68)';
    ctx.fillText(scoreStr, VIRTUAL_WIDTH - 5, 22);
    ctx.fillStyle = PALETTE.logoYellow;
    ctx.fillText(scoreStr, VIRTUAL_WIDTH - 6, 21);

    const wLabel = data.equippedWeapon === 'DEFAULT' ? 'RIFLE' : data.equippedWeapon;
    const rapidText = data.rapidStacks > 0 ? ` R+${data.rapidStacks}` : '';
    const loopText = data.loopNumber > 1 ? ` L${data.loopNumber}` : '';
    const wStr = `WPN:${wLabel}${rapidText}${loopText}`;
    ctx.fillStyle = 'rgba(0,0,0,0.68)';
    ctx.fillText(wStr, VIRTUAL_WIDTH - 5, 30);
    ctx.fillStyle = PALETTE.starCyan;
    ctx.fillText(wStr, VIRTUAL_WIDTH - 6, 29);
    ctx.textAlign = 'left';

    if (!data.debugMode) {
      return;
    }

    ctx.fillStyle = DEBUG_COLORS.hudPanel;
    ctx.fillRect(4, 34, 200, 22);
    ctx.strokeStyle = DEBUG_COLORS.hudBorder;
    ctx.lineWidth = 1;
    ctx.strokeRect(4.5, 34.5, 199, 21);

    ctx.font = '6px monospace';
    ctx.fillStyle = DEBUG_COLORS.hudAccent;
    ctx.fillText(
      `ST:${data.gameState} FPS:${data.fps} (${data.ticksPerSecond}Hz) CAM:${Math.round(data.camera.x)}`,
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
      if (sx + abyss.w < 0 || sx > VIRTUAL_WIDTH) continue;
      ctx.fillStyle = 'rgba(255, 60, 72, 0.25)';
      ctx.fillRect(sx, sy, abyss.w, abyss.h);
      ctx.strokeStyle = DEBUG_COLORS.abyssBorder;
      ctx.strokeRect(sx + 0.5, sy + 0.5, abyss.w - 1, abyss.h - 1);
    }

    if (camera.isBossLocked) {
      ctx.strokeStyle = DEBUG_COLORS.bossLockLine;
      ctx.strokeRect(0.5, 0.5, VIRTUAL_WIDTH - 1, VIRTUAL_HEIGHT - 1);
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
    if (state === 'PLAYING' || state === 'TITLE') {
      return;
    }

    if (state === 'STAGE_INTRO') {
      ctx.fillStyle = 'rgba(0, 0, 0, 0.72)';
      ctx.fillRect(0, 86, VIRTUAL_WIDTH, 64);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = PALETTE.logoYellow;
      ctx.font = 'bold 14px monospace';
      const loopTag = data.loopNumber > 1 ? ` — LOOP ${data.loopNumber} (HARD)` : '';
      ctx.fillText(`${data.level.name}${loopTag}`, VIRTUAL_WIDTH / 2, 112);
      ctx.fillStyle = '#ffffff';
      ctx.font = '8px monospace';
      ctx.fillText('STAGE START', VIRTUAL_WIDTH / 2, 132);
      ctx.textAlign = 'left';
      return;
    }

    if (state === 'PAUSED') {
      // Rendered interactively by HudOverlay with Resume/Restart/Audio/Touch/Title controls
      return;
    }

    if (state === 'BOSS_CLEAR') {
      ctx.fillStyle = 'rgba(0, 0, 0, 0.8)';
      ctx.fillRect(54, 28, VIRTUAL_WIDTH - 108, 184);
      ctx.strokeStyle = PALETTE.logoYellow;
      ctx.lineWidth = 2;
      ctx.strokeRect(55, 29, VIRTUAL_WIDTH - 110, 182);
      ctx.lineWidth = 1;

      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      ctx.fillStyle = PALETTE.grassBright;
      ctx.font = 'bold 13px monospace';
      ctx.fillText(`STAGE 1 CLEAR! (LOOP ${data.loopNumber})`, VIRTUAL_WIDTH / 2, 39);

      if (data.isNewHighScore) {
        ctx.fillStyle = PALETTE.starCyan;
        ctx.font = 'bold 7px monospace';
        ctx.fillText('★ NEW HI-SCORE! ★', VIRTUAL_WIDTH / 2, 56);
      }

      if (data.bossClearBonus) {
        const b = data.bossClearBonus;
        ctx.font = '8px monospace';
        const lx = 94;
        const rx = VIRTUAL_WIDTH - 94;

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

      // Interactive choices: NEXT LOOP (HARD) / PLAY AGAIN
      const drawBtn = (y: number, label: string, selected: boolean): void => {
        ctx.fillStyle = selected ? PALETTE.logoRed : '#181c28';
        ctx.fillRect(128, y, 170, 18);
        ctx.strokeStyle = selected ? PALETTE.logoYellow : PALETTE.podMid;
        ctx.strokeRect(128.5, y + 0.5, 169, 17);
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = selected ? '#ffffff' : PALETTE.podLight;
        ctx.font = 'bold 8px monospace';
        ctx.fillText(selected ? `> ${label} <` : label, VIRTUAL_WIDTH / 2, y + 9);
      };

      drawBtn(158, 'NEXT LOOP (HARD)', data.bossClearChoice === 'NEXT_LOOP');
      drawBtn(180, 'PLAY AGAIN', data.bossClearChoice === 'PLAY_AGAIN');
      ctx.textAlign = 'left';
      return;
    }

    if (state === 'GAME_OVER') {
      ctx.fillStyle = 'rgba(0, 0, 0, 0.78)';
      ctx.fillRect(0, 0, VIRTUAL_WIDTH, VIRTUAL_HEIGHT);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = PALETTE.bandBright;
      ctx.font = 'bold 16px monospace';
      ctx.fillText(`GAME OVER (LOOP ${data.loopNumber})`, VIRTUAL_WIDTH / 2, 86);
      ctx.fillStyle = PALETTE.logoYellow;
      ctx.font = '9px monospace';
      ctx.fillText(`FINAL SCORE: ${data.score}`, VIRTUAL_WIDTH / 2, 110);

      if (data.isNewHighScore) {
        ctx.fillStyle = PALETTE.starCyan;
        ctx.font = 'bold 8px monospace';
        ctx.fillText('★ NEW HI-SCORE! ★', VIRTUAL_WIDTH / 2, 126);
      }

      if (data.stateElapsedTicks > 15) {
        ctx.fillStyle = '#ffffff';
        ctx.font = '8px monospace';
        ctx.fillText(
          data.touchModeActive ? 'TAP SCREEN TO RETRY' : 'PRESS ENTER / SPACE TO RETRY',
          VIRTUAL_WIDTH / 2,
          152,
        );
      }
      ctx.textAlign = 'left';
    }
  }

  private drawTiledRegion(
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

    const scale = Math.min(pixelW / VIRTUAL_WIDTH, pixelH / VIRTUAL_HEIGHT);
    this.destW = Math.floor(VIRTUAL_WIDTH * scale);
    this.destH = Math.floor(VIRTUAL_HEIGHT * scale);
    this.destX = Math.floor((pixelW - this.destW) / 2);
    this.destY = Math.floor((pixelH - this.destH) / 2);
  };
}
