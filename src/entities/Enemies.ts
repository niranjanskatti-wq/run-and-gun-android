import type { AudioHooks } from '../audio/AudioHooks';
import type { Camera } from '../core/Camera';
import type { LevelData } from '../levels/LevelTypes';
import { PALETTE } from '../rendering/Palette';
import { bakeCanvas, drawBakedSprite, type BakedSprite } from '../rendering/SpriteBaker';
import type { ParticleSystem } from '../systems/ParticleSystem';
import type { ProjectileSystem } from '../systems/ProjectileSystem';
import { rectsOverlap, type Rect } from './EntityTypes';

export type EnemyKind = 'RUNNER' | 'SNIPER' | 'TURRET' | 'WALL_CANNON';

export interface EnemyEntity {
  id: string;
  kind: EnemyKind;
  x: number;
  y: number;
  vx: number;
  vy: number;
  facing: -1 | 1;
  hp: number;
  alive: boolean;
  activated: boolean;
  spawnGraceTicks: number;
  flashTicks: number;
  /** 12 discrete angles (0..11) for rotating turrets/cannons. */
  angleStep: number;
  fireCooldown: number;
  burstRemaining: number;
  burstSpacing: number;
  telegraphTicks: number;
  animTicks: number;
  grounded: boolean;
}

function bakeRunnerFrame(stride: number): BakedSprite {
  const w = 22;
  const h = 30;
  const draw = (ctx: CanvasRenderingContext2D, flipX: boolean): void => {
    ctx.save();
    if (flipX) {
      ctx.translate(w, 0);
      ctx.scale(-1, 1);
    }
    const ox = 11;
    // Helmet & head (red combat uniform matching Image 1)
    ctx.fillStyle = '#000000';
    ctx.fillRect(ox - 4, 1, 8, 8);
    ctx.fillStyle = PALETTE.bandBright;
    ctx.fillRect(ox - 3, 2, 6, 4);
    ctx.fillStyle = PALETTE.skinLight;
    ctx.fillRect(ox - 1, 5, 4, 3);
    ctx.fillStyle = '#000000';
    ctx.fillRect(ox + 2, 6, 1, 1);

    // Red armored torso & backpack
    ctx.fillStyle = '#000000';
    ctx.fillRect(ox - 6, 9, 11, 9);
    ctx.fillStyle = PALETTE.bandDark;
    ctx.fillRect(ox - 5, 10, 4, 6); // backpack
    ctx.fillStyle = PALETTE.bandBright;
    ctx.fillRect(ox - 2, 10, 6, 7);
    ctx.fillStyle = '#ff9888';
    ctx.fillRect(ox, 11, 3, 2);

    // Dynamic sprinting legs with crisp white combat boots (matching Image 1!)
    const poses: readonly [number, number, number, number][] = [
      [-6, 26, 6, 25],
      [-2, 27, 2, 24],
      [4, 26, -5, 25],
      [1, 27, -2, 24],
    ];
    const [bx, by, fx, fy] = poses[stride % 4]!;
    for (const [footX, footY, back] of [
      [bx, by, true],
      [fx, fy, false],
    ] as const) {
      const steps = 6;
      for (let s = 0; s <= steps; s++) {
        const t = s / steps;
        const lx = Math.round(ox + footX * t);
        const ly = Math.round(17 + (footY - 19) * t);
        ctx.fillStyle = '#000000';
        ctx.fillRect(lx - 2, ly - 1, 4, 3);
        ctx.fillStyle = back ? '#401818' : '#181820';
        ctx.fillRect(lx - 1, ly, 2, 2);
      }
      // Bright white boots
      ctx.fillStyle = '#000000';
      ctx.fillRect(ox + footX - 2, footY - 1, 6, 4);
      ctx.fillStyle = '#f8f8ff';
      ctx.fillRect(ox + footX - 1, footY, 4, 2);
    }

    // Swinging forward arm
    ctx.fillStyle = PALETTE.skinMid;
    ctx.fillRect(ox + 2, 11 + (stride % 2), 4, 3);

    ctx.restore();
  };

  return {
    width: w,
    height: h,
    normal: bakeCanvas(w, h, (ctx) => draw(ctx, false)),
    flippedX: bakeCanvas(w, h, (ctx) => draw(ctx, true)),
  };
}

