import type { Camera } from '../core/Camera';
import { VIRTUAL_HEIGHT } from '../core/Config';
import type { Rect } from '../entities/EntityTypes';
import { PALETTE } from '../rendering/Palette';

export type PlayerProjectileKind =
  | 'DEFAULT'
  | 'M'
  | 'S'
  | 'H'
  | 'F'
  | 'Z'
  | 'L'
  | 'TRACER'
  | 'BUCKSHOT'
  | 'PIERCE_RAIL'
  | 'SNIPER_VAPOR'
  | 'JAVELIN'
  | 'STINGER'
  | 'M32_GL'
  | 'RAY_GUN'
  | 'XM25_AIRBURST'
  | 'SWITCHBLADE'
  | 'RAILGUN'
  | 'TOMAHAWK'
  | 'ALLIED';

export type EnemyProjectileKind =
  | 'SNIPER'
  | 'PLASMA'
  | 'TURRET'
  | 'CHOPPER_MG'
  | 'ROCKET'
  | 'BOMB'
  | 'TANK_SHELL'
  | 'ENEMY_GRENADE'
  | 'MLRS_ROCKET'
  | 'SILO_MISSILE';

export interface HomingTarget {
  readonly id: string;
  readonly x: number;
  readonly y: number;
  readonly priority: number; // higher = preferred (helicopters/jets/bunkers/boss/tank/silo)
  readonly aerial?: boolean;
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
  color: string;
  coreColor: string;
  lastHitId: string | null;
  lockTargetX: number | null;
  lockTargetY: number | null;
  lockPhase: 'CLIMB' | 'DIVE' | 'NONE';
  bounced: boolean;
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
  hp: number; // missiles/rockets can be shot down mid-air!
  shootable: boolean;
}

const MAX_PLAYER_BULLETS = 160;
const MAX_ENEMY_BULLETS = 110;

