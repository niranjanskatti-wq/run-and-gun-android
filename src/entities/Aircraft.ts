import type { AudioHooks } from '../audio/AudioHooks';
import type { Camera } from '../core/Camera';
import type { LevelData, WeaponCode } from '../levels/LevelTypes';
import { PALETTE } from '../rendering/Palette';
import type { ParticleSystem } from '../systems/ParticleSystem';
import type { HomingTarget, ProjectileSystem } from '../systems/ProjectileSystem';
import { rectsOverlap, type Rect } from './EntityTypes';

export interface AircraftEntity {
  id: string;
  kind: 'JET_STRIKE' | 'CARGO_DROP';
  triggerX: number;
  altitudeY: number;
  weaponType: WeaponCode;
  phase: 'WAITING' | 'WARNING' | 'FLYING' | 'DONE';
  warningTicks: number;
  x: number;
  y: number;
  vx: number;
  hp: number;
  flashTicks: number;
  dropCooldown: number;
  dropsRemaining: number;
}

export interface SupplyCrateEntity {
  active: boolean;
  x: number;
  y: number;
  vy: number;
  chuteOpen: boolean;
  weaponType: WeaponCode;
  swayPhase: number;
}

/**
 * Manages supersonic Airstrike Fighter Jets (warning klaxon + banner + whistling carpet bombs,
 * shootable for +5000 Air-Ace bonus!) and Heavy Supply Cargo Planes dropping Parachute Supply Crates.
 */
export class AircraftSystem {
  aircraft: AircraftEntity[] = [];
  crates: SupplyCrateEntity[] = [];
  activeWarningTicks = 0;

  reset(level: LevelData, loopNumber: number): void {
    const scale = 1 + (loopNumber - 1) * 0.3;
    this.aircraft = level.aircraftTriggers.map((m) => ({
      id: m.id,
      kind: m.kind,
      triggerX: m.triggerX,
      altitudeY: m.altitudeY,
      weaponType: m.weaponType ?? 'H',
      phase: 'WAITING',
      warningTicks: 0,
      x: 0,
      y: m.altitudeY,
      vx: m.kind === 'JET_STRIKE' ? -275 : -82,
      hp: m.kind === 'JET_STRIKE' ? Math.round(8 * scale) : Math.round(16 * scale),
      flashTicks: 0,
      dropCooldown: m.kind === 'JET_STRIKE' ? 14 : 45,
      dropsRemaining: m.kind === 'JET_STRIKE' ? 5 : 2,
    }));
    this.crates = [];
    this.activeWarningTicks = 0;
  }

  appendHomingTargets(out: HomingTarget[]): void {
    for (const a of this.aircraft) {
      if (a.phase === 'FLYING' && a.kind === 'JET_STRIKE') {
        out.push({ id: a.id, x: a.x, y: a.y, priority: 7, aerial: true });
      }
    }
  }