function bakeSniperSprite(): BakedSprite {
  const w = 24;
  const h = 30;
  const draw = (ctx: CanvasRenderingContext2D, flipX: boolean): void => {
    ctx.save();
    if (flipX) {
      ctx.translate(w, 0);
      ctx.scale(-1, 1);
    }
    const ox = 11;
    // Helmet & visor
    ctx.fillStyle = '#000000';
    ctx.fillRect(ox - 4, 1, 8, 8);
    ctx.fillStyle = PALETTE.bandDark;
    ctx.fillRect(ox - 3, 2, 6, 3);
    ctx.fillStyle = PALETTE.bandBright;
    ctx.fillRect(ox - 2, 4, 6, 2);
    ctx.fillStyle = PALETTE.skinLight;
    ctx.fillRect(ox - 1, 6, 4, 2);

    // Armored jacket
    ctx.fillStyle = '#000000';
    ctx.fillRect(ox - 5, 9, 10, 10);
    ctx.fillStyle = PALETTE.podDark;
    ctx.fillRect(ox - 4, 10, 8, 8);
    ctx.fillStyle = PALETTE.bandBright;
    ctx.fillRect(ox - 3, 11, 6, 5);

    // Kneeling braced legs + white boots
    ctx.fillStyle = '#000000';
    ctx.fillRect(ox - 5, 19, 10, 9);
    ctx.fillStyle = PALETTE.podMid;
    ctx.fillRect(ox - 4, 20, 4, 6);
    ctx.fillRect(ox + 1, 20, 3, 6);
    ctx.fillStyle = '#f8f8ff';
    ctx.fillRect(ox - 5, 26, 5, 3);
    ctx.fillRect(ox + 1, 26, 5, 3);

    ctx.restore();
  };
  return {
    width: w,
    height: h,
    normal: bakeCanvas(w, h, (ctx) => draw(ctx, false)),
    flippedX: bakeCanvas(w, h, (ctx) => draw(ctx, true)),
  };
}

function bakeTurretBase(isWallCannon: boolean): BakedSprite {
  const size = 24;
  const canvas = bakeCanvas(size, size, (ctx) => {
    // Octagonal steel turret housing
    ctx.fillStyle = '#000000';
    ctx.fillRect(2, 0, 20, 24);
    ctx.fillRect(0, 2, 24, 20);
    ctx.fillStyle = isWallCannon ? PALETTE.fortDark : PALETTE.podDark;
    ctx.fillRect(3, 1, 18, 22);
    ctx.fillRect(1, 3, 22, 18);
    ctx.fillStyle = isWallCannon ? PALETTE.fortLight : PALETTE.podMid;
    ctx.fillRect(4, 3, 16, 16);
    ctx.fillStyle = PALETTE.podWhite;
    ctx.fillRect(5, 3, 12, 2);
    // Corner rivets
    ctx.fillStyle = PALETTE.podShadow;
    ctx.fillRect(4, 4, 2, 2);
    ctx.fillRect(18, 4, 2, 2);
    ctx.fillRect(4, 18, 2, 2);
    ctx.fillRect(18, 18, 2, 2);
    // Center red lens socket
    ctx.fillStyle = '#000000';
    ctx.fillRect(7, 7, 10, 10);
    ctx.fillStyle = PALETTE.falconDark;
    ctx.fillRect(8, 8, 8, 8);
    ctx.fillStyle = PALETTE.falconBright;
    ctx.fillRect(9, 9, 5, 5);
  });
  return { width: size, height: size, normal: canvas, flippedX: canvas };
}

/**
 * Manages Stage 1 Enemy Roster (Red Foot Soldiers, Cliff Snipers, Rotating Turrets/Cannons)
 * with spawn grace zones, readable high-contrast bullets, water splash reactions, and difficulty scaling.
 */
export class EnemySystem {
  enemies: EnemyEntity[] = [];
  private periodicRunnerCooldown = 140;
  private runnerSeq = 0;

  private readonly runnerFrames: readonly BakedSprite[] = [
    bakeRunnerFrame(0),
    bakeRunnerFrame(1),
    bakeRunnerFrame(2),
    bakeRunnerFrame(3),
  ];
  private readonly sniperSprite = bakeSniperSprite();
  private readonly turretBase = bakeTurretBase(false);
  private readonly wallCannonBase = bakeTurretBase(true);

