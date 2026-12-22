import type { AudioHooks } from '../audio/AudioHooks';
import type { Camera } from '../core/Camera';
import { VIRTUAL_WIDTH } from '../core/Config';
import type { LevelData, WeaponCode } from '../levels/LevelTypes';
import { PALETTE } from '../rendering/Palette';
import { bakeCanvas, drawBakedSprite, type BakedSprite } from '../rendering/SpriteBaker';
import type { ParticleSystem } from '../systems/ParticleSystem';
import type { ProjectileSystem } from '../systems/ProjectileSystem';
import { AIM_VECTORS, rectsOverlap, type AimDirection, type Rect } from './EntityTypes';

export type EquippedWeapon = 'DEFAULT' | 'M' | 'S' | 'L' | 'F';

export interface WeaponPodEntity {
  id: string;
  x: number;
  y: number;
  weaponType: WeaponCode;
  hp: number;
  alive: boolean;
  flashTicks: number;
  openProgress: number; // 0 = closed armored, 1 = fully open vulnerable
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

const BARRIER_DURATION_TICKS = 900; // 15 seconds @ 60Hz
const BARRIER_WARN_TICKS = 180; // Last 3 seconds warning blink

const WEAPON_BADGE_COLORS: Record<WeaponCode, string> = {
  R: '#ff6030',
  S: '#ff2838',
  M: '#ffaa20',
  L: '#38e8ff',
  F: '#ff7018',
  B: '#e868ff',
};

const RAINBOW_COLORS = ['#ff3838', '#ffaa20', '#fff038', '#38f860', '#38d8ff', '#b868ff'] as const;

export function getBarrierColor(barrierTicks: number, tickCount: number): string | null {
  if (barrierTicks <= 0) return null;
  if (barrierTicks <= BARRIER_WARN_TICKS && Math.floor(tickCount / 4) % 2 === 0) {
    return null;
  }
  return RAINBOW_COLORS[Math.floor(tickCount / 3) % RAINBOW_COLORS.length]!;
}

/**
 * Manages the player's equipped weapon, Rapid Fire stacks, and Barrier shield timer.
 */
export class PlayerArsenal {
  equipped: EquippedWeapon = 'DEFAULT';
  rapidStacks = 0;
  barrierTicks = 0;
  private cooldownTicks = 0;

  resetFull(): void {
    this.equipped = 'DEFAULT';
    this.rapidStacks = 0;
    this.barrierTicks = 0;
    this.cooldownTicks = 0;
  }

  resetOnDeath(): void {
    // Classic arcade tension: losing a life resets equipped weapon to Default Rifle
    this.equipped = 'DEFAULT';
    this.rapidStacks = 0;
    this.barrierTicks = 0;
    this.cooldownTicks = 0;
  }

