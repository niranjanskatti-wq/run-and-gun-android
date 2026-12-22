import type { AudioHooks } from '../audio/AudioHooks';
import type { Camera } from '../core/Camera';
import type { InputSnapshot } from '../core/InputManager';
import type { DifficultyMode } from '../core/Storage';
import type { LevelData } from '../levels/LevelTypes';
import type { CombatDirector } from '../systems/KillstreakSystem';
import type { ParticleSystem } from '../systems/ParticleSystem';
import type { HomingTarget, ProjectileSystem } from '../systems/ProjectileSystem';
import { rectsOverlap, type Facing, type Rect } from './EntityTypes';
import { snapTo8WayVector } from './SoldierAI';

export interface EnemyJetpackTrooper {
  id: string;
  x: number;
  y: number;
  baseY: number;
  vx: number;
  vy: number;
  hp: number;
  maxHp: number;
  alive: boolean;
  spinningOut: boolean;
  spinTicks: number;
  spinRot: number;
  facing: Facing;
  fireCooldown: number;
  telegraphTicks: number;
  flashTicks: number;
  age: number;
}

export interface JetpackPodPickup {
  id: string;
  x: number;
  y: number;
  collected: boolean;
}

const MAX_FUEL = 100;
const THRUST_DRAIN_PER_SEC = 34;
const RECHARGE_PER_SEC = 68;
const DASH_COST = 24;

/**
 * Phase 9 Tactical Exo-Jetpack System:
 * - Hold JUMP while airborne to ignite twin thrusters & fly/hover freely in 8 directions.
 * - Double-tap Left/Right in mid-air for an Afterburner Air-Dash.
 * - Rapidly recharges fuel whenever boots touch solid ground, ledges, or bunker roofs.
 * - Also manages agile Enemy Jetpack Squads (fuel-pack weak point triggers wild corkscrew spin-out!).
 */
export class JetpackSystem {
  enabled = true;
  fuel = MAX_FUEL;
  isThrusting = false;
  dashTicks = 0;
  dashDir: -1 | 0 | 1 = 0;

  private lastTapDir: -1 | 0 | 1 = 0;
  private lastTapTimer = 0;
  private prevMoveX: -1 | 0 | 1 = 0;
  private thrusterAudioCd = 0;
  private squadCooldown = 360;
  private squadSeq = 0;

  readonly enemyTroopers: EnemyJetpackTrooper[] = [];
  pods: JetpackPodPickup[] = [];

  get fuelRatio(): number {
    return Math.max(0, Math.min(1, this.fuel / MAX_FUEL));
  }

  reset(level: LevelData, isStage2: boolean, enabled: boolean): void {
    this.enabled = enabled;
    this.fuel = MAX_FUEL;
    this.isThrusting = false;
    this.dashTicks = 0;
    this.dashDir = 0;
    this.lastTapDir = 0;
    this.lastTapTimer = 0;
    this.prevMoveX = 0;
    this.enemyTroopers.length = 0;
    this.squadCooldown = isStage2 ? 240 : 380;
    this.squadSeq = 0;

    // Place glowing Jetpack Supply Pods across both stages
    this.pods = [
      { id: 'jp-1', x: isStage2 ? 320 : 280, y: isStage2 ? 172 : 112, collected: false },
      { id: 'jp-2', x: isStage2 ? 1920 : 1520, y: isStage2 ? 148 : 132, collected: false },
      { id: 'jp-3', x: Math.max(1200, (level.bossLockTriggerX ?? level.width) - 420), y: isStage2 ? 156 : 116, collected: false },
    ];
  }

