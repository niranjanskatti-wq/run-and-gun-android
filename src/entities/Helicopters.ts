import type { AudioHooks } from '../audio/AudioHooks';
import type { Camera } from '../core/Camera';
import type { LevelData } from '../levels/LevelTypes';
import { PALETTE } from '../rendering/Palette';
import type { ParticleSystem } from '../systems/ParticleSystem';
import type { HomingTarget, ProjectileSystem } from '../systems/ProjectileSystem';
import { rectsOverlap, type Rect } from './EntityTypes';

export interface HelicopterEntity {
  id: string;
  kind: 'ATTACK' | 'TRANSPORT';
  triggerX: number;
  triggered: boolean;
  active: boolean;
  crashing: boolean;
  x: number;
  y: number;
  hoverY: number;
  vx: number;
  vy: number;
  hp: number;
  maxHp: number;
  flashTicks: number;
  age: number;
  attackPhaseTicks: number;
  fireCooldown: number;
  deployedCount: number;
  tiltAngle: number;
  searchlightPhase: number;
}

export interface ParatrooperEntity {
  active: boolean;
  x: number;
  y: number;
  vy: number;
  chuteAlive: boolean;
  swayPhase: number;
  hp: number;
  flashTicks: number;
}

/**
 * Manages Attack Gunship Helicopters (searchlight cone, chin-minigun sweeps, rockets,
 * smoke damage state, nose-down crash fireball) and Troop Transport Choppers deploying paratroopers.
 */
export class HelicopterSystem {
  choppers: HelicopterEntity[] = [];
  paratroopers: ParatrooperEntity[] = [];

  reset(level: LevelData, loopNumber: number): void {
    const scale = 1 + (loopNumber - 1) * 0.35;
    this.choppers = level.helicopterSpawns.map((m) => ({
      id: m.id,
      kind: m.kind,
      triggerX: m.triggerX,
      triggered: false,
      active: false,
      crashing: false,
      x: m.triggerX + 520,
      y: m.hoverY,
      hoverY: m.hoverY,
      vx: -48,
      vy: 0,
      hp: m.kind === 'ATTACK' ? Math.round(32 * scale) : Math.round(14 * scale),
      maxHp: m.kind === 'ATTACK' ? Math.round(32 * scale) : Math.round(14 * scale),
      flashTicks: 0,
      age: 0,
      attackPhaseTicks: 0,
      fireCooldown: 45,
      deployedCount: 0,
      tiltAngle: 0,
      searchlightPhase: 0,
    }));
    this.paratroopers = [];
  }

