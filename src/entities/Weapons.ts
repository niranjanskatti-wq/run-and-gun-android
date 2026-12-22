import type { AudioHooks } from '../audio/AudioHooks';
import type { Camera } from '../core/Camera';
import {
  getWeaponSpec,
  weaponCodeToId,
  type WeaponId,
  type WeaponSpec,
} from '../data/WeaponCatalog';
import type { LevelData, WeaponCode } from '../levels/LevelTypes';
import { PALETTE } from '../rendering/Palette';
import { bakeCanvas, drawBakedSprite, type BakedSprite } from '../rendering/SpriteBaker';
import type { ParticleSystem } from '../systems/ParticleSystem';
import type { ProjectileSystem } from '../systems/ProjectileSystem';
import { AIM_VECTORS, rectsOverlap, type AimDirection, type Rect } from './EntityTypes';

export type EquippedWeapon = 'DEFAULT' | 'M' | 'S' | 'H' | 'F' | 'Z' | 'L';

export interface WeaponPodEntity {
  id: string;
  x: number;
  y: number;
  weaponType: WeaponCode;
  hp: number;
  alive: boolean;
  flashTicks: number;
  openProgress: number;
  phaseOffset: number;
}

export interface FlyingCapsuleEntity {
  id: string;
  x: number;
  y: number;
  baseY: number;
  vx: number;
  age: number;
  weaponType: WeaponCode;
  triggered: boolean;
  active: boolean;
  triggerX: number;
}

export interface FalconBadgeEntity {
  active: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  weaponType: WeaponCode;
  age: number;
}

const BARRIER_DURATION_TICKS = 900;
const BARRIER_WARN_TICKS = 180;

export const WEAPON_BADGE_COLORS: Record<WeaponCode, string> = {
  R: '#ff6030',
  S: '#48ff58',
  M: '#ffaa20',
  H: '#58ff68',
  F: '#ffd428',
  Z: '#ff9028',
  L: '#ffe058',
  B: '#e868ff',
};

const RAINBOW_COLORS = ['#ff3838', '#ffaa20', '#fff038', '#38f860', '#38d8ff', '#b868ff'] as const;

export function getBarrierColor(barrierTicks: number, tickCount: number): string | null {
  if (barrierTicks <= 0) return null;
  if (barrierTicks <= BARRIER_WARN_TICKS && Math.floor(tickCount / 4) % 2 === 0) return null;
  return RAINBOW_COLORS[Math.floor(tickCount / 3) % RAINBOW_COLORS.length]!;
}

/**
 * Dual-slot 34-weapon Call of Duty / Modern US Military / Next-Gen Arsenal.
 * Supports AUTO, 3-RD BURST (M16A4), SEMI, SPINUP (M134 Minigun), CHARGE (Railgun 0.3s),
 * BEAM DESIGNATOR (0.8s paint -> Tomahawk Cruise Missile), and BALLISTIC SHIELD deflection!
 */
export class PlayerArsenal {
  primary: WeaponId = 'M4A1';
  secondary: WeaponId | null = 'M17';
  activeSlot: 0 | 1 = 0;

  rapidStacks = 0;
  barrierTicks = 0;
  recoilKick = 0;
  spinTicks = 0;
  chargeTicks = 0;
  designateTicks = 0;
  leverSpinTicks = 0;

  private cooldownTicks = 0;
  private burstRemaining = 0;
  private burstGapTicks = 0;
  private spreadJitterSeed = 0x12345;
  private designatorActive = false;
  private designatorX = 0;
  private designatorY = 0;

  get equippedId(): WeaponId {
    if (this.activeSlot === 1 && this.secondary !== null) {
      return this.secondary;
    }
    return this.primary;
  }

  get equippedSpec(): WeaponSpec {
    return getWeaponSpec(this.equippedId);
  }

  get inactiveId(): WeaponId | null {
    return this.activeSlot === 0 ? this.secondary : this.primary;
  }

  get hasBallisticShield(): boolean {
    return this.equippedId === 'BALLISTIC_SHIELD';
  }

