import type { AudioHooks } from '../audio/AudioHooks';
import type { Camera } from '../core/Camera';
import type { LevelData } from '../levels/LevelTypes';
import { PALETTE } from '../rendering/Palette';
import type { ParticleSystem } from '../systems/ParticleSystem';
import type { AimDirection, Facing } from './EntityTypes';

export type OrdnanceType = 'M67' | 'CBU' | 'NAPALM' | 'BUNKER_BUSTER' | 'C4';

export const ORDNANCE_ORDER: readonly OrdnanceType[] = [
  'M67',
  'CBU',
  'NAPALM',
  'BUNKER_BUSTER',
  'C4',
];

export const ORDNANCE_LABELS: Record<OrdnanceType, string> = {
  M67: 'M67',
  CBU: 'CBU',
  NAPALM: 'NPLM',
  BUNKER_BUSTER: 'GBU',
  C4: 'C4',
};

export interface OrdnanceEntity {
  active: boolean;
  type: OrdnanceType | 'SUBMUNITION';
  x: number;
  y: number;
  vx: number;
  vy: number;
  rot: number;
  bounced: boolean;
  stuck: boolean;
  fuseTicks: number;
  embeddedTicks: number; // for GBU Bunker-Buster 0.3s drill delay
}

export interface NapalmFirePatch {
  x: number;
  y: number;
  width: number;
  lifeTicks: number;
  maxLife: number;
}

export interface OrdnanceBlastEvent {
  readonly x: number;
  readonly y: number;
  readonly radius: number;
  readonly damage: number;
  readonly armorMult: number;
  readonly heavyHitStop: boolean;
}

const STARTING_COUNT = 8;
const MAX_COUNT = 16;

/**
 * Phase 9 Tactical Ordnance & Bomb System with 5 selectable explosive types:
 * 1. M67 Frag Grenade — classic bouncing HE
 * 2. CBU Cluster Bomb — splits into 6 whistling sub-munitions
 * 3. Mk-77 Napalm / Incendiary — rolling 4-second wall of bright additive fire
 * 4. GBU Bunker-Buster Drill Bomb — drops straight down when airborne, pauses 0.3s inside armor, 3x damage!
 * 5. C4 Demolition Charge — sticks to bunkers/ground, accelerating red beep LED, re-tap detonates!
 */
export class OrdnanceSystem {
  selected: OrdnanceType = 'M67';
  count = STARTING_COUNT;
  readonly activeOrdnance: OrdnanceEntity[] = [];
  readonly firePatches: NapalmFirePatch[] = [];
  private throwCooldown = 0;

  get hasPlantedC4(): boolean {
    return this.activeOrdnance.some((o) => o.active && o.type === 'C4' && o.stuck);
  }

  resetFull(): void {
    this.count = STARTING_COUNT;
    this.activeOrdnance.length = 0;
    this.firePatches.length = 0;
    this.throwCooldown = 0;
  }

  addAmmo(amount: number): void {
    this.count = Math.min(MAX_COUNT, this.count + amount);
  }

  cycleType(audio?: AudioHooks): OrdnanceType {
    const idx = ORDNANCE_ORDER.indexOf(this.selected);
    this.selected = ORDNANCE_ORDER[(idx + 1) % ORDNANCE_ORDER.length]!;
    audio?.onWeaponSwap();
    return this.selected;
  }

  setType(type: OrdnanceType): void {
    this.selected = type;
  }

  tick(): void {
    if (this.throwCooldown > 0) this.throwCooldown -= 1;
  }