  reset(level: LevelData, loopNumber: number): void {
    const hpBonus = Math.max(0, loopNumber - 1) * 2;
    this.enemies = [];
    for (const marker of level.enemySpawns) {
      if (marker.type === 'BOSS_CORE') continue;
      this.enemies.push({
        id: marker.id,
        kind: marker.type,
        x: marker.x,
        y: marker.y,
        vx: 0,
        vy: 0,
        facing: marker.facing,
        hp:
          marker.type === 'RUNNER'
            ? 1
            : marker.type === 'SNIPER'
              ? 2 + Math.floor(hpBonus / 2)
              : marker.type === 'TURRET'
                ? 5 + hpBonus
                : 6 + hpBonus,
        alive: true,
        activated: false,
        spawnGraceTicks: 18,
        flashTicks: 0,
        angleStep: 6, // pointing left initially
        fireCooldown: marker.type === 'SNIPER' ? 50 : 65,
        burstRemaining: 0,
        burstSpacing: 0,
        telegraphTicks: 0,
        animTicks: 0,
        grounded: true,
      });
    }
    this.periodicRunnerCooldown = 160;
    this.runnerSeq = 0;
  }

  /**
   * Spawns an active sniper defender onto the fortress upper parapet during the boss fight.
   */
  spawnParapetSniper(x: number, y: number, idSuffix: number): void {
    this.enemies.push({
      id: `boss-sniper-${idSuffix}`,
      kind: 'SNIPER',
      x,
      y,
      vx: 0,
      vy: 0,
      facing: -1,
      hp: 2,
      alive: true,
      activated: true,
      spawnGraceTicks: 24,
      flashTicks: 0,
      angleStep: 6,
      fireCooldown: 55,
      burstRemaining: 0,
      burstSpacing: 0,
      telegraphTicks: 0,
      animTicks: 0,
      grounded: true,
    });
  }

  spawnGroundRunner(x: number, y: number): void {
    this.runnerSeq += 1;
    this.enemies.push({
      id: `para-run-${this.runnerSeq}`,
      kind: 'RUNNER',
      x,
      y,
      vx: -62,
      vy: 0,
      facing: -1,
      hp: 1,
      alive: true,
      activated: true,
      spawnGraceTicks: 16,
      flashTicks: 0,
      angleStep: 6,
      fireCooldown: 999,
      burstRemaining: 0,
      burstSpacing: 0,
      telegraphTicks: 0,
      animTicks: 0,
      grounded: true,
    });
  }

  appendHomingTargets(out: { id: string; x: number; y: number; priority: number }[]): void {
    for (const e of this.enemies) {
      if (!e.alive || !e.activated) continue;
      const isHeavy = e.kind === 'TURRET' || e.kind === 'WALL_CANNON';
      out.push({ id: e.id, x: e.x, y: isHeavy ? e.y : e.y - 14, priority: isHeavy ? 3 : 1 });
    }
  }

  applySplashDamage(
    x: number,
    y: number,
    radius: number,
    damage: number,
    camera: Camera,
    particles: ParticleSystem,
    audio: AudioHooks,
    onScore: (points: number) => void,
  ): void {
    for (const e of this.enemies) {
      if (!e.alive || !e.activated) continue;
      const ey = e.kind === 'TURRET' || e.kind === 'WALL_CANNON' ? e.y : e.y - 14;
      if (Math.hypot(e.x - x, ey - y) <= radius + 12) {
        e.hp -= damage;
        e.flashTicks = 2;
        if (e.hp <= 0) {
          this.killEnemy(e, camera, particles, audio, onScore);
        }
      }
    }
  }

  getEnemyHurtbox(e: EnemyEntity): Rect {
    if (e.kind === 'TURRET' || e.kind === 'WALL_CANNON') {
      return { x: e.x - 10, y: e.y - 10, w: 20, h: 20 };
    }
    return { x: e.x - 7, y: e.y - 26, w: 14, h: 26 };
  }