  get designatorBeam(): { active: boolean; x: number; y: number; progress: number } {
    return {
      active: this.designatorActive,
      x: this.designatorX,
      y: this.designatorY,
      progress: Math.min(1, this.designateTicks / 48),
    };
  }

  get chargeProgress(): number {
    const spec = this.equippedSpec;
    if (spec.fireMode !== 'CHARGE' && spec.fireMode !== 'SPINUP') return 0;
    const t = spec.fireMode === 'CHARGE' ? this.chargeTicks : this.spinTicks;
    return Math.min(1, t / Math.max(1, spec.spinUpTicks));
  }

  /** Backward-compatible getter for HUD/older helpers. */
  get equipped(): EquippedWeapon {
    const id = this.equippedId;
    if (id === 'M249' || id === 'M240B' || id === 'M134' || id === 'GAU19') return 'M';
    if (id === 'M1014' || id === 'AA12' || id === 'R870' || id === 'M1887' || id === 'RAY_GUN') return 'S';
    if (id === 'JAVELIN' || id === 'STINGER' || id === 'SWITCHBLADE') return 'H';
    if (id === 'M32_MGL' || id === 'XM25') return 'Z';
    if (id === 'M82' || id === 'M200' || id === 'RAILGUN') return 'L';
    return 'DEFAULT';
  }

  get inactiveWeapon(): EquippedWeapon | null {
    return this.inactiveId ? 'DEFAULT' : null;
  }

  resetFull(): void {
    this.primary = 'M4A1';
    this.secondary = 'M17';
    this.activeSlot = 0;
    this.rapidStacks = 0;
    this.barrierTicks = 0;
    this.cooldownTicks = 0;
    this.burstRemaining = 0;
    this.burstGapTicks = 0;
    this.recoilKick = 0;
    this.spinTicks = 0;
    this.chargeTicks = 0;
    this.designateTicks = 0;
    this.designatorActive = false;
    this.leverSpinTicks = 0;
  }

  resetOnDeath(): void {
    if (this.activeSlot === 0) {
      this.primary = 'M4A1';
    } else {
      this.activeSlot = 0;
    }
    this.rapidStacks = 0;
    this.barrierTicks = 0;
    this.cooldownTicks = 0;
    this.burstRemaining = 0;
    this.spinTicks = 0;
    this.chargeTicks = 0;
    this.designateTicks = 0;
    this.designatorActive = false;
  }

  equipSlot(slot: 0 | 1, id: WeaponId, audio?: AudioHooks): void {
    if (slot === 0) this.primary = id;
    else this.secondary = id;
    this.activeSlot = slot;
    this.cooldownTicks = 2;
    this.burstRemaining = 0;
    this.spinTicks = 0;
    this.chargeTicks = 0;
    this.designateTicks = 0;
    audio?.onWeaponSwap();
  }

  swapSlot(audio: AudioHooks): boolean {
    if (this.secondary === null) return false;
    this.activeSlot = this.activeSlot === 0 ? 1 : 0;
    this.cooldownTicks = 2;
    this.burstRemaining = 0;
    this.spinTicks = 0;
    this.chargeTicks = 0;
    this.designateTicks = 0;
    this.designatorActive = false;
    audio.onWeaponSwap();
    return true;
  }

  tick(): void {
    if (this.cooldownTicks > 0) this.cooldownTicks -= 1;
    if (this.burstGapTicks > 0) this.burstGapTicks -= 1;
    if (this.barrierTicks > 0) this.barrierTicks -= 1;
    if (this.recoilKick > 0) this.recoilKick = Math.max(0, this.recoilKick - 0.55);
    if (this.leverSpinTicks > 0) this.leverSpinTicks -= 1;
  }

  applyPickup(code: WeaponCode, audio: AudioHooks): void {
    audio.onPickup(code);
    if (code === 'R') {
      this.rapidStacks = Math.min(2, this.rapidStacks + 1);
      return;
    }
    if (code === 'B') {
      this.barrierTicks = BARRIER_DURATION_TICKS;
      return;
    }
    const mapped = weaponCodeToId(code);
    if (!mapped) return;
    if (this.activeSlot === 0) this.primary = mapped;
    else this.secondary = mapped;
    this.cooldownTicks = 0;
    this.burstRemaining = 0;
  }

