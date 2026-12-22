import type { AudioHooks } from '../audio/AudioHooks';
import type { Camera } from '../core/Camera';
import { PALETTE } from '../rendering/Palette';
import type { ParticleSystem } from '../systems/ParticleSystem';
import type { ProjectileSystem } from '../systems/ProjectileSystem';
import type { EnemySystem } from './Enemies';
import { rectsOverlap, type Rect } from './EntityTypes';

export interface BossCannonPart {
  id: string;
  x: number;
  y: number;
  hp: number;
  maxHp: number;
  alive: boolean;
  flashTicks: number;
  fireCooldown: number;
  aimAngle: number;
}

export interface BossClearBonus {
  stageBonus: number;
  noDeathBonus: number;
  cannonsBonus: number;
  livesBonus: number;
  totalBonus: number;
}

export type BossPhase = 'DORMANT' | 'ACTIVE' | 'DYING' | 'DEFEATED';

/**
 * Stage 1 Boss: Jungle Defense Fortress.
 * Multi-part armored bunker with an upper sniper parapet, twin destructible rotating
 * plasma cannons, an armored pulsing core reactor weak point, and a 2.5s chain-reaction finale.
 */
export class BossFortress {
  phase: BossPhase = 'DORMANT';
  coreX = 3696;
  coreY = 166;
  coreHp = 34;
  coreMaxHp = 34;
  coreFlashTicks = 0;

  cannons: BossCannonPart[] = [];
  dyingTicks = 0;
  private sniperRespawnTicks = 90;
  private sniperSeq = 0;
  private missileBarrageCooldown = 140;
  private totalCannonsDestroyed = 0;
  private seed = 0x9e3779b9;

  reset(loopNumber: number): void {
    const scale = 1 + (loopNumber - 1) * 0.35;
    this.phase = 'DORMANT';
    this.coreMaxHp = Math.round(38 * scale);
    this.coreHp = this.coreMaxHp;
    this.coreFlashTicks = 0;
    this.dyingTicks = 0;
    this.sniperRespawnTicks = 55;
    this.sniperSeq = 0;
    this.missileBarrageCooldown = Math.max(95, 165 - (loopNumber - 1) * 20);
    this.totalCannonsDestroyed = 0;

    const cannonHp = Math.round(14 * scale);
    this.cannons = [
      {
        id: 'boss-cannon-upper',
        x: 3632,
        y: 112,
        hp: cannonHp,
        maxHp: cannonHp,
        alive: true,
        flashTicks: 0,
        fireCooldown: 60,
        aimAngle: Math.PI,
      },
      {
        id: 'boss-cannon-lower',
        x: 3632,
        y: 146,
        hp: cannonHp,
        maxHp: cannonHp,
        alive: true,
        flashTicks: 0,
        fireCooldown: 105,
        aimAngle: Math.PI,
      },
    ];
  }

  appendHomingTargets(out: { id: string; x: number; y: number; priority: number }[]): void {
    if (this.phase !== 'ACTIVE') return;
    for (const c of this.cannons) {
      if (c.alive) out.push({ id: c.id, x: c.x, y: c.y, priority: 4 });
    }
    out.push({ id: 'boss-core', x: this.coreX, y: this.coreY, priority: 5 });
  }

  applySplashDamage(
    x: number,
    y: number,
    radius: number,
    damage: number,
    camera: Camera,
    enemies: EnemySystem,
    projectiles: ProjectileSystem,
    particles: ParticleSystem,
    audio: AudioHooks,
    onScore: (pts: number) => void,
    onCoreDestroyed: () => void,
  ): void {
    if (this.phase !== 'ACTIVE') return;
    for (const c of this.cannons) {
      if (!c.alive) continue;
      if (Math.hypot(c.x - x, c.y - y) <= radius + 14) {
        c.hp -= damage;
        c.flashTicks = 2;
        if (c.hp <= 0) {
          c.alive = false;
          this.totalCannonsDestroyed += 1;
          audio.onExplode('large');
          camera.shake(4.0, 0.25);
          particles.spawnExplosion(c.x, c.y, 'large');
          particles.spawnScorePopup(c.x - 6, c.y - 12, 1000);
          onScore(1000);
        }
      }
    }
    if (Math.hypot(this.coreX - x, this.coreY - y) <= radius + 18) {
      this.coreHp -= damage;
      this.coreFlashTicks = 2;
      if (this.coreHp <= 0) {
        this.coreHp = 0;
        this.phase = 'DYING';
        this.dyingTicks = 0;
        projectiles.clearEnemyBullets();
        for (const e of enemies.enemies) {
          if (e.alive && e.id.startsWith('boss-sniper-')) {
            e.alive = false;
            particles.spawnExplosion(e.x, e.y - 12, 'small');
          }
        }
        particles.spawnExplosion(this.coreX, this.coreY, 'large');
        particles.spawnScorePopup(this.coreX - 10, this.coreY - 20, 5000);
        audio.onExplode('large');
        camera.shake(6.0, 0.4);
        onScore(5000);
        onCoreDestroyed();
      }
    }
  }