  update(
    fixedDt: number,
    loopNumber: number,
    camera: Camera,
    level: LevelData,
    playerCenterX: number,
    playerCenterY: number,
    playerHurtbox: Rect,
    barrierActive: boolean,
    projectiles: ProjectileSystem,
    particles: ParticleSystem,
    audio: AudioHooks,
    onPlayerHit: () => void,
    onScore: (points: number) => void,
  ): void {
    const speedScale = 1 + (loopNumber - 1) * 0.25;

    // Gentle arcade reinforcement runners while scrolling outside boss arena
    if (!camera.isBossLocked && camera.x > 40 && camera.x < 3100) {
      this.periodicRunnerCooldown -= 1;
      if (this.periodicRunnerCooldown <= 0) {
        this.periodicRunnerCooldown = Math.max(95, 195 - (loopNumber - 1) * 28);
        const activeRunners = this.enemies.filter((e) => e.alive && e.activated && e.kind === 'RUNNER').length;
        if (activeRunners < 3) {
          this.spawnEdgeRunner(camera, level);
        }
      }
    }

    for (const e of this.enemies) {
      if (!e.alive) continue;

      if (!e.activated) {
        if (e.x <= camera.rightEdge + 18 && e.x >= camera.leftEdge - 24) {
          e.activated = true;
          e.spawnGraceTicks = 18;
        } else {
          continue;
        }
      }

      if (e.spawnGraceTicks > 0) e.spawnGraceTicks -= 1;
      if (e.flashTicks > 0) e.flashTicks -= 1;
      e.animTicks += 1;

      // Movement / AI per enemy archetype
      if (e.kind === 'RUNNER') {
        this.updateRunner(e, fixedDt, speedScale, level, particles, audio);
      } else if (e.kind === 'SNIPER') {
        this.updateSniper(e, speedScale, camera, playerCenterX, playerCenterY, projectiles);
      } else {
        this.updateTurret(e, speedScale, camera, playerCenterX, playerCenterY, projectiles);
      }

      // Despawn cleanly once scrolled far behind left edge
      if (e.x < camera.leftEdge - 48 || e.y > 265) {
        e.alive = false;
        continue;
      }

      const eRect = this.getEnemyHurtbox(e);

      // Check player bullets hitting this enemy
      for (const bullet of projectiles.playerBullets) {
        if (!bullet.active) continue;
        if (bullet.piercing && bullet.lastHitId === e.id) continue;
        const bRect = projectiles.getBulletRect(bullet.x, bullet.y, bullet.radius);
        if (!rectsOverlap(bRect, eRect)) continue;

        e.hp -= bullet.damage;
        e.flashTicks = 2;
        if (bullet.piercing) bullet.lastHitId = e.id;
        else bullet.active = false;

        if (e.hp <= 0) {
          this.killEnemy(e, camera, particles, audio, onScore);
          break;
        } else {
          audio.onHitArmor();
          particles.spawnArmorSpark(bullet.x, bullet.y);
        }
      }

      if (!e.alive) continue;

      // Contact collision fairness: never instant-hit inside grace window or screen edge buffer
      const insideSafeEdge = e.x < camera.rightEdge - 10 && e.x > camera.leftEdge + 6;
      if (e.spawnGraceTicks === 0 && insideSafeEdge && rectsOverlap(eRect, playerHurtbox)) {
        if (barrierActive) {
          // Barrier vaporizes regular enemies on contact!
          this.killEnemy(e, camera, particles, audio, onScore);
        } else {
          onPlayerHit();
        }
      }
    }

    this.enemies = this.enemies.filter((e) => e.alive || !e.activated);
  }

  private spawnEdgeRunner(camera: Camera, level: LevelData): void {
    const spawnX = camera.rightEdge + 12;
    // Find nearest floor surface at spawnX
    let floorY: number | null = null;
    for (const ledge of level.oneWayLedges) {
      if (spawnX >= ledge.x && spawnX <= ledge.x + ledge.w) {
        if (floorY === null || ledge.y < floorY) floorY = ledge.y;
      }
    }
    if (floorY === null) {
      for (const solid of level.solids) {
        if (spawnX >= solid.x && spawnX <= solid.x + solid.w && solid.y >= 100) {
          if (floorY === null || solid.y < floorY) floorY = solid.y;
        }
      }
    }
    if (floorY === null) return;

    this.runnerSeq += 1;
    this.enemies.push({
      id: `dyn-run-${this.runnerSeq}`,
      kind: 'RUNNER',
      x: spawnX,
      y: floorY,
      vx: -62,
      vy: 0,
      facing: -1,
      hp: 1,
      alive: true,
      activated: true,
      spawnGraceTicks: 20,
      flashTicks: 0,
      angleStep: 6,
      fireCooldown: 999,
      burstRemaining: 0,
      burstSpacing: 0,
      telegraphTicks: 0,
      animTicks: 0,
      grounded: true,
    });
  }