  tick(): void {
    if (this.cooldownTicks > 0) this.cooldownTicks -= 1;
    if (this.barrierTicks > 0) this.barrierTicks -= 1;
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
    this.equipped = code;
    this.cooldownTicks = 0;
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
  ): boolean {
    const wantsShot = this.equipped === 'M' ? fireHeld : firePressed || fireHeld;
    if (!wantsShot || this.cooldownTicks > 0) {
      return false;
    }

    const rapidMult = 1 + this.rapidStacks * 0.25;
    const speedMult = 1 + this.rapidStacks * 0.22;
    const vec = AIM_VECTORS[aimDir];
    const muzzleX = originX + vec.x * 13;
    const muzzleY = originY + vec.y * 13;

    switch (this.equipped) {
      case 'DEFAULT': {
        const baseCd = firePressed ? 7 : 10;
        this.cooldownTicks = Math.max(4, Math.round(baseCd / rapidMult));
        projectiles.spawnPlayerBullet('DEFAULT', muzzleX, muzzleY, vec.x, vec.y, 265 * speedMult, 1, 2);
        particles.spawnMuzzleFlash(muzzleX, muzzleY, vec.x, vec.y, PALETTE.logoYellow);
        break;
      }
      case 'M': {
        this.cooldownTicks = Math.max(3, Math.round(5 / rapidMult));
        projectiles.spawnPlayerBullet('M', muzzleX, muzzleY, vec.x, vec.y, 285 * speedMult, 1.5, 3);
        particles.spawnMuzzleFlash(muzzleX, muzzleY, vec.x, vec.y, PALETTE.logoOrange);
        break;
      }
      case 'S': {
        // Iconic 5-bullet wide fan of pulsing red-and-white energy spheres
        this.cooldownTicks = Math.max(7, Math.round(13 / rapidMult));
        const baseAngle = Math.atan2(vec.y, vec.x);
        const fanDeg = [-30, -15, 0, 15, 30];
        for (const deg of fanDeg) {
          const rad = baseAngle + (deg * Math.PI) / 180;
          projectiles.spawnPlayerBullet(
            'S',
            muzzleX,
            muzzleY,
            Math.cos(rad),
            Math.sin(rad),
            245 * speedMult,
            1.6,
            4,
          );
        }
        particles.spawnMuzzleFlash(muzzleX, muzzleY, vec.x, vec.y, PALETTE.bandBright);
        break;
      }
      case 'L': {
        // High-damage piercing laser beam; cancels prior active beam on rapid refire
        projectiles.cancelActiveLasers();
        this.cooldownTicks = Math.max(8, Math.round(15 / rapidMult));
        projectiles.spawnPlayerBullet('L', muzzleX, muzzleY, vec.x, vec.y, 330 * speedMult, 4, 3, true);
        particles.spawnMuzzleFlash(muzzleX, muzzleY, vec.x, vec.y, PALETTE.starCyan);
        break;
      }
      case 'F': {
        // Corkscrewing fiery orbs with heavy armor damage
        this.cooldownTicks = Math.max(8, Math.round(14 / rapidMult));
        projectiles.spawnPlayerBullet('F', muzzleX, muzzleY, vec.x, vec.y, 210 * speedMult, 3.2, 4);
        particles.spawnMuzzleFlash(muzzleX, muzzleY, vec.x, vec.y, PALETTE.logoOrange);
        break;
      }
    }

    audio.onShoot(this.equipped, aimDir);
    return true;
  }
}

function bakeFlyingCapsuleSprite(): BakedSprite {
  const w = 22;
  const h = 14;
  const draw = (ctx: CanvasRenderingContext2D): void => {
    // Winged oval chrome capsule
    ctx.fillStyle = '#000000';
    ctx.fillRect(2, 2, 18, 10);
    ctx.fillRect(4, 1, 14, 12);
    ctx.fillStyle = PALETTE.podDark;
    ctx.fillRect(3, 3, 16, 8);
    ctx.fillStyle = PALETTE.podMid;
    ctx.fillRect(4, 3, 14, 6);
    ctx.fillStyle = PALETTE.podWhite;
    ctx.fillRect(6, 3, 10, 2);
    // Pulsing crimson sensor core
    ctx.fillStyle = PALETTE.falconDark;
    ctx.fillRect(8, 5, 6, 4);
    ctx.fillStyle = PALETTE.falconBright;
    ctx.fillRect(9, 6, 4, 2);
    // Tail stabilizers
    ctx.fillStyle = PALETTE.podLight;
    ctx.fillRect(0, 4, 3, 2);
    ctx.fillRect(0, 8, 3, 2);
    ctx.fillRect(19, 4, 3, 2);
    ctx.fillRect(19, 8, 3, 2);
  };
  const canvas = bakeCanvas(w, h, draw);
  return { width: w, height: h, normal: canvas, flippedX: canvas };
}

function bakePodFrameSprite(): BakedSprite {
  const w = 24;
  const h = 24;
  const canvas = bakeCanvas(w, h, (ctx) => {
    // Outer metallic square bezel
    ctx.fillStyle = PALETTE.podWhite;
    ctx.fillRect(0, 0, 24, 23);
    ctx.fillStyle = PALETTE.podLight;
    ctx.fillRect(1, 1, 22, 21);
    ctx.fillStyle = PALETTE.podDark;
    ctx.fillRect(23, 1, 1, 23);
    ctx.fillRect(1, 23, 23, 1);
    // Recessed dark cavity
    ctx.fillStyle = PALETTE.podShadow;
    ctx.fillRect(3, 3, 18, 18);
    ctx.fillStyle = PALETTE.podDark;
    ctx.fillRect(4, 4, 16, 16);
    // Pulsing red falcon socket crest inside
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

/**
 * Manages Wall Weapon Pods, Flying Weapon Capsules, and bouncing winged falcon letter badges.
 */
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
      vx: 38,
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
    // 1. Wall Weapon Pods rhythmic armor door cycle + bullet collision
    for (const pod of this.pods) {
      if (!pod.alive) continue;
      if (pod.flashTicks > 0) pod.flashTicks -= 1;

      // Cycle: open for ~2.6s, closes briefly for ~1.1s so shooting timing feels satisfying
      const cycle = (tickCount + pod.phaseOffset) % 220;
      const targetOpen = cycle < 155 ? 1 : 0;
      pod.openProgress += (targetOpen - pod.openProgress) * 0.18;

      const podRect: Rect = { x: pod.x, y: pod.y, w: 24, h: 24 };
      for (const bullet of projectiles.playerBullets) {
        if (!bullet.active) continue;
        if (bullet.piercing && bullet.lastHitId === pod.id) continue;
        const bRect = projectiles.getBulletRect(bullet.x, bullet.y, bullet.radius);
        if (!rectsOverlap(bRect, podRect)) continue;

        if (pod.openProgress < 0.45) {
          // Armored shutters closed: metallic ricochet clink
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

    // 2. Flying Weapon Capsules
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
        if (!bullet.active) continue;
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

    // 3. Bouncing Winged Falcon Letter Badges
    for (const badge of this.badges) {
      if (!badge.active) continue;
      badge.age += 1;
      const prevY = badge.y;
      badge.vy = Math.min(badge.vy + 460 * fixedDt, 220);
      badge.x += badge.vx * fixedDt;
      badge.y += badge.vy * fixedDt;

      // Gently slow horizontal arc after landing bounce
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

      // Remove if scrolled far off-screen or fell in pit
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
    // 1. Wall Weapon Pods with animated armor shutter doors & 2-frame white damage flash
    for (const pod of this.pods) {
      if (!pod.alive) continue;
      const sx = camera.worldToScreenX(pod.x);
      const sy = camera.worldToScreenY(pod.y);
      if (sx + 24 < 0 || sx > VIRTUAL_WIDTH) continue;

      if (pod.flashTicks > 0) {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(sx, sy, 24, 24);
        continue;
      }

      drawBakedSprite(ctx, this.podSprite, sx, sy, false);

      // Pulsing inner core highlight when open
      if (pod.openProgress > 0.5 && Math.floor(tickCount / 5) % 2 === 0) {
        ctx.fillStyle = PALETTE.logoYellow;
        ctx.fillRect(sx + 10, sy + 10, 4, 4);
      }

      // Sliding armored steel shutter doors when closing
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

    // 2. Flying Oval Metallic Weapon Capsules
    for (const cap of this.capsules) {
      if (!cap.active) continue;
      const sx = camera.worldToScreenX(cap.x);
      const sy = camera.worldToScreenY(cap.y);
      if (sx < -26 || sx > VIRTUAL_WIDTH + 26) continue;
      drawBakedSprite(ctx, this.capsuleSprite, sx - 11, sy - 7, false);
      if (Math.floor(tickCount / 4) % 2 === 0) {
        ctx.fillStyle = PALETTE.logoYellow;
        ctx.fillRect(sx - 1, sy - 1, 2, 2);
      }
    }

    // 3. Bouncing Winged Falcon Letter Badges
    for (const badge of this.badges) {
      const sx = camera.worldToScreenX(badge.x);
      const sy = camera.worldToScreenY(badge.y);
      if (sx < -20 || sx > VIRTUAL_WIDTH + 20) continue;

      const flap = Math.floor(badge.age / 4) % 2 === 0;
      const wingY = flap ? sy - 5 : sy - 2;
      const accent = WEAPON_BADGE_COLORS[badge.weaponType];

      // Flapping chrome falcon wings
      ctx.fillStyle = '#000000';
      ctx.fillRect(sx - 11, wingY - 1, 22, 6);
      ctx.fillStyle = PALETTE.podLight;
      ctx.fillRect(sx - 10, wingY, 7, 4);
      ctx.fillRect(sx + 3, wingY, 7, 4);
      ctx.fillStyle = PALETTE.podWhite;
      ctx.fillRect(sx - 10, wingY, 6, 1);
      ctx.fillRect(sx + 4, wingY, 6, 1);

      // Central letter crest tile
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