  private rand(): number {
    this.seed = (this.seed * 1664525 + 1013904223) >>> 0;
    return this.seed / 0xffffffff;
  }

  getBonusBreakdown(diedDuringStage: boolean, livesRemaining: number): BossClearBonus {
    const stageBonus = 5000;
    const noDeathBonus = diedDuringStage ? 0 : 3000;
    const cannonsBonus = this.totalCannonsDestroyed * 1000;
    const livesBonus = livesRemaining * 500;
    return {
      stageBonus,
      noDeathBonus,
      cannonsBonus,
      livesBonus,
      totalBonus: stageBonus + noDeathBonus + cannonsBonus + livesBonus,
    };
  }

  activate(audio: AudioHooks, enemies: EnemySystem): void {
    if (this.phase !== 'DORMANT') return;
    this.phase = 'ACTIVE';
    audio.onBossStart();
    // Spawn initial parapet sniper defender
    this.sniperSeq += 1;
    enemies.spawnParapetSniper(3660, 72, this.sniperSeq);
  }

  /**
   * Returns `'VICTORY_FINISHED'` once the 2.5-second (150 tick) destruction sequence ends.
   */
  update(
    loopNumber: number,
    camera: Camera,
    playerX: number,
    playerY: number,
    enemies: EnemySystem,
    projectiles: ProjectileSystem,
    particles: ParticleSystem,
    audio: AudioHooks,
    onScore: (points: number) => void,
    onCoreDestroyed: () => void,
  ): 'RUNNING' | 'VICTORY_FINISHED' {
    if (this.phase === 'DORMANT') {
      if (camera.isBossLocked) {
        this.activate(audio, enemies);
      }
      return 'RUNNING';
    }

    if (this.phase === 'DEFEATED') {
      return 'VICTORY_FINISHED';
    }

    if (this.phase === 'DYING') {
      this.dyingTicks += 1;
      // 2.5-second chain-reaction explosion finale (150 ticks @ 60Hz)
      if (this.dyingTicks % 8 === 0) {
        const ex = 3616 + this.rand() * 145;
        const ey = 66 + this.rand() * 116;
        const isBig = this.dyingTicks % 16 === 0;
        particles.spawnExplosion(ex, ey, isBig ? 'large' : 'medium');
        audio.onExplode(isBig ? 'large' : 'medium');
        camera.shake(isBig ? 5.2 : 3.2, 0.24);
      }

      if (this.dyingTicks >= 150) {
        this.phase = 'DEFEATED';
        audio.onBossClear();
        return 'VICTORY_FINISHED';
      }
      return 'RUNNING';
    }

    // === ACTIVE BOSS FIGHT ===
    const speedScale = 1 + (loopNumber - 1) * 0.24;
    if (this.coreFlashTicks > 0) this.coreFlashTicks -= 1;

    // Periodic parapet sniper respawn so upper pressure stays lively
    const hasParapetSniper = enemies.enemies.some(
      (e) => e.alive && e.id.startsWith('boss-sniper-'),
    );
    if (!hasParapetSniper) {
      this.sniperRespawnTicks -= 1;
      if (this.sniperRespawnTicks <= 0) {
        this.sniperSeq += 1;
        enemies.spawnParapetSniper(3660, 72, this.sniperSeq);
        this.sniperRespawnTicks = Math.max(120, 210 - (loopNumber - 1) * 28);
      }
    }

    // Periodic Fortress Missile Barrage (smoky rockets arching across arena)
    this.missileBarrageCooldown -= 1;
    if (this.missileBarrageCooldown <= 0) {
      this.missileBarrageCooldown = Math.max(95, Math.round(165 / speedScale));
      for (let i = 0; i < 2; i++) {
        projectiles.spawnEnemyBullet(
          'ROCKET',
          3642,
          82 + i * 18,
          (-105 - i * 28) * speedScale,
          -20 + i * 24,
          48,
          4,
        );
      }
      particles.spawnTrailPuff(3642, 92, '#ffffff', 5);
    }

    // 1. Twin Rotating Plasma Cannons
    for (const cannon of this.cannons) {
      if (!cannon.alive) continue;
      if (cannon.flashTicks > 0) cannon.flashTicks -= 1;

      const targetAngle = Math.atan2(playerY - cannon.y, playerX - cannon.x);
      cannon.aimAngle += (targetAngle - cannon.aimAngle) * 0.08;

      cannon.fireCooldown -= 1;
      if (cannon.fireCooldown <= 0) {
        // Arcing glowing red plasma energy orbs toward player
        const vx = Math.max(-165, Math.min(-72, (playerX - cannon.x) * 0.72)) * speedScale;
        const vy = -72 - this.rand() * 36;
        projectiles.spawnEnemyBullet('PLASMA', cannon.x - 12, cannon.y, vx, vy, 130, 5);
        cannon.fireCooldown = Math.max(54, Math.round(108 / speedScale));
      }

      const cRect: Rect = { x: cannon.x - 12, y: cannon.y - 11, w: 24, h: 22 };
      for (const bullet of projectiles.playerBullets) {
        if (!bullet.active) continue;
        if (bullet.piercing && bullet.lastHitId === cannon.id) continue;
        const bRect = projectiles.getBulletRect(bullet.x, bullet.y, bullet.radius);
        if (!rectsOverlap(bRect, cRect)) continue;

        cannon.hp -= bullet.damage;
        cannon.flashTicks = 2;
        if (bullet.piercing) bullet.lastHitId = cannon.id;
        else bullet.active = false;

        if (cannon.hp <= 0) {
          cannon.alive = false;
          this.totalCannonsDestroyed += 1;
          audio.onExplode('large');
          camera.shake(4.0, 0.25);
          particles.spawnExplosion(cannon.x, cannon.y, 'large');
          particles.spawnScorePopup(cannon.x - 6, cannon.y - 12, 1000);
          onScore(1000);
          break;
        } else {
          audio.onHitArmor();
          particles.spawnArmorSpark(bullet.x, bullet.y);
        }
      }
    }

    // 2. Armored Core Reactor (Base Weak Point)
    const coreRect: Rect = { x: this.coreX - 18, y: this.coreY - 16, w: 36, h: 32 };
    for (const bullet of projectiles.playerBullets) {
      if (!bullet.active) continue;
      if (bullet.piercing && bullet.lastHitId === 'boss-core') continue;
      const bRect = projectiles.getBulletRect(bullet.x, bullet.y, bullet.radius);
      if (!rectsOverlap(bRect, coreRect)) continue;

      this.coreHp -= bullet.damage;
      this.coreFlashTicks = 2;
      if (bullet.piercing) bullet.lastHitId = 'boss-core';
      else bullet.active = false;

      if (this.coreHp <= 0) {
        this.coreHp = 0;
        this.phase = 'DYING';
        this.dyingTicks = 0;
        projectiles.clearEnemyBullets();
        // Defeat any lingering parapet snipers cleanly
        for (const e of enemies.enemies) {
          if (e.alive && e.id.startsWith('boss-sniper-')) {
            e.alive = false;
            particles.spawnExplosion(e.x, e.y - 12, 'small');
          }
        }
        particles.spawnExplosion(this.coreX, this.coreY, 'large');
        particles.spawnScorePopup(this.coreX - 10, this.coreY - 20, 5000);
        audio.onExplode('large');
        camera.shake(6.0, 0.4);
        onScore(5000);
        onCoreDestroyed();
        break;
      } else {
        audio.onHitArmor();
        particles.spawnArmorSpark(bullet.x, bullet.y);
      }
    }

    return 'RUNNING';
  }

