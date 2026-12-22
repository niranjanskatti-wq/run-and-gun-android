import type { AudioHooks } from '../audio/AudioHooks';
import type { Camera } from '../core/Camera';
import type { ParticleSystem } from '../systems/ParticleSystem';
import type { HomingTarget, ProjectileSystem } from '../systems/ProjectileSystem';
import { rectsOverlap, type Rect } from './EntityTypes';

/**
 * Stage 2 Mid-Boss — M1A2-Style Heavy Battle Tank:
 * - Rolling multi-part armored tank patrolling the runway tarmac (~2,200px).
 * - Rotating main cannon firing heavy arcing shells (`TANK_SHELL`).
 * - Coaxial machine-gun turret bursts.
 * - Reactive armor plates blow off visually as HP drops below 70% / 40%!
 */
export class BattleTank {
  active = false;
  triggered = false;
  alive = true;
  x = 2280;
  y = 192;
  hp = 64;
  maxHp = 64;
  flashTicks = 0;
  platesRemaining = 3;
  private moveDir: -1 | 1 = -1;
  private cannonCooldown = 78;
  private mgCooldown = 48;
  private barrelAngle = Math.PI;
  private treadPhase = 0;

  reset(loopNumber: number, isStage2: boolean): void {
    this.active = false;
    this.triggered = false;
    this.alive = isStage2;
    this.x = 2280;
    this.y = 192;
    this.maxHp = Math.round(64 * (1 + (loopNumber - 1) * 0.35));
    this.hp = this.maxHp;
    this.flashTicks = 0;
    this.platesRemaining = 3;
    this.moveDir = -1;
    this.cannonCooldown = 78;
    this.mgCooldown = 48;
    this.barrelAngle = Math.PI;
    this.treadPhase = 0;
  }

  appendHomingTargets(out: HomingTarget[]): void {
    if (!this.alive || !this.active) return;
    out.push({ id: 'm1a2-tank', x: this.x + 42, y: this.y - 22, priority: 7 });
  }

  applySplashDamage(
    x: number,
    y: number,
    radius: number,
    damage: number,
    armorMult: number,
    camera: Camera,
    particles: ParticleSystem,
    audio: AudioHooks,
    onScore: (pts: number) => void,
    onKill: () => void,
  ): void {
    if (!this.alive || !this.active) return;
    if (Math.hypot(this.x + 42 - x, this.y - 22 - y) <= radius + 36) {
      this.damage(damage * armorMult, camera, particles, audio, onScore, onKill);
    }
  }

  private damage(
    amount: number,
    camera: Camera,
    particles: ParticleSystem,
    audio: AudioHooks,
    onScore: (pts: number) => void,
    onKill: () => void,
  ): void {
    this.hp -= amount;
    this.flashTicks = 2;

    const ratio = this.hp / this.maxHp;
    const expectedPlates = ratio > 0.7 ? 3 : ratio > 0.4 ? 2 : ratio > 0.15 ? 1 : 0;
    if (expectedPlates < this.platesRemaining) {
      this.platesRemaining = expectedPlates;
      audio.onExplode('medium');
      particles.spawnExplosion(this.x + 20 + expectedPlates * 20, this.y - 20, 'medium');
      particles.spawnLabelPopup(this.x + 42, this.y - 46, 'ARMOR BREAK!', '#ffe058');
      camera.shake(4.0, 0.2);
    }

    if (this.hp <= 0) {
      this.alive = false;
      this.active = false;
      audio.onBunkerCrumble();
      camera.shake(8.0, 0.55);
      particles.spawnExplosion(this.x + 20, this.y - 20, 'large');
      particles.spawnExplosion(this.x + 58, this.y - 26, 'large');
      particles.spawnBridgeFirePillar(this.x + 42, this.y);
      particles.spawnLabelPopup(this.x + 42, this.y - 54, 'TANK DESTROYED +6000', '#ffe058');
      onScore(6000);
      onKill();
    } else {
      audio.onHitArmor();
    }
  }

