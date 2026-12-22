import type { AudioHooks } from '../audio/AudioHooks';
import type { Camera } from '../core/Camera';
import type { ParticleSystem } from '../systems/ParticleSystem';
import type { HomingTarget, ProjectileSystem } from '../systems/ProjectileSystem';
import type { BossClearBonus } from './BossFortress';
import { rectsOverlap, type Rect } from './EntityTypes';

/**
 * Stage 2 Final Boss — "IRON TITAN" Armored Command Gunship Dreadnought:
 * - Massive hovering twin-rotor assault fortress over the coastal sea-wall.
 * - Destructible twin rotary cannons, guided missile pods, paratrooper deployment bay,
 *   and exposed armored turbine core that crashes in a cinematic chain-explosion sequence!
 */
export class IronTitanBoss {
  phase: 'IDLE' | 'FIGHTING' | 'DYING' | 'CLEARED' = 'IDLE';
  x = 4340;
  y = 86;
  coreHp = 85;
  coreMaxHp = 85;
  leftCannonHp = 22;
  rightCannonHp = 22;
  flashTicks = 0;

  private age = 0;
  private dyingTicks = 0;
  private cannonTimer = 64;
  private missileTimer = 115;
  private deployTimer = 260;

  reset(loopNumber: number): void {
    const mult = 1 + (loopNumber - 1) * 0.35;
    this.phase = 'IDLE';
    this.x = 4340;
    this.y = 86;
    this.coreMaxHp = Math.round(85 * mult);
    this.coreHp = this.coreMaxHp;
    this.leftCannonHp = Math.round(22 * mult);
    this.rightCannonHp = Math.round(22 * mult);
    this.flashTicks = 0;
    this.age = 0;
    this.dyingTicks = 0;
    this.cannonTimer = 64;
    this.missileTimer = 115;
    this.deployTimer = 260;
  }

  appendHomingTargets(out: HomingTarget[]): void {
    if (this.phase !== 'FIGHTING') return;
    out.push({ id: 'titan-core', x: this.x, y: this.y + 8, priority: 9, aerial: true });
    if (this.leftCannonHp > 0) out.push({ id: 'titan-left', x: this.x - 42, y: this.y + 18, priority: 7, aerial: true });
    if (this.rightCannonHp > 0) out.push({ id: 'titan-right', x: this.x + 36, y: this.y + 18, priority: 7, aerial: true });
  }

  applySplashDamage(
    x: number,
    y: number,
    radius: number,
    damage: number,
    armorMult: number,
    camera: Camera,
    projectiles: ProjectileSystem,
    particles: ParticleSystem,
    audio: AudioHooks,
    onScore: (pts: number) => void,
    onVictory: () => void,
  ): void {
    if (this.phase !== 'FIGHTING') return;
    if (Math.hypot(this.x - x, this.y + 8 - y) <= radius + 34) {
      this.damageCore(damage * armorMult, camera, projectiles, particles, audio, onScore, onVictory);
    }
  }

  private damageCore(
    amount: number,
    camera: Camera,
    projectiles: ProjectileSystem,
    particles: ParticleSystem,
    audio: AudioHooks,
    onScore: (pts: number) => void,
    onVictory: () => void,
  ): void {
    this.coreHp -= amount;
    this.flashTicks = 2;
    if (this.coreHp <= 0) {
      this.coreHp = 0;
      this.phase = 'DYING';
      this.dyingTicks = 175;
      projectiles.clearEnemyBullets();
      audio.onBossClear();
      camera.shake(9.0, 0.8);
      particles.spawnLabelPopup(this.x, this.y - 34, 'IRON TITAN DOWN!', '#ffe058');
      onScore(12000);
      onVictory();
    } else {
      audio.onHitArmor();
    }
  }