  /**
   * Throws selected bomb/grenade, or detonates all planted C4 charges immediately when re-tapped!
   */
  tryThrowOrDetonate(
    originX: number,
    originY: number,
    facing: Facing,
    aimDir: AimDirection,
    isJetpacking: boolean,
    camera: Camera,
    particles: ParticleSystem,
    audio: AudioHooks,
  ): OrdnanceBlastEvent[] {
    // Re-tapping when C4 is planted triggers remote detonation!
    if (this.selected === 'C4' && this.hasPlantedC4) {
      const blasts: OrdnanceBlastEvent[] = [];
      for (const o of this.activeOrdnance) {
        if (o.active && o.type === 'C4') {
          o.active = false;
          audio.onC4Detonate();
          camera.shake(6.2, 0.34);
          particles.spawnExplosion(o.x, o.y, 'large');
          particles.spawnBridgeFirePillar(o.x, o.y + 4);
          blasts.push({ x: o.x, y: o.y, radius: 66, damage: 16, armorMult: 2.5, heavyHitStop: true });
        }
      }
      return blasts;
    }

    if (this.count <= 0 || this.throwCooldown > 0) return [];
    this.count -= 1;
    this.throwCooldown = 16;

    const isBusterDrop = this.selected === 'BUNKER_BUSTER' && (isJetpacking || aimDir === 'S');
    let vx = facing * 165;
    let vy = -175;
    if (isBusterDrop) {
      vx = facing * 28;
      vy = 95;
    } else if (aimDir === 'N') {
      vx = facing * 42;
      vy = -255;
    } else if (aimDir === 'NE' || aimDir === 'NW') {
      vx = facing * 145;
      vy = -225;
    } else if (aimDir === 'SE' || aimDir === 'SW' || aimDir === 'S') {
      vx = facing * 130;
      vy = -65;
    }

    this.activeOrdnance.push({
      active: true,
      type: this.selected,
      x: originX + facing * 5,
      y: originY - 2,
      vx,
      vy,
      rot: 0,
      bounced: false,
      stuck: false,
      fuseTicks: this.selected === 'C4' ? 240 : this.selected === 'M67' ? 54 : 85,
      embeddedTicks: 0,
    });

    if (this.selected === 'C4') audio.onC4Plant();
    else audio.onGrenadeThrow();
    return [];
  }

  detonateAt(
    o: OrdnanceEntity,
    camera: Camera,
    particles: ParticleSystem,
    audio: AudioHooks,
  ): OrdnanceBlastEvent {
    o.active = false;
    if (o.type === 'NAPALM') {
      audio.onNapalmCrackle();
      camera.shake(4.0, 0.25);
      particles.spawnExplosion(o.x, o.y, 'large');
      this.firePatches.push({ x: o.x - 36, y: o.y, width: 72, lifeTicks: 240, maxLife: 240 });
      return { x: o.x, y: o.y, radius: 52, damage: 7, armorMult: 1.5, heavyHitStop: false };
    }
    if (o.type === 'BUNKER_BUSTER') {
      audio.onBunkerCrumble();
      camera.shake(7.0, 0.4);
      particles.spawnExplosion(o.x, o.y, 'large');
      particles.spawnBridgeFirePillar(o.x, o.y + 4);
      return { x: o.x, y: o.y, radius: 62, damage: 15, armorMult: 3.0, heavyHitStop: true };
    }
    if (o.type === 'C4') {
      audio.onC4Detonate();
      camera.shake(6.2, 0.34);
      particles.spawnExplosion(o.x, o.y, 'large');
      return { x: o.x, y: o.y, radius: 66, damage: 16, armorMult: 2.5, heavyHitStop: true };
    }
    if (o.type === 'SUBMUNITION') {
      audio.onExplode('small');
      particles.spawnExplosion(o.x, o.y, 'small');
      return { x: o.x, y: o.y, radius: 30, damage: 5.5, armorMult: 1.0, heavyHitStop: false };
    }
    // M67 or CBU core
    audio.onExplode('large');
    camera.shake(4.8, 0.28);
    particles.spawnExplosion(o.x, o.y, 'large');
    particles.spawnBridgeFirePillar(o.x, o.y + 4);
    return { x: o.x, y: o.y, radius: 48, damage: 9.5, armorMult: 1.5, heavyHitStop: true };
  }

