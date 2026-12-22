import type { Camera } from '../core/Camera';
import { VIRTUAL_HEIGHT } from '../core/Config';
import type { Rect } from '../entities/EntityTypes';
import { PALETTE } from '../rendering/Palette';

export type PlayerProjectileKind = 'DEFAULT' | 'M' | 'S' | 'H' | 'F' | 'Z' | 'L';
export type EnemyProjectileKind = 'SNIPER' | 'PLASMA' | 'TURRET' | 'CHOPPER_MG' | 'ROCKET' | 'BOMB';

export interface HomingTarget {
  readonly id: string;
  readonly x: number;
  readonly y: number;
  readonly priority: number; // higher = preferred (helicopters/jets/bunkers/boss)
}

export interface PlayerProjectile {
  active: boolean;
  kind: PlayerProjectileKind;
  x: number;
  y: number;
  vx: number;
  vy: number;
  dirX: number;
  dirY: number;
  speed: number;
  damage: number;
  radius: number;
  splashRadius: number;
  piercing: boolean;
  age: number;
  maxAge: number;
  baseX: number;
  baseY: number;
  lastHitId: string | null;
  lockTargetX: number | null;
  lockTargetY: number | null;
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

const MAX_PLAYER_BULLETS = 128;
const MAX_ENEMY_BULLETS = 96;

/**
 * Zero-GC object-pooled projectile manager for all 7 player weapons
 * (including active Homing Missiles w/ lock-on reticle & Heavy Bazooka splash RPGs)
 * and high-contrast enemy/chopper/jet munitions.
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
      speed: 240,
      damage: 1,
      radius: 2,
      splashRadius: 0,
      piercing: false,
      age: 0,
      maxAge: 90,
      baseX: 0,
      baseY: 0,
      lastHitId: null,
      lockTargetX: null,
      lockTargetY: null,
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
      maxAge: 210,
    }));
  }

  reset(): void {
    for (const b of this.playerBullets) b.active = false;
    for (const b of this.enemyBullets) b.active = false;
  }

  clearEnemyBullets(): void {
    for (const b of this.enemyBullets) b.active = false;
  }

  cancelActiveLasers(): void {
    for (const b of this.playerBullets) {
      if (b.active && b.kind === 'L') b.active = false;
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
    splashRadius = 0,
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
        b.speed = speed;
        b.vx = dirX * speed;
        b.vy = dirY * speed;
        b.damage = damage;
        b.radius = radius;
        b.splashRadius = splashRadius;
        b.piercing = piercing;
        b.age = 0;
        b.maxAge = kind === 'F' ? 32 : kind === 'H' ? 140 : kind === 'Z' ? 110 : kind === 'L' ? 75 : 95;
        b.lastHitId = null;
        b.lockTargetX = null;
        b.lockTargetY = null;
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
    radius = kind === 'PLASMA' || kind === 'BOMB' ? 5 : kind === 'ROCKET' ? 4 : 3,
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
        b.maxAge = kind === 'BOMB' ? 180 : 220;
        return;
      }
    }
  }

  getBulletRect(x: number, y: number, radius: number): Rect {
    return { x: x - radius, y: y - radius, w: radius * 2, h: radius * 2 };
  }

  update(
    fixedDt: number,
    camera: Camera,
    homingTargets: readonly HomingTarget[] = [],
    onSmokeTrail?: (x: number, y: number) => void,
  ): void {
    const minX = camera.leftEdge - 32;
    const maxX = camera.rightEdge + 32;
    const minY = -44;
    const maxY = VIRTUAL_HEIGHT + 32;

    for (const b of this.playerBullets) {
      if (!b.active) continue;
      b.age += 1;
      if (b.age >= b.maxAge) {
        b.active = false;
        continue;
      }

      if (b.kind === 'F') {
        // Roaring expanding flamethrower stream arcing slightly upward then dissipating
        b.baseX += b.vx * fixedDt;
        b.baseY += b.vy * fixedDt - 14 * fixedDt;
        const spread = Math.sin(b.age * 0.55) * (2 + b.age * 0.22);
        b.x = b.baseX + -b.dirY * spread;
        b.y = b.baseY + b.dirX * spread;
        b.radius = Math.min(9, 4 + Math.floor(b.age / 5));
      } else if (b.kind === 'H') {
        // Active homing missile tracking nearest priority threat
        let bestTarget: HomingTarget | null = null;
        let bestScore = Number.POSITIVE_INFINITY;
        for (const t of homingTargets) {
          if (t.x < camera.leftEdge - 12 || t.x > camera.rightEdge + 24) continue;
          const dist = Math.hypot(t.x - b.x, t.y - b.y);
          const weighted = dist / (1 + t.priority * 0.35);
          if (weighted < bestScore) {
            bestScore = weighted;
            bestTarget = t;
          }
        }
        if (bestTarget && b.age > 3) {
          b.lockTargetX = bestTarget.x;
          b.lockTargetY = bestTarget.y;
          const desiredAngle = Math.atan2(bestTarget.y - b.y, bestTarget.x - b.x);
          const currentAngle = Math.atan2(b.vy, b.vx);
          let diff = desiredAngle - currentAngle;
          while (diff > Math.PI) diff -= Math.PI * 2;
          while (diff < -Math.PI) diff += Math.PI * 2;
          const maxTurn = 0.14;
          const nextAngle = currentAngle + Math.max(-maxTurn, Math.min(maxTurn, diff));
          const accelSpeed = Math.min(b.speed + b.age * 2.2, 275);
          b.dirX = Math.cos(nextAngle);
          b.dirY = Math.sin(nextAngle);
          b.vx = b.dirX * accelSpeed;
          b.vy = b.dirY * accelSpeed;
        } else {
          b.lockTargetX = null;
          b.lockTargetY = null;
        }
        b.x += b.vx * fixedDt;
        b.y += b.vy * fixedDt;
        if (onSmokeTrail && b.age % 2 === 0) onSmokeTrail(b.x - b.dirX * 6, b.y - b.dirY * 6);
      } else if (b.kind === 'Z') {
        // Heavy Bazooka RPG warhead flying straight with thick trailing smoke
        b.x += b.vx * fixedDt;
        b.y += b.vy * fixedDt;
        if (onSmokeTrail && b.age % 2 === 0) onSmokeTrail(b.x - b.dirX * 7, b.y - b.dirY * 7);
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

      if (onSmokeTrail && b.kind === 'ROCKET' && b.age % 3 === 0) {
        onSmokeTrail(b.x - Math.sign(b.vx) * 5, b.y);
      }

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
      if (sx < -28 || sx > camera.width + 28) continue;

      switch (b.kind) {
        case 'DEFAULT': {
          ctx.fillStyle = PALETTE.logoGold;
          ctx.fillRect(sx - 2, sy - 2, 4, 4);
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(sx - 1, sy - 1, 2, 2);
          break;
        }
        case 'M': {
          // High-RPM rotary glowing tracer
          const tailX = Math.round(sx - b.dirX * 8);
          const tailY = Math.round(sy - b.dirY * 8);
          ctx.strokeStyle = PALETTE.logoOrange;
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.moveTo(tailX, tailY);
          ctx.lineTo(sx, sy);
          ctx.stroke();
          ctx.lineWidth = 1;
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(sx - 2, sy - 2, 4, 4);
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
        case 'H': {
          // Crisp homing rocket body + glowing exhaust flame
          ctx.fillStyle = '#08060a';
          ctx.fillRect(sx - 5, sy - 3, 10, 6);
          ctx.fillStyle = '#eef4ff';
          ctx.fillRect(sx - 4, sy - 2, 7, 4);
          ctx.fillStyle = '#ff2828';
          ctx.fillRect(Math.round(sx + b.dirX * 3 - 1), Math.round(sy + b.dirY * 3 - 1), 3, 3);
          ctx.fillStyle = tickCount % 2 === 0 ? '#fff058' : '#ff7818';
          ctx.fillRect(Math.round(sx - b.dirX * 5 - 1), Math.round(sy - b.dirY * 5 - 1), 3, 3);

          // Crisp red target lock-on reticle on locked aerial/bunker threat
          if (b.lockTargetX !== null && b.lockTargetY !== null) {
            const tx = camera.worldToScreenX(b.lockTargetX);
            const ty = camera.worldToScreenY(b.lockTargetY);
            const r = 8 + (tickCount % 4 < 2 ? 1 : 0);
            ctx.fillStyle = '#ff2a2a';
            ctx.fillRect(tx - r, ty - r, 4, 1);
            ctx.fillRect(tx - r, ty - r, 1, 4);
            ctx.fillRect(tx + r - 3, ty - r, 4, 1);
            ctx.fillRect(tx + r, ty - r, 1, 4);
            ctx.fillRect(tx - r, ty + r, 4, 1);
            ctx.fillRect(tx - r, ty + r - 3, 1, 4);
            ctx.fillRect(tx + r - 3, ty + r, 4, 1);
            ctx.fillRect(tx + r, ty + r - 3, 1, 4);
          }
          break;
        }
        case 'Z': {
          // Chunky Heavy Bazooka RPG warhead
          ctx.fillStyle = '#08060a';
          ctx.fillRect(sx - 6, sy - 4, 12, 8);
          ctx.fillStyle = '#4e6840';
          ctx.fillRect(sx - 5, sy - 3, 8, 6);
          ctx.fillStyle = '#ffe058';
          ctx.fillRect(Math.round(sx + b.dirX * 3 - 2), Math.round(sy + b.dirY * 3 - 2), 4, 4);
          ctx.fillStyle = tickCount % 2 === 0 ? '#ffffff' : '#ff6818';
          ctx.fillRect(Math.round(sx - b.dirX * 6 - 2), Math.round(sy - b.dirY * 6 - 2), 4, 4);
          break;
        }
        case 'L': {
          // Instant-feel elongated Rail Laser cyan beam
          for (let seg = -5; seg <= 2; seg++) {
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
          // Expanding roaring flamethrower fireball
          const r = b.radius;
          const t = b.age / b.maxAge;
          ctx.fillStyle = t < 0.65 ? PALETTE.logoRed : PALETTE.mtnCharcoal;
          ctx.fillRect(sx - r, sy - r, r * 2, r * 2);
          const ir = Math.max(2, r - 2);
          ctx.fillStyle = t < 0.4 ? PALETTE.logoYellow : PALETTE.logoOrange;
          ctx.fillRect(sx - ir, sy - ir, ir * 2, ir * 2);
          if (t < 0.35) {
            ctx.fillStyle = '#ffffff';
            ctx.fillRect(sx - 2, sy - 2, 4, 4);
          }
          break;
        }
      }
    }

    // High-contrast enemy projectiles
    for (const b of this.enemyBullets) {
      if (!b.active) continue;
      const sx = camera.worldToScreenX(b.x);
      const sy = camera.worldToScreenY(b.y);
      if (sx < -16 || sx > camera.width + 16) continue;

      const flash = Math.floor((tickCount + b.age) / 3) % 2 === 0;
      if (b.kind === 'BOMB') {
        // Whistling carpet bomb silhouette
        ctx.fillStyle = '#08060a';
        ctx.fillRect(sx - 4, sy - 6, 8, 12);
        ctx.fillStyle = '#505a68';
        ctx.fillRect(sx - 3, sy - 5, 6, 9);
        ctx.fillStyle = flash ? '#ff3838' : '#ffe058';
        ctx.fillRect(sx - 2, sy + 2, 4, 3);
        ctx.fillStyle = '#d8e0ec';
        ctx.fillRect(sx - 4, sy - 6, 8, 2); // tail fins
      } else if (b.kind === 'ROCKET') {
        ctx.fillStyle = '#08060a';
        ctx.fillRect(sx - 5, sy - 3, 10, 6);
        ctx.fillStyle = flash ? '#ff3828' : '#ffaa28';
        ctx.fillRect(sx - 4, sy - 2, 8, 4);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(sx - 2, sy - 1, 3, 2);
      } else if (b.kind === 'CHOPPER_MG') {
        ctx.fillStyle = '#08060a';
        ctx.fillRect(sx - 3, sy - 3, 6, 6);
        ctx.fillStyle = '#ffaa20';
        ctx.fillRect(sx - 2, sy - 2, 4, 4);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(sx - 1, sy - 1, 2, 2);
      } else if (b.kind === 'PLASMA') {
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