  private nextRand(): number {
    this.spreadJitterSeed = (this.spreadJitterSeed * 1664525 + 1013904223) >>> 0;
    return this.spreadJitterSeed / 0xffffffff - 0.5;
  }

  private emitSpecShot(
    spec: WeaponSpec,
    originX: number,
    originY: number,
    aimDir: AimDirection,
    rapidMult: number,
    speedMult: number,
    projectiles: ProjectileSystem,
    particles: ParticleSystem,
    audio: AudioHooks,
    camera?: Camera,
  ): void {
    const vec = AIM_VECTORS[aimDir];
    const muzzleX = originX + vec.x * 15;
    const muzzleY = originY + vec.y * 15;
    const baseAngle = Math.atan2(vec.y, vec.x);

    if (spec.behavior === 'RAILGUN') {
      projectiles.spawnPlayerBullet(
        'RAILGUN',
        muzzleX,
        muzzleY,
        vec.x,
        vec.y,
        spec.bulletSpeed,
        spec.damage,
        spec.radius,
        true,
        spec.splashRadius,
        spec.projectileColor,
        spec.coreColor,
      );
      particles.spawnMuzzleFlash(muzzleX, muzzleY, vec.x, vec.y, '#88ffff');
      camera?.shake(4.4, 0.22);
    } else if (spec.behavior === 'BUCKSHOT') {
      for (let i = 0; i < spec.pellets; i++) {
        const t = spec.pellets > 1 ? i / (spec.pellets - 1) - 0.5 : 0;
        const rad = baseAngle + ((t * spec.spreadDeg + this.nextRand() * 3) * Math.PI) / 180;
        projectiles.spawnPlayerBullet(
          'BUCKSHOT',
          muzzleX,
          muzzleY,
          Math.cos(rad),
          Math.sin(rad),
          spec.bulletSpeed * speedMult * (0.94 + Math.abs(this.nextRand()) * 0.14),
          spec.damage,
          spec.radius,
          spec.piercing,
          spec.splashRadius,
          spec.projectileColor,
          spec.coreColor,
        );
      }
      particles.spawnMuzzleFlash(muzzleX, muzzleY, vec.x, vec.y, spec.muzzleColor);
      if (spec.id === 'M1887') this.leverSpinTicks = 12;
    } else {
      const spreadRad = ((this.nextRand() * spec.spreadDeg * 2) * Math.PI) / 180;
      const rad = baseAngle + spreadRad;
      const kind =
        spec.behavior === 'BULLET' || spec.behavior === 'DESIGNATOR'
          ? 'DEFAULT'
          : spec.behavior === 'TRACER'
            ? 'TRACER'
            : spec.behavior;
      projectiles.spawnPlayerBullet(
        kind,
        muzzleX,
        muzzleY,
        Math.cos(rad),
        Math.sin(rad),
        spec.bulletSpeed * speedMult,
        spec.damage,
        spec.radius,
        spec.piercing,
        spec.splashRadius,
        spec.projectileColor,
        spec.coreColor,
      );
      particles.spawnMuzzleFlash(muzzleX, muzzleY, vec.x, vec.y, spec.muzzleColor);
      if (spec.behavior === 'JAVELIN' || spec.behavior === 'STINGER' || spec.behavior === 'SWITCHBLADE') {
        particles.spawnTrailPuff(originX - vec.x * 10, originY - vec.y * 8, '#dce4f0', 5);
      }
    }

    this.recoilKick = spec.recoilKick;
    if (spec.recoilKick >= 1.8) {
      camera?.shake(spec.recoilKick * 0.85, 0.09);
    }
    audio.onShootProfile(spec.audio);
    void rapidMult;
  }