  update(
    fixedDt: number,
    loopNumber: number,
    camera: Camera,
    playerX: number,
    playerY: number,
    projectiles: ProjectileSystem,
    particles: ParticleSystem,
    audio: AudioHooks,
    onScore: (pts: number) => void,
    onVictory: () => void,
    onDeployTrooper: (x: number, y: number) => void,
  ): 'NONE' | 'STARTED' | 'CLEARED' {
    if (this.phase === 'IDLE' && camera.isBossLocked) {
      this.phase = 'FIGHTING';
      audio.onBossStart();
      return 'STARTED';
    }
    if (this.phase === 'IDLE' || this.phase === 'CLEARED') return 'NONE';
    if (this.flashTicks > 0) this.flashTicks -= 1;
    this.age += 1;

    if (this.phase === 'DYING') {
      this.dyingTicks -= 1;
      this.y += 22 * fixedDt; // dramatic sinking crash!
      if (this.dyingTicks % 9 === 0) {
        const ox = this.x + ((this.dyingTicks * 17) % 88) - 44;
        const oy = this.y + ((this.dyingTicks * 13) % 36) - 18;
        particles.spawnExplosion(ox, oy, 'large');
        audio.onExplode('large');
        camera.shake(5.5, 0.25);
      }
      if (this.dyingTicks <= 0) {
        this.phase = 'CLEARED';
        return 'CLEARED';
      }
      return 'NONE';
    }

    // Hover menacingly across right side of boss arena
    this.y = 84 + Math.sin(this.age * 0.035) * 18;
    this.x = 4320 + Math.cos(this.age * 0.022) * 38;

    const speedScale = 1 + (loopNumber - 1) * 0.25;

    // Twin rotary cannons
    this.cannonTimer -= 1;
    if (this.cannonTimer <= 0) {
      this.cannonTimer = Math.max(38, Math.round(68 / speedScale));
      if (this.leftCannonHp > 0) {
        const dx = playerX - (this.x - 42);
        const dy = playerY - (this.y + 18);
        const d = Math.hypot(dx, dy) || 1;
        projectiles.spawnEnemyBullet('CHOPPER_MG', this.x - 42, this.y + 18, (dx / d) * 145, (dy / d) * 145);
      }
      if (this.rightCannonHp > 0) {
        const dx = playerX - (this.x + 36);
        const dy = playerY - (this.y + 18);
        const d = Math.hypot(dx, dy) || 1;
        projectiles.spawnEnemyBullet('CHOPPER_MG', this.x + 36, this.y + 18, (dx / d) * 145, (dy / d) * 145);
      }
    }

    // Guided missile pod salvo
    this.missileTimer -= 1;
    if (this.missileTimer <= 0) {
      this.missileTimer = Math.max(76, Math.round(125 / speedScale));
      projectiles.spawnEnemyBullet('MLRS_ROCKET', this.x - 16, this.y + 22, -135, 38, 40, 4);
      projectiles.spawnEnemyBullet('MLRS_ROCKET', this.x + 16, this.y + 22, -110, 62, 30, 4);
    }

    // Paratrooper deployment bay
    this.deployTimer -= 1;
    if (this.deployTimer <= 0) {
      this.deployTimer = 290;
      onDeployTrooper(this.x - 24, 192);
    }

    // Player bullets vs Iron Titan core & twin rotary cannons
    const coreRect: Rect = { x: this.x - 22, y: this.y - 8, w: 44, h: 32 };
    const leftRect: Rect = { x: this.x - 54, y: this.y + 8, w: 24, h: 20 };
    const rightRect: Rect = { x: this.x + 24, y: this.y + 8, w: 24, h: 20 };

    for (const b of projectiles.playerBullets) {
      if (!b.active || b.kind === 'ALLIED') continue;
      if (b.piercing && b.lastHitId === 'titan-hit') continue;
      const br = projectiles.getBulletRect(b.x, b.y, b.radius);

      if (this.leftCannonHp > 0 && rectsOverlap(br, leftRect)) {
        this.leftCannonHp -= b.damage;
        if (b.piercing) b.lastHitId = 'titan-hit';
        else b.active = false;
        particles.spawnArmorSpark(b.x, b.y);
        if (this.leftCannonHp <= 0) {
          particles.spawnExplosion(this.x - 42, this.y + 18, 'large');
          audio.onExplode('large');
          onScore(2000);
        }
        continue;
      }
      if (this.rightCannonHp > 0 && rectsOverlap(br, rightRect)) {
        this.rightCannonHp -= b.damage;
        if (b.piercing) b.lastHitId = 'titan-hit';
        else b.active = false;
        particles.spawnArmorSpark(b.x, b.y);
        if (this.rightCannonHp <= 0) {
          particles.spawnExplosion(this.x + 36, this.y + 18, 'large');
          audio.onExplode('large');
          onScore(2000);
        }
        continue;
      }
      if (rectsOverlap(br, coreRect)) {
        if (b.piercing) b.lastHitId = 'titan-hit';
        else b.active = false;
        this.damageCore(b.damage, camera, projectiles, particles, audio, onScore, onVictory);
        if (this.coreHp <= 0) break;
      }
    }

    return 'NONE';
  }