  updatePlayerJetpack(
    fixedDt: number,
    input: InputSnapshot,
    grounded: boolean,
    inWater: boolean,
    playerHurtbox: Rect,
    particles: ParticleSystem,
    audio: AudioHooks,
  ): { overrideVx: number | null; overrideVy: number | null } {
    if (this.lastTapTimer > 0) this.lastTapTimer -= 1;
    if (this.thrusterAudioCd > 0) this.thrusterAudioCd -= 1;

    // Collect Jetpack Supply Pods (unlocks jetpack + refills 100% fuel!)
    for (const pod of this.pods) {
      if (pod.collected) continue;
      if (rectsOverlap(playerHurtbox, { x: pod.x - 10, y: pod.y - 12, w: 20, h: 20 })) {
        pod.collected = true;
        this.enabled = true;
        this.fuel = MAX_FUEL;
        audio.onPickup('B');
        particles.spawnLabelPopup(pod.x, pod.y - 14, 'JETPACK!', '#58f0ff');
      }
    }

    // Detect double-tap Left/Right for Afterburner Air-Dash
    if (!grounded && !inWater && this.enabled) {
      if (input.moveX !== 0 && input.moveX !== this.prevMoveX) {
        if (input.moveX === this.lastTapDir && this.lastTapTimer > 0 && this.fuel >= DASH_COST) {
          this.dashTicks = 10;
          this.dashDir = input.moveX;
          this.fuel -= DASH_COST;
          this.lastTapTimer = 0;
          audio.onJetFlyby();
        } else {
          this.lastTapDir = input.moveX;
          this.lastTapTimer = 14;
        }
      }
    }
    this.prevMoveX = input.moveX;

    if (grounded || inWater) {
      this.fuel = Math.min(MAX_FUEL, this.fuel + RECHARGE_PER_SEC * fixedDt);
      this.isThrusting = false;
      this.dashTicks = 0;
      return { overrideVx: null, overrideVy: null };
    }

    if (!this.enabled) {
      this.isThrusting = false;
      return { overrideVx: null, overrideVy: null };
    }

    if (this.dashTicks > 0) {
      this.dashTicks -= 1;
      particles.spawnTrailPuff(
        playerHurtbox.x + playerHurtbox.w / 2 - this.dashDir * 8,
        playerHurtbox.y + playerHurtbox.h * 0.55,
        '#78f4ff',
        5,
      );
      return { overrideVx: this.dashDir * 245, overrideVy: -15 };
    }

    // Hold JUMP while airborne to fly/hover freely in 8 directions!
    if (input.jumpHeld && this.fuel > 1) {
      this.isThrusting = true;
      this.fuel = Math.max(0, this.fuel - THRUST_DRAIN_PER_SEC * fixedDt);
      const vx = input.moveX * 142;
      const vy = input.moveY < 0 ? -128 : input.moveY > 0 ? 45 : -24;

      if (this.thrusterAudioCd === 0) {
        this.thrusterAudioCd = 5;
        audio.onJetpackThrust();
      }
      const cx = playerHurtbox.x + playerHurtbox.w / 2;
      const by = playerHurtbox.y + playerHurtbox.h;
      particles.spawnTrailPuff(cx - 5, by - 6, '#ffe078', 3);
      particles.spawnTrailPuff(cx + 5, by - 6, '#78e8ff', 3);
      return { overrideVx: vx, overrideVy: vy };
    }

    this.isThrusting = false;
    return { overrideVx: null, overrideVy: null };
  }

  spawnSquad(camera: Camera, count = 3): void {
    for (let i = 0; i < count; i++) {
      this.squadSeq += 1;
      const baseY = 44 + (i % 3) * 28;
      this.enemyTroopers.push({
        id: `jp-enemy-${this.squadSeq}`,
        x: camera.rightEdge + 24 + i * 26,
        y: baseY,
        baseY,
        vx: -78,
        vy: 0,
        hp: 3,
        maxHp: 3,
        alive: true,
        spinningOut: false,
        spinTicks: 0,
        spinRot: 0,
        facing: -1,
        fireCooldown: 55 + i * 24,
        telegraphTicks: 0,
        flashTicks: 0,
        age: i * 18,
      });
    }
  }