  tryFire(
    originX: number,
    originY: number,
    aimDir: AimDirection,
    firePressed: boolean,
    fireHeld: boolean,
    projectiles: ProjectileSystem,
    particles: ParticleSystem,
    audio: AudioHooks,
    camera?: Camera,
  ): boolean {
    const spec = this.equippedSpec;
    const rapidMult = 1 + this.rapidStacks * 0.25;
    const speedMult = 1 + this.rapidStacks * 0.2;
    this.designatorActive = false;

    // 1. Tactical Laser Target Designator (0.8s paint -> Precision Tomahawk Strike!)
    if (spec.fireMode === 'BEAM') {
      if (fireHeld) {
        const vec = AIM_VECTORS[aimDir];
        this.designatorActive = true;
        this.designatorX = originX + vec.x * 190;
        this.designatorY = originY + vec.y * 190;
        this.designateTicks += 1;
        if (this.designateTicks % 12 === 1) audio.onShootProfile(spec.audio);
        if (this.designateTicks >= spec.spinUpTicks) {
          this.designateTicks = 0;
          projectiles.spawnPlayerBullet(
            'TOMAHAWK',
            originX,
            -24,
            vec.x * 0.4,
            1,
            260,
            16,
            5,
            false,
            60,
            '#ffaa28',
            '#ffffff',
          );
          audio.onKillstreakLaunch();
          camera?.shake(2.8, 0.16);
          return true;
        }
      } else {
        this.designateTicks = 0;
      }
      return false;
    }

    // 2. US Navy Railgun (0.3s high-pitched capacitor charge!)
    if (spec.fireMode === 'CHARGE') {
      if (fireHeld && this.cooldownTicks === 0) {
        if (this.chargeTicks === 0 || this.chargeTicks === 9) audio.onRailgunCharge();
        this.chargeTicks += 1;
        if (this.chargeTicks >= spec.spinUpTicks) {
          this.chargeTicks = 0;
          this.cooldownTicks = Math.max(10, Math.round(spec.cooldownTicks / rapidMult));
          this.emitSpecShot(spec, originX, originY, aimDir, rapidMult, speedMult, projectiles, particles, audio, camera);
          return true;
        }
      } else if (!fireHeld) {
        this.chargeTicks = 0;
      }
      return false;
    }

    // 3. M134 Minigun (0.25s barrel spin-up!)
    if (spec.fireMode === 'SPINUP') {
      if (fireHeld) {
        if (this.spinTicks < spec.spinUpTicks) {
          if (this.spinTicks % 5 === 0) audio.onMinigunSpin();
          this.spinTicks += 1;
          return false;
        }
        if (this.cooldownTicks <= 0) {
          this.cooldownTicks = Math.max(1, Math.round(spec.cooldownTicks / rapidMult));
          this.emitSpecShot(spec, originX, originY, aimDir, rapidMult, speedMult, projectiles, particles, audio, camera);
          return true;
        }
      } else {
        this.spinTicks = Math.max(0, this.spinTicks - 2);
      }
      return false;
    }

    // 4. M16A4 3-Round Burst
    if (spec.fireMode === 'BURST3') {
      if (this.burstRemaining > 0 && this.burstGapTicks <= 0) {
        this.burstRemaining -= 1;
        this.burstGapTicks = spec.burstGapTicks;
        this.emitSpecShot(spec, originX, originY, aimDir, rapidMult, speedMult, projectiles, particles, audio, camera);
        return true;
      }
      if ((firePressed || fireHeld) && this.cooldownTicks <= 0 && this.burstRemaining === 0) {
        this.burstRemaining = 2;
        this.burstGapTicks = spec.burstGapTicks;
        this.cooldownTicks = Math.max(7, Math.round(spec.cooldownTicks / rapidMult));
        this.emitSpecShot(spec, originX, originY, aimDir, rapidMult, speedMult, projectiles, particles, audio, camera);
        return true;
      }
      return false;
    }

    // 5. Standard AUTO / SEMI firing
    const wantsShot = spec.fireMode === 'AUTO' ? fireHeld : firePressed || fireHeld;
    if (!wantsShot || this.cooldownTicks > 0) return false;
    this.cooldownTicks = Math.max(2, Math.round(spec.cooldownTicks / rapidMult));
    this.emitSpecShot(spec, originX, originY, aimDir, rapidMult, speedMult, projectiles, particles, audio, camera);
    return true;
  }
}