/**
 * Zero-GC object-pooled projectile system supporting all 34 CoD / US Military / Next-Gen weapons:
 * - True top-attack FGM-148 Javelin (climb -> lock -> vertical dive!)
 * - Anti-air FIM-92 Stinger
 * - Loitering Switchblade Kamikaze Drone
 * - XM25 Smart Airburst detonating over cover/shields
 * - US Navy EM Railgun with Mach shockwave rings
 * - CoD Ray Gun green plasma rings & M32 40mm rotary grenades
 * - High-contrast pulsing Contra-style enemy bullets + shootable incoming rockets/missiles!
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
      color: '#ffe060',
      coreColor: '#ffffff',
      lastHitId: null,
      lockTargetX: null,
      lockTargetY: null,
      lockPhase: 'NONE',
      bounced: false,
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
      hp: 1,
      shootable: false,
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

  countActiveEnemyBullets(): number {
    let n = 0;
    for (const b of this.enemyBullets) {
      if (b.active) n += 1;
    }
    return n;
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
    color = '#ffe060',
    coreColor = '#ffffff',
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
        b.vx = kind === 'JAVELIN' ? dirX * 95 : kind === 'SWITCHBLADE' ? dirX * 110 : dirX * speed;
        b.vy =
          kind === 'JAVELIN'
            ? -235
            : kind === 'SWITCHBLADE'
              ? -160
              : kind === 'M32_GL'
                ? dirY * speed - 95
                : dirY * speed;
        b.damage = damage;
        b.radius = radius;
        b.splashRadius = splashRadius;
        b.piercing = piercing;
        b.age = 0;
        b.maxAge =
          kind === 'F'
            ? 32
            : kind === 'H' || kind === 'STINGER' || kind === 'TOMAHAWK'
              ? 160
              : kind === 'JAVELIN' || kind === 'SWITCHBLADE'
                ? 190
                : kind === 'Z' || kind === 'M32_GL'
                  ? 125
                  : kind === 'RAILGUN'
                    ? 60
                    : kind === 'L'
                      ? 75
                      : 95;
        b.color = color;
        b.coreColor = coreColor;
        b.lastHitId = null;
        b.lockTargetX = null;
        b.lockTargetY = null;
        b.lockPhase = kind === 'JAVELIN' || kind === 'SWITCHBLADE' ? 'CLIMB' : 'NONE';
        b.bounced = false;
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
    radius = kind === 'PLASMA' || kind === 'BOMB' || kind === 'TANK_SHELL' || kind === 'SILO_MISSILE'
      ? 5
      : kind === 'ROCKET' || kind === 'MLRS_ROCKET'
        ? 4
        : 3,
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
        b.maxAge = kind === 'BOMB' || kind === 'SILO_MISSILE' ? 210 : 220;
        b.shootable =
          kind === 'ROCKET' || kind === 'MLRS_ROCKET' || kind === 'SILO_MISSILE' || kind === 'ENEMY_GRENADE';
        b.hp = kind === 'SILO_MISSILE' ? 2 : 1;
        return;
      }
    }
  }

  getBulletRect(x: number, y: number, radius: number): Rect {
    return { x: x - radius, y: y - radius, w: radius * 2, h: radius * 2 };
  }

  private pickTarget(
    b: PlayerProjectile,
    camera: Camera,
    homingTargets: readonly HomingTarget[],
    preferAerial: boolean,
  ): HomingTarget | null {
    let bestTarget: HomingTarget | null = null;
    let bestScore = Number.POSITIVE_INFINITY;
    for (const t of homingTargets) {
      if (t.x < camera.leftEdge - 16 || t.x > camera.rightEdge + 36) continue;
      const dist = Math.hypot(t.x - b.x, t.y - b.y);
      const aerialBonus = preferAerial && t.aerial ? 2.4 : 1;
      const weighted = dist / ((1 + t.priority * 0.45) * aerialBonus);
      if (weighted < bestScore) {
        bestScore = weighted;
        bestTarget = t;
      }
    }
    return bestTarget;
  }

  update(
    fixedDt: number,
    camera: Camera,
    homingTargets: readonly HomingTarget[] = [],
    onSmokeTrail?: (x: number, y: number, color?: string) => void,
    onAirburst?: (x: number, y: number, radius: number, damage: number) => void,
  ): void {
    const minX = camera.leftEdge - 42;
    const maxX = camera.rightEdge + 48;
    const minY = -96;
    const maxY = VIRTUAL_HEIGHT + 34;

    for (const b of this.playerBullets) {
      if (!b.active) continue;
      b.age += 1;
      if (b.age >= b.maxAge) {
        b.active = false;
        continue;
      }

      if (b.kind === 'F') {
        b.baseX += b.vx * fixedDt;
        b.baseY += b.vy * fixedDt - 14 * fixedDt;
        const spread = Math.sin(b.age * 0.55) * (2 + b.age * 0.22);
        b.x = b.baseX + -b.dirY * spread;
        b.y = b.baseY + b.dirX * spread;
        b.radius = Math.min(9, 4 + Math.floor(b.age / 5));
      } else if (b.kind === 'JAVELIN' || b.kind === 'SWITCHBLADE') {
        // Authentic top-attack launch -> acquire highest priority target -> supersonic vertical dive!
        const target = this.pickTarget(b, camera, homingTargets, false);
        if (target) {
          b.lockTargetX = target.x;
          b.lockTargetY = target.y;
        }
        const climbTicks = b.kind === 'JAVELIN' ? 24 : 20;
        if (b.lockPhase === 'CLIMB') {
          b.vy += 120 * fixedDt;
          b.x += b.vx * fixedDt;
          b.y += b.vy * fixedDt;
          if (b.age >= climbTicks || b.y <= 18) {
            b.lockPhase = 'DIVE';
          }
        } else {
          const tx = b.lockTargetX ?? b.x + b.dirX * 80;
          const ty = b.lockTargetY ?? 186;
          const dx = tx - b.x;
          const dy = ty - b.y;
          const dist = Math.hypot(dx, dy) || 1;
          const diveSpeed = b.kind === 'JAVELIN' ? 355 : 320;
          b.dirX = dx / dist;
          b.dirY = dy / dist;
          b.vx = b.dirX * diveSpeed;
          b.vy = b.dirY * diveSpeed;
          b.x += b.vx * fixedDt;
          b.y += b.vy * fixedDt;
          if (dist < 14) {
            b.active = false;
            if (onAirburst) onAirburst(b.x, b.y, b.splashRadius, b.damage);
          }
        }
        if (onSmokeTrail && b.age % 2 === 0) {
          onSmokeTrail(b.x - b.dirX * 5, b.y - b.dirY * 5, b.kind === 'SWITCHBLADE' ? '#a8f8ff' : '#e8eef8');
        }
      } else if (b.kind === 'H' || b.kind === 'STINGER' || b.kind === 'TOMAHAWK') {
        const bestTarget = this.pickTarget(b, camera, homingTargets, b.kind === 'STINGER');
        if (bestTarget && b.age > 2) {
          b.lockTargetX = bestTarget.x;
          b.lockTargetY = bestTarget.y;
          const desiredAngle = Math.atan2(bestTarget.y - b.y, bestTarget.x - b.x);
          const currentAngle = Math.atan2(b.vy, b.vx);
          let diff = desiredAngle - currentAngle;
          while (diff > Math.PI) diff -= Math.PI * 2;
          while (diff < -Math.PI) diff += Math.PI * 2;
          const maxTurn = b.kind === 'STINGER' ? 0.24 : b.kind === 'TOMAHAWK' ? 0.2 : 0.14;
          const nextAngle = currentAngle + Math.max(-maxTurn, Math.min(maxTurn, diff));
          const maxSpd = b.kind === 'STINGER' ? 360 : b.kind === 'TOMAHAWK' ? 340 : 275;
          const accelSpeed = Math.min(b.speed + b.age * 2.6, maxSpd);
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
      } else if (b.kind === 'M32_GL') {
        // Parabolic 40mm rotary grenade shell
        b.vy += 430 * fixedDt;
        b.x += b.vx * fixedDt;
        b.y += b.vy * fixedDt;
        if (onSmokeTrail && b.age % 3 === 0) onSmokeTrail(b.x, b.y, '#c8d0d8');
      } else if (b.kind === 'XM25_AIRBURST') {
        b.x += b.vx * fixedDt;
        b.y += b.vy * fixedDt;
        // Automatically detonates overhead when passing directly above/near a threat!
        for (const t of homingTargets) {
          if (Math.abs(t.x - b.x) < 16 && Math.abs(t.y - b.y) < 34) {
            b.active = false;
            if (onAirburst) onAirburst(b.x, b.y - 6, b.splashRadius, b.damage);
            break;
          }
        }
      } else if (b.kind === 'Z') {
        b.x += b.vx * fixedDt;
        b.y += b.vy * fixedDt;
        if (onSmokeTrail && b.age % 2 === 0) onSmokeTrail(b.x - b.dirX * 7, b.y - b.dirY * 7);
      } else if (b.kind === 'SNIPER_VAPOR' || b.kind === 'RAILGUN') {
        b.x += b.vx * fixedDt;
        b.y += b.vy * fixedDt;
        if (onSmokeTrail) {
          onSmokeTrail(
            b.x - b.dirX * 4,
            b.y - b.dirY * 4,
            b.kind === 'RAILGUN' ? '#88ffff' : 'rgba(235,248,255,0.85)',
          );
        }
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

      if (onSmokeTrail && (b.kind === 'ROCKET' || b.kind === 'MLRS_ROCKET' || b.kind === 'SILO_MISSILE') && b.age % 2 === 0) {
        onSmokeTrail(b.x - Math.sign(b.vx || 1) * 4, b.y, '#e8eef8');
      }

      if (b.shootable) {
        // Player can shoot down incoming missiles, MLRS rockets & silo warheads mid-air!
        const eRect = this.getBulletRect(b.x, b.y, b.radius + 2);
        for (const pb of this.playerBullets) {
          if (!pb.active || pb.kind === 'ALLIED') continue;
          const pRect = this.getBulletRect(pb.x, pb.y, pb.radius);
          if (
            pRect.x < eRect.x + eRect.w &&
            pRect.x + pRect.w > eRect.x &&
            pRect.y < eRect.y + eRect.h &&
            pRect.y + pRect.h > eRect.y
          ) {
            if (!pb.piercing) pb.active = false;
            b.hp -= pb.damage;
            if (b.hp <= 0) {
              b.active = false;
              onAirburst?.(b.x, b.y, 18, 1);
            }
            break;
          }
        }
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
      if (sx < -32 || sx > camera.width + 32) continue;

      switch (b.kind) {
        case 'DEFAULT':
        case 'ALLIED': {
          const outer = b.kind === 'ALLIED' ? '#48d8ff' : b.color || PALETTE.logoGold;
          ctx.fillStyle = outer;
          ctx.fillRect(sx - 2, sy - 2, 4, 4);
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(sx - 1, sy - 1, 2, 2);
          break;
        }
        case 'M':
        case 'TRACER': {
          const tailX = Math.round(sx - b.dirX * 9);
          const tailY = Math.round(sy - b.dirY * 9);
          ctx.strokeStyle = b.color || PALETTE.logoOrange;
          ctx.lineWidth = Math.max(2, b.radius);
          ctx.beginPath();
          ctx.moveTo(tailX, tailY);
          ctx.lineTo(sx, sy);
          ctx.stroke();
          ctx.lineWidth = 1;
          ctx.fillStyle = b.coreColor || '#ffffff';
          ctx.fillRect(sx - 2, sy - 2, 4, 4);
          break;
        }
        case 'BUCKSHOT': {
          ctx.fillStyle = '#08060a';
          ctx.fillRect(sx - 3, sy - 3, 6, 6);
          ctx.fillStyle = b.color;
          ctx.fillRect(sx - 2, sy - 2, 4, 4);
          ctx.fillStyle = b.coreColor;
          ctx.fillRect(sx - 1, sy - 1, 2, 2);
          break;
        }
        case 'PIERCE_RAIL':
        case 'SNIPER_VAPOR': {
          const tailX = Math.round(sx - b.dirX * 16);
          const tailY = Math.round(sy - b.dirY * 16);
          ctx.strokeStyle = b.color;
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.moveTo(tailX, tailY);
          ctx.lineTo(sx, sy);
          ctx.stroke();
          ctx.strokeStyle = '#ffffff';
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(tailX, tailY);
          ctx.lineTo(sx, sy);
          ctx.stroke();
          break;
        }
        case 'RAILGUN': {
          // Blinding cyan hyper-velocity slug + Mach shockwave rings!
          for (let seg = -7; seg <= 2; seg++) {
            const lx = Math.round(sx + b.dirX * seg * 5);
            const ly = Math.round(sy + b.dirY * seg * 5);
            ctx.fillStyle = '#28d8ff';
            ctx.fillRect(lx - 3, ly - 3, 7, 7);
            ctx.fillStyle = '#ffffff';
            ctx.fillRect(lx - 1, ly - 1, 3, 3);
          }
          // Expanding Mach ring
          const ringR = 5 + (b.age % 5) * 2;
          ctx.strokeStyle = 'rgba(136, 255, 255, 0.85)';
          ctx.lineWidth = 1;
          ctx.strokeRect(sx - ringR, sy - ringR, ringR * 2, ringR * 2);
          break;
        }
        case 'RAY_GUN': {
          // Iconic pulsing CoD green plasma rings!
          const pulse = Math.floor(tickCount / 2) % 2;
          const r = 4 + pulse * 2;
          ctx.strokeStyle = '#18b838';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(sx, sy, r + 1, 0, Math.PI * 2);
          ctx.stroke();
          ctx.fillStyle = '#48ff58';
          ctx.fillRect(sx - 3, sy - 3, 6, 6);
          ctx.fillStyle = '#e8ffbe';
          ctx.fillRect(sx - 1, sy - 1, 3, 3);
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
        case 'JAVELIN':
        case 'STINGER':
        case 'H':
        case 'TOMAHAWK':
        case 'SWITCHBLADE': {
          const isDrone = b.kind === 'SWITCHBLADE';
          const isJav = b.kind === 'JAVELIN';
          ctx.fillStyle = '#08060a';
          ctx.fillRect(sx - 6, sy - 4, 12, 8);
          ctx.fillStyle = isDrone ? '#385860' : isJav ? '#688248' : '#eef4ff';
          ctx.fillRect(sx - 5, sy - 3, 9, 6);
          if (isDrone) {
            // Folding drone wings
            ctx.fillStyle = '#58f0ff';
            ctx.fillRect(sx - 2, sy - 6, 4, 12);
          }
          ctx.fillStyle = isJav ? '#ffe058' : '#ff2828';
          ctx.fillRect(Math.round(sx + b.dirX * 4 - 1), Math.round(sy + b.dirY * 4 - 1), 3, 3);
          ctx.fillStyle = tickCount % 2 === 0 ? '#fff058' : '#ff7818';
          ctx.fillRect(Math.round(sx - b.dirX * 5 - 1), Math.round(sy - b.dirY * 5 - 1), 3, 3);

          // Target lock-on reticle (green -> red on dive/lock!)
          if (b.lockTargetX !== null && b.lockTargetY !== null) {
            const tx = camera.worldToScreenX(b.lockTargetX);
            const ty = camera.worldToScreenY(b.lockTargetY);
            const r = 9 + (tickCount % 4 < 2 ? 1 : 0);
            ctx.fillStyle = b.lockPhase === 'CLIMB' ? '#48ff68' : '#ff2a2a';
            ctx.fillRect(tx - r, ty - r, 5, 1);
            ctx.fillRect(tx - r, ty - r, 1, 5);
            ctx.fillRect(tx + r - 4, ty - r, 5, 1);
            ctx.fillRect(tx + r, ty - r, 1, 5);
            ctx.fillRect(tx - r, ty + r, 5, 1);
            ctx.fillRect(tx - r, ty + r - 4, 1, 5);
            ctx.fillRect(tx + r - 4, ty + r, 5, 1);
            ctx.fillRect(tx + r, ty + r - 4, 1, 5);
            if (isDrone && b.lockPhase === 'DIVE') {
              ctx.font = 'bold 5px monospace';
              ctx.fillText('LOCKED', tx - 10, ty - r - 3);
            }
          }
          break;
        }
        case 'Z':
        case 'M32_GL':
        case 'XM25_AIRBURST': {
          ctx.fillStyle = '#08060a';
          ctx.fillRect(sx - 5, sy - 4, 10, 8);
          ctx.fillStyle = b.kind === 'M32_GL' ? '#d8a830' : b.kind === 'XM25_AIRBURST' ? '#e0d898' : '#4e6840';
          ctx.fillRect(sx - 4, sy - 3, 7, 6);
          ctx.fillStyle = '#ffe058';
          ctx.fillRect(Math.round(sx + b.dirX * 3 - 2), Math.round(sy + b.dirY * 3 - 2), 4, 4);
          break;
        }
        case 'L': {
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

    // High-contrast pulsing Contra-style enemy projectiles & shootable missiles
    for (const b of this.enemyBullets) {
      if (!b.active) continue;
      const sx = camera.worldToScreenX(b.x);
      const sy = camera.worldToScreenY(b.y);
      if (sx < -16 || sx > camera.width + 16) {
        // Screen-edge proximity warning arrow for incoming heavy missiles!
        if (b.shootable && (b.kind === 'MLRS_ROCKET' || b.kind === 'SILO_MISSILE') && Math.floor(tickCount / 4) % 2 === 0) {
          const ex = sx < 0 ? 4 : camera.width - 10;
          const ey = Math.max(24, Math.min(VIRTUAL_HEIGHT - 24, sy));
          ctx.fillStyle = '#ff2828';
          ctx.fillRect(ex, ey - 3, 6, 6);
          ctx.fillStyle = '#ffe058';
          ctx.fillRect(ex + 2, ey - 1, 2, 2);
        }
        continue;
      }

      const flash = Math.floor((tickCount + b.age) / 2) % 2 === 0;
      if (b.kind === 'BOMB' || b.kind === 'TANK_SHELL') {
        ctx.fillStyle = '#08060a';
        ctx.fillRect(sx - 5, sy - 6, 10, 12);
        ctx.fillStyle = b.kind === 'TANK_SHELL' ? '#c8a830' : '#505a68';
        ctx.fillRect(sx - 4, sy - 5, 8, 9);
        ctx.fillStyle = flash ? '#ff3838' : '#ffe058';
        ctx.fillRect(sx - 2, sy + 1, 4, 3);
      } else if (b.kind === 'ROCKET' || b.kind === 'MLRS_ROCKET' || b.kind === 'SILO_MISSILE') {
        const w = b.kind === 'SILO_MISSILE' ? 14 : 10;
        const h = b.kind === 'SILO_MISSILE' ? 8 : 6;
        ctx.fillStyle = '#08060a';
        ctx.fillRect(sx - w / 2, sy - h / 2, w, h);
        ctx.fillStyle = b.kind === 'SILO_MISSILE' ? '#eef4ff' : flash ? '#ff3828' : '#ffaa28';
        ctx.fillRect(sx - w / 2 + 1, sy - h / 2 + 1, w - 2, h - 2);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(sx - 2, sy - 1, 3, 2);
      } else if (b.kind === 'ENEMY_GRENADE') {
        ctx.fillStyle = '#08060a';
        ctx.fillRect(sx - 4, sy - 4, 8, 8);
        ctx.fillStyle = flash ? '#ff3838' : '#688038';
        ctx.fillRect(sx - 3, sy - 3, 6, 6);
        ctx.fillStyle = '#ffe058';
        ctx.fillRect(sx - 1, sy - 4, 2, 2);
      } else if (b.kind === 'PLASMA') {
        const r = b.radius;
        ctx.fillStyle = '#000000';
        ctx.fillRect(sx - r - 1, sy - r - 1, (r + 1) * 2, (r + 1) * 2);
        ctx.fillStyle = flash ? '#ff2020' : '#ff8818';
        ctx.fillRect(sx - r, sy - r, r * 2, r * 2);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(sx - 2, sy - 2, 4, 4);
      } else {
        // Unmistakable Contra-style pulsing crimson-orange core + bright white center!
        ctx.fillStyle = '#08060a';
        ctx.fillRect(sx - 4, sy - 4, 8, 8);
        ctx.fillStyle = flash ? '#ff2222' : '#ff7818';
        ctx.fillRect(sx - 3, sy - 3, 6, 6);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(sx - 1, sy - 1, 3, 3);
      }
    }
  }
}