  appendHomingTargets(out: HomingTarget[]): void {
    for (const t of this.enemyTroopers) {
      if (!t.alive || t.spinningOut) continue;
      out.push({ id: t.id, x: t.x, y: t.y, priority: 4, aerial: true });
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
    onKill: () => void,
  ): void {
    for (const t of this.enemyTroopers) {
      if (!t.alive || t.spinningOut) continue;
      if (Math.hypot(t.x - x, t.y - y) <= radius + 12) {
        this.damageTrooper(t, damage, camera, particles, audio, onScore, onKill);
      }
    }
  }

  private damageTrooper(
    t: EnemyJetpackTrooper,
    dmg: number,
    camera: Camera,
    particles: ParticleSystem,
    audio: AudioHooks,
    onScore: (points: number) => void,
    onKill: () => void,
  ): void {
    t.hp -= dmg;
    t.flashTicks = 2;
    if (t.hp <= 0) {
      // Tactical fuel-pack hit triggers wild corkscrew spin-out crash!
      t.spinningOut = true;
      t.spinTicks = 44;
      t.vx = (t.facing === -1 ? 1 : -1) * 95;
      t.vy = -85;
      audio.onExplode('small');
      particles.spawnExplosion(t.x, t.y, 'small');
      particles.spawnScorePopup(t.x, t.y - 10, 450);
      onScore(450);
      onKill();
      camera.shake(1.8, 0.12);
    } else {
      audio.onHitArmor();
      particles.spawnArmorSpark(t.x, t.y);
    }
  }

  updateEnemies(
    fixedDt: number,
    loopNumber: number,
    difficulty: DifficultyMode,
    director: CombatDirector,
    camera: Camera,
    playerX: number,
    playerY: number,
    playerHurtbox: Rect,
    barrierActive: boolean,
    projectiles: ProjectileSystem,
    particles: ParticleSystem,
    audio: AudioHooks,
    onPlayerHit: () => void,
    onScore: (points: number) => void,
    onKill: () => void,
  ): void {
    if (!camera.isBossLocked && camera.x > 300) {
      this.squadCooldown -= 1;
      if (this.squadCooldown <= 0 && this.enemyTroopers.length < 3) {
        this.squadCooldown = Math.max(300, 560 - (loopNumber - 1) * 65);
        this.spawnSquad(camera, difficulty === 'VETERAN' ? 3 : 2);
      }
    }

    for (const t of this.enemyTroopers) {
      if (!t.alive) continue;
      t.age += 1;
      if (t.flashTicks > 0) t.flashTicks -= 1;

      if (t.spinningOut) {
        t.spinTicks -= 1;
        t.spinRot += 0.65;
        t.vy = Math.min(t.vy + 340 * fixedDt, 240);
        t.x += t.vx * fixedDt;
        t.y += t.vy * fixedDt;
        if (t.spinTicks % 2 === 0) particles.spawnTrailPuff(t.x, t.y, '#ff8828', 4);
        if (t.spinTicks <= 0 || t.y > 205) {
          t.alive = false;
          audio.onExplode('medium');
          camera.shake(3.0, 0.18);
          particles.spawnExplosion(t.x, t.y, 'medium');
        }
        continue;
      }

      // Swoop & hover formation strafing
      t.x += t.vx * fixedDt;
      if (t.x < camera.leftEdge + 68) t.vx = 68;
      else if (t.x > camera.rightEdge - 48) t.vx = -72;
      t.y = t.baseY + Math.sin(t.age * 0.06) * 20;
      t.facing = playerX < t.x ? -1 : 1;

      // Contra-style 8-way aerial bursts
      if (t.x > camera.leftEdge + 12 && t.x < camera.rightEdge - 12) {
        if (t.telegraphTicks > 0) {
          t.telegraphTicks -= 1;
          if (t.telegraphTicks === 0 && director.canFire(projectiles.countActiveEnemyBullets(), difficulty)) {
            const v = snapTo8WayVector(playerX - t.x, playerY - t.y);
            const spd = 122 + (loopNumber - 1) * 18;
            projectiles.spawnEnemyBullet('SNIPER', t.x + v.x * 10, t.y + v.y * 10, v.x * spd, v.y * spd, 0, 3);
            t.fireCooldown = Math.max(60, 108 - (loopNumber - 1) * 16);
          }
        } else {
          t.fireCooldown -= 1;
          if (t.fireCooldown <= 0) t.telegraphTicks = director.getMinTelegraphTicks(difficulty);
        }
      }

      // Player bullets vs Enemy Jetpack Trooper
      const tRect: Rect = { x: t.x - 10, y: t.y - 14, w: 20, h: 28 };
      for (const b of projectiles.playerBullets) {
        if (!b.active || b.kind === 'ALLIED') continue;
        if (b.piercing && b.lastHitId === t.id) continue;
        if (!rectsOverlap(projectiles.getBulletRect(b.x, b.y, b.radius), tRect)) continue;
        if (b.piercing) b.lastHitId = t.id;
        else b.active = false;
        this.damageTrooper(t, b.damage, camera, particles, audio, onScore, onKill);
        if (t.spinningOut) break;
      }

      if (!t.spinningOut && rectsOverlap(tRect, playerHurtbox)) {
        if (barrierActive) {
          this.damageTrooper(t, 99, camera, particles, audio, onScore, onKill);
        } else {
          onPlayerHit();
        }
      }
    }

    for (let i = this.enemyTroopers.length - 1; i >= 0; i--) {
      if (!this.enemyTroopers[i]!.alive) this.enemyTroopers.splice(i, 1);
    }
  }

  render(ctx: CanvasRenderingContext2D, camera: Camera, tickCount: number): void {
    // Glowing Jetpack Supply Pods
    for (const pod of this.pods) {
      if (pod.collected) continue;
      const sx = camera.worldToScreenX(pod.x);
      const sy = camera.worldToScreenY(pod.y + Math.sin(tickCount * 0.08) * 3);
      if (sx < -20 || sx > camera.width + 20) continue;
      ctx.fillStyle = '#08060a';
      ctx.fillRect(sx - 9, sy - 9, 18, 18);
      ctx.fillStyle = '#204868';
      ctx.fillRect(sx - 8, sy - 8, 16, 16);
      ctx.fillStyle = '#58f0ff';
      ctx.fillRect(sx - 6, sy - 6, 4, 12);
      ctx.fillRect(sx + 2, sy - 6, 4, 12);
      ctx.fillStyle = tickCount % 6 < 3 ? '#fff060' : '#ff6820';
      ctx.fillRect(sx - 5, sy + 6, 2, 3);
      ctx.fillRect(sx + 3, sy + 6, 2, 3);
    }

    // Enemy Jetpack Troopers
    for (const t of this.enemyTroopers) {
      const sx = camera.worldToScreenX(t.x);
      const sy = camera.worldToScreenY(t.y);
      if (sx < -28 || sx > camera.width + 28) continue;

      ctx.save();
      ctx.translate(sx, sy);
      if (t.spinningOut) ctx.rotate(t.spinRot);
      if (t.facing === -1) ctx.scale(-1, 1);

      // Dual jetpack nozzles + flame
      ctx.fillStyle = '#485260';
      ctx.fillRect(-10, -8, 6, 12);
      ctx.fillStyle = '#ff9820';
      ctx.fillRect(-9, 4, 4, 4 + (tickCount % 3) * 2);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(-8, 4, 2, 3);

      // Armored aerial commando silhouette
      ctx.fillStyle = t.flashTicks > 0 ? '#ffffff' : '#08060a';
      ctx.fillRect(-5, -13, 11, 24);
      if (t.flashTicks === 0) {
        ctx.fillStyle = '#e02828';
        ctx.fillRect(-4, -12, 9, 11);
        ctx.fillStyle = '#58e8ff'; // visor
        ctx.fillRect(1, -10, 4, 3);
        ctx.fillStyle = '#28303c';
        ctx.fillRect(-3, -1, 7, 9);
        ctx.fillStyle = '#eef4ff';
        ctx.fillRect(-3, 8, 7, 3);
        ctx.fillStyle = '#7c8698';
        ctx.fillRect(3, -3, 9, 3); // aerial rifle
      }

      // Aim glint telegraph
      if (t.telegraphTicks > 0 && tickCount % 4 < 2) {
        ctx.fillStyle = '#ffe058';
        ctx.fillRect(11, -5, 5, 5);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(12, -4, 3, 3);
      }

      ctx.restore();
    }
  }
}