  update(
    fixedDt: number,
    camera: Camera,
    level: LevelData,
    playerX: number,
    playerHurtbox: Rect,
    projectiles: ProjectileSystem,
    particles: ParticleSystem,
    audio: AudioHooks,
    onScore: (pts: number) => void,
    onCratePickup: (weapon: WeaponCode) => void,
  ): void {
    this.activeWarningTicks = 0;

    for (const a of this.aircraft) {
      if (a.phase === 'DONE') continue;
      if (a.flashTicks > 0) a.flashTicks -= 1;

      if (a.phase === 'WAITING' && playerX >= a.triggerX) {
        if (a.kind === 'JET_STRIKE') {
          a.phase = 'WARNING';
          a.warningTicks = 78; // 1.3s sharp klaxon warning before supersonic pass!
          audio.onAirstrikeWarning();
        } else {
          a.phase = 'FLYING';
          a.x = camera.rightEdge + 48;
          a.y = a.altitudeY;
        }
        continue;
      }

      if (a.phase === 'WARNING') {
        a.warningTicks -= 1;
        this.activeWarningTicks = Math.max(this.activeWarningTicks, a.warningTicks);
        if (a.warningTicks <= 0) {
          a.phase = 'FLYING';
          a.x = camera.rightEdge + 54;
          a.y = a.altitudeY;
          audio.onJetFlyby();
        }
        continue;
      }

      // === FLYING ===
      a.x += a.vx * fixedDt;

      if (a.kind === 'JET_STRIKE') {
        particles.spawnTrailPuff(a.x + 26, a.y + 1, '#fff0c0', 3);
        if (a.x < camera.rightEdge - 20 && a.dropsRemaining > 0) {
          a.dropCooldown -= 1;
          if (a.dropCooldown <= 0) {
            a.dropsRemaining -= 1;
            a.dropCooldown = 14;
            projectiles.spawnEnemyBullet('BOMB', a.x, a.y + 8, -46, 22, 260, 5);
          }
        }
      } else {
        // Cargo supply plane drops glowing red-and-gold parachute crates
        if (a.x < camera.rightEdge - 50 && a.x > camera.leftEdge + 60 && a.dropsRemaining > 0) {
          a.dropCooldown -= 1;
          if (a.dropCooldown <= 0) {
            const dropWeapon: WeaponCode = a.dropsRemaining === 2 ? a.weaponType : 'S';
            a.dropsRemaining -= 1;
            a.dropCooldown = 78;
            this.crates.push({
              active: true,
              x: a.x,
              y: a.y + 12,
              vy: 34,
              chuteOpen: true,
              weaponType: dropWeapon,
              swayPhase: a.dropsRemaining * 2.1,
            });
          }
        }
      }

      // Shooting down Jet gives massive +5000 Air-Ace bonus!
      const rect: Rect = a.kind === 'JET_STRIKE'
        ? { x: a.x - 24, y: a.y - 8, w: 48, h: 16 }
        : { x: a.x - 32, y: a.y - 12, w: 64, h: 24 };
      for (const b of projectiles.playerBullets) {
        if (!b.active) continue;
        if (b.piercing && b.lastHitId === a.id) continue;
        if (!rectsOverlap(projectiles.getBulletRect(b.x, b.y, b.radius), rect)) continue;
        if (b.piercing) b.lastHitId = a.id;
        else b.active = false;
        a.hp -= b.damage;
        a.flashTicks = 2;
        if (a.hp <= 0) {
          a.phase = 'DONE';
          audio.onExplode('large');
          camera.shake(6.0, 0.36);
          particles.spawnExplosion(a.x, a.y, 'large');
          if (a.kind === 'JET_STRIKE') {
            particles.spawnLabelPopup(a.x, a.y - 12, 'AIR ACE +5000!', '#58f0ff');
            onScore(5000);
          } else {
            particles.spawnScorePopup(a.x, a.y - 12, 1000);
            onScore(1000);
            this.crates.push({
              active: true,
              x: a.x,
              y: a.y + 8,
              vy: 34,
              chuteOpen: true,
              weaponType: a.weaponType,
              swayPhase: 0,
            });
          }
          break;
        } else {
          audio.onHitArmor();
          particles.spawnArmorSpark(b.x, b.y);
        }
      }

      if (a.x < camera.leftEdge - 90) {
        a.phase = 'DONE';
      }
    }

    // Update Parachute Supply Crates
    for (const c of this.crates) {
      if (!c.active) continue;
      if (c.chuteOpen) {
        c.swayPhase += 0.06;
        c.y += c.vy * fixedDt;
        c.x += Math.sin(c.swayPhase) * 14 * fixedDt;

        // Land gently on solids or one-way ledges
        for (const s of level.solids) {
          if (c.x >= s.x && c.x <= s.x + s.w && c.y + 8 >= s.y && c.y <= s.y + 12) {
            c.y = s.y - 8;
            c.chuteOpen = false;
            break;
          }
        }
        if (c.chuteOpen) {
          for (const l of level.oneWayLedges) {
            if (c.x >= l.x && c.x <= l.x + l.w && c.y + 8 >= l.y && c.y <= l.y + 10) {
              c.y = l.y - 8;
              c.chuteOpen = false;
              break;
            }
          }
        }
      }

      const cRect: Rect = { x: c.x - 10, y: c.y - 8, w: 20, h: 16 };
      if (rectsOverlap(cRect, playerHurtbox)) {
        c.active = false;
        onCratePickup(c.weaponType);
        particles.spawnLabelPopup(c.x, c.y - 12, `${c.weaponType} +3 GREN!`, '#ffe058');
        onScore(1000);
      } else if (c.y > 260 || c.x < camera.leftEdge - 40) {
        c.active = false;
      }
    }
    this.crates = this.crates.filter((c) => c.active);
  }

