import type { AudioHooks } from '../audio/AudioHooks';
import type { Camera } from '../core/Camera';
import type { DifficultyMode } from '../core/Storage';
import type { CombatDirector } from '../systems/KillstreakSystem';
import type { ParticleSystem } from '../systems/ParticleSystem';
import type { HomingTarget, ProjectileSystem } from '../systems/ProjectileSystem';
import { rectsOverlap, type Rect } from './EntityTypes';

export interface MultiDeckBunker {
  id: string;
  x: number;
  y: number; // ground baseline
  hp: number;
  maxHp: number;
  alive: boolean;
  flashTicks: number;
  doorOpen: number;
  spawnTimer: number;
  turretTimer: number;
  casemateTimer: number;
  turretAngle: number;
}

export interface MissileSilo {
  id: string;
  x: number;
  y: number; // ground surface line
  state: 'CLOSED' | 'OPENING' | 'RISING' | 'FIRED' | 'DESTROYED';
  progress: number;
  timer: number;
  missileHp: number;
  flashTicks: number;
}

export interface MlrsTruck {
  id: string;
  x: number;
  y: number; // ground baseline
  hp: number;
  maxHp: number;
  alive: boolean;
  flashTicks: number;
  elevate: number;
  salvoTimer: number;
  salvoRemaining: number;
}

/**
 * Phase 9 Heavy Fortifications:
 * 1. Multi-Deck Reinforced Command Bunker (casemate MG + upper rotating AA turret + sliding blast door + vulnerable roof hatch)
 * 2. Subterranean Retractable Missile Silo (amber strobe -> doors slide -> missile lifts -> high-risk skill shot chain explosion!)
 * 3. Armored HIMARS / MLRS Rocket Launcher Truck (elevates 6-tube pod -> howling 6-rocket curved barrages)
 */
export class HeavyBunkerSystem {
  bunkers: MultiDeckBunker[] = [];
  silos: MissileSilo[] = [];
  mlrsTrucks: MlrsTruck[] = [];

  reset(isStage2: boolean, loopNumber: number): void {
    const mult = 1 + (loopNumber - 1) * 0.35;
    if (isStage2) {
      this.bunkers = [
        { id: 'mb-1', x: 760, y: 192, hp: Math.round(42 * mult), maxHp: Math.round(42 * mult), alive: true, flashTicks: 0, doorOpen: 0, spawnTimer: 160, turretTimer: 75, casemateTimer: 60, turretAngle: Math.PI },
        { id: 'mb-2', x: 2820, y: 192, hp: Math.round(48 * mult), maxHp: Math.round(48 * mult), alive: true, flashTicks: 0, doorOpen: 0, spawnTimer: 140, turretTimer: 68, casemateTimer: 52, turretAngle: Math.PI },
      ];
      this.silos = [
        { id: 'silo-1', x: 1480, y: 192, state: 'CLOSED', progress: 0, timer: 90, missileHp: 8, flashTicks: 0 },
        { id: 'silo-2', x: 3280, y: 192, state: 'CLOSED', progress: 0, timer: 110, missileHp: 9, flashTicks: 0 },
      ];
      this.mlrsTrucks = [
        { id: 'mlrs-1', x: 1720, y: 192, hp: Math.round(28 * mult), maxHp: Math.round(28 * mult), alive: true, flashTicks: 0, elevate: 0, salvoTimer: 110, salvoRemaining: 0 },
        { id: 'mlrs-2', x: 3480, y: 192, hp: Math.round(30 * mult), maxHp: Math.round(30 * mult), alive: true, flashTicks: 0, elevate: 0, salvoTimer: 95, salvoRemaining: 0 },
      ];
    } else {
      this.bunkers = [
        { id: 'mb-s1', x: 1860, y: 192, hp: Math.round(34 * mult), maxHp: Math.round(34 * mult), alive: true, flashTicks: 0, doorOpen: 0, spawnTimer: 190, turretTimer: 85, casemateTimer: 70, turretAngle: Math.PI },
      ];
      this.silos = [
        { id: 'silo-s1', x: 2440, y: 192, state: 'CLOSED', progress: 0, timer: 100, missileHp: 7, flashTicks: 0 },
      ];
      this.mlrsTrucks = [
        { id: 'mlrs-s1', x: 2960, y: 192, hp: Math.round(24 * mult), maxHp: Math.round(24 * mult), alive: true, flashTicks: 0, elevate: 0, salvoTimer: 120, salvoRemaining: 0 },
      ];
    }
  }

