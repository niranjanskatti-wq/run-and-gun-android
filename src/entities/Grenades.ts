import type { AudioHooks } from '../audio/AudioHooks';
import type { Camera } from '../core/Camera';
import type { LevelData } from '../levels/LevelTypes';
import { PALETTE } from '../rendering/Palette';
import type { ParticleSystem } from '../systems/ParticleSystem';
import type { AimDirection, Facing } from './EntityTypes';

export interface GrenadeEntity {
  active: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  rot: number;
  bounced: boolean;
  fuseTicks: number;
}

export interface GrenadeBlastEvent {
  readonly x: number;
  readonly y: number;
  readonly radius: number;
  readonly damage: number;
}

const STARTING_GRENADES = 6;
const MAX_GRENADES = 12;
const FUSE_TICKS = 54; // 0.9s fuse @ 60Hz
const BLAST_RADIUS = 48;
const GRENADE_DAMAGE = 9;

/**
 * Fragmentation Hand Grenade system:
 * - Starts with 6 grenades (max 12), replenished +3 by Supply Crates / Bunkers.
 * - Parabolic arc throw influenced by facing & aim direction.
 * - Spins in mid-air, bounces once with metallic clink, detonates on direct hit or 0.9s fuse.
 */
export class GrenadeSystem {
  count = STARTING_GRENADES;
  readonly activeGrenades: GrenadeEntity[] = [];
  private throwCooldown = 0;

  resetFull(): void {
    this.count = STARTING_GRENADES;
    this.activeGrenades.length = 0;
    this.throwCooldown = 0;
  }

  addAmmo(amount: number): void {
    this.count = Math.min(MAX_GRENADES, this.count + amount);
  }

  tick(): void {
    if (this.throwCooldown > 0) this.throwCooldown -= 1;
  }

  tryThrow(
    originX: number,
    originY: number,
    facing: Facing,
    aimDir: AimDirection,
    audio: AudioHooks,
  ): boolean {
    if (this.count <= 0 || this.throwCooldown > 0) return false;
    this.count -= 1;
    this.throwCooldown = 18;

    let vx = facing * 165;
    let vy = -175;
    if (aimDir === 'N') {
      vx = facing * 42;
      vy = -255;
    } else if (aimDir === 'NE' || aimDir === 'NW') {
      vx = facing * 145;
      vy = -225;
    } else if (aimDir === 'SE' || aimDir === 'SW') {
      vx = facing * 155;
      vy = -90;
    }

    this.activeGrenades.push({
      active: true,
      x: originX + facing * 6,
      y: originY - 4,
      vx,
      vy,
      rot: 0,
      bounced: false,
      fuseTicks: FUSE_TICKS,
    });

    audio.onGrenadeThrow();
    return true;
  }

  detonateAt(
    g: GrenadeEntity,
    camera: Camera,
    particles: ParticleSystem,
    audio: AudioHooks,
  ): GrenadeBlastEvent {
    g.active = false;
    audio.onExplode('large');
    camera.shake(4.8, 0.28);
    particles.spawnExplosion(g.x, g.y, 'large');
    particles.spawnBridgeFirePillar(g.x, g.y + 4);
    return { x: g.x, y: g.y, radius: BLAST_RADIUS, damage: GRENADE_DAMAGE };
  }

  update(
    fixedDt: number,
    level: LevelData,
    camera: Camera,
    particles: ParticleSystem,
    audio: AudioHooks,
  ): GrenadeBlastEvent[] {
    const blasts: GrenadeBlastEvent[] = [];

    for (const g of this.activeGrenades) {
      if (!g.active) continue;
      g.fuseTicks -= 1;
      if (g.fuseTicks <= 0) {
        blasts.push(this.detonateAt(g, camera, particles, audio));
        continue;
      }

      const prevY = g.y;
      g.vy = Math.min(g.vy + 520 * fixedDt, 290);
      g.x += g.vx * fixedDt;
      g.y += g.vy * fixedDt;
      g.rot = (g.rot + 1) % 8;

      if (g.fuseTicks % 4 === 0) {
        particles.spawnTrailPuff(g.x, g.y, '#c8d0d8', 2);
      }

      // Single realistic bounce off solids or one-way ledges
      let hitSurface = false;
      if (g.vy > 0) {
        for (const solid of level.solids) {
          if (g.x >= solid.x && g.x <= solid.x + solid.w && prevY + 4 <= solid.y + 4 && g.y + 4 >= solid.y) {
            g.y = solid.y - 4;
            hitSurface = true;
            break;
          }
        }
        if (!hitSurface) {
          for (const ledge of level.oneWayLedges) {
            if (g.x >= ledge.x && g.x <= ledge.x + ledge.w && prevY + 4 <= ledge.y + 4 && g.y + 4 >= ledge.y) {
              g.y = ledge.y - 4;
              hitSurface = true;
              break;
            }
          }
        }
      }

      if (hitSurface) {
        if (!g.bounced) {
          g.bounced = true;
          g.vy = -Math.max(85, g.vy * 0.48);
          g.vx *= 0.62;
          audio.onGrenadeBounce();
          particles.spawnArmorSpark(g.x, g.y + 3);
        } else {
          blasts.push(this.detonateAt(g, camera, particles, audio));
        }
      } else if (g.y > 265) {
        g.active = false;
      }
    }

    for (let i = this.activeGrenades.length - 1; i >= 0; i--) {
      if (!this.activeGrenades[i]!.active) this.activeGrenades.splice(i, 1);
    }
    return blasts;
  }

  render(ctx: CanvasRenderingContext2D, camera: Camera): void {
    for (const g of this.activeGrenades) {
      if (!g.active) continue;
      const sx = camera.worldToScreenX(g.x);
      const sy = camera.worldToScreenY(g.y);
      if (sx < -12 || sx > camera.width + 12) continue;

      const flash = g.fuseTicks < 18 && g.fuseTicks % 4 < 2;
      ctx.fillStyle = '#08060a';
      ctx.fillRect(sx - 4, sy - 4, 8, 8);
      ctx.fillStyle = flash ? '#ff3838' : '#3d6e2c';
      ctx.fillRect(sx - 3, sy - 3, 6, 6);
      ctx.fillStyle = flash ? '#fff058' : '#96c860';
      ctx.fillRect(sx - 2, sy - 2, 3, 2);
      // Spinning fuse spark pin
      const px = sx + (g.rot < 4 ? -3 : 2);
      const py = sy - 4;
      ctx.fillStyle = '#ffe058';
      ctx.fillRect(px, py, 2, 2);
      ctx.fillStyle = PALETTE.logoOrange;
      ctx.fillRect(px, py, 1, 1);
    }
  }
}