function bakeFlyingCapsuleSprite(): BakedSprite {
  const w = 22;
  const h = 14;
  const canvas = bakeCanvas(w, h, (ctx) => {
    ctx.fillStyle = '#000000';
    ctx.fillRect(2, 2, 18, 10);
    ctx.fillRect(4, 1, 14, 12);
    ctx.fillStyle = PALETTE.podDark;
    ctx.fillRect(3, 3, 16, 8);
    ctx.fillStyle = PALETTE.podMid;
    ctx.fillRect(4, 3, 14, 6);
    ctx.fillStyle = PALETTE.podWhite;
    ctx.fillRect(6, 3, 10, 2);
    ctx.fillStyle = PALETTE.falconDark;
    ctx.fillRect(8, 5, 6, 4);
    ctx.fillStyle = PALETTE.falconBright;
    ctx.fillRect(9, 6, 4, 2);
    ctx.fillStyle = PALETTE.podLight;
    ctx.fillRect(0, 4, 3, 2);
    ctx.fillRect(0, 8, 3, 2);
    ctx.fillRect(19, 4, 3, 2);
    ctx.fillRect(19, 8, 3, 2);
  });
  return { width: w, height: h, normal: canvas, flippedX: canvas };
}

function bakePodFrameSprite(): BakedSprite {
  const w = 24;
  const h = 24;
  const canvas = bakeCanvas(w, h, (ctx) => {
    ctx.fillStyle = PALETTE.podWhite;
    ctx.fillRect(0, 0, 24, 23);
    ctx.fillStyle = PALETTE.podLight;
    ctx.fillRect(1, 1, 22, 21);
    ctx.fillStyle = PALETTE.podDark;
    ctx.fillRect(23, 1, 1, 23);
    ctx.fillRect(1, 23, 23, 1);
    ctx.fillStyle = PALETTE.podShadow;
    ctx.fillRect(3, 3, 18, 18);
    ctx.fillStyle = PALETTE.podDark;
    ctx.fillRect(4, 4, 16, 16);
    ctx.fillStyle = PALETTE.falconDark;
    ctx.fillRect(7, 8, 10, 8);
    ctx.fillStyle = PALETTE.falconBright;
    ctx.fillRect(6, 9, 12, 4);
    ctx.fillRect(9, 7, 6, 10);
    ctx.fillStyle = PALETTE.logoYellow;
    ctx.fillRect(11, 10, 2, 3);
  });
  return { width: w, height: h, normal: canvas, flippedX: canvas };
}

export class WeaponEntitiesSystem {
  pods: WeaponPodEntity[] = [];
  capsules: FlyingCapsuleEntity[] = [];
  badges: FalconBadgeEntity[] = [];

  private readonly podSprite = bakePodFrameSprite();
  private readonly capsuleSprite = bakeFlyingCapsuleSprite();

  reset(level: LevelData): void {
    this.pods = level.weaponPods.map((m, idx) => ({
      id: m.id,
      x: m.x,
      y: m.y,
      weaponType: m.weaponType,
      hp: 3,
      alive: true,
      flashTicks: 0,
      openProgress: 1,
      phaseOffset: idx * 35,
    }));

    this.capsules = level.capsuleTriggers.map((m) => ({
      id: m.id,
      x: m.triggerX + 380,
      y: m.spawnY,
      baseY: m.spawnY,
      vx: -64,
      age: 0,
      weaponType: m.weaponType,
      triggered: false,
      active: false,
      triggerX: m.triggerX,
    }));

    this.badges = [];
  }

  spawnBadge(x: number, y: number, weaponType: WeaponCode): void {
    this.badges.push({
      active: true,
      x,
      y,
      vx: 36,
      vy: -145,
      weaponType,
      age: 0,
    });
  }