  appendHomingTargets(out: HomingTarget[]): void {
    for (const b of this.bunkers) {
      if (b.alive) out.push({ id: b.id, x: b.x + 36, y: b.y - 28, priority: 5 });
    }
    for (const s of this.silos) {
      if (s.state === 'RISING' || s.state === 'OPENING') {
        out.push({ id: s.id, x: s.x, y: s.y - 24 * s.progress, priority: 7 });
      }
    }
    for (const m of this.mlrsTrucks) {
      if (m.alive) out.push({ id: m.id, x: m.x + 26, y: m.y - 16, priority: 6 });
    }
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
    onScore: (points: number) => void,
    onKill: () => void,
  ): void {
    const effDmg = damage * armorMult;
    for (const b of this.bunkers) {
      if (!b.alive) continue;
      if (Math.hypot(b.x + 36 - x, b.y - 26 - y) <= radius + 34) {
        // Bonus critical damage for roof-hatch hits (Bunker-Buster or Jetpack bombing!)
        const roofCrit = y < b.y - 42 ? 1.65 : 1;
        this.damageBunker(b, effDmg * roofCrit, camera, particles, audio, onScore, onKill);
      }
    }
    for (const s of this.silos) {
      if (s.state !== 'OPENING' && s.state !== 'RISING') continue;
      if (Math.hypot(s.x - x, s.y - 18 - y) <= radius + 22) {
        this.damageSilo(s, effDmg, camera, particles, audio, onScore, onKill);
      }
    }
    for (const m of this.mlrsTrucks) {
      if (!m.alive) continue;
      if (Math.hypot(m.x + 26 - x, m.y - 16 - y) <= radius + 28) {
        this.damageMlrs(m, effDmg, camera, particles, audio, onScore, onKill);
      }
    }
  }

  private damageBunker(
    b: MultiDeckBunker,
    dmg: number,
    camera: Camera,
    particles: ParticleSystem,
    audio: AudioHooks,
    onScore: (points: number) => void,
    onKill: () => void,
  ): void {
    b.hp -= dmg;
    b.flashTicks = 2;
    if (b.hp <= 0) {
      b.alive = false;
      audio.onBunkerCrumble();
      camera.shake(6.2, 0.36);
      particles.spawnExplosion(b.x + 20, b.y - 18, 'large');
      particles.spawnExplosion(b.x + 52, b.y - 36, 'large');
      particles.spawnBridgeFirePillar(b.x + 36, b.y);
      particles.spawnScorePopup(b.x + 36, b.y - 52, 2500);
      onScore(2500);
      onKill();
    } else {
      audio.onHitArmor();
    }
  }

  private damageSilo(
    s: MissileSilo,
    dmg: number,
    camera: Camera,
    particles: ParticleSystem,
    audio: AudioHooks,
    onScore: (points: number) => void,
    onKill: () => void,
  ): void {
    s.missileHp -= dmg;
    s.flashTicks = 2;
    if (s.missileHp <= 0) {
      // High-risk skill shot: internal underground chain detonation + giant flame geyser!
      s.state = 'DESTROYED';
      audio.onC4Detonate();
      camera.shake(8.5, 0.55);
      particles.spawnExplosion(s.x, s.y - 12, 'large');
      particles.spawnExplosion(s.x, s.y - 42, 'large');
      particles.spawnBridgeFirePillar(s.x, s.y);
      particles.spawnLabelPopup(s.x, s.y - 60, 'SILO BOOM! +4000', '#ffe058');
      onScore(4000);
      onKill();
    }
  }