  render(ctx: CanvasRenderingContext2D, camera: Camera, tickCount: number): void {
    const wallX = camera.worldToScreenX(3620);
    if (wallX > 440) return;

    // Steel upper parapet deck where boss sniper fires
    const parapetX = camera.worldToScreenX(3634);
    const parapetY = camera.worldToScreenY(72);
    ctx.fillStyle = PALETTE.fortBright;
    ctx.fillRect(parapetX, parapetY, 64, 3);
    ctx.fillStyle = PALETTE.fortMid;
    ctx.fillRect(parapetX, parapetY + 3, 64, 7);
    ctx.fillStyle = PALETTE.fortDark;
    ctx.fillRect(parapetX, parapetY + 10, 64, 3);

    // Subtle battle-damage flicker during DYING sequence
    const scorched = this.phase === 'DYING' || this.phase === 'DEFEATED';

    // Twin Plasma Cannons
    for (const cannon of this.cannons) {
      const cx = camera.worldToScreenX(cannon.x);
      const cy = camera.worldToScreenY(cannon.y);

      if (!cannon.alive) {
        // Smoking destroyed socket crater
        ctx.fillStyle = '#000000';
        ctx.fillRect(cx - 10, cy - 10, 20, 20);
        ctx.fillStyle = PALETTE.mtnCharcoal;
        ctx.fillRect(cx - 8, cy - 8, 16, 16);
        continue;
      }

      if (cannon.flashTicks > 0) {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(cx - 12, cy - 11, 24, 22);
      } else {
        ctx.fillStyle = '#000000';
        ctx.fillRect(cx - 13, cy - 12, 26, 24);
        ctx.fillStyle = PALETTE.fortMid;
        ctx.fillRect(cx - 12, cy - 11, 24, 22);
        ctx.fillStyle = PALETTE.fortLight;
        ctx.fillRect(cx - 11, cy - 10, 22, 6);
        ctx.fillStyle = PALETTE.falconDark;
        ctx.fillRect(cx - 7, cy - 5, 14, 10);
        ctx.fillStyle = PALETTE.falconBright;
        ctx.fillRect(cx - 5, cy - 3, 10, 6);
      }

      // Twin armored plasma barrel
      const bx = Math.round(cx + Math.cos(cannon.aimAngle) * 10);
      const by = Math.round(cy + Math.sin(cannon.aimAngle) * 8);
      ctx.fillStyle = '#000000';
      ctx.fillRect(bx - 5, by - 4, 10, 8);
      ctx.fillStyle = cannon.flashTicks > 0 ? '#ffffff' : PALETTE.podLight;
      ctx.fillRect(bx - 4, by - 3, 8, 6);
      ctx.fillStyle = PALETTE.bandBright;
      ctx.fillRect(bx - 3, by - 1, 3, 2);
    }

    // Armored Core Reactor Weak Point
    const rx = camera.worldToScreenX(this.coreX);
    const ry = camera.worldToScreenY(this.coreY);

    ctx.fillStyle = '#000000';
    ctx.fillRect(rx - 22, ry - 20, 44, 40);
    ctx.fillStyle = scorched ? PALETTE.mtnCharcoal : PALETTE.fortMid;
    ctx.fillRect(rx - 20, ry - 18, 40, 36);
    ctx.fillStyle = PALETTE.fortBright;
    ctx.fillRect(rx - 20, ry - 18, 40, 3);
    ctx.fillRect(rx - 20, ry + 15, 40, 3);

    if (scorched) {
      ctx.fillStyle = '#000000';
      ctx.fillRect(rx - 14, ry - 12, 28, 24);
      ctx.fillStyle = PALETTE.mtnCharcoal;
      ctx.fillRect(rx - 10, ry - 8, 20, 16);
      return;
    }

    if (this.coreFlashTicks > 0) {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(rx - 15, ry - 13, 30, 26);
    } else {
      const pulse = Math.floor(tickCount / 4) % 3;
      const coreOuter = pulse === 0 ? PALETTE.bandBright : pulse === 1 ? PALETTE.logoOrange : PALETTE.logoRed;
      const coreInner = pulse === 0 ? '#ffffff' : PALETTE.logoYellow;
      ctx.fillStyle = '#000000';
      ctx.fillRect(rx - 16, ry - 14, 32, 28);
      ctx.fillStyle = coreOuter;
      ctx.fillRect(rx - 14, ry - 12, 28, 24);
      ctx.fillStyle = PALETTE.logoOrange;
      ctx.fillRect(rx - 10, ry - 8, 20, 16);
      ctx.fillStyle = coreInner;
      ctx.fillRect(rx - 6, ry - 5, 12, 10);
    }

    // Compact boss health bar along top center when battle is active
    if (this.phase === 'ACTIVE') {
      const barW = 104;
      const barX = 161;
      const barY = 8;
      const fillW = Math.max(0, Math.round((this.coreHp / this.coreMaxHp) * (barW - 4)));
      ctx.fillStyle = '#000000';
      ctx.fillRect(barX, barY, barW, 8);
      ctx.fillStyle = PALETTE.fortLight;
      ctx.fillRect(barX + 1, barY + 1, barW - 2, 6);
      ctx.fillStyle = '#180000';
      ctx.fillRect(barX + 2, barY + 2, barW - 4, 4);
      ctx.fillStyle = PALETTE.bandBright;
      ctx.fillRect(barX + 2, barY + 2, fillW, 4);
      ctx.fillStyle = PALETTE.logoYellow;
      ctx.fillRect(barX + 2, barY + 2, fillW, 1);
    }
  }
}
