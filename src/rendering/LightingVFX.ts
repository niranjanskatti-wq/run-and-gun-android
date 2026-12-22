import type { Camera } from '../core/Camera';
import { VIRTUAL_HEIGHT } from '../core/Config';
import type { BossFortress } from '../entities/BossFortress';
import type { WeaponEntitiesSystem } from '../entities/Weapons';
import type { LevelData } from '../levels/LevelTypes';
import type { ProjectileSystem } from '../systems/ProjectileSystem';
import { bakeCanvas } from './SpriteBaker';

interface AmbientMote {
  x: number;
  y: number;
  vx: number;
  vy: number;
  phase: number;
  kind: 'FIREFLY' | 'EMBER';
}

interface ShellCasing {
  active: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  rot: number;
  age: number;
  bounced: boolean;
}

interface ScorchDecal {
  active: boolean;
  x: number;
  y: number;
  radius: number;
}

interface GlowPoint {
  active: boolean;
  x: number;
  y: number;
  radius: number;
  kind: 'WARM' | 'RED' | 'CYAN';
  age: number;
  maxAge: number;
}

const MAX_MOTES = 28;
const MAX_SHELLS = 24;
const MAX_SCORCHES = 24;
const MAX_GLOWS = 28;

function bakeRadialGlow(size: number, innerColor: string, midColor: string): HTMLCanvasElement {
  return bakeCanvas(size, size, (ctx) => {
    const half = size / 2;
    const grad = ctx.createRadialGradient(half, half, 0, half, half, half);
    grad.addColorStop(0, innerColor);
    grad.addColorStop(0.45, midColor);
    grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
  });
}

/**
 * Lightweight 16-bit Canvas 2D Lighting & Atmospheric VFX layer.
 * Uses pre-baked radial bloom sprites with additive compositing (`lighter`)
 * so Android WebViews hold a locked 60fps with zero per-frame gradient allocations.
 */
export class LightingVFX {
  private readonly warmGlow = bakeRadialGlow(64, 'rgba(255, 224, 128, 0.55)', 'rgba(255, 130, 32, 0.22)');
  private readonly redGlow = bakeRadialGlow(64, 'rgba(255, 120, 80, 0.52)', 'rgba(235, 32, 24, 0.2)');
  private readonly cyanGlow = bakeRadialGlow(56, 'rgba(150, 248, 255, 0.55)', 'rgba(32, 180, 255, 0.22)');
  private readonly fireflyGlow = bakeRadialGlow(20, 'rgba(210, 255, 140, 0.65)', 'rgba(120, 230, 70, 0.16)');

  private readonly motes: AmbientMote[];
  private readonly shells: ShellCasing[];
  private readonly scorches: ScorchDecal[];
  private readonly dynamicGlows: GlowPoint[];
  private scorchCursor = 0;
  private seed = 0x243f6a88;

  constructor() {
    this.motes = Array.from({ length: MAX_MOTES }, (_, idx) => {
      const isEmber = idx % 3 === 0;
      return {
        x: Math.floor(this.rand() * 580),
        y: isEmber ? 20 + Math.floor(this.rand() * 190) : 76 + Math.floor(this.rand() * 116),
        vx: isEmber ? 12 + this.rand() * 18 : -8 + this.rand() * 16,
        vy: isEmber ? -10 - this.rand() * 14 : -4 + this.rand() * 8,
        phase: Math.floor(this.rand() * 120),
        kind: isEmber ? 'EMBER' : 'FIREFLY',
      };
    });

    this.shells = Array.from({ length: MAX_SHELLS }, () => ({
      active: false,
      x: 0,
      y: 0,
      vx: 0,
      vy: 0,
      rot: 0,
      age: 0,
      bounced: false,
    }));

    this.scorches = Array.from({ length: MAX_SCORCHES }, () => ({
      active: false,
      x: 0,
      y: 0,
      radius: 8,
    }));

    this.dynamicGlows = Array.from({ length: MAX_GLOWS }, () => ({
      active: false,
      x: 0,
      y: 0,
      radius: 28,
      kind: 'WARM',
      age: 0,
      maxAge: 18,
    }));
  }

  private rand(): number {
    this.seed = (this.seed * 1664525 + 1013904223) >>> 0;
    return this.seed / 0xffffffff;
  }

  reset(): void {
    for (const s of this.shells) s.active = false;
    for (const d of this.scorches) d.active = false;
    for (const g of this.dynamicGlows) g.active = false;
    this.scorchCursor = 0;
  }