  private updateRunner(
    e: EnemyEntity,
    fixedDt: number,
    speedScale: number,
    level: LevelData,
    particles: ParticleSystem,
    audio: AudioHooks,
  ): void {
    e.vx = -62 * speedScale;
    e.facing = -1;
    e.x += e.vx * fixedDt;

    const prevY = e.y;
    e.vy = Math.min(e.vy + 640 * fixedDt, 280);
    const nextY = e.y + e.vy * fixedDt;

    // Check landing on solids or one-way ledges (lets runners drop naturally down cliffs!)
    let landed = false;
    let bestY = Number.POSITIVE_INFINITY;
    for (const solid of level.solids) {
      if (e.x >= solid.x && e.x <= solid.x + solid.w && prevY <= solid.y + 4 && nextY >= solid.y) {
        if (solid.y < bestY) {
          bestY = solid.y;
          landed = true;
        }
      }
    }
    for (const ledge of level.oneWayLedges) {
      if (e.x >= ledge.x && e.x <= ledge.x + ledge.w && prevY <= ledge.y + 4 && nextY >= ledge.y) {
        if (ledge.y < bestY) {
          bestY = ledge.y;
          landed = true;
        }
      }
    }

    if (landed) {
      e.y = bestY;
      e.vy = 0;
      e.grounded = true;
    } else {
      // Small arcade hop when sprinting off a ledge over a narrow gap
      if (e.grounded) {
        e.grounded = false;
        if (e.animTicks % 3 === 0) {
          e.vy = -135;
        }
      }
      e.y = nextY;
    }

    // Water splash if runner falls into water trench
    for (const water of level.waterZones) {
      if (e.x >= water.x && e.x <= water.x + water.w && e.y >= water.y + 4) {
        particles.spawnWaterSplash(e.x, water.y, 6);
        audio.onSplash();
        e.alive = false;
        return;
      }
    }
  }

  private updateSniper(
    e: EnemyEntity,
    speedScale: number,
    camera: Camera,
    playerX: number,
    playerY: number,
    projectiles: ProjectileSystem,
  ): void {
    e.facing = playerX < e.x ? -1 : 1;
    if (e.x > camera.rightEdge - 8 || e.x < camera.leftEdge + 8) return;

    if (e.burstRemaining > 0) {
      e.burstSpacing -= 1;
      if (e.burstSpacing <= 0) {
        this.fireAimedShot(e.x + e.facing * 8, e.y - 16, playerX, playerY, 128 * speedScale, 'SNIPER', projectiles);
        e.burstRemaining -= 1;
        e.burstSpacing = Math.max(7, Math.round(12 / speedScale));
        if (e.burstRemaining === 0) {
          e.fireCooldown = Math.max(55, Math.round(115 / speedScale));
        }
      }
      return;
    }

    if (e.telegraphTicks > 0) {
      e.telegraphTicks -= 1;
      if (e.telegraphTicks === 0) {
        e.burstRemaining = 3;
        e.burstSpacing = 0;
      }
      return;
    }

    e.fireCooldown -= 1;
    if (e.fireCooldown <= 0) {
      e.telegraphTicks = 18; // Visible bright aim glint telegraph before 3-round burst
    }
  }

