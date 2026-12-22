import type { AudioHooks } from '../audio/AudioHooks';
import type { Camera } from '../core/Camera';
import type { LevelData, WeaponCode } from '../levels/LevelTypes';
import { PALETTE } from '../rendering/Palette';
import type { ParticleSystem } from '../systems/ParticleSystem';
import type { HomingTarget, ProjectileSystem } from '../systems/ProjectileSystem';
import { rectsOverlap, type Rect } from './EntityTypes';

export interface BunkerEntity {
  id: string;
  x: number;
  y: number; // bottom floor Y
  facing: -1 | 1;
  hp: number;
  maxHp: number;
  alive: boolean;
  flashTicks: number;
  fireCooldown: number;
  telegraphTicks: number;
  burstRemaining: number;
  burstSpacing: number;
  loot: WeaponCode | null;
}

export interface WatchtowerEntity {
  id: string;
  x: number;
  y: number; // base ground Y
  height: number;
  hp: number;
  maxHp: number;
  alive: boolean;
  flashTicks: number;
  fireCooldown: number;
  telegraphTicks: number;
}

export interface FuelBarrelEntity {
  id: string;
  x: number;
  y: number; // bottom ground Y
  hp: number;
  alive: boolean;
  flashTicks: number;
}

export interface BlastTrigger {
  readonly x: number;
  readonly y: number;
  readonly radius: number;
  readonly damage: number;
}

/**
 * Manages destructible concrete Pillbox Bunkers (Intact -> Cracked + Smoke -> Rubble),
 * collapsible armored Watchtowers, and volatile red Fuel Barrels causing chain reactions.
 */
export class BunkerSystem {
  bunkers: BunkerEntity[] = [];
  towers: WatchtowerEntity[] = [];
  barrels: FuelBarrelEntity[] = [];

  reset(level: LevelData, loopNumber: number): void {
    const scale = 1 + (loopNumber - 1) * 0.3;
    this.bunkers = level.bunkers.map((m) => ({
      id: m.id,
      x: m.x,
      y: m.y,
      facing: m.facing,
      hp: Math.round(22 * scale),
      maxHp: Math.round(22 * scale),
      alive: true,
      flashTicks: 0,
      fireCooldown: 65,
      telegraphTicks: 0,
      burstRemaining: 0,
      burstSpacing: 0,
      loot: m.loot ?? null,
    }));

    this.towers = level.watchtowers.map((m) => ({
      id: m.id,
      x: m.x,
      y: m.y,
      height: m.height,
      hp: Math.round(14 * scale),
      maxHp: Math.round(14 * scale),
      alive: true,
      flashTicks: 0,
      fireCooldown: 55,
      telegraphTicks: 0,
    }));

    this.barrels = level.fuelBarrels.map((m) => ({
      id: m.id,
      x: m.x,
      y: m.y,
      hp: 2,
      alive: true,
      flashTicks: 0,
    }));
  }