  private damageMlrs(
    m: MlrsTruck,
    dmg: number,
    camera: Camera,
    particles: ParticleSystem,
    audio: AudioHooks,
    onScore: (points: number) => void,
    onKill: () => void,
  ): void {
    m.hp -= dmg;
    m.flashTicks = 2;
    if (m.hp <= 0) {
      m.alive = false;
      audio.onExplode('large');
      camera.shake(5.5, 0.32);
      particles.spawnExplosion(m.x + 26, m.y - 18, 'large');
      particles.spawnBridgeFirePillar(m.x + 26, m.y);
      particles.spawnScorePopup(m.x + 26, m.y - 38, 1800);
      onScore(1800);
      onKill();
    } else {
      audio.onHitArmor();
    }
  }

  update(
    fixedDt: number,
    tickCount: number,
    difficulty: DifficultyMode,
    director: CombatDirector,
    camera: Camera,
    playerX: number,
    playerY: number,
    projectiles: ProjectileSystem,
    particles: ParticleSystem,
    audio: AudioHooks,
    onScore: (points: number) => void,
    onKill: () => void,
    onSpawnSoldier: (x: number, y: number, kind: 'RUNNER' | 'HEAVY') => void,
  ): void {
    // 1. Multi-Deck Command Bunkers
    for (const b of this.bunkers) {
      if (!b.alive) continue;
      if (b.flashTicks > 0) b.flashTicks -= 1;
      if (b.x > camera.rightEdge + 40 || b.x + 72 < camera.leftEdge - 40) continue;

      if (b.hp < b.maxHp * 0.55 && tickCount % 8 === 0) {
        particles.spawnTrailPuff(b.x + 22 + (tickCount % 30), b.y - 46, '#282c34', 5);
      }

      // Upper AA turret aims smoothly & fires
      b.turretAngle = Math.atan2(playerY - (b.y - 54), playerX - (b.x + 36));
      b.turretTimer -= 1;
      if (b.turretTimer <= 0 && director.canFire(projectiles.countActiveEnemyBullets(), difficulty)) {
        b.turretTimer = 95;
        projectiles.spawnEnemyBullet(
          'ROCKET',
          b.x + 36 + Math.cos(b.turretAngle) * 14,
          b.y - 54 + Math.sin(b.turretAngle) * 14,
          Math.cos(b.turretAngle) * 135,
          Math.sin(b.turretAngle) * 135,
        );
      }

      // Lower dual MG casemate
      b.casemateTimer -= 1;
      if (b.casemateTimer <= 0 && director.canFire(projectiles.countActiveEnemyBullets(), difficulty)) {
        b.casemateTimer = 78;
        const dir = playerX < b.x + 36 ? -1 : 1;
        projectiles.spawnEnemyBullet('TURRET', b.x + 36 + dir * 24, b.y - 18, dir * 130, -8);
        projectiles.spawnEnemyBullet('TURRET', b.x + 36 + dir * 24, b.y - 12, dir * 124, 14);
      }

      // Sliding blast door spawns riflemen/shield troopers
      b.spawnTimer -= 1;
      if (b.spawnTimer <= 0) {
        b.doorOpen = 1;
        b.spawnTimer = 260;
        onSpawnSoldier(b.x + 36, b.y, tickCount % 2 === 0 ? 'HEAVY' : 'RUNNER');
      } else if (b.doorOpen > 0) {
        b.doorOpen = Math.max(0, b.doorOpen - fixedDt * 1.1);
      }

      // Player bullets vs Bunker & Roof Hatch
      const bodyRect: Rect = { x: b.x + 2, y: b.y - 50, w: 68, h: 50 };
      for (const pb of projectiles.playerBullets) {
        if (!pb.active || pb.kind === 'ALLIED') continue;
        if (pb.piercing && pb.lastHitId === b.id) continue;
        if (!rectsOverlap(projectiles.getBulletRect(pb.x, pb.y, pb.radius), bodyRect)) continue;
        if (pb.piercing) pb.lastHitId = b.id;
        else pb.active = false;
        const roofCrit = pb.y < b.y - 42 ? 1.5 : 1;
        particles.spawnArmorSpark(pb.x, pb.y);
        this.damageBunker(b, pb.damage * roofCrit, camera, particles, audio, onScore, onKill);
        if (!b.alive) break;
      }
    }

    // 2. Subterranean Retractable Missile Silos
    for (const s of this.silos) {
      if (s.state === 'DESTROYED' || s.state === 'FIRED') continue;
      if (s.flashTicks > 0) s.flashTicks -= 1;
      if (s.x > camera.rightEdge + 20 || s.x < camera.leftEdge - 30) continue;

      if (s.state === 'CLOSED') {
        s.timer -= 1;
        if (s.timer <= 0) {
          s.state = 'OPENING';
          audio.onSiloOpen();
        }
      } else if (s.state === 'OPENING') {
        s.progress = Math.min(1, s.progress + fixedDt * 0.9);
        if (tickCount % 4 === 0) particles.spawnTrailPuff(s.x, s.y - 2, '#eef4ff', 4);
        if (s.progress >= 1) {
          s.state = 'RISING';
          s.progress = 0;
        }
      } else if (s.state === 'RISING') {
        s.progress = Math.min(1, s.progress + fixedDt * 0.6);
        if (s.progress >= 1) {
          s.state = 'FIRED';
          // Launches skyward then arches back down toward player!
          const dir = playerX < s.x ? -1 : 1;
          projectiles.spawnEnemyBullet('SILO_MISSILE', s.x, s.y - 36, dir * 82, -165, 220, 6);
          audio.onTankFire();
          particles.spawnBridgeFirePillar(s.x, s.y);
        } else {
          // Vulnerable exposed missile skill-shot hitbox!
          const mRect: Rect = { x: s.x - 8, y: s.y - 38 * s.progress, w: 16, h: 38 * s.progress };
          for (const pb of projectiles.playerBullets) {
            if (!pb.active || pb.kind === 'ALLIED') continue;
            if (!rectsOverlap(projectiles.getBulletRect(pb.x, pb.y, pb.radius), mRect)) continue;
            if (!pb.piercing) pb.active = false;
            this.damageSilo(s, pb.damage, camera, particles, audio, onScore, onKill);
            if (s.missileHp <= 0) break;
          }
        }
      }
    }

    // 3. Armored HIMARS / MLRS Rocket Trucks
    for (const m of this.mlrsTrucks) {
      if (!m.alive) continue;
      if (m.flashTicks > 0) m.flashTicks -= 1;
      if (m.x > camera.rightEdge + 28 || m.x + 52 < camera.leftEdge - 30) continue;

      if (m.salvoRemaining > 0) {
        m.elevate = Math.min(1, m.elevate + fixedDt * 2.5);
        m.salvoTimer -= 1;
        if (m.salvoTimer <= 0) {
          m.salvoRemaining -= 1;
          m.salvoTimer = 9;
          const dir = playerX < m.x + 26 ? -1 : 1;
          projectiles.spawnEnemyBullet(
            'MLRS_ROCKET',
            m.x + 24,
            m.y - 26,
            dir * (95 + m.salvoRemaining * 16),
            -125 - m.salvoRemaining * 10,
            190,
            4,
          );
          particles.spawnTrailPuff(m.x + 24, m.y - 24, '#e8eef8', 5);
        }
      } else {
        m.salvoTimer -= 1;
        if (m.salvoTimer <= 0) {
          m.salvoRemaining = 6;
          m.salvoTimer = 14;
        }
      }

      const tRect: Rect = { x: m.x, y: m.y - 28, w: 52, h: 28 };
      for (const pb of projectiles.playerBullets) {
        if (!pb.active || pb.kind === 'ALLIED') continue;
        if (pb.piercing && pb.lastHitId === m.id) continue;
        if (!rectsOverlap(projectiles.getBulletRect(pb.x, pb.y, pb.radius), tRect)) continue;
        if (pb.piercing) pb.lastHitId = m.id;
        else pb.active = false;
        particles.spawnArmorSpark(pb.x, pb.y);
        this.damageMlrs(m, pb.damage, camera, particles, audio, onScore, onKill);
        if (!m.alive) break;
      }
    }
  }