  private updateTurret(
    e: EnemyEntity,
    speedScale: number,
    camera: Camera,
    playerX: number,
    playerY: number,
    projectiles: ProjectileSystem,
  ): void {
    if (e.x > camera.rightEdge - 6 || e.x < camera.leftEdge + 6) return;

    // 12 discrete rotation angles (30° steps) tracking player smoothly
    if (e.animTicks % 14 === 0) {
      const targetAngle = Math.atan2(playerY - e.y, playerX - e.x);
      const norm = ((targetAngle % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
      const desiredStep = Math.round((norm / (Math.PI * 2)) * 12) % 12;
      const diff = ((desiredStep - e.angleStep + 18) % 12) - 6;
      if (diff !== 0) {
        e.angleStep = (e.angleStep + (diff > 0 ? 1 : -1) + 12) % 12;
      }
    }

    e.fireCooldown -= 1;
    if (e.fireCooldown <= 0) {
      const rad = (e.angleStep / 12) * Math.PI * 2;
      const spd = 112 * speedScale;
      projectiles.spawnEnemyBullet(
        'TURRET',
        e.x + Math.cos(rad) * 12,
        e.y + Math.sin(rad) * 12,
        Math.cos(rad) * spd,
        Math.sin(rad) * spd,
        0,
        3,
      );
      e.fireCooldown = Math.max(48, Math.round(98 / speedScale));
    }
  }

  private fireAimedShot(
    ox: number,
    oy: number,
    tx: number,
    ty: number,
    speed: number,
    kind: 'SNIPER' | 'TURRET',
    projectiles: ProjectileSystem,
  ): void {
    const dx = tx - ox;
    const dy = ty - oy;
    const dist = Math.hypot(dx, dy) || 1;
    projectiles.spawnEnemyBullet(kind, ox, oy, (dx / dist) * speed, (dy / dist) * speed, 0, 3);
  }

  private killEnemy(
    e: EnemyEntity,
    camera: Camera,
    particles: ParticleSystem,
    audio: AudioHooks,
    onScore: (points: number) => void,
  ): void {
    e.alive = false;
    const isHeavy = e.kind === 'TURRET' || e.kind === 'WALL_CANNON';
    const points = isHeavy ? 500 : e.kind === 'SNIPER' ? 200 : 100;
    const cx = e.x;
    const cy = isHeavy ? e.y : e.y - 14;

    audio.onExplode(isHeavy ? 'medium' : 'small');
    camera.shake(isHeavy ? 2.6 : 1.2, isHeavy ? 0.16 : 0.08);
    particles.spawnExplosion(cx, cy, isHeavy ? 'medium' : 'small');
    particles.spawnScorePopup(cx, cy - 8, points);
    onScore(points);
  }

  render(ctx: CanvasRenderingContext2D, camera: Camera, tickCount: number): void {
    for (const e of this.enemies) {
      if (!e.alive || !e.activated) continue;
      const sx = camera.worldToScreenX(e.x);
      const sy = camera.worldToScreenY(e.y);
      if (sx < -28 || sx > camera.width + 28) continue;

      if (e.kind === 'TURRET' || e.kind === 'WALL_CANNON') {
        const base = e.kind === 'WALL_CANNON' ? this.wallCannonBase : this.turretBase;
        if (e.flashTicks > 0) {
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(sx - 12, sy - 12, 24, 24);
        } else {
          drawBakedSprite(ctx, base, sx - 12, sy - 12, false);
        }

        // Rotating steel cannon barrel across 12 discrete angles
        const rad = (e.angleStep / 12) * Math.PI * 2;
        for (let i = 3; i <= 12; i += 2) {
          const bx = Math.round(sx + Math.cos(rad) * i);
          const by = Math.round(sy + Math.sin(rad) * i);
          ctx.fillStyle = '#000000';
          ctx.fillRect(bx - 3, by - 3, 6, 6);
          ctx.fillStyle = e.flashTicks > 0 ? '#ffffff' : PALETTE.podLight;
          ctx.fillRect(bx - 2, by - 2, 4, 4);
        }
        continue;
      }

      if (e.kind === 'SNIPER') {
        const flipX = e.facing === -1;
        if (e.flashTicks > 0) {
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(sx - 8, sy - 28, 16, 28);
        } else {
          drawBakedSprite(ctx, this.sniperSprite, sx - 12, sy - 29, flipX);
          // Aimed rifle bar pointing toward facing
          ctx.fillStyle = PALETTE.gunDark;
          ctx.fillRect(e.facing === 1 ? sx + 2 : sx - 13, sy - 18, 11, 3);
          ctx.fillStyle = PALETTE.gunLight;
          ctx.fillRect(e.facing === 1 ? sx + 3 : sx - 12, sy - 17, 9, 1);
        }

        // High-contrast aim telegraph glint before 3-round burst
        if (e.telegraphTicks > 0 && Math.floor(tickCount / 2) % 2 === 0) {
          const gx = sx + e.facing * 14;
          const gy = sy - 17;
          ctx.fillStyle = PALETTE.logoYellow;
          ctx.fillRect(gx - 3, gy - 3, 6, 6);
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(gx - 1, gy - 1, 2, 2);
        }
        continue;
      }

      // Red Foot Soldier (RUNNER)
      const frameIdx = Math.floor(e.animTicks / 5) % 4;
      const sprite = this.runnerFrames[frameIdx]!;
      drawBakedSprite(ctx, sprite, sx - sprite.width / 2, sy - sprite.height, e.facing === -1);
    }
  }
}