  appendHomingTargets(out: HomingTarget[]): void {
    for (const b of this.bunkers) {
      if (b.alive) out.push({ id: b.id, x: b.x + 26, y: b.y - 16, priority: 2 });
    }
    for (const t of this.towers) {
      if (t.alive) out.push({ id: t.id, x: t.x + 14, y: t.y - t.height / 2, priority: 2 });
    }
    for (const bar of this.barrels) {
      if (bar.alive) out.push({ id: bar.id, x: bar.x + 6, y: bar.y - 9, priority: 1 });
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
    onScore: (pts: number) => void,
    onBunkerLoot: (x: number, y: number, weapon: WeaponCode | null) => void,
    chainBlasts: BlastTrigger[],
  ): void {
    for (const b of this.bunkers) {
      if (!b.alive) continue;
      if (Math.hypot(b.x + 26 - x, b.y - 16 - y) <= radius + 24) {
        this.damageBunker(b, damage * 1.4, camera, particles, audio, onScore, onBunkerLoot);
      }
    }
    for (const t of this.towers) {
      if (!t.alive) continue;
      if (Math.hypot(t.x + 14 - x, t.y - 20 - y) <= radius + 16) {
        this.damageTower(t, damage * 1.4, camera, particles, audio, onScore);
      }
    }
    for (const bar of this.barrels) {
      if (!bar.alive) continue;
      if (Math.hypot(bar.x + 6 - x, bar.y - 9 - y) <= radius + 8) {
        this.detonateBarrel(bar, camera, particles, audio, onScore, chainBlasts);
      }
    }
  }

  update(
    loopNumber: number,
    tickCount: number,
    camera: Camera,
    playerX: number,
    playerY: number,
    projectiles: ProjectileSystem,
    particles: ParticleSystem,
    audio: AudioHooks,
    onScore: (pts: number) => void,
    onBunkerLoot: (x: number, y: number, weapon: WeaponCode | null) => void,
  ): BlastTrigger[] {
    const speedScale = 1 + (loopNumber - 1) * 0.22;
    const barrelBlasts: BlastTrigger[] = [];

    // 1. Concrete Pillbox Bunkers
    for (const b of this.bunkers) {
      if (!b.alive) continue;
      if (b.flashTicks > 0) b.flashTicks -= 1;

      const onScreen = b.x + 52 >= camera.leftEdge && b.x <= camera.rightEdge - 8;
      if (b.hp < b.maxHp * 0.55 && tickCount % 8 === 0 && onScreen) {
        particles.spawnTrailPuff(b.x + 24 + ((tickCount * 7) % 14), b.y - 28, '#282c34', 4);
      }

      if (onScreen) {
        if (b.burstRemaining > 0) {
          b.burstSpacing -= 1;
          if (b.burstSpacing <= 0) {
            const gunX = b.facing === -1 ? b.x + 8 : b.x + 44;
            const gunY = b.y - 16;
            const vx = b.facing * 138 * speedScale;
            projectiles.spawnEnemyBullet('TURRET', gunX, gunY, vx, (Math.random() - 0.5) * 16, 0, 3);
            b.burstRemaining -= 1;
            b.burstSpacing = 11;
            if (b.burstRemaining === 0) b.fireCooldown = Math.max(58, Math.round(118 / speedScale));
          }
        } else if (b.telegraphTicks > 0) {
          b.telegraphTicks -= 1;
          if (b.telegraphTicks === 0) {
            b.burstRemaining = 3;
            b.burstSpacing = 0;
          }
        } else {
          b.fireCooldown -= 1;
          if (b.fireCooldown <= 0) b.telegraphTicks = 20;
        }
      }

      const bRect: Rect = { x: b.x + 2, y: b.y - 30, w: 48, h: 30 };
      for (const bullet of projectiles.playerBullets) {
        if (!bullet.active) continue;
        if (bullet.piercing && bullet.lastHitId === b.id) continue;
        const pRect = projectiles.getBulletRect(bullet.x, bullet.y, bullet.radius);
        if (!rectsOverlap(pRect, bRect)) continue;

        const isHeavy = bullet.kind === 'F' || bullet.kind === 'Z' || bullet.kind === 'H';
        const dmg = isHeavy ? bullet.damage * 1.45 : bullet.damage;
        if (bullet.piercing) bullet.lastHitId = b.id;
        else bullet.active = false;

        if (bullet.splashRadius > 0) {
          barrelBlasts.push({ x: bullet.x, y: bullet.y, radius: bullet.splashRadius, damage: bullet.damage });
          particles.spawnExplosion(bullet.x, bullet.y, 'large');
        }
        this.damageBunker(b, dmg, camera, particles, audio, onScore, onBunkerLoot);
        if (!b.alive) break;
      }
    }

    // 2. Armored Watchtowers
    for (const t of this.towers) {
      if (!t.alive) continue;
      if (t.flashTicks > 0) t.flashTicks -= 1;
      const onScreen = t.x + 28 >= camera.leftEdge && t.x <= camera.rightEdge - 8;

      if (onScreen) {
        if (t.telegraphTicks > 0) {
          t.telegraphTicks -= 1;
          if (t.telegraphTicks === 0) {
            const ox = t.x + 14;
            const oy = t.y - t.height + 8;
            const dx = playerX - ox;
            const dy = playerY - oy;
            const d = Math.hypot(dx, dy) || 1;
            projectiles.spawnEnemyBullet('SNIPER', ox, oy, (dx / d) * 124 * speedScale, (dy / d) * 124 * speedScale, 0, 3);
            t.fireCooldown = Math.max(62, Math.round(115 / speedScale));
          }
        } else {
          t.fireCooldown -= 1;
          if (t.fireCooldown <= 0) t.telegraphTicks = 18;
        }
      }

      const tRect: Rect = { x: t.x, y: t.y - t.height, w: 28, h: t.height };
      for (const bullet of projectiles.playerBullets) {
        if (!bullet.active) continue;
        if (bullet.piercing && bullet.lastHitId === t.id) continue;
        const pRect = projectiles.getBulletRect(bullet.x, bullet.y, bullet.radius);
        if (!rectsOverlap(pRect, tRect)) continue;
        if (bullet.piercing) bullet.lastHitId = t.id;
        else bullet.active = false;
        this.damageTower(t, bullet.damage * (bullet.kind === 'Z' || bullet.kind === 'F' ? 1.5 : 1), camera, particles, audio, onScore);
        if (!t.alive) break;
      }
    }

    // 3. Volatile Red Fuel Barrels
    for (const bar of this.barrels) {
      if (!bar.alive) continue;
      if (bar.flashTicks > 0) bar.flashTicks -= 1;
      const rect: Rect = { x: bar.x, y: bar.y - 18, w: 12, h: 18 };
      for (const bullet of projectiles.playerBullets) {
        if (!bullet.active) continue;
        if (!rectsOverlap(projectiles.getBulletRect(bullet.x, bullet.y, bullet.radius), rect)) continue;
        if (!bullet.piercing) bullet.active = false;
        bar.hp -= bullet.damage;
        bar.flashTicks = 2;
        if (bar.hp <= 0) {
          this.detonateBarrel(bar, camera, particles, audio, onScore, barrelBlasts);
          break;
        } else {
          audio.onHitArmor();
          particles.spawnArmorSpark(bullet.x, bullet.y);
        }
      }
    }

    return barrelBlasts;
  }

  private damageBunker(
    b: BunkerEntity,
    amount: number,
    camera: Camera,
    particles: ParticleSystem,
    audio: AudioHooks,
    onScore: (pts: number) => void,
    onBunkerLoot: (x: number, y: number, weapon: WeaponCode | null) => void,
  ): void {
    b.hp -= amount;
    b.flashTicks = 2;
    if (b.hp <= 0) {
      b.alive = false;
      audio.onBunkerCrumble();
      camera.shake(5.5, 0.36);
      particles.spawnExplosion(b.x + 14, b.y - 14, 'large');
      particles.spawnExplosion(b.x + 36, b.y - 20, 'large');
      particles.spawnBridgeFirePillar(b.x + 26, b.y - 8);
      particles.spawnScorePopup(b.x + 26, b.y - 34, 1500, '#ffe058');
      onScore(1500);
      onBunkerLoot(b.x + 26, b.y - 16, b.loot);
    } else {
      audio.onHitArmor();
      particles.spawnArmorSpark(b.x + 24, b.y - 16);
    }
  }

  private damageTower(
    t: WatchtowerEntity,
    amount: number,
    camera: Camera,
    particles: ParticleSystem,
    audio: AudioHooks,
    onScore: (pts: number) => void,
  ): void {
    t.hp -= amount;
    t.flashTicks = 2;
    if (t.hp <= 0) {
      t.alive = false;
      audio.onBunkerCrumble();
      camera.shake(4.4, 0.3);
      for (let i = 0; i < 3; i++) {
        particles.spawnExplosion(t.x + 14, t.y - 12 - i * 16, 'medium');
      }
      particles.spawnScorePopup(t.x + 14, t.y - t.height, 800, '#ffe058');
      onScore(800);
    } else {
      audio.onHitArmor();
      particles.spawnArmorSpark(t.x + 14, t.y - 18);
    }
  }

  private detonateBarrel(
    bar: FuelBarrelEntity,
    camera: Camera,
    particles: ParticleSystem,
    audio: AudioHooks,
    onScore: (pts: number) => void,
    outBlasts: BlastTrigger[],
  ): void {
    if (!bar.alive) return;
    bar.alive = false;
    audio.onExplode('large');
    camera.shake(5.8, 0.34);
    particles.spawnExplosion(bar.x + 6, bar.y - 10, 'large');
    particles.spawnBridgeFirePillar(bar.x + 6, bar.y - 4);
    particles.spawnScorePopup(bar.x + 6, bar.y - 24, 300, '#ff8828');
    onScore(300);
    outBlasts.push({ x: bar.x + 6, y: bar.y - 10, radius: 64, damage: 12 });
  }

  render(ctx: CanvasRenderingContext2D, camera: Camera, tickCount: number): void {
    // 1. Concrete Pillbox Bunkers (Intact -> Cracked -> Rubble Heap)
    for (const b of this.bunkers) {
      const sx = camera.worldToScreenX(b.x);
      const sy = camera.worldToScreenY(b.y);
      if (sx + 60 < 0 || sx > camera.width + 12) continue;

      if (!b.alive) {
        // Blown-open rubble heap
        ctx.fillStyle = '#0c0c10';
        ctx.fillRect(sx, sy - 9, 52, 9);
        ctx.fillStyle = '#484e58';
        ctx.fillRect(sx + 4, sy - 11, 20, 11);
        ctx.fillRect(sx + 26, sy - 8, 22, 8);
        ctx.fillStyle = '#707884';
        ctx.fillRect(sx + 6, sy - 11, 14, 3);
        ctx.fillStyle = '#a08a58'; // torn sandbag
        ctx.fillRect(sx + 1, sy - 6, 12, 6);
        continue;
      }

      if (b.flashTicks > 0) {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(sx, sy - 30, 52, 30);
        continue;
      }

      // Concrete pillbox body
      ctx.fillStyle = '#0c0d10';
      ctx.fillRect(sx, sy - 30, 52, 30);
      ctx.fillStyle = '#5c646c';
      ctx.fillRect(sx + 2, sy - 28, 48, 26);
      ctx.fillStyle = '#8e96a0';
      ctx.fillRect(sx + 2, sy - 28, 48, 6);
      ctx.fillStyle = '#3c424a';
      ctx.fillRect(sx + 2, sy - 10, 48, 8);

      // Draped jungle camouflage netting along roofline
      for (let nx = 0; nx < 52; nx += 6) {
        ctx.fillStyle = nx % 12 === 0 ? '#24581e' : '#163c12';
        ctx.fillRect(sx + nx, sy - 32, 6, 5 + (nx % 4));
      }

      // Glowing red recessed gun slit
      const slitX = b.facing === -1 ? sx + 4 : sx + 30;
      ctx.fillStyle = '#080608';
      ctx.fillRect(slitX, sy - 19, 18, 6);
      ctx.fillStyle = b.telegraphTicks > 0 && tickCount % 2 === 0 ? '#fff058' : '#e02018';
      ctx.fillRect(slitX + 2, sy - 17, 14, 2);

      // Cracked concrete overlay when below 60% HP
      if (b.hp < b.maxHp * 0.6) {
        ctx.fillStyle = '#121216';
        ctx.fillRect(sx + 18, sy - 26, 2, 14);
        ctx.fillRect(sx + 20, sy - 20, 4, 2);
        ctx.fillRect(sx + 34, sy - 24, 2, 10);
      }

      // Stacked tan sandbags protecting base
      for (let row = 0; row < 2; row++) {
        for (let bx = 0; bx < 4; bx++) {
          const bagX = sx - 2 + bx * 9 + row * 4;
          const bagY = sy - 6 - row * 5;
          ctx.fillStyle = '#302412';
          ctx.fillRect(bagX, bagY, 10, 6);
          ctx.fillStyle = '#9c8252';
          ctx.fillRect(bagX + 1, bagY + 1, 8, 4);
          ctx.fillStyle = '#c8b07a';
          ctx.fillRect(bagX + 2, bagY + 1, 5, 1);
        }
      }
      // Razor wire coils out front
      const wx = b.facing === -1 ? sx - 10 : sx + 50;
      ctx.strokeStyle = '#c8d0dc';
      ctx.strokeRect(wx, sy - 8, 8, 7);
    }

    // 2. Armored Watchtowers
    for (const t of this.towers) {
      if (!t.alive) continue;
      const sx = camera.worldToScreenX(t.x);
      const sy = camera.worldToScreenY(t.y);
      if (sx + 32 < 0 || sx > camera.width + 12) continue;

      if (t.flashTicks > 0) {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(sx, sy - t.height, 28, t.height);
        continue;
      }

      // Support steel/timber legs + X-bracing
      ctx.fillStyle = '#3c2a18';
      ctx.fillRect(sx + 2, sy - t.height, 4, t.height);
      ctx.fillRect(sx + 22, sy - t.height, 4, t.height);
      ctx.strokeStyle = '#5c4228';
      ctx.beginPath();
      ctx.moveTo(sx + 4, sy - 4);
      ctx.lineTo(sx + 24, sy - t.height + 16);
      ctx.moveTo(sx + 24, sy - 4);
      ctx.lineTo(sx + 4, sy - t.height + 16);
      ctx.stroke();

      // Armored turret cab at top
      ctx.fillStyle = '#08060a';
      ctx.fillRect(sx - 2, sy - t.height - 2, 32, 18);
      ctx.fillStyle = '#4c5c48';
      ctx.fillRect(sx, sy - t.height, 28, 14);
      ctx.fillStyle = '#788e6e';
      ctx.fillRect(sx, sy - t.height, 28, 4);

      if (t.telegraphTicks > 0 && tickCount % 2 === 0) {
        ctx.fillStyle = '#fff058';
        ctx.fillRect(sx + 10, sy - t.height + 6, 6, 6);
      } else {
        ctx.fillStyle = '#ff2820';
        ctx.fillRect(sx + 10, sy - t.height + 7, 8, 3);
      }
    }

    // 3. Volatile Red Fuel Barrels
    for (const bar of this.barrels) {
      if (!bar.alive) continue;
      const sx = camera.worldToScreenX(bar.x);
      const sy = camera.worldToScreenY(bar.y);
      if (sx < -16 || sx > camera.width + 16) continue;

      if (bar.flashTicks > 0) {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(sx, sy - 18, 12, 18);
        continue;
      }

      ctx.fillStyle = '#08060a';
      ctx.fillRect(sx, sy - 18, 12, 18);
      ctx.fillStyle = '#c81c18';
      ctx.fillRect(sx + 1, sy - 17, 10, 16);
      ctx.fillStyle = '#ff4838';
      ctx.fillRect(sx + 2, sy - 16, 4, 14);
      // Hazard bands & flame icon
      ctx.fillStyle = '#201010';
      ctx.fillRect(sx + 1, sy - 12, 10, 2);
      ctx.fillRect(sx + 1, sy - 6, 10, 2);
      ctx.fillStyle = PALETTE.logoYellow;
      ctx.fillRect(sx + 4, sy - 10, 4, 3);
    }
  }
}