  update(
    fixedDt: number,
    tickCount: number,
    camera: Camera,
    playerX: number,
    playerY: number,
    playerHurtbox: Rect,
    projectiles: ProjectileSystem,
    particles: ParticleSystem,
    audio: AudioHooks,
    onPlayerHit: () => void,
    onScore: (pts: number) => void,
    onKill: () => void,
  ): void {
    if (!this.alive) return;
    if (!this.triggered && playerX >= 2020) {
      this.triggered = true;
      this.active = true;
    }
    if (!this.active) return;
    if (this.flashTicks > 0) this.flashTicks -= 1;

    // Patrol along runway tarmac slowly
    this.treadPhase += 1;
    this.x += this.moveDir * 24 * fixedDt;
    if (this.x < 2140) this.moveDir = 1;
    else if (this.x > 2340) this.moveDir = -1;

    if (this.hp < this.maxHp * 0.45 && tickCount % 7 === 0) {
      particles.spawnTrailPuff(this.x + 42, this.y - 36, '#282c34', 5);
    }

    // Smooth barrel elevation toward player
    const tx = this.x + 42;
    const ty = this.y - 32;
    this.barrelAngle = Math.atan2(playerY - ty - 18, playerX - tx);

    // Main cannon arcing shell
    this.cannonCooldown -= 1;
    if (this.cannonCooldown <= 0) {
      this.cannonCooldown = 108;
      const dir = playerX < tx ? -1 : 1;
      projectiles.spawnEnemyBullet('TANK_SHELL', tx + dir * 28, ty - 2, dir * 155, -82, 230, 5);
      audio.onTankFire();
      camera.shake(2.6, 0.14);
      particles.spawnMuzzleFlash(tx + dir * 32, ty - 2, dir, -0.2, '#ffaa28');
    }

    // Coaxial MG burst
    this.mgCooldown -= 1;
    if (this.mgCooldown <= 0) {
      this.mgCooldown = 62;
      const dx = playerX - tx;
      const dy = playerY - ty;
      const d = Math.hypot(dx, dy) || 1;
      projectiles.spawnEnemyBullet('TURRET', tx + (dx / d) * 14, ty + (dy / d) * 14, (dx / d) * 132, (dy / d) * 132);
    }

    // Player bullets vs tank hull
    const hullRect: Rect = { x: this.x + 2, y: this.y - 36, w: 82, h: 36 };
    for (const b of projectiles.playerBullets) {
      if (!b.active || b.kind === 'ALLIED') continue;
      if (b.piercing && b.lastHitId === 'm1a2-tank') continue;
      if (!rectsOverlap(projectiles.getBulletRect(b.x, b.y, b.radius), hullRect)) continue;
      if (b.piercing) b.lastHitId = 'm1a2-tank';
      else b.active = false;
      particles.spawnArmorSpark(b.x, b.y);
      this.damage(b.damage, camera, particles, audio, onScore, onKill);
      if (!this.alive) break;
    }

    // Crushing treads contact check
    if (this.alive && rectsOverlap({ x: this.x + 4, y: this.y - 16, w: 76, h: 16 }, playerHurtbox)) {
      onPlayerHit();
    }
  }

  render(ctx: CanvasRenderingContext2D, camera: Camera): void {
    if (!this.alive || !this.active) return;
    const sx = camera.worldToScreenX(this.x);
    const sy = camera.worldToScreenY(this.y);
    if (sx + 92 < 0 || sx > camera.width) return;

    const flash = this.flashTicks > 0;
    // Lower armored hull & treads
    ctx.fillStyle = flash ? '#ffffff' : '#08060a';
    ctx.fillRect(sx, sy - 24, 86, 24);
    if (!flash) {
      ctx.fillStyle = '#4e583e';
      ctx.fillRect(sx + 2, sy - 22, 82, 12);
      ctx.fillStyle = '#78845e';
      ctx.fillRect(sx + 4, sy - 22, 78, 4);
      // Heavy treads & animated bogie wheels
      ctx.fillStyle = '#181a1e';
      ctx.fillRect(sx + 2, sy - 10, 82, 10);
      for (let i = 0; i < 6; i++) {
        const wx = sx + 8 + i * 13;
        const spin = Math.floor(this.treadPhase / 4) % 2;
        ctx.fillStyle = spin === 0 ? '#50565e' : '#3a4046';
        ctx.fillRect(wx, sy - 8, 8, 6);
      }
      // Reactive armor side plates (blow off as damaged!)
      for (let p = 0; p < this.platesRemaining; p++) {
        ctx.fillStyle = '#8e845c';
        ctx.fillRect(sx + 10 + p * 22, sy - 20, 18, 9);
        ctx.fillStyle = '#d4c890';
        ctx.fillRect(sx + 10 + p * 22, sy - 20, 18, 2);
      }
      // Heavy angular M1A2 turret
      ctx.fillStyle = '#08060a';
      ctx.fillRect(sx + 16, sy - 40, 52, 18);
      ctx.fillStyle = '#5c6648';
      ctx.fillRect(sx + 18, sy - 38, 48, 14);
      ctx.fillStyle = '#8c9870';
      ctx.fillRect(sx + 20, sy - 38, 44, 4);
      // Main 120mm cannon barrel
      const bx = sx + 42;
      const by = sy - 32;
      const ex = bx + Math.round(Math.cos(this.barrelAngle) * 34);
      const ey = by + Math.round(Math.sin(this.barrelAngle) * 14);
      ctx.strokeStyle = '#08060a';
      ctx.lineWidth = 7;
      ctx.beginPath();
      ctx.moveTo(bx, by);
      ctx.lineTo(ex, ey);
      ctx.stroke();
      ctx.strokeStyle = '#8c9870';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(bx, by);
      ctx.lineTo(ex, ey);
      ctx.stroke();
      ctx.lineWidth = 1;
    }

    // Compact boss-style HP bar above tank
    const bw = 72;
    const ratio = Math.max(0, this.hp / this.maxHp);
    ctx.fillStyle = '#08060a';
    ctx.fillRect(sx + 7, sy - 48, bw, 5);
    ctx.fillStyle = ratio > 0.4 ? '#ffaa28' : '#ff2828';
    ctx.fillRect(sx + 8, sy - 47, Math.round((bw - 2) * ratio), 3);
  }
}