  spawnShellCasing(x: number, y: number, facing: -1 | 1): void {
    for (const s of this.shells) {
      if (!s.active) {
        s.active = true;
        s.x = x;
        s.y = y;
        s.vx = -facing * (28 + this.rand() * 34);
        s.vy = -78 - this.rand() * 44;
        s.rot = Math.floor(this.rand() * 4);
        s.age = 0;
        s.bounced = false;
        return;
      }
    }
  }

  spawnGlow(x: number, y: number, radius: number, kind: 'WARM' | 'RED' | 'CYAN', maxAge: number): void {
    for (const g of this.dynamicGlows) {
      if (!g.active) {
        g.active = true;
        g.x = x;
        g.y = y;
        g.radius = radius;
        g.kind = kind;
        g.age = 0;
        g.maxAge = maxAge;
        return;
      }
    }
  }

  stampScorch(x: number, y: number, radius = 9): void {
    const decal = this.scorches[this.scorchCursor]!;
    decal.active = true;
    decal.x = Math.round(x);
    decal.y = Math.round(y);
    decal.radius = radius;
    this.scorchCursor = (this.scorchCursor + 1) % MAX_SCORCHES;
  }

  update(fixedDt: number, level: LevelData, viewWidth: number): void {
    // 1. Ambient fireflies & warm drifting warzone ash embers
    for (const m of this.motes) {
      m.phase += 1;
      m.x += m.vx * fixedDt;
      m.y += (m.vy + Math.sin(m.phase * 0.08) * 6) * fixedDt;
      if (m.x < -12) m.x = viewWidth + 12;
      if (m.x > viewWidth + 12) m.x = -12;
      if (m.y < -8) m.y = VIRTUAL_HEIGHT - 16;
      if (m.y > VIRTUAL_HEIGHT + 8) m.y = 40;
    }

    // 2. Spinning brass shell casings bouncing on terrain
    for (const s of this.shells) {
      if (!s.active) continue;
      s.age += 1;
      if (s.age > 78) {
        s.active = false;
        continue;
      }
      const prevY = s.y;
      s.vy = Math.min(s.vy + 460 * fixedDt, 220);
      s.x += s.vx * fixedDt;
      s.y += s.vy * fixedDt;
      if (s.age % 3 === 0) s.rot = (s.rot + 1) % 4;

      if (s.vy > 0 && !s.bounced) {
        for (const ledge of level.oneWayLedges) {
          if (s.x >= ledge.x && s.x <= ledge.x + ledge.w && prevY <= ledge.y + 3 && s.y >= ledge.y) {
            s.y = ledge.y - 1;
            s.vy = -52;
            s.vx *= 0.55;
            s.bounced = true;
            break;
          }
        }
        if (!s.bounced) {
          for (const solid of level.solids) {
            if (s.x >= solid.x && s.x <= solid.x + solid.w && prevY <= solid.y + 3 && s.y >= solid.y) {
              s.y = solid.y - 1;
              s.vy = -52;
              s.vx *= 0.55;
              s.bounced = true;
              break;
            }
          }
        }
      }
    }

    // 3. Dynamic explosion / muzzle flash bloom decay
    for (const g of this.dynamicGlows) {
      if (!g.active) continue;
      g.age += 1;
      if (g.age >= g.maxAge) g.active = false;
    }
  }

  renderScorchDecals(ctx: CanvasRenderingContext2D, camera: Camera): void {
    for (const d of this.scorches) {
      if (!d.active) continue;
      const sx = camera.worldToScreenX(d.x);
      const sy = camera.worldToScreenY(d.y);
      if (sx < -20 || sx > camera.width + 20) continue;
      ctx.fillStyle = 'rgba(10, 6, 4, 0.55)';
      ctx.fillRect(sx - d.radius, sy - Math.round(d.radius * 0.6), d.radius * 2, Math.round(d.radius * 1.2));
      ctx.fillStyle = 'rgba(0, 0, 0, 0.68)';
      const ir = Math.max(2, d.radius - 3);
      ctx.fillRect(sx - ir, sy - Math.round(ir * 0.6), ir * 2, Math.round(ir * 1.2));
    }
  }

  renderShellCasings(ctx: CanvasRenderingContext2D, camera: Camera): void {
    for (const s of this.shells) {
      if (!s.active) continue;
      const sx = camera.worldToScreenX(s.x);
      const sy = camera.worldToScreenY(s.y);
      if (sx < -8 || sx > camera.width + 8) continue;

      const horizontal = s.rot % 2 === 0;
      ctx.fillStyle = '#000000';
      ctx.fillRect(sx - 1, sy - 1, horizontal ? 5 : 4, horizontal ? 4 : 5);
      ctx.fillStyle = s.rot < 2 ? '#ffe668' : '#d89a20';
      ctx.fillRect(sx, sy, horizontal ? 3 : 2, horizontal ? 2 : 3);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(sx, sy, 1, 1);
    }
  }

