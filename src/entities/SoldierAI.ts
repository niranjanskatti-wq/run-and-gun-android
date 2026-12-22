import type { Camera } from '../core/Camera';
import type { LevelData } from '../levels/LevelTypes';
import type { ParticleSystem } from '../systems/ParticleSystem';
import type { HomingTarget, ProjectileSystem } from '../systems/ProjectileSystem';
import type { Facing } from './EntityTypes';

/**
 * Snaps an arbitrary dx/dy vector onto the nearest classic 8-direction Contra aim angle.
 */
export function snapTo8WayVector(dx: number, dy: number): { x: number; y: number } {
  const angle = Math.atan2(dy, dx);
  const oct = Math.round(angle / (Math.PI / 4));
  const snapped = oct * (Math.PI / 4);
  return { x: Math.cos(snapped), y: Math.sin(snapped) };
}

/**
 * Optional AI Allied Commando Wingman:
 * - Follows player smoothly across ledges & water.
 * - Tracks nearest active threat across all 8 Contra aim directions.
 * - Fires bright blue-cyan allied tracers that damage enemies without hurting the player!
 */
export class AlliedWingman {
  enabled = false;
  x = 80;
  y = 140;
  vy = 0;
  facing: Facing = 1;
  aimDirX = 1;
  aimDirY = 0;
  private fireCooldown = 14;
  private animTicks = 0;

  reset(playerX: number, playerY: number, enabled: boolean): void {
    this.enabled = enabled;
    this.x = playerX - 28;
    this.y = playerY;
    this.vy = 0;
    this.facing = 1;
    this.fireCooldown = 14;
    this.animTicks = 0;
  }

  update(
    fixedDt: number,
    playerX: number,
    playerY: number,
    playerFacing: Facing,
    level: LevelData,
    camera: Camera,
    targets: readonly HomingTarget[],
    projectiles: ProjectileSystem,
    particles: ParticleSystem,
  ): void {
    if (!this.enabled) return;
    this.animTicks += 1;

    const desiredX = playerX - playerFacing * 30;
    const dx = desiredX - this.x;
    if (Math.abs(dx) > 6) {
      this.x += Math.sign(dx) * Math.min(Math.abs(dx), 118 * fixedDt);
      this.facing = dx >= 0 ? 1 : -1;
    } else {
      this.facing = playerFacing;
    }

    // Keep within visible camera
    if (this.x < camera.leftEdge + 16) this.x = camera.leftEdge + 16;

    // Simple ledge/solid gravity follow
    const prevY = this.y;
    this.vy = Math.min(this.vy + 620 * fixedDt, 260);
    let nextY = this.y + this.vy * fixedDt;
    let landed = false;
    for (const s of level.solids) {
      if (this.x >= s.x && this.x <= s.x + s.w && prevY <= s.y + 6 && nextY >= s.y) {
        nextY = s.y;
        this.vy = 0;
        landed = true;
        break;
      }
    }
    if (!landed) {
      for (const l of level.oneWayLedges) {
        if (this.x >= l.x && this.x <= l.x + l.w && prevY <= l.y + 6 && nextY >= l.y) {
          nextY = l.y;
          this.vy = 0;
          landed = true;
          break;
        }
      }
    }
    if (this.y > playerY + 34 && landed) {
      this.vy = -210; // hop up toward player elevation
    }
    this.y = nextY > 235 ? playerY : nextY;

    // Acquire closest threat on screen and fire crisp blue-cyan allied tracers
    let best: HomingTarget | null = null;
    let bestDist = 260;
    for (const t of targets) {
      if (t.x < camera.leftEdge || t.x > camera.rightEdge) continue;
      const d = Math.hypot(t.x - this.x, t.y - (this.y - 16));
      if (d < bestDist) {
        bestDist = d;
        best = t;
      }
    }

    if (best) {
      const v = snapTo8WayVector(best.x - this.x, best.y - (this.y - 16));
      this.aimDirX = v.x;
      this.aimDirY = v.y;
      this.facing = v.x >= 0 ? 1 : -1;

      this.fireCooldown -= 1;
      if (this.fireCooldown <= 0) {
        this.fireCooldown = 16;
        const mx = this.x + v.x * 12;
        const my = this.y - 16 + v.y * 12;
        projectiles.spawnPlayerBullet('ALLIED', mx, my, v.x, v.y, 285, 1.0, 2, false, 0, '#48d8ff', '#ffffff');
        particles.spawnMuzzleFlash(mx, my, v.x, v.y, '#78f0ff');
      }
    } else {
      this.aimDirX = this.facing;
      this.aimDirY = 0;
    }
  }

  render(ctx: CanvasRenderingContext2D, camera: Camera): void {
    if (!this.enabled) return;
    const sx = camera.worldToScreenX(this.x);
    const sy = camera.worldToScreenY(this.y);
    if (sx < -24 || sx > camera.width + 24) return;

    const bob = Math.floor(this.animTicks / 8) % 2;
    ctx.save();
    ctx.translate(sx, sy);
    if (this.facing === -1) ctx.scale(-1, 1);

    // Heroic blue-cyan allied commando silhouette (distinct from player red & enemy crimson!)
    ctx.fillStyle = '#08060a';
    ctx.fillRect(-7, -30 + bob, 14, 30 - bob);
    // Blue tactical headband & visor
    ctx.fillStyle = '#2898ff';
    ctx.fillRect(-5, -27 + bob, 10, 3);
    ctx.fillStyle = '#f8be8e';
    ctx.fillRect(-3, -24 + bob, 7, 5);
    // Olive-cyan armored vest
    ctx.fillStyle = '#387068';
    ctx.fillRect(-5, -19 + bob, 10, 10);
    ctx.fillStyle = '#78f0ff';
    ctx.fillRect(-2, -17 + bob, 5, 3);
    // Pants & boots
    ctx.fillStyle = '#283850';
    ctx.fillRect(-4, -9, 3, 7);
    ctx.fillRect(1, -9, 3, 7);
    ctx.fillStyle = '#181c22';
    ctx.fillRect(-5, -2, 4, 2);
    ctx.fillRect(1, -2, 4, 2);

    ctx.restore();

    // Articulated rifle pointing in 8-way aim direction
    const gx = sx + Math.round(this.aimDirX * 11);
    const gy = sy - 16 + Math.round(this.aimDirY * 11);
    ctx.strokeStyle = '#78f0ff';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(sx, sy - 16);
    ctx.lineTo(gx, gy);
    ctx.stroke();
    ctx.lineWidth = 1;

    // Subtle "AI" chevron tag overhead
    ctx.fillStyle = '#58f0ff';
    ctx.fillRect(sx - 2, sy - 35, 4, 2);
  }
}