  private splitCluster(o: OrdnanceEntity, particles: ParticleSystem, audio: AudioHooks): void {
    o.active = false;
    audio.onExplode('small');
    particles.spawnExplosion(o.x, o.y, 'small');
    for (let i = 0; i < 6; i++) {
      const spreadVx = (i - 2.5) * 44;
      this.activeOrdnance.push({
        active: true,
        type: 'SUBMUNITION',
        x: o.x,
        y: o.y - 4,
        vx: spreadVx,
        vy: -115 - (i % 2) * 35,
        rot: i,
        bounced: false,
        stuck: false,
        fuseTicks: 48,
        embeddedTicks: 0,
      });
    }
  }

  update(
    fixedDt: number,
    level: LevelData,
    camera: Camera,
    particles: ParticleSystem,
    audio: AudioHooks,
  ): OrdnanceBlastEvent[] {
    const blasts: OrdnanceBlastEvent[] = [];

    for (const o of this.activeOrdnance) {
      if (!o.active) continue;

      if (o.embeddedTicks > 0) {
        o.embeddedTicks -= 1;
        if (o.embeddedTicks === 0) {
          blasts.push(this.detonateAt(o, camera, particles, audio));
        }
        continue;
      }

      o.fuseTicks -= 1;
      if (o.fuseTicks <= 0) {
        if (o.type === 'CBU') this.splitCluster(o, particles, audio);
        else blasts.push(this.detonateAt(o, camera, particles, audio));
        continue;
      }

      if (o.stuck) continue;

      const prevY = o.y;
      o.vy = Math.min(o.vy + 520 * fixedDt, 310);
      o.x += o.vx * fixedDt;
      o.y += o.vy * fixedDt;
      o.rot = (o.rot + 1) % 8;

      if (o.type === 'CBU' && o.vy > 15 && !o.bounced && o.fuseTicks < 68) {
        this.splitCluster(o, particles, audio);
        continue;
      }

      if (o.fuseTicks % 4 === 0) {
        particles.spawnTrailPuff(o.x, o.y, o.type === 'NAPALM' ? '#ff9830' : '#c8d0d8', 2);
      }

      let hitSurface = false;
      if (o.vy > 0) {
        for (const solid of level.solids) {
          if (o.x >= solid.x && o.x <= solid.x + solid.w && prevY + 4 <= solid.y + 4 && o.y + 4 >= solid.y) {
            o.y = solid.y - 4;
            hitSurface = true;
            break;
          }
        }
        if (!hitSurface) {
          for (const ledge of level.oneWayLedges) {
            if (o.x >= ledge.x && o.x <= ledge.x + ledge.w && prevY + 4 <= ledge.y + 4 && o.y + 4 >= ledge.y) {
              o.y = ledge.y - 4;
              hitSurface = true;
              break;
            }
          }
        }
      }

      if (hitSurface) {
        if (o.type === 'C4') {
          o.stuck = true;
          o.vx = 0;
          o.vy = 0;
          audio.onC4Plant();
        } else if (o.type === 'BUNKER_BUSTER') {
          o.embeddedTicks = 18; // 0.3s muffled drill rumble before blowing inside-out!
          o.vx = 0;
          o.vy = 0;
          audio.onBunkerBusterThud();
        } else if (o.type === 'NAPALM' || o.type === 'SUBMUNITION') {
          blasts.push(this.detonateAt(o, camera, particles, audio));
        } else if (!o.bounced) {
          o.bounced = true;
          o.vy = -Math.max(85, o.vy * 0.48);
          o.vx *= 0.62;
          audio.onGrenadeBounce();
          particles.spawnArmorSpark(o.x, o.y + 3);
        } else {
          blasts.push(this.detonateAt(o, camera, particles, audio));
        }
      } else if (o.y > 265) {
        o.active = false;
      }
    }

    for (let i = this.activeOrdnance.length - 1; i >= 0; i--) {
      if (!this.activeOrdnance[i]!.active) this.activeOrdnance.splice(i, 1);
    }

    // Update rolling Mk-77 Napalm fire walls (4s burn dealing continuous DoT blasts)
    for (let i = this.firePatches.length - 1; i >= 0; i--) {
      const p = this.firePatches[i]!;
      p.lifeTicks -= 1;
      if (p.lifeTicks % 20 === 0) {
        blasts.push({ x: p.x + p.width / 2, y: p.y - 8, radius: p.width * 0.55, damage: 1.6, armorMult: 1.2, heavyHitStop: false });
      }
      if (p.lifeTicks <= 0) this.firePatches.splice(i, 1);
    }

    return blasts;
  }