  renderAdditiveGlow(
    ctx: CanvasRenderingContext2D,
    camera: Camera,
    projectiles: ProjectileSystem,
    weaponEntities: WeaponEntitiesSystem,
    boss: BossFortress,
    tickCount: number,
  ): void {
    const prevOp = ctx.globalCompositeOperation;
    const prevAlpha = ctx.globalAlpha;
    ctx.globalCompositeOperation = 'lighter';

    const drawGlow = (sprite: HTMLCanvasElement, sx: number, sy: number, r: number, alpha: number): void => {
      if (sx + r < 0 || sx - r > camera.width || sy + r < 0 || sy - r > VIRTUAL_HEIGHT) return;
      ctx.globalAlpha = alpha;
      ctx.drawImage(sprite, Math.round(sx - r), Math.round(sy - r), Math.round(r * 2), Math.round(r * 2));
    };

    // 1. Dynamic muzzle / explosion bloom
    for (const g of this.dynamicGlows) {
      if (!g.active) continue;
      const fade = 1 - g.age / g.maxAge;
      const sx = camera.worldToScreenX(g.x);
      const sy = camera.worldToScreenY(g.y);
      const sprite = g.kind === 'RED' ? this.redGlow : g.kind === 'CYAN' ? this.cyanGlow : this.warmGlow;
      drawGlow(sprite, sx, sy, g.radius * (0.75 + (1 - fade) * 0.45), fade * 0.9);
    }

    // 2. Player projectile blooms
    for (const b of projectiles.playerBullets) {
      if (!b.active) continue;
      const sx = camera.worldToScreenX(b.x);
      const sy = camera.worldToScreenY(b.y);
      if (b.kind === 'L') drawGlow(this.cyanGlow, sx, sy, 18, 0.72);
      else if (b.kind === 'S') drawGlow(this.redGlow, sx, sy, 18, 0.62);
      else if (b.kind === 'F') drawGlow(this.warmGlow, sx, sy, 20, 0.72);
      else drawGlow(this.warmGlow, sx, sy, b.kind === 'M' ? 14 : 10, 0.45);
    }

    // 3. Enemy high-contrast projectile blooms
    for (const b of projectiles.enemyBullets) {
      if (!b.active) continue;
      const sx = camera.worldToScreenX(b.x);
      const sy = camera.worldToScreenY(b.y);
      drawGlow(b.kind === 'PLASMA' ? this.redGlow : this.warmGlow, sx, sy, b.kind === 'PLASMA' ? 20 : 12, 0.68);
    }

    // 4. Open Weapon Pod pulsing crimson glow
    for (const pod of weaponEntities.pods) {
      if (!pod.alive || pod.openProgress < 0.5) continue;
      const sx = camera.worldToScreenX(pod.x + 12);
      const sy = camera.worldToScreenY(pod.y + 12);
      const pulse = 0.45 + 0.25 * Math.sin(tickCount * 0.16);
      drawGlow(this.redGlow, sx, sy, 24, pulse);
    }

    // 5. Boss Core glowing reactor bloom
    if (boss.phase === 'ACTIVE') {
      const rx = camera.worldToScreenX(boss.coreX);
      const ry = camera.worldToScreenY(boss.coreY);
      const pulse = 0.6 + 0.3 * Math.sin(tickCount * 0.22);
      drawGlow(this.redGlow, rx, ry, 44, pulse);
    }

    // 6. Floating fireflies & warm warzone embers
    for (const m of this.motes) {
      if (m.kind === 'FIREFLY') {
        const pulse = 0.2 + 0.55 * Math.max(0, Math.sin(m.phase * 0.07));
        if (pulse > 0.15) {
          drawGlow(this.fireflyGlow, m.x, m.y, 7, pulse);
          ctx.globalAlpha = Math.min(1, pulse * 1.4);
          ctx.fillStyle = '#e8ff90';
          ctx.fillRect(Math.round(m.x), Math.round(m.y), 1, 1);
        }
      } else {
        ctx.globalAlpha = 0.72;
        ctx.fillStyle = m.phase % 6 < 3 ? '#ffaa30' : '#ff5818';
        ctx.fillRect(Math.round(m.x), Math.round(m.y), 1, 1);
      }
    }

    ctx.globalCompositeOperation = prevOp;
    ctx.globalAlpha = prevAlpha;
  }
}