  update(
    fixedDt: number,
    tickCount: number,
    camera: Camera,
    level: LevelData,
    playerHurtbox: Rect,
    playerCenterX: number,
    arsenal: PlayerArsenal,
    projectiles: ProjectileSystem,
    particles: ParticleSystem,
    audio: AudioHooks,
    onScore: (points: number) => void,
  ): void {
    for (const pod of this.pods) {
      if (!pod.alive) continue;
      if (pod.flashTicks > 0) pod.flashTicks -= 1;

      const cycle = (tickCount + pod.phaseOffset) % 220;
      const targetOpen = cycle < 155 ? 1 : 0;
      pod.openProgress += (targetOpen - pod.openProgress) * 0.18;

      const podRect: Rect = { x: pod.x, y: pod.y, w: 24, h: 24 };
      for (const bullet of projectiles.playerBullets) {
        if (!bullet.active || bullet.kind === 'ALLIED') continue;
        if (bullet.piercing && bullet.lastHitId === pod.id) continue;
        const bRect = projectiles.getBulletRect(bullet.x, bullet.y, bullet.radius);
        if (!rectsOverlap(bRect, podRect)) continue;

        if (pod.openProgress < 0.45) {
          audio.onHitArmor();
          particles.spawnArmorSpark(bullet.x, bullet.y);
          if (!bullet.piercing) bullet.active = false;
          continue;
        }

        pod.hp -= bullet.damage;
        pod.flashTicks = 2;
        if (bullet.piercing) bullet.lastHitId = pod.id;
        else bullet.active = false;

        if (pod.hp <= 0) {
          pod.alive = false;
          audio.onExplode('medium');
          camera.shake(3.0, 0.2);
          particles.spawnExplosion(pod.x + 12, pod.y + 12, 'medium');
          particles.spawnScorePopup(pod.x + 12, pod.y, 500);
          onScore(500);
          this.spawnBadge(pod.x + 12, pod.y + 10, pod.weaponType);
          break;
        } else {
          audio.onHitArmor();
          particles.spawnArmorSpark(bullet.x, bullet.y);
        }
      }
    }

    for (const cap of this.capsules) {
      if (!cap.triggered && playerCenterX >= cap.triggerX) {
        cap.triggered = true;
        cap.active = true;
        cap.x = camera.rightEdge + 20;
        cap.y = cap.baseY;
        cap.age = 0;
      }
      if (!cap.active) continue;

      cap.age += 1;
      cap.x += cap.vx * fixedDt;
      cap.y = cap.baseY + Math.sin(cap.age * 0.08) * 18;

      if (cap.x < camera.leftEdge - 36) {
        cap.active = false;
        continue;
      }

      const capRect: Rect = { x: cap.x - 11, y: cap.y - 7, w: 22, h: 14 };
      for (const bullet of projectiles.playerBullets) {
        if (!bullet.active || bullet.kind === 'ALLIED') continue;
        const bRect = projectiles.getBulletRect(bullet.x, bullet.y, bullet.radius);
        if (!rectsOverlap(bRect, capRect)) continue;

        cap.active = false;
        if (!bullet.piercing) bullet.active = false;
        audio.onExplode('small');
        particles.spawnExplosion(cap.x, cap.y, 'small');
        particles.spawnScorePopup(cap.x, cap.y - 8, 300);
        onScore(300);
        this.spawnBadge(cap.x, cap.y, cap.weaponType);
        break;
      }
    }

    for (const badge of this.badges) {
      if (!badge.active) continue;
      badge.age += 1;
      const prevY = badge.y;
      badge.vy = Math.min(badge.vy + 460 * fixedDt, 220);
      badge.x += badge.vx * fixedDt;
      badge.y += badge.vy * fixedDt;

      if (badge.y >= prevY) {
        let bounced = false;
        for (const solid of level.solids) {
          if (badge.x >= solid.x && badge.x <= solid.x + solid.w && prevY + 7 <= solid.y + 4 && badge.y + 7 >= solid.y) {
            badge.y = solid.y - 7;
            badge.vy = -78;
            badge.vx *= 0.65;
            bounced = true;
            break;
          }
        }
        if (!bounced) {
          for (const ledge of level.oneWayLedges) {
            if (badge.x >= ledge.x && badge.x <= ledge.x + ledge.w && prevY + 7 <= ledge.y + 4 && badge.y + 7 >= ledge.y) {
              badge.y = ledge.y - 7;
              badge.vy = -78;
              badge.vx *= 0.65;
              break;
            }
          }
        }
      }

      if (badge.x < camera.leftEdge - 32 || badge.x > camera.rightEdge + 40 || badge.y > 260) {
        badge.active = false;
        continue;
      }

      const bRect: Rect = { x: badge.x - 10, y: badge.y - 7, w: 20, h: 14 };
      if (rectsOverlap(bRect, playerHurtbox)) {
        badge.active = false;
        arsenal.applyPickup(badge.weaponType, audio);
        particles.spawnScorePopup(badge.x, badge.y - 10, 1000, PALETTE.starCyan);
        onScore(1000);
      }
    }

    this.badges = this.badges.filter((b) => b.active);
  }