  render(ctx: CanvasRenderingContext2D, camera: Camera, tickCount: number): void {
    // Rolling Napalm walls
    for (const p of this.firePatches) {
      const sx = camera.worldToScreenX(p.x);
      const sy = camera.worldToScreenY(p.y);
      if (sx + p.width < 0 || sx > camera.width) continue;
      const alpha = Math.min(1, p.lifeTicks / 45);
      const prev = ctx.globalAlpha;
      ctx.globalAlpha = alpha;
      for (let dx = 0; dx < p.width; dx += 6) {
        const fh = 10 + ((dx * 7 + tickCount * 3) % 14);
        ctx.fillStyle = '#ff3818';
        ctx.fillRect(sx + dx, sy - fh, 6, fh);
        ctx.fillStyle = '#ffaa18';
        ctx.fillRect(sx + dx + 1, sy - fh + 3, 4, Math.max(2, fh - 4));
        ctx.fillStyle = '#fff088';
        ctx.fillRect(sx + dx + 2, sy - Math.floor(fh * 0.45), 2, Math.max(2, Math.floor(fh * 0.4)));
      }
      ctx.globalAlpha = prev;
    }

    for (const o of this.activeOrdnance) {
      if (!o.active) continue;
      const sx = camera.worldToScreenX(o.x);
      const sy = camera.worldToScreenY(o.y);
      if (sx < -14 || sx > camera.width + 14) continue;

      if (o.type === 'C4') {
        const blinkRate = o.fuseTicks < 60 ? 3 : 8;
        const led = Math.floor(tickCount / blinkRate) % 2 === 0;
        ctx.fillStyle = '#08060a';
        ctx.fillRect(sx - 5, sy - 4, 10, 8);
        ctx.fillStyle = '#8e8468';
        ctx.fillRect(sx - 4, sy - 3, 8, 6);
        ctx.fillStyle = led ? '#ff2020' : '#401010';
        ctx.fillRect(sx - 1, sy - 2, 3, 3);
      } else if (o.type === 'BUNKER_BUSTER') {
        ctx.fillStyle = '#08060a';
        ctx.fillRect(sx - 4, sy - 7, 8, 14);
        ctx.fillStyle = '#38464e';
        ctx.fillRect(sx - 3, sy - 6, 6, 12);
        ctx.fillStyle = '#ffe058';
        ctx.fillRect(sx - 3, sy + 2, 6, 3);
      } else if (o.type === 'NAPALM') {
        ctx.fillStyle = '#08060a';
        ctx.fillRect(sx - 4, sy - 4, 8, 8);
        ctx.fillStyle = '#ff6818';
        ctx.fillRect(sx - 3, sy - 3, 6, 6);
        ctx.fillStyle = '#fff060';
        ctx.fillRect(sx - 1, sy - 1, 3, 3);
      } else if (o.type === 'SUBMUNITION') {
        ctx.fillStyle = '#ffaa28';
        ctx.fillRect(sx - 2, sy - 2, 4, 4);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(sx - 1, sy - 1, 2, 2);
      } else {
        const flash = o.fuseTicks < 18 && o.fuseTicks % 4 < 2;
        ctx.fillStyle = '#08060a';
        ctx.fillRect(sx - 4, sy - 4, 8, 8);
        ctx.fillStyle = flash ? '#ff3838' : o.type === 'CBU' ? '#486888' : '#3d6e2c';
        ctx.fillRect(sx - 3, sy - 3, 6, 6);
        ctx.fillStyle = flash ? '#fff058' : '#96c860';
        ctx.fillRect(sx - 2, sy - 2, 3, 2);
        const px = sx + (o.rot < 4 ? -3 : 2);
        ctx.fillStyle = PALETTE.logoOrange;
        ctx.fillRect(px, sy - 4, 2, 2);
      }
    }
  }
}
