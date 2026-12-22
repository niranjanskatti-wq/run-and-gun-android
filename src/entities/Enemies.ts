import type { AudioHooks } from '../audio/AudioHooks';
import type { Camera } from '../core/Camera';
import type { DifficultyMode } from '../core/Storage';
import type { LevelData } from '../levels/LevelTypes';
import { PALETTE } from '../rendering/Palette';
import { bakeCanvas, drawBakedSprite, type BakedSprite } from '../rendering/SpriteBaker';
import type { CombatDirector } from '../systems/KillstreakSystem';
import type { ParticleSystem } from '../systems/ParticleSystem';
import type { ProjectileSystem } from '../systems/ProjectileSystem';
import { rectsOverlap, type Rect } from './EntityTypes';
import { snapTo8WayVector } from './SoldierAI';

export type EnemyKind = 'RUNNER' | 'RIFLEMAN' | 'HEAVY' | 'SNIPER' | 'TURRET' | 'WALL_CANNON';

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
  angleStep: number;
  aimDirX: number;
  aimDirY: number;
  crouching: boolean;
  fireCooldown: number;
  burstRemaining: number;
  burstSpacing: number;
  telegraphTicks: number;
  grenadeCooldown: number;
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
    ctx.fillStyle = '#000000';
    ctx.fillRect(ox - 4, 1, 8, 8);
    ctx.fillStyle = PALETTE.bandBright;
    ctx.fillRect(ox - 3, 2, 6, 4);
    ctx.fillStyle = PALETTE.skinLight;
    ctx.fillRect(ox - 1, 5, 4, 3);
    ctx.fillStyle = '#000000';
    ctx.fillRect(ox + 2, 6, 1, 1);

    ctx.fillStyle = '#000000';
    ctx.fillRect(ox - 6, 9, 11, 9);
    ctx.fillStyle = PALETTE.bandDark;
    ctx.fillRect(ox - 5, 10, 4, 6);
    ctx.fillStyle = PALETTE.bandBright;
    ctx.fillRect(ox - 2, 10, 6, 7);
    ctx.fillStyle = '#ff9888';
    ctx.fillRect(ox, 11, 3, 2);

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
      ctx.fillStyle = '#000000';
      ctx.fillRect(ox + footX - 2, footY - 1, 6, 4);
      ctx.fillStyle = '#f8f8ff';
      ctx.fillRect(ox + footX - 1, footY, 4, 2);
    }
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
    ctx.fillStyle = '#000000';
    ctx.fillRect(ox - 4, 1, 8, 8);
    ctx.fillStyle = PALETTE.bandDark;
    ctx.fillRect(ox - 3, 2, 6, 3);
    ctx.fillStyle = PALETTE.bandBright;
    ctx.fillRect(ox - 2, 4, 6, 2);
    ctx.fillStyle = PALETTE.skinLight;
    ctx.fillRect(ox - 1, 6, 4, 2);

    ctx.fillStyle = '#000000';
    ctx.fillRect(ox - 5, 9, 10, 10);
    ctx.fillStyle = PALETTE.podDark;
    ctx.fillRect(ox - 4, 10, 8, 8);
    ctx.fillStyle = PALETTE.bandBright;
    ctx.fillRect(ox - 3, 11, 6, 5);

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
    ctx.fillStyle = PALETTE.podShadow;
    ctx.fillRect(4, 4, 2, 2);
    ctx.fillRect(18, 4, 2, 2);
    ctx.fillRect(4, 18, 2, 2);
    ctx.fillRect(18, 18, 2, 2);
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
 * Phase 7 Contra-Style Enemy Roster & AI Overhaul:
 * Every soldier shoots dynamically across all 8 Contra aim directions with articulated rifle bar!
 * - RUNNER: Sprints while running-and-gunning, drops to crouch bursts, jumps & shoots mid-air!
 * - RIFLEMAN: Tactical cover bursts + telegraphed enemy grenade tosses!
 * - HEAVY: Slow advancing armored trooper w/ Riot Shield (deflects frontal small arms!) + 3-way Contra fan!
 * - SNIPER: High-ledge 8-way sharpshooter with bright muzzle-gleam telegraph!
 * - TURRET / WALL_CANNON: 12-angle armored emplacements.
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
    for (let i = 0; i < level.enemySpawns.length; i++) {
      const marker = level.enemySpawns[i]!;
      if (marker.type === 'BOSS_CORE') continue;
      // Upgrade select spawns into Tactical Riflemen & Heavy Shield Troopers for rich Contra firefights
      const kind: EnemyKind =
        marker.type === 'RUNNER' && i % 4 === 2
          ? 'HEAVY'
          : marker.type === 'RUNNER' && i % 3 === 1
            ? 'RIFLEMAN'
            : marker.type;

      this.enemies.push({
        id: marker.id,
        kind,
        x: marker.x,
        y: marker.y,
        vx: 0,
        vy: 0,
        facing: marker.facing,
        hp:
          kind === 'HEAVY'
            ? 8 + hpBonus
            : kind === 'RUNNER'
              ? 1
              : kind === 'RIFLEMAN' || kind === 'SNIPER'
                ? 2 + Math.floor(hpBonus / 2)
                : kind === 'TURRET'
                  ? 5 + hpBonus
                  : 6 + hpBonus,
        alive: true,
        activated: false,
        spawnGraceTicks: 18,
        flashTicks: 0,
        angleStep: 6,
        aimDirX: marker.facing,
        aimDirY: 0,
        crouching: false,
        fireCooldown: kind === 'SNIPER' ? 50 : kind === 'HEAVY' ? 75 : 58 + (i % 4) * 14,
        burstRemaining: 0,
        burstSpacing: 0,
        telegraphTicks: 0,
        grenadeCooldown: 210,
        animTicks: 0,
        grounded: true,
      });
    }
    this.periodicRunnerCooldown = 160;
    this.runnerSeq = 0;
  }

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
      aimDirX: -1,
      aimDirY: 0,
      crouching: false,
      fireCooldown: 55,
      burstRemaining: 0,
      burstSpacing: 0,
      telegraphTicks: 0,
      grenadeCooldown: 999,
      animTicks: 0,
      grounded: true,
    });
  }

  spawnGroundRunner(x: number, y: number, kind: 'RUNNER' | 'RIFLEMAN' | 'HEAVY' = 'RUNNER'): void {
    this.runnerSeq += 1;
    this.enemies.push({
      id: `para-run-${this.runnerSeq}`,
      kind,
      x,
      y,
      vx: -62,
      vy: 0,
      facing: -1,
      hp: kind === 'HEAVY' ? 8 : kind === 'RIFLEMAN' ? 2 : 1,
      alive: true,
      activated: true,
      spawnGraceTicks: 16,
      flashTicks: 0,
      angleStep: 6,
      aimDirX: -1,
      aimDirY: 0,
      crouching: false,
      fireCooldown: kind === 'HEAVY' ? 68 : 48,
      burstRemaining: 0,
      burstSpacing: 0,
      telegraphTicks: 0,
      grenadeCooldown: 180,
      animTicks: 0,
      grounded: true,
    });
  }

  appendHomingTargets(out: { id: string; x: number; y: number; priority: number }[]): void {
    for (const e of this.enemies) {
      if (!e.alive || !e.activated) continue;
      const isHeavy = e.kind === 'TURRET' || e.kind === 'WALL_CANNON' || e.kind === 'HEAVY';
      out.push({ id: e.id, x: e.x, y: isHeavy && e.kind !== 'HEAVY' ? e.y : e.y - 14, priority: isHeavy ? 3 : 1 });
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
    onKill?: () => void,
  ): void {
    for (const e of this.enemies) {
      if (!e.alive || !e.activated) continue;
      const ey = e.kind === 'TURRET' || e.kind === 'WALL_CANNON' ? e.y : e.y - 14;
      if (Math.hypot(e.x - x, ey - y) <= radius + 12) {
        e.hp -= damage;
        e.flashTicks = 2;
        if (e.hp <= 0) {
          this.killEnemy(e, camera, particles, audio, onScore, onKill);
        }
      }
    }
  }

  getEnemyHurtbox(e: EnemyEntity): Rect {
    if (e.kind === 'TURRET' || e.kind === 'WALL_CANNON') {
      return { x: e.x - 10, y: e.y - 10, w: 20, h: 20 };
    }
    const h = e.crouching ? 16 : 26;
    return { x: e.x - 7, y: e.y - h, w: 14, h };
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
    difficulty: DifficultyMode = 'NORMAL',
    director?: CombatDirector,
    onKill?: () => void,
  ): void {
    const speedScale = 1 + (loopNumber - 1) * 0.2 + (difficulty === 'VETERAN' ? 0.22 : 0);
    const minTelegraph = director?.getMinTelegraphTicks(difficulty) ?? 15;

    if (!camera.isBossLocked && camera.x > 40 && camera.x < (level.bossLockTriggerX ?? level.width) - 180) {
      this.periodicRunnerCooldown -= 1;
      if (this.periodicRunnerCooldown <= 0) {
        this.periodicRunnerCooldown = Math.max(85, 175 - (loopNumber - 1) * 28);
        const activeCount = this.enemies.filter(
          (e) => e.alive && e.activated && (e.kind === 'RUNNER' || e.kind === 'RIFLEMAN'),
        ).length;
        if (activeCount < 4) {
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

      // Update universal 8-way Contra aim vector
      const aimV = snapTo8WayVector(playerCenterX - e.x, playerCenterY - (e.y - 16));
      e.aimDirX = aimV.x;
      e.aimDirY = aimV.y;

      const insideScreen = e.x < camera.rightEdge - 10 && e.x > camera.leftEdge + 10;
      const canShoot = !director || director.canFire(projectiles.countActiveEnemyBullets(), difficulty);

      if (e.kind === 'RUNNER') {
        this.updateRunner(e, fixedDt, speedScale, level, particles, audio, insideScreen, canShoot, minTelegraph, projectiles);
      } else if (e.kind === 'RIFLEMAN') {
        this.updateRifleman(e, speedScale, insideScreen, canShoot, minTelegraph, playerCenterX, projectiles);
      } else if (e.kind === 'HEAVY') {
        this.updateHeavy(e, fixedDt, speedScale, level, insideScreen, canShoot, minTelegraph, playerCenterX, projectiles);
      } else if (e.kind === 'SNIPER') {
        this.updateSniper(e, speedScale, insideScreen, canShoot, minTelegraph, playerCenterX, projectiles);
      } else {
        this.updateTurret(e, speedScale, insideScreen, canShoot, playerCenterX, playerCenterY, projectiles);
      }

      if (e.x < camera.leftEdge - 48 || e.y > 265) {
        e.alive = false;
        continue;
      }

      const eRect = this.getEnemyHurtbox(e);

      // Player bullets vs enemy (with Riot Shield deflection on HEAVY troopers!)
      for (const bullet of projectiles.playerBullets) {
        if (!bullet.active) continue;
        if (bullet.piercing && bullet.lastHitId === e.id) continue;
        const bRect = projectiles.getBulletRect(bullet.x, bullet.y, bullet.radius);
        if (!rectsOverlap(bRect, eRect)) continue;

        const isHeavyBreaker =
          bullet.piercing ||
          bullet.splashRadius > 0 ||
          bullet.kind === 'RAY_GUN' ||
          bullet.kind === 'RAILGUN' ||
          bullet.kind === 'SNIPER_VAPOR';

        const hittingFront =
          e.kind === 'HEAVY' && ((e.facing === -1 && bullet.dirX > 0) || (e.facing === 1 && bullet.dirX < 0));

        if (hittingFront && !isHeavyBreaker) {
          // Riot shield deflects small-arms frontal fire!
          bullet.active = false;
          audio.onHitArmor();
          particles.spawnArmorSpark(bullet.x, bullet.y);
          continue;
        }

        e.hp -= bullet.damage;
        e.flashTicks = 2;
        if (bullet.piercing) bullet.lastHitId = e.id;
        else bullet.active = false;

        if (e.hp <= 0) {
          this.killEnemy(e, camera, particles, audio, onScore, onKill);
          break;
        } else {
          audio.onHitArmor();
          particles.spawnArmorSpark(bullet.x, bullet.y);
        }
      }

      if (!e.alive) continue;

      if (e.spawnGraceTicks === 0 && insideScreen && rectsOverlap(eRect, playerHurtbox)) {
        if (barrierActive) {
          this.killEnemy(e, camera, particles, audio, onScore, onKill);
        } else {
          onPlayerHit();
        }
      }
    }

    this.enemies = this.enemies.filter((e) => e.alive || !e.activated);
  }

  private spawnEdgeRunner(camera: Camera, level: LevelData): void {
    const spawnX = camera.rightEdge + 12;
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
    const isRifleman = this.runnerSeq % 4 === 0;
    this.enemies.push({
      id: `dyn-run-${this.runnerSeq}`,
      kind: isRifleman ? 'RIFLEMAN' : 'RUNNER',
      x: spawnX,
      y: floorY,
      vx: -62,
      vy: 0,
      facing: -1,
      hp: isRifleman ? 2 : 1,
      alive: true,
      activated: true,
      spawnGraceTicks: 20,
      flashTicks: 0,
      angleStep: 6,
      aimDirX: -1,
      aimDirY: 0,
      crouching: false,
      fireCooldown: 48,
      burstRemaining: 0,
      burstSpacing: 0,
      telegraphTicks: 0,
      grenadeCooldown: 190,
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
    insideScreen: boolean,
    canShoot: boolean,
    minTelegraph: number,
    projectiles: ProjectileSystem,
  ): void {
    // Periodic crouch-burst stance while running-and-gunning like classic Contra!
    e.crouching = e.grounded && e.telegraphTicks > 0 && e.animTicks % 2 === 0;
    e.vx = e.crouching ? 0 : -62 * speedScale;
    e.facing = e.aimDirX >= 0 ? 1 : -1;
    e.x += e.vx * fixedDt;

    const prevY = e.y;
    e.vy = Math.min(e.vy + 640 * fixedDt, 280);
    const nextY = e.y + e.vy * fixedDt;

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
      if (e.grounded) {
        e.grounded = false;
        if (e.animTicks % 2 === 0) e.vy = -142;
      }
      e.y = nextY;
    }

    // Contra-style dynamic 8-way shooting while running, crouching, or mid-air!
    if (insideScreen) {
      if (e.telegraphTicks > 0) {
        e.telegraphTicks -= 1;
        if (e.telegraphTicks === 0 && canShoot) {
          const spd = 114 * speedScale;
          const oy = e.crouching ? e.y - 10 : e.y - 16;
          projectiles.spawnEnemyBullet('SNIPER', e.x + e.aimDirX * 10, oy + e.aimDirY * 10, e.aimDirX * spd, e.aimDirY * spd, 0, 3);
          e.fireCooldown = Math.max(58, Math.round(125 / speedScale));
        }
      } else {
        e.fireCooldown -= 1;
        if (e.fireCooldown <= 0) e.telegraphTicks = minTelegraph;
      }
    }

    for (const water of level.waterZones) {
      if (e.x >= water.x && e.x <= water.x + water.w && e.y >= water.y + 4) {
        particles.spawnWaterSplash(e.x, water.y, 6);
        audio.onSplash();
        e.alive = false;
        return;
      }
    }
  }

  private updateRifleman(
    e: EnemyEntity,
    speedScale: number,
    insideScreen: boolean,
    canShoot: boolean,
    minTelegraph: number,
    playerX: number,
    projectiles: ProjectileSystem,
  ): void {
    e.facing = playerX < e.x ? -1 : 1;
    e.crouching = e.fireCooldown > 35 && e.fireCooldown < 72;
    if (!insideScreen) return;

    // Periodic telegraphed enemy grenade toss if player is nearby
    e.grenadeCooldown -= 1;
    if (e.grenadeCooldown <= 0 && Math.abs(playerX - e.x) < 190 && canShoot) {
      e.grenadeCooldown = 260;
      const dir = playerX < e.x ? -1 : 1;
      projectiles.spawnEnemyBullet('ENEMY_GRENADE', e.x + dir * 6, e.y - 18, dir * 110, -155, 360, 4);
    }

    if (e.burstRemaining > 0) {
      e.burstSpacing -= 1;
      if (e.burstSpacing <= 0) {
        if (canShoot) {
          const spd = 118 * speedScale;
          projectiles.spawnEnemyBullet('SNIPER', e.x + e.aimDirX * 10, e.y - 15 + e.aimDirY * 10, e.aimDirX * spd, e.aimDirY * spd, 0, 3);
        }
        e.burstRemaining -= 1;
        e.burstSpacing = Math.max(8, Math.round(13 / speedScale));
        if (e.burstRemaining === 0) e.fireCooldown = Math.max(60, Math.round(115 / speedScale));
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
    if (e.fireCooldown <= 0) e.telegraphTicks = minTelegraph;
  }

  private updateHeavy(
    e: EnemyEntity,
    fixedDt: number,
    speedScale: number,
    level: LevelData,
    insideScreen: boolean,
    canShoot: boolean,
    minTelegraph: number,
    playerX: number,
    projectiles: ProjectileSystem,
  ): void {
    e.facing = playerX < e.x ? -1 : 1;
    // Slow advancing Riot Shield trooper
    if (Math.abs(playerX - e.x) > 58) {
      e.x += e.facing * 22 * speedScale * fixedDt;
    }
    for (const solid of level.solids) {
      if (e.x >= solid.x && e.x <= solid.x + solid.w && e.y >= solid.y - 8 && e.y <= solid.y + 8) {
        e.y = solid.y;
        break;
      }
    }

    if (!insideScreen) return;
    if (e.telegraphTicks > 0) {
      e.telegraphTicks -= 1;
      if (e.telegraphTicks === 0 && canShoot) {
        // Sustained 3-way Contra bullet fan!
        const base = Math.atan2(e.aimDirY, e.aimDirX);
        const spd = 112 * speedScale;
        for (const deg of [-16, 0, 16]) {
          const rad = base + (deg * Math.PI) / 180;
          projectiles.spawnEnemyBullet('TURRET', e.x + Math.cos(rad) * 12, e.y - 16 + Math.sin(rad) * 12, Math.cos(rad) * spd, Math.sin(rad) * spd, 0, 3);
        }
        e.fireCooldown = Math.max(68, Math.round(125 / speedScale));
      }
      return;
    }
    e.fireCooldown -= 1;
    if (e.fireCooldown <= 0) e.telegraphTicks = minTelegraph + 4;
  }

  private updateSniper(
    e: EnemyEntity,
    speedScale: number,
    insideScreen: boolean,
    canShoot: boolean,
    minTelegraph: number,
    playerX: number,
    projectiles: ProjectileSystem,
  ): void {
    e.facing = playerX < e.x ? -1 : 1;
    if (!insideScreen) return;

    if (e.burstRemaining > 0) {
      e.burstSpacing -= 1;
      if (e.burstSpacing <= 0) {
        if (canShoot) {
          const spd = 128 * speedScale;
          projectiles.spawnEnemyBullet('SNIPER', e.x + e.aimDirX * 11, e.y - 16 + e.aimDirY * 11, e.aimDirX * spd, e.aimDirY * spd, 0, 3);
        }
        e.burstRemaining -= 1;
        e.burstSpacing = Math.max(7, Math.round(12 / speedScale));
        if (e.burstRemaining === 0) e.fireCooldown = Math.max(55, Math.round(115 / speedScale));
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
    if (e.fireCooldown <= 0) e.telegraphTicks = minTelegraph;
  }

  private updateTurret(
    e: EnemyEntity,
    speedScale: number,
    insideScreen: boolean,
    canShoot: boolean,
    playerX: number,
    playerY: number,
    projectiles: ProjectileSystem,
  ): void {
    if (!insideScreen) return;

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
    if (e.fireCooldown <= 0 && canShoot) {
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

  private killEnemy(
    e: EnemyEntity,
    camera: Camera,
    particles: ParticleSystem,
    audio: AudioHooks,
    onScore: (points: number) => void,
    onKill?: () => void,
  ): void {
    e.alive = false;
    const isHeavy = e.kind === 'TURRET' || e.kind === 'WALL_CANNON' || e.kind === 'HEAVY';
    const points = isHeavy ? 500 : e.kind === 'SNIPER' || e.kind === 'RIFLEMAN' ? 200 : 100;
    const cx = e.x;
    const cy = e.kind === 'TURRET' || e.kind === 'WALL_CANNON' ? e.y : e.y - 14;

    audio.onExplode(isHeavy ? 'medium' : 'small');
    camera.shake(isHeavy ? 2.6 : 1.2, isHeavy ? 0.16 : 0.08);
    particles.spawnExplosion(cx, cy, isHeavy ? 'medium' : 'small');
    particles.spawnScorePopup(cx, cy - 8, points);
    onScore(points);
    onKill?.();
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

      if (e.kind === 'HEAVY') {
        const flipX = e.facing === -1;
        if (e.flashTicks > 0) {
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(sx - 10, sy - 28, 20, 28);
        } else {
          drawBakedSprite(ctx, this.sniperSprite, sx - 12, sy - 29, flipX);
          // Armored Riot Shield in front of heavy trooper!
          const shX = e.facing === 1 ? sx + 6 : sx - 12;
          ctx.fillStyle = '#08060a';
          ctx.fillRect(shX, sy - 26, 7, 22);
          ctx.fillStyle = '#404c5c';
          ctx.fillRect(shX + 1, sy - 25, 5, 20);
          ctx.fillStyle = '#68d8ff';
          ctx.fillRect(shX + 1, sy - 22, 5, 4); // visor slit
        }
      } else if (e.kind === 'SNIPER' || e.kind === 'RIFLEMAN') {
        const flipX = e.facing === -1;
        const crouchOff = e.crouching ? 6 : 0;
        if (e.flashTicks > 0) {
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(sx - 8, sy - 28 + crouchOff, 16, 28 - crouchOff);
        } else {
          drawBakedSprite(ctx, this.sniperSprite, sx - 12, sy - 29 + crouchOff, flipX);
        }
      } else {
        const frameIdx = Math.floor(e.animTicks / 5) % 4;
        const sprite = this.runnerFrames[frameIdx]!;
        const crouchOff = e.crouching ? 6 : 0;
        drawBakedSprite(ctx, sprite, sx - sprite.width / 2, sy - sprite.height + crouchOff, e.facing === -1);
      }

      // Universal articulated 8-way Contra rifle silhouette on every soldier!
      const gy = e.crouching ? sy - 10 : sy - 16;
      const rx = sx + Math.round(e.aimDirX * 12);
      const ry = gy + Math.round(e.aimDirY * 12);
      ctx.strokeStyle = '#08060a';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(sx, gy);
      ctx.lineTo(rx, ry);
      ctx.stroke();
      ctx.strokeStyle = PALETTE.gunLight;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(sx, gy);
      ctx.lineTo(rx, ry);
      ctx.stroke();
      ctx.lineWidth = 1;

      // High-contrast aim telegraph glint before bursts
      if (e.telegraphTicks > 0 && Math.floor(tickCount / 2) % 2 === 0) {
        ctx.fillStyle = PALETTE.logoYellow;
        ctx.fillRect(rx - 3, ry - 3, 6, 6);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(rx - 1, ry - 1, 2, 2);
      }
    }
  }
}