  render(ctx: CanvasRenderingContext2D, camera: Camera, tickCount: number): void {
    for (const pod of this.pods) {
      if (!pod.alive) continue;
      const sx = camera.worldToScreenX(pod.x);
      const sy = camera.worldToScreenY(pod.y);
      if (sx + 24 < 0 || sx > camera.width) continue;

      if (pod.flashTicks > 0) {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(sx, sy, 24, 24);
        continue;
      }

      drawBakedSprite(ctx, this.podSprite, sx, sy, false);
      if (pod.openProgress > 0.5 && Math.floor(tickCount / 5) % 2 === 0) {
        ctx.fillStyle = PALETTE.logoYellow;
        ctx.fillRect(sx + 10, sy + 10, 4, 4);
      }

      const doorWidth = Math.round((1 - pod.openProgress) * 9);
      if (doorWidth > 0) {
        ctx.fillStyle = PALETTE.podMid;
        ctx.fillRect(sx + 3, sy + 3, doorWidth, 18);
        ctx.fillRect(sx + 21 - doorWidth, sy + 3, doorWidth, 18);
        ctx.fillStyle = PALETTE.podDark;
        ctx.fillRect(sx + 3 + doorWidth - 1, sy + 3, 1, 18);
        ctx.fillRect(sx + 21 - doorWidth, sy + 3, 1, 18);
      }
    }

    for (const cap of this.capsules) {
      if (!cap.active) continue;
      const sx = camera.worldToScreenX(cap.x);
      const sy = camera.worldToScreenY(cap.y);
      if (sx < -26 || sx > camera.width + 26) continue;
      drawBakedSprite(ctx, this.capsuleSprite, sx - 11, sy - 7, false);
      if (Math.floor(tickCount / 4) % 2 === 0) {
        ctx.fillStyle = PALETTE.logoYellow;
        ctx.fillRect(sx - 1, sy - 1, 2, 2);
      }
    }

    for (const badge of this.badges) {
      const sx = camera.worldToScreenX(badge.x);
      const sy = camera.worldToScreenY(badge.y);
      if (sx < -20 || sx > camera.width + 20) continue;

      const flap = Math.floor(badge.age / 4) % 2 === 0;
      const wingY = flap ? sy - 5 : sy - 2;
      const accent = WEAPON_BADGE_COLORS[badge.weaponType];

      ctx.fillStyle = '#000000';
      ctx.fillRect(sx - 11, wingY - 1, 22, 6);
      ctx.fillStyle = PALETTE.podLight;
      ctx.fillRect(sx - 10, wingY, 7, 4);
      ctx.fillRect(sx + 3, wingY, 7, 4);
      ctx.fillStyle = PALETTE.podWhite;
      ctx.fillRect(sx - 10, wingY, 6, 1);
      ctx.fillRect(sx + 4, wingY, 6, 1);

      ctx.fillStyle = '#000000';
      ctx.fillRect(sx - 6, sy - 6, 12, 12);
      ctx.fillStyle = accent;
      ctx.fillRect(sx - 5, sy - 5, 10, 10);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(sx - 4, sy - 4, 8, 8);
      ctx.fillStyle = accent;
      ctx.font = 'bold 7px monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(badge.weaponType, sx, sy);
    }
    ctx.textAlign = 'left';
  }
}
