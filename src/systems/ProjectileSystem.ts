import type { Camera } from '../core/Camera';
import { VIRTUAL_HEIGHT, VIRTUAL_WIDTH } from '../core/Config';
import type { Rect } from '../entities/EntityTypes';
import { PALETTE } from '../rendering/Palette';

export type PlayerProjectileKind = 'DEFAULT' | 'M' | 'S' | 'L' | 'F';
export type EnemyProjectileKind = 'SNIPER' | 'PLASMA' | 'TURRET';

export interface PlayerProjectile {
  active: boolean;
  kind: PlayerProjectileKind;
  x: number;
  y: number;
  vx: number;
  vy: number;
  dirX: number;
  dirY: number;
  damage: number;
  radius: number;
  piercing: boolean;
  age: number;
  maxAge: number;
  /** Used for Fireball corkscrew perpendicular wave motion. */
  baseX: number;
  baseY: number;
  /** Unique token to prevent laser piercing the exact same target every single frame. */
  lastHitId: string | null;
}

export interface EnemyProjectile {
  active: boolean;
  kind: EnemyProjectileKind;
  x: number;
  y: number;
  vx: number;
  vy: number;
  gravity: number;
  radius: number;
  age: number;
  maxAge: number;
}

const MAX_PLAYER_BULLETS = 96;
const MAX_ENEMY_BULLETS = 72;

/**
 * Zero-GC object-pooled projectile manager for all 5 player weapons
 * and high-contrast enemy/boss projectiles.
 */
export class ProjectileSystem {
  readonly playerBullets: PlayerProjectile[];
  readonly enemyBullets: EnemyProjectile[];

  constructor() {
    this.playerBullets = Array.from({ length: MAX_PLAYER_BULLETS }, () => ({
      active: false,
      kind: 'DEFAULT',
      x: 0,
      y: 0,
      vx: 0,
      vy: 0,
      dirX: 1,
      dirY: 0,
      damage: 1,
      radius: 2,
      piercing: false,
      age: 0,
      maxAge: 90,
      baseX: 0,
      baseY: 0,
      lastHitId: null,
    }));

    this.enemyBullets = Array.from({ length: MAX_ENEMY_BULLETS }, () => ({
      active: false,
      kind: 'SNIPER',
      x: 0,
      y: 0,
      vx: 0,
      vy: 0,
      gravity: 0,
      radius: 3,
      age: 0,
      maxAge: 180,
    }));
  }

  reset(): void {
    for (const b of this.playerBullets) b.active = false;
    for (const b of this.enemyBullets) b.active = false;
  }

  clearEnemyBullets(): void {
    for (const b of this.enemyBullets) b.active = false;
  }

  /**
   * Cancels any existing active laser beam when refiring rapidly (classic arcade behavior).
   */
  cancelActiveLasers(): void {
    for (const b of this.playerBullets) {
      if (b.active && b.kind === 'L') {
        b.active = false;
      }
    }
  }

  spawnPlayerBullet(
    kind: PlayerProjectileKind,
    x: number,
    y: number,
    dirX: number,
    dirY: number,
    speed: number,
    damage: number,
    radius: number,
    piercing = false,
  ): void {
    for (const b of this.playerBullets) {
      if (!b.active) {
        b.active = true;
        b.kind = kind;
        b.x = x;
        b.y = y;
        b.baseX = x;
        b.baseY = y;
        b.dirX = dirX;
        b.dirY = dirY;
        b.vx = dirX * speed;
        b.vy = dirY * speed;
        b.damage = damage;
        b.radius = radius;
        b.piercing = piercing;
        b.age = 0;
        b.maxAge = kind === 'L' ? 75 : 95;
        b.lastHitId = null;
        return;
      }
    }
  }

  spawnEnemyBullet(
    kind: EnemyProjectileKind,
    x: number,
    y: number,
    vx: number,
    vy: number,
    gravity = 0,
    radius = kind === 'PLASMA' ? 4 : 3,
  ): void {
    for (const b of this.enemyBullets) {
      if (!b.active) {
        b.active = true;
        b.kind = kind;
        b.x = x;
        b.y = y;
        b.vx = vx;
        b.vy = vy;
        b.gravity = gravity;
        b.radius = radius;
        b.age = 0;
        b.maxAge = 210;
        return;
      }
    }
  }

  getBulletRect(x: number, y: number, radius: number): Rect {
    return { x: x - radius, y: y - radius, w: radius * 2, h: radius * 2 };
  }