  computeBonus(diedDuringStage: boolean, livesRemaining: number): BossClearBonus {
    const destroyed = (this.leftCannonHp <= 0 ? 1 : 0) + (this.rightCannonHp <= 0 ? 1 : 0);
    const stageBonus = 10000;
    const noDeathBonus = diedDuringStage ? 0 : 8000;
    const cannonsBonus = destroyed * 2000;
    const livesBonus = livesRemaining * 1500;
    return {
      stageBonus,
      noDeathBonus,
      cannonsBonus,
      livesBonus,
      totalBonus: stageBonus + noDeathBonus + cannonsBonus + livesBonus,
    };
  }

  render(ctx: CanvasRenderingContext2D, camera: Camera, tickCount: number): void {
    if (this.phase === 'IDLE' || this.phase === 'CLEARED') return;
    const sx = camera.worldToScreenX(this.x);
    const sy = camera.worldToScreenY(this.y);
    const flash = this.flashTicks > 0;

    // Massive twin spinning coaxial rotors overhead
    const rLen = 46 + (tickCount % 3 === 0 ? 12 : 0);
    ctx.fillStyle = 'rgba(200, 224, 255, 0.45)';
    ctx.fillRect(sx - rLen - 18, sy - 30, rLen, 3);
    ctx.fillRect(sx + 18, sy - 30, rLen, 3);
    ctx.fillStyle = '#202630';
    ctx.fillRect(sx - 34, sy - 28, 8, 12);
    ctx.fillRect(sx + 26, sy - 28, 8, 12);

    // Dreadnought armored fuselage
    ctx.fillStyle = flash ? '#ffffff' : '#08060a';
    ctx.fillRect(sx - 58, sy - 16, 116, 40);
    if (!flash) {
      ctx.fillStyle = '#2d3544';
      ctx.fillRect(sx - 56, sy - 14, 112, 36);
      ctx.fillStyle = '#4e5b70';
      ctx.fillRect(sx - 52, sy - 14, 104, 10);
      // Tinted armored command cockpit
      ctx.fillStyle = '#58c8ff';
      ctx.fillRect(sx - 48, sy - 8, 22, 10);
      ctx.fillStyle = '#d8f8ff';
      ctx.fillRect(sx - 46, sy - 6, 8, 3);

      // Glowing exposed turbine core (weak point!)
      const pulse = tickCount % 8 < 4;
      ctx.fillStyle = '#08060a';
      ctx.fillRect(sx - 18, sy - 2, 36, 20);
      ctx.fillStyle = pulse ? '#ff3820' : '#ff9018';
      ctx.fillRect(sx - 15, sy + 1, 30, 14);
      ctx.fillStyle = pulse ? '#fff088' : '#ffffff';
      ctx.fillRect(sx - 8, sy + 4, 16, 8);

      // Destructible twin rotary cannons
      if (this.leftCannonHp > 0) {
        ctx.fillStyle = '#606c7e';
        ctx.fillRect(sx - 52, sy + 14, 20, 10);
        ctx.fillStyle = '#181c22';
        ctx.fillRect(sx - 62, sy + 16, 12, 6);
      }
      if (this.rightCannonHp > 0) {
        ctx.fillStyle = '#606c7e';
        ctx.fillRect(sx + 28, sy + 14, 20, 10);
        ctx.fillStyle = '#181c22';
        ctx.fillRect(sx + 16, sy + 16, 12, 6);
      }
    }

    // Boss HP Bar pinned neatly near bottom-center during fight
    if (this.phase === 'FIGHTING') {
      const bw = 180;
      const bx = Math.round(camera.width / 2 - bw / 2);
      const ratio = Math.max(0, this.coreHp / this.coreMaxHp);
      ctx.fillStyle = '#08060a';
      ctx.fillRect(bx - 1, 224, bw + 2, 8);
      ctx.fillStyle = '#ff2828';
      ctx.fillRect(bx, 225, Math.round(bw * ratio), 6);
      ctx.fillStyle = '#ffe058';
      ctx.fillRect(bx, 225, Math.round(bw * ratio), 2);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'bottom';
      ctx.font = 'bold 6px monospace';
      ctx.fillStyle = '#ffffff';
      ctx.fillText('IRON TITAN DREADNOUGHT', camera.width / 2, 223);
      ctx.textAlign = 'left';
    }
  }
}