  appendHomingTargets(out: HomingTarget[]): void {
    for (const c of this.choppers) {
      if (c.active && !c.crashing) {
        out.push({ id: c.id, x: c.x, y: c.y, priority: c.kind === 'ATTACK' ? 6 : 4, aerial: true });
      }
    }
    for (let i = 0; i < this.paratroopers.length; i++) {
      const p = this.paratroopers[i]!;
      if (p.active) out.push({ id: `para-${i}`, x: p.x, y: p.y - 10, priority: 2, aerial: true });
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
  ): void {
    for (const c of this.choppers) {
      if (!c.active || c.crashing) continue;
      if (Math.hypot(c.x - x, c.y - y) <= radius + 24) {
        this.damageChopper(c, damage, camera, particles, audio, onScore);
      }
    }
    for (const p of this.paratroopers) {
      if (!p.active) continue;
      if (Math.hypot(p.x - x, p.y - 10 - y) <= radius + 12) {
        p.active = false;
        particles.spawnExplosion(p.x, p.y - 10, 'small');
        particles.spawnScorePopup(p.x, p.y - 16, 250);
        onScore(250);
      }
    }
  }

  update(
    fixedDt: number,
    tickCount: number,
    loopNumber: number,
    camera: Camera,
    level: LevelData,
    playerX: number,
    playerY: number,
    playerHurtbox: Rect,
    barrierActive: boolean,
    projectiles: ProjectileSystem,
    particles: ParticleSystem,
    audio: AudioHooks,
    onPlayerHit: () => void,
    onScore: (pts: number) => void,
    onSpawnGroundRunner: (x: number, y: number) => void,
  ): void {
    const speedScale = 1 + (loopNumber - 1) * 0.22;

    for (const c of this.choppers) {
      if (!c.triggered && playerX >= c.triggerX) {
        c.triggered = true;
        c.active = true;
        c.x = camera.rightEdge + 60;
        c.y = c.hoverY;
        c.age = 0;
      }
      if (!c.active) continue;
      c.age += 1;
      if (c.flashTicks > 0) c.flashTicks -= 1;

      if (c.age % 12 === 0 && !c.crashing) {
        audio.onHeliRotorTick();
      }

      if (c.crashing) {
        // Nose-down burning crash spin-out!
        c.tiltAngle = Math.min(0.95, c.tiltAngle + 0.045);
        c.x += -54 * fixedDt;
        c.vy = Math.min(c.vy + 290 * fixedDt, 210);
        c.y += c.vy * fixedDt;
        if (c.age % 3 === 0) {
          particles.spawnTrailPuff(c.x + 8, c.y - 4, '#282c34', 6);
          particles.spawnExplosion(c.x + (Math.random() - 0.5) * 24, c.y, 'small');
        }
        if (c.y >= 198) {
          c.active = false;
          audio.onExplode('large');
          camera.shake(6.2, 0.42);
          particles.spawnExplosion(c.x, c.y, 'large');
          particles.spawnBridgeFirePillar(c.x, c.y);
          particles.spawnWaterSplash(c.x, 204, 14);
        }
        continue;
      }

      // Damaged smoke & orange sparks below 40% HP
      if (c.hp < c.maxHp * 0.4 && c.age % 5 === 0) {
        particles.spawnTrailPuff(c.x + 12, c.y - 6, '#30343c', 5);
        if (c.age % 10 === 0) particles.spawnArmorSpark(c.x + 6, c.y);
      }

      c.searchlightPhase += 0.032;

      if (c.kind === 'ATTACK') {
        // Hover sweep staying ahead of the player
        const desiredX = Math.max(camera.leftEdge + camera.width * 0.52, Math.min(camera.rightEdge - 66, playerX + 125));
        c.vx = (desiredX - c.x) * 1.4;
        c.x += c.vx * fixedDt;
        c.y = c.hoverY + Math.sin(c.age * 0.05) * 11;
        c.tiltAngle = Math.max(-0.22, Math.min(0.22, c.vx * 0.002));

        c.attackPhaseTicks = (c.attackPhaseTicks + 1) % 240;
        c.fireCooldown -= 1;
        if (c.fireCooldown <= 0) {
          if (c.attackPhaseTicks < 130) {
            // Diagonal chin-minigun bursts
            const dx = playerX - (c.x - 18);
            const dy = playerY - (c.y + 10);
            const d = Math.hypot(dx, dy) || 1;
            projectiles.spawnEnemyBullet(
              'CHOPPER_MG',
              c.x - 20,
              c.y + 10,
              (dx / d) * 165 * speedScale,
              (dy / d) * 165 * speedScale,
              0,
              3,
            );
            c.fireCooldown = Math.max(10, Math.round(16 / speedScale));
          } else {
            // Smoky air-to-ground rockets
            projectiles.spawnEnemyBullet(
              'ROCKET',
              c.x - 14,
              c.y + 12,
              -125 * speedScale,
              64,
              28,
              4,
            );
            particles.spawnTrailPuff(c.x - 8, c.y + 12, '#e8eef8', 4);
            c.fireCooldown = Math.max(36, Math.round(52 / speedScale));
          }
        }
      } else {
        // Transport Helicopter: fly in crisply to mid-screen, hover, deploy 3 paratroopers, exit left
        const stopX = camera.leftEdge + camera.width * 0.56;
        if (c.deployedCount < 3 && c.x > stopX) {
          c.x -= 96 * fixedDt;
        } else if (c.deployedCount < 3) {
          c.fireCooldown -= 1;
          if (c.fireCooldown <= 0) {
            c.deployedCount += 1;
            c.fireCooldown = 28;
            this.paratroopers.push({
              active: true,
              x: c.x + (c.deployedCount - 2) * 18,
              y: c.y + 16,
              vy: 28,
              chuteAlive: true,
              swayPhase: c.deployedCount * 1.4,
              hp: 1,
              flashTicks: 0,
            });
          }
        } else {
          c.x -= 78 * fixedDt;
          if (c.x < camera.leftEdge - 80) {
            c.active = false;
            continue;
          }
        }
        c.y = c.hoverY + Math.sin(c.age * 0.06) * 5;
      }

      // Check player bullets vs helicopter fuselage
      const cRect: Rect = { x: c.x - 32, y: c.y - 16, w: 64, h: 30 };
      for (const bullet of projectiles.playerBullets) {
        if (!bullet.active) continue;
        if (bullet.piercing && bullet.lastHitId === c.id) continue;
        if (!rectsOverlap(projectiles.getBulletRect(bullet.x, bullet.y, bullet.radius), cRect)) continue;
        if (bullet.piercing) bullet.lastHitId = c.id;
        else bullet.active = false;

        this.damageChopper(c, bullet.damage, camera, particles, audio, onScore);
        if (c.crashing) break;
      }
    }

    // Update descending paratroopers
    for (const p of this.paratroopers) {
      if (!p.active) continue;
      if (p.flashTicks > 0) p.flashTicks -= 1;
      p.swayPhase += 0.08;
      if (p.chuteAlive) {
        p.y += p.vy * fixedDt;
        p.x += Math.sin(p.swayPhase) * 20 * fixedDt;
        // Contra-style aimed burst while descending under parachute!
        if (tickCount % 75 === Math.floor(p.swayPhase * 10) % 75 && p.y > 40 && p.y < 168) {
          const dx = playerX - p.x;
          const dy = playerY - (p.y - 10);
          const d = Math.hypot(dx, dy) || 1;
          projectiles.spawnEnemyBullet('SNIPER', p.x, p.y - 10, (dx / d) * 108, (dy / d) * 108, 0, 3);
        }
      } else {
        p.vy = Math.min(p.vy + 340 * fixedDt, 230);
        p.y += p.vy * fixedDt;
      }

      // Check player shots against trooper or parachute
      const trooperRect: Rect = { x: p.x - 6, y: p.y - 22, w: 12, h: 22 };
      const chuteRect: Rect = { x: p.x - 10, y: p.y - 36, w: 20, h: 14 };
      for (const b of projectiles.playerBullets) {
        if (!b.active) continue;
        const br = projectiles.getBulletRect(b.x, b.y, b.radius);
        if (p.chuteAlive && rectsOverlap(br, chuteRect)) {
          p.chuteAlive = false;
          if (!b.piercing) b.active = false;
          particles.spawnArmorSpark(p.x, p.y - 30);
          particles.spawnScorePopup(p.x, p.y - 34, 150);
          onScore(150);
          break;
        }
        if (rectsOverlap(br, trooperRect)) {
          p.active = false;
          if (!b.piercing) b.active = false;
          audio.onExplode('small');
          particles.spawnExplosion(p.x, p.y - 12, 'small');
          particles.spawnScorePopup(p.x, p.y - 18, 250);
          onScore(250);
          break;
        }
      }
      if (!p.active) continue;

      if (rectsOverlap(trooperRect, playerHurtbox)) {
        if (barrierActive) {
          p.active = false;
          particles.spawnExplosion(p.x, p.y - 12, 'small');
          onScore(250);
        } else {
          onPlayerHit();
        }
      }

      // Check water splash or landing into ground Runner
      for (const water of level.waterZones) {
        if (p.x >= water.x && p.x <= water.x + water.w && p.y >= water.y + 2) {
          particles.spawnWaterSplash(p.x, water.y, 7);
          audio.onSplash();
          p.active = false;
          break;
        }
      }
      if (!p.active) continue;

      let landedY: number | null = null;
      for (const l of level.oneWayLedges) {
        if (p.x >= l.x && p.x <= l.x + l.w && p.y >= l.y && p.y <= l.y + 12) {
          landedY = l.y;
          break;
        }
      }
      if (landedY === null) {
        for (const s of level.solids) {
          if (p.x >= s.x && p.x <= s.x + s.w && p.y >= s.y && p.y <= s.y + 14) {
            landedY = s.y;
            break;
          }
        }
      }
      if (landedY !== null) {
        p.active = false;
        if (!p.chuteAlive) {
          // Dropped without chute -> defeated on impact!
          particles.spawnExplosion(p.x, landedY - 6, 'small');
          onScore(200);
        } else {
          onSpawnGroundRunner(p.x, landedY);
        }
      }
    }
    this.paratroopers = this.paratroopers.filter((p) => p.active);
    void tickCount;
  }

  private damageChopper(
    c: HelicopterEntity,
    amount: number,
    camera: Camera,
    particles: ParticleSystem,
    audio: AudioHooks,
    onScore: (pts: number) => void,
  ): void {
    c.hp -= amount;
    c.flashTicks = 2;
    if (c.hp <= 0 && !c.crashing) {
      c.crashing = true;
      c.vy = -25;
      audio.onExplode('large');
      camera.shake(4.5, 0.3);
      particles.spawnExplosion(c.x, c.y, 'medium');
      const bonus = c.kind === 'ATTACK' ? 3000 : 1200;
      particles.spawnScorePopup(c.x, c.y - 18, bonus, '#ffe058');
      onScore(bonus);
    } else {
      audio.onHitArmor();
      particles.spawnArmorSpark(c.x - 10, c.y + 4);
    }
  }

  render(ctx: CanvasRenderingContext2D, camera: Camera, tickCount: number): void {
    for (const c of this.choppers) {
      if (!c.active) continue;
      const sx = camera.worldToScreenX(c.x);
      const sy = camera.worldToScreenY(c.y);
      if (sx < -90 || sx > camera.width + 90) continue;

      // Volumetric translucent yellow searchlight cone sweeping terrain
      if (!c.crashing && c.kind === 'ATTACK') {
        const sweepX = sx - 18 + Math.sin(c.searchlightPhase) * 68;
        ctx.fillStyle = 'rgba(255, 240, 120, 0.13)';
        ctx.beginPath();
        ctx.moveTo(sx - 18, sy + 10);
        ctx.lineTo(sweepX - 24, 240);
        ctx.lineTo(sweepX + 24, 240);
        ctx.closePath();
        ctx.fill();
      }

      ctx.save();
      ctx.translate(sx, sy);
      ctx.rotate(c.tiltAngle);

      if (c.flashTicks > 0) {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(-32, -14, 68, 28);
        ctx.restore();
        continue;
      }

      // Tail boom + spinning tail rotor
      ctx.fillStyle = '#080a0c';
      ctx.fillRect(16, -6, 26, 8);
      ctx.fillStyle = '#3a4a38';
      ctx.fillRect(17, -5, 24, 6);
      ctx.fillStyle = '#627a58';
      ctx.fillRect(18, -5, 22, 2);
      ctx.fillStyle = '#202620';
      ctx.fillRect(38, -11, 5, 10);
      const tailLen = tickCount % 2 === 0 ? 11 : 5;
      ctx.fillStyle = 'rgba(210, 225, 240, 0.8)';
      ctx.fillRect(41, -8 - tailLen / 2, 2, tailLen);

      // Fuselage body
      ctx.fillStyle = '#080a0c';
      ctx.fillRect(-32, -12, 52, 22);
      ctx.fillStyle = c.kind === 'ATTACK' ? '#3a4e36' : '#4a5258';
      ctx.fillRect(-30, -10, 48, 18);
      ctx.fillStyle = c.kind === 'ATTACK' ? '#607e54' : '#78848c';
      ctx.fillRect(-28, -10, 44, 6);

      // Tinted cyan armored cockpit glass
      ctx.fillStyle = '#0a1828';
      ctx.fillRect(-30, -8, 18, 10);
      ctx.fillStyle = '#40b8e8';
      ctx.fillRect(-29, -7, 15, 7);
      ctx.fillStyle = '#d4f6ff';
      ctx.fillRect(-27, -6, 6, 2);

      // Landing skids & weapon pod / chin minigun
      ctx.fillStyle = '#181c20';
      ctx.fillRect(-22, 10, 32, 3);
      ctx.fillRect(-16, 8, 3, 4);
      ctx.fillRect(4, 8, 3, 4);
      if (c.kind === 'ATTACK') {
        ctx.fillStyle = '#9098a4';
        ctx.fillRect(-26, 8, 12, 4);
        ctx.fillStyle = '#d82820';
        ctx.fillRect(-8, 1, 14, 7); // twin rocket pod
        ctx.fillStyle = '#ffe058';
        ctx.fillRect(-9, 2, 2, 5);
      }

      // Main blurred top rotor blades
      ctx.fillStyle = '#181c20';
      ctx.fillRect(-4, -18, 8, 7);
      const bladeW = tickCount % 2 === 0 ? 48 : 30;
      ctx.fillStyle = 'rgba(220, 232, 245, 0.78)';
      ctx.fillRect(-bladeW, -18, bladeW * 2, 2);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(-bladeW / 2, -18, bladeW, 1);

      ctx.restore();

      // Compact mini-boss HP bar for Attack Chopper
      if (c.kind === 'ATTACK' && !c.crashing) {
        const bw = 44;
        const fill = Math.max(0, Math.round((c.hp / c.maxHp) * (bw - 2)));
        ctx.fillStyle = '#000000';
        ctx.fillRect(sx - bw / 2, sy - 26, bw, 5);
        ctx.fillStyle = c.hp < c.maxHp * 0.4 ? '#ff3828' : '#ffe058';
        ctx.fillRect(sx - bw / 2 + 1, sy - 25, fill, 3);
      }
    }

    // Paratroopers
    for (const p of this.paratroopers) {
      const sx = camera.worldToScreenX(p.x);
      const sy = camera.worldToScreenY(p.y);
      if (sx < -16 || sx > camera.width + 16) continue;

      if (p.chuteAlive) {
        // White pixel parachute canopy + shroud lines
        ctx.strokeStyle = '#c8d0dc';
        ctx.beginPath();
        ctx.moveTo(sx - 9, sy - 26);
        ctx.lineTo(sx - 2, sy - 16);
        ctx.moveTo(sx + 9, sy - 26);
        ctx.lineTo(sx + 2, sy - 16);
        ctx.stroke();

        ctx.fillStyle = '#08060a';
        ctx.fillRect(sx - 11, sy - 35, 22, 10);
        ctx.fillStyle = '#f8fcff';
        ctx.fillRect(sx - 10, sy - 34, 20, 8);
        ctx.fillStyle = '#d0d8e8';
        ctx.fillRect(sx - 6, sy - 30, 12, 4);
      }

      // Red paratrooper body
      ctx.fillStyle = '#08060a';
      ctx.fillRect(sx - 5, sy - 20, 10, 18);
      ctx.fillStyle = PALETTE.bandBright;
      ctx.fillRect(sx - 4, sy - 19, 8, 10);
      ctx.fillStyle = PALETTE.skinLight;
      ctx.fillRect(sx - 2, sy - 18, 5, 4);
      ctx.fillStyle = '#f8f8ff';
      ctx.fillRect(sx - 4, sy - 5, 4, 3);
      ctx.fillRect(sx + 1, sy - 5, 4, 3);
    }
  }
}