  update(fixedDt: number, camera: Camera): void {
    const minX = camera.leftEdge - 28;
    const maxX = camera.rightEdge + 28;
    const minY = -28;
    const maxY = VIRTUAL_HEIGHT + 28;

    for (const b of this.playerBullets) {
      if (!b.active) continue;
      b.age += 1;
      if (b.age >= b.maxAge) {
        b.active = false;
        continue;
      }

      if (b.kind === 'F') {
        // Corkscrewing fiery spiral path along shot vector
        b.baseX += b.vx * fixedDt;
        b.baseY += b.vy * fixedDt;
        const perpX = -b.dirY;
        const perpY = b.dirX;
        const wave = Math.sin(b.age * 0.65) * 9;
        b.x = b.baseX + perpX * wave;
        b.y = b.baseY + perpY * wave;
      } else {
        b.x += b.vx * fixedDt;
        b.y += b.vy * fixedDt;
      }

      if (b.x < minX || b.x > maxX || b.y < minY || b.y > maxY) {
        b.active = false;
      }
    }

    for (const b of this.enemyBullets) {
      if (!b.active) continue;
      b.age += 1;
      if (b.age >= b.maxAge) {
        b.active = false;
        continue;
      }
      b.vy += b.gravity * fixedDt;
      b.x += b.vx * fixedDt;
      b.y += b.vy * fixedDt;

      if (b.x < minX || b.x > maxX || b.y < minY || b.y > maxY) {
        b.active = false;
      }
    }
  }

  render(ctx: CanvasRenderingContext2D, camera: Camera, tickCount: number): void {
    // Player bullets
    for (const b of this.playerBullets) {
      if (!b.active) continue;
      const sx = camera.worldToScreenX(b.x);
      const sy = camera.worldToScreenY(b.y);
      if (sx < -24 || sx > VIRTUAL_WIDTH + 24) continue;

      switch (b.kind) {
        case 'DEFAULT': {
          ctx.fillStyle = PALETTE.logoGold;
          ctx.fillRect(sx - 2, sy - 2, 4, 4);
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(sx - 1, sy - 1, 2, 2);
          break;
        }
        case 'M': {
          ctx.fillStyle = '#000000';
          ctx.fillRect(sx - 4, sy - 4, 8, 8);
          ctx.fillStyle = PALETTE.logoOrange;
          ctx.fillRect(sx - 3, sy - 3, 6, 6);
          ctx.fillStyle = PALETTE.logoYellow;
          ctx.fillRect(sx - 2, sy - 2, 4, 4);
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(sx - 1, sy - 1, 2, 2);
          break;
        }
        case 'S': {
          const pulse = Math.floor(tickCount / 2) % 2;
          const r = b.radius + pulse;
          ctx.fillStyle = PALETTE.logoRed;
          ctx.fillRect(sx - r, sy - r, r * 2, r * 2);
          ctx.fillStyle = PALETTE.bandBright;
          ctx.fillRect(sx - r + 1, sy - r + 1, r * 2 - 2, r * 2 - 2);
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(sx - 2, sy - 2, 4, 4);
          break;
        }
        case 'L': {
          // Segmented cyan-and-white piercing laser beam along exact aim vector
          for (let seg = -3; seg <= 1; seg++) {
            const lx = Math.round(sx + b.dirX * seg * 5);
            const ly = Math.round(sy + b.dirY * seg * 5);
            ctx.fillStyle = PALETTE.starCyan;
            ctx.fillRect(lx - 2, ly - 2, 5, 5);
            ctx.fillStyle = '#ffffff';
            ctx.fillRect(lx - 1, ly - 1, 3, 3);
          }
          break;
        }
        case 'F': {
          const flicker = b.age % 2 === 0;
          ctx.fillStyle = PALETTE.logoRed;
          ctx.fillRect(sx - 4, sy - 4, 8, 8);
          ctx.fillStyle = flicker ? PALETTE.logoOrange : PALETTE.logoYellow;
          ctx.fillRect(sx - 3, sy - 3, 6, 6);
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(sx - 1, sy - 1, 3, 3);
          break;
        }
      }
    }

    // High-contrast enemy projectiles (bright pulsing cores readable on sky & rock)
    for (const b of this.enemyBullets) {
      if (!b.active) continue;
      const sx = camera.worldToScreenX(b.x);
      const sy = camera.worldToScreenY(b.y);
      if (sx < -12 || sx > VIRTUAL_WIDTH + 12) continue;

      const flash = Math.floor((tickCount + b.age) / 3) % 2 === 0;
      if (b.kind === 'PLASMA') {
        const r = b.radius;
        ctx.fillStyle = '#000000';
        ctx.fillRect(sx - r - 1, sy - r - 1, (r + 1) * 2, (r + 1) * 2);
        ctx.fillStyle = flash ? PALETTE.bandBright : PALETTE.logoOrange;
        ctx.fillRect(sx - r, sy - r, r * 2, r * 2);
        ctx.fillStyle = flash ? '#ffffff' : PALETTE.logoYellow;
        ctx.fillRect(sx - 2, sy - 2, 4, 4);
      } else {
        ctx.fillStyle = '#000000';
        ctx.fillRect(sx - 3, sy - 3, 6, 6);
        ctx.fillStyle = flash ? PALETTE.logoOrange : PALETTE.bandBright;
        ctx.fillRect(sx - 2, sy - 2, 4, 4);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(sx - 1, sy - 1, 2, 2);
      }
    }
  }
}