  render(ctx: CanvasRenderingContext2D, camera: Camera, tickCount: number): void {
    // 1. Multi-Deck Command Bunkers
    for (const b of this.bunkers) {
      const sx = camera.worldToScreenX(b.x);
      const sy = camera.worldToScreenY(b.y);
      if (sx + 76 < 0 || sx > camera.width) continue;

      if (!b.alive) {
        // Collapsing flaming ruin heap
        ctx.fillStyle = '#282c34';
        ctx.fillRect(sx + 4, sy - 14, 64, 14);
        ctx.fillStyle = '#505660';
        ctx.fillRect(sx + 12, sy - 20, 44, 8);
        if (tickCount % 6 < 3) {
          ctx.fillStyle = '#ff6818';
          ctx.fillRect(sx + 28, sy - 22, 8, 8);
        }
        continue;
      }

      const dmgRatio = b.hp / b.maxHp;
      ctx.fillStyle = b.flashTicks > 0 ? '#ffffff' : '#08060a';
      ctx.fillRect(sx, sy - 50, 72, 50);
      if (b.flashTicks === 0) {
        // Reinforced concrete structure
        ctx.fillStyle = dmgRatio < 0.5 ? '#484c52' : '#6e747c';
        ctx.fillRect(sx + 2, sy - 48, 68, 48);
        ctx.fillStyle = '#9aa0aa';
        ctx.fillRect(sx + 2, sy - 48, 68, 5);
        // Vulnerable roof hatch (cyan/yellow caution striping!)
        ctx.fillStyle = tickCount % 16 < 8 ? '#ffe058' : '#30343c';
        ctx.fillRect(sx + 22, sy - 52, 28, 4);
        // Cracks + rebar on damaged state
        if (dmgRatio < 0.7) {
          ctx.fillStyle = '#14161a';
          ctx.fillRect(sx + 14, sy - 38, 3, 18);
          ctx.fillRect(sx + 48, sy - 28, 12, 2);
        }
        // Lower dual MG casemate slits
        ctx.fillStyle = '#100404';
        ctx.fillRect(sx + 6, sy - 20, 14, 6);
        ctx.fillRect(sx + 52, sy - 20, 14, 6);
        ctx.fillStyle = tickCount % 12 < 4 ? '#ff3828' : '#781010';
        ctx.fillRect(sx + 10, sy - 18, 6, 2);
        ctx.fillRect(sx + 56, sy - 18, 6, 2);
        // Central sliding blast door
        const doorW = Math.round(16 * (1 - b.doorOpen));
        ctx.fillStyle = '#14161a';
        ctx.fillRect(sx + 28, sy - 24, 16, 24);
        if (doorW > 0) {
          ctx.fillStyle = '#38404c';
          ctx.fillRect(sx + 28, sy - 24, doorW, 24);
        }
        // Upper rotating AA/Rocket turret
        ctx.fillStyle = '#283038';
        ctx.fillRect(sx + 26, sy - 60, 20, 10);
        const bx = sx + 36 + Math.round(Math.cos(b.turretAngle) * 14);
        const by = sy - 54 + Math.round(Math.sin(b.turretAngle) * 14);
        ctx.strokeStyle = '#cbd4e2';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(sx + 36, sy - 54);
        ctx.lineTo(bx, by);
        ctx.stroke();
        ctx.lineWidth = 1;
      }
    }

    // 2. Subterranean Retractable Missile Silos
    for (const s of this.silos) {
      const sx = camera.worldToScreenX(s.x);
      const sy = camera.worldToScreenY(s.y);
      if (sx < -36 || sx > camera.width + 36) continue;

      // Flush steel doors + amber strobes
      const doorShift = s.state === 'OPENING' ? Math.round(s.progress * 14) : s.state === 'CLOSED' ? 0 : 14;
      ctx.fillStyle = '#242a32';
      ctx.fillRect(sx - 20, sy - 4, 40, 8);
      if (s.state !== 'DESTROYED') {
        ctx.fillStyle = '#707884';
        ctx.fillRect(sx - 18 - doorShift, sy - 3, 18, 5);
        ctx.fillRect(sx + doorShift, sy - 3, 18, 5);
      } else {
        ctx.fillStyle = '#0c0806';
        ctx.fillRect(sx - 14, sy - 2, 28, 6);
        if (tickCount % 6 < 3) {
          ctx.fillStyle = '#ff6818';
          ctx.fillRect(sx - 6, sy - 8, 12, 8);
        }
      }
      if (s.state === 'OPENING' || s.state === 'RISING') {
        const strobe = tickCount % 8 < 4;
        ctx.fillStyle = strobe ? '#ffaa20' : '#402808';
        ctx.fillRect(sx - 22, sy - 6, 4, 4);
        ctx.fillRect(sx + 18, sy - 6, 4, 4);
      }
      if (s.state === 'RISING') {
        const mh = Math.round(38 * s.progress);
        ctx.fillStyle = s.flashTicks > 0 ? '#ffffff' : '#08060a';
        ctx.fillRect(sx - 7, sy - mh, 14, mh);
        if (s.flashTicks === 0) {
          ctx.fillStyle = '#eef4ff';
          ctx.fillRect(sx - 5, sy - mh + 6, 10, Math.max(2, mh - 6));
          ctx.fillStyle = '#ff2828';
          ctx.fillRect(sx - 4, sy - mh, 8, 7); // warhead cone
        }
      }
    }

    // 3. Armored HIMARS / MLRS Rocket Launcher Trucks
    for (const m of this.mlrsTrucks) {
      if (!m.alive) continue;
      const sx = camera.worldToScreenX(m.x);
      const sy = camera.worldToScreenY(m.y);
      if (sx + 56 < 0 || sx > camera.width) continue;

      ctx.fillStyle = m.flashTicks > 0 ? '#ffffff' : '#08060a';
      ctx.fillRect(sx, sy - 26, 52, 22);
      if (m.flashTicks === 0) {
        // Armored olive chassis + cab
        ctx.fillStyle = '#4e5e3c';
        ctx.fillRect(sx + 2, sy - 16, 48, 12);
        ctx.fillStyle = '#6c8052';
        ctx.fillRect(sx + 2, sy - 24, 18, 12);
        ctx.fillStyle = '#58c8e8'; // armored cab glass
        ctx.fillRect(sx + 4, sy - 22, 8, 5);
        // Elevating 6-tube rocket pod
        ctx.save();
        ctx.translate(sx + 34, sy - 16);
        ctx.rotate(-0.45 * m.elevate - 0.15);
        ctx.fillStyle = '#38442c';
        ctx.fillRect(-10, -14, 24, 14);
        ctx.fillStyle = '#ffe058';
        ctx.fillRect(-11, -12, 3, 3);
        ctx.fillRect(-11, -6, 3, 3);
        ctx.restore();
      }
      // Heavy tires
      for (const wx of [8, 28, 42]) {
        ctx.fillStyle = '#14161a';
        ctx.fillRect(sx + wx, sy - 8, 9, 8);
        ctx.fillStyle = '#5c6470';
        ctx.fillRect(sx + wx + 2, sy - 6, 5, 4);
      }
    }
  }
}