  render(ctx: CanvasRenderingContext2D, camera: Camera, tickCount: number): void {
    for (const a of this.aircraft) {
      if (a.phase !== 'FLYING') continue;
      const sx = camera.worldToScreenX(a.x);
      const sy = camera.worldToScreenY(a.y);
      if (sx < -80 || sx > camera.width + 80) continue;

      if (a.flashTicks > 0) {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(sx - 28, sy - 9, 56, 18);
        continue;
      }

      if (a.kind === 'JET_STRIKE') {
        // Sleek supersonic delta-wing fighter jet streaking left!
        ctx.fillStyle = '#080a10';
        ctx.fillRect(sx - 24, sy - 4, 48, 9);
        ctx.fillStyle = '#8e98a8';
        ctx.fillRect(sx - 20, sy - 3, 42, 6);
        ctx.fillStyle = '#dce6f2';
        ctx.fillRect(sx - 18, sy - 3, 30, 2);
        // Swept tail fin + red insignia stripe
        ctx.fillStyle = '#d82020';
        ctx.fillRect(sx + 10, sy - 10, 10, 7);
        // Cockpit canopy
        ctx.fillStyle = '#38d8ff';
        ctx.fillRect(sx - 14, sy - 6, 10, 3);
        // Afterburner flame plume
        const plume = tickCount % 2 === 0 ? 14 : 9;
        ctx.fillStyle = '#ff6818';
        ctx.fillRect(sx + 22, sy - 3, plume, 6);
        ctx.fillStyle = '#fff058';
        ctx.fillRect(sx + 22, sy - 2, plume - 4, 4);
      } else {
        // Heavy Supply Cargo Plane
        ctx.fillStyle = '#080a0c';
        ctx.fillRect(sx - 34, sy - 10, 68, 20);
        ctx.fillStyle = '#486048';
        ctx.fillRect(sx - 32, sy - 8, 64, 16);
        ctx.fillStyle = '#74906e';
        ctx.fillRect(sx - 30, sy - 8, 60, 5);
        ctx.fillStyle = '#d8e0ec';
        ctx.fillRect(sx - 28, sy - 5, 10, 5); // cockpit
        ctx.fillStyle = '#e02820';
        ctx.fillRect(sx + 18, sy - 14, 12, 8); // tail wing
        ctx.fillStyle = '#ffe058';
        ctx.fillRect(sx - 4, sy - 2, 10, 4); // cargo stripe
      }
    }

    // Glowing Red-and-Gold Parachute Supply Crates
    for (const c of this.crates) {
      const sx = camera.worldToScreenX(c.x);
      const sy = camera.worldToScreenY(c.y);
      if (sx < -20 || sx > camera.width + 20) continue;

      if (c.chuteOpen) {
        ctx.strokeStyle = '#eef4ff';
        ctx.beginPath();
        ctx.moveTo(sx - 11, sy - 22);
        ctx.lineTo(sx - 5, sy - 8);
        ctx.moveTo(sx + 11, sy - 22);
        ctx.lineTo(sx + 5, sy - 8);
        ctx.stroke();

        ctx.fillStyle = '#08060a';
        ctx.fillRect(sx - 13, sy - 31, 26, 10);
        ctx.fillStyle = '#f8f8ff';
        ctx.fillRect(sx - 12, sy - 30, 24, 8);
        ctx.fillStyle = PALETTE.bandBright;
        ctx.fillRect(sx - 6, sy - 30, 12, 8);
      }

      const glow = Math.floor(tickCount / 5) % 2 === 0;
      ctx.fillStyle = '#08060a';
      ctx.fillRect(sx - 9, sy - 8, 18, 16);
      ctx.fillStyle = glow ? '#ffe058' : '#d89a18';
      ctx.fillRect(sx - 8, sy - 7, 16, 14);
      ctx.fillStyle = '#c81c18';
      ctx.fillRect(sx - 6, sy - 5, 12, 10);
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 7px monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(c.weaponType, sx, sy);
    }
    ctx.textAlign = 'left';

    // Sharp flashing Airstrike warning banner + pulsing entry arrow
    if (this.activeWarningTicks > 0 && Math.floor(tickCount / 5) % 2 === 0) {
      ctx.fillStyle = 'rgba(180, 16, 16, 0.85)';
      ctx.fillRect(Math.round(camera.width / 2 - 96), 44, 192, 18);
      ctx.strokeStyle = '#ffe058';
      ctx.strokeRect(Math.round(camera.width / 2 - 96) + 0.5, 44.5, 191, 17);
      ctx.fillStyle = '#fff058';
      ctx.font = 'bold 8px monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('⚠ AIRSTRIKE INCOMING ⚠', camera.width / 2, 53);

      // Entry arrow on right edge
      ctx.fillStyle = '#ff3828';
      ctx.fillText('◄◄', camera.width - 18, 53);
      ctx.textAlign = 'left';
    }
  }
}
