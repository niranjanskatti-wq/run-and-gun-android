import type { Camera } from '../core/Camera';
import { PALETTE } from '../rendering/Palette';

type ParticleKind = 'EXPLOSION' | 'SMOKE' | 'SPARK' | 'SPLASH' | 'DEBRIS' | 'MUZZLE' | 'PILLAR';

interface Particle {
  active: boolean;
  kind: ParticleKind;
  x: number;
  y: number;
  vx: number;
  vy: number;
  gravity: number;
  age: number;
  maxAge: number;
  size: number;
  color: string;
  secondaryColor: string;
}

interface ScorePopup {
  active: boolean;
  x: number;
  y: number;
  vy: number;
  age: number;
  maxAge: number;
  text: string;
  color: string;
}

const MAX_PARTICLES = 180;
const MAX_POPUPS = 20;

/**
 * Zero-GC pre-allocated particle, explosion, splash, debris, muzzle flash,
 * and floating pixel score popup system.
 */
export class ParticleSystem {
  private readonly particles: Particle[];
  private readonly popups: ScorePopup[];
  private seed = 0x517cc1b7;
  onExplosion: ((x: number, y: number, size: 'small' | 'medium' | 'large') => void) | null = null;

  constructor() {
    this.particles = Array.from({ length: MAX_PARTICLES }, () => ({
      active: false,
      kind: 'SPARK',
      x: 0,
      y: 0,
      vx: 0,
      vy: 0,
      gravity: 0,
      age: 0,
      maxAge: 1,
      size: 2,
      color: '#ffffff',
      secondaryColor: '#ffaa00',
    }));

    this.popups = Array.from({ length: MAX_POPUPS }, () => ({
      active: false,
      x: 0,
      y: 0,
      vy: -24,
      age: 0,
      maxAge: 42,
      text: '',
      color: '#ffffff',
    }));
  }

  reset(): void {
    for (const p of this.particles) p.active = false;
    for (const s of this.popups) s.active = false;
  }

  private rand(): number {
    this.seed = (this.seed * 1664525 + 1013904223) >>> 0;
    return this.seed / 0xffffffff;
  }

  private spawn(
    kind: ParticleKind,
    x: number,
    y: number,
    vx: number,
    vy: number,
    gravity: number,
    maxAge: number,
    size: number,
    color: string,
    secondaryColor = color,
  ): void {
    for (const p of this.particles) {
      if (!p.active) {
        p.active = true;
        p.kind = kind;
        p.x = x;
        p.y = y;
        p.vx = vx;
        p.vy = vy;
        p.gravity = gravity;
        p.age = 0;
        p.maxAge = maxAge;
        p.size = size;
        p.color = color;
        p.secondaryColor = secondaryColor;
        return;
      }
    }
  }

  spawnMuzzleFlash(x: number, y: number, dirX: number, dirY: number, color: string): void {
    this.spawn('MUZZLE', x, y, dirX * 14, dirY * 14, 0, 4, 6, '#ffffff', color);
    for (let i = 0; i < 2; i++) {
      const spread = (this.rand() - 0.5) * 45;
      this.spawn(
        'SPARK',
        x,
        y,
        dirX * 55 + spread,
        dirY * 55 + spread,
        0,
        7 + Math.floor(this.rand() * 4),
        2,
        color,
        PALETTE.logoYellow,
      );
    }
  }

  spawnTrailPuff(x: number, y: number, color = '#e4ecf4', size = 3): void {
    this.spawn('SMOKE', x, y, (this.rand() - 0.5) * 8, -8 - this.rand() * 10, -4, 18, size, color, PALETTE.mtnSlate);
  }

  spawnArmorSpark(x: number, y: number): void {
    for (let i = 0; i < 5; i++) {
      const angle = this.rand() * Math.PI * 2;
      const spd = 30 + this.rand() * 65;
      this.spawn(
        'SPARK',
        x,
        y,
        Math.cos(angle) * spd,
        Math.sin(angle) * spd - 20,
        200,
        9 + Math.floor(this.rand() * 6),
        2,
        '#ffffff',
        PALETTE.logoYellow,
      );
    }
  }

  spawnWaterSplash(x: number, y: number, count = 8): void {
    for (let i = 0; i < count; i++) {
      const vx = (this.rand() - 0.5) * 86;
      const vy = -55 - this.rand() * 88;
      this.spawn(
        'SPLASH',
        x + (this.rand() - 0.5) * 10,
        y,
        vx,
        vy,
        360,
        16 + Math.floor(this.rand() * 14),
        this.rand() > 0.4 ? 2 : 3,
        PALETTE.foamWhite,
        PALETTE.waterCyan,
      );
    }
  }

  spawnExplosion(x: number, y: number, size: 'small' | 'medium' | 'large'): void {
    this.onExplosion?.(x, y, size);
    const coreRadius = size === 'large' ? 16 : size === 'medium' ? 11 : 7;
    const smokeCount = size === 'large' ? 7 : size === 'medium' ? 4 : 2;
    const sparkCount = size === 'large' ? 10 : size === 'medium' ? 6 : 3;
    const duration = size === 'large' ? 24 : size === 'medium' ? 18 : 13;

    // Primary expanding multi-stage fireball
    this.spawn('EXPLOSION', x, y, 0, 0, 0, duration, coreRadius, '#ffffff', PALETTE.logoOrange);

    if (size !== 'small') {
      const subCount = size === 'large' ? 3 : 2;
      for (let i = 0; i < subCount; i++) {
        this.spawn(
          'EXPLOSION',
          x + (this.rand() - 0.5) * 16,
          y + (this.rand() - 0.5) * 14,
          (this.rand() - 0.5) * 20,
          (this.rand() - 0.5) * 18,
          0,
          duration - 3 + Math.floor(this.rand() * 6),
          Math.max(6, coreRadius - 4),
          PALETTE.logoYellow,
          PALETTE.logoRed,
        );
      }
    }

    // Drifting smoke puffs
    for (let i = 0; i < smokeCount; i++) {
      this.spawn(
        'SMOKE',
        x + (this.rand() - 0.5) * 14,
        y + (this.rand() - 0.5) * 10,
        (this.rand() - 0.5) * 26,
        -18 - this.rand() * 28,
        -12,
        24 + Math.floor(this.rand() * 14),
        4 + Math.floor(this.rand() * 4),
        PALETTE.mtnSlate,
        PALETTE.mtnCharcoal,
      );
    }

    // Flying sparks / hot debris
    for (let i = 0; i < sparkCount; i++) {
      const angle = this.rand() * Math.PI * 2;
      const spd = 42 + this.rand() * 88;
      this.spawn(
        'DEBRIS',
        x,
        y,
        Math.cos(angle) * spd,
        Math.sin(angle) * spd - 36,
        340,
        20 + Math.floor(this.rand() * 16),
        this.rand() > 0.5 ? 3 : 2,
        PALETTE.rockOchre,
        PALETTE.bridgeLight,
      );
    }
  }

  /**
   * Tall orange-red fire column for exploding jungle bridge segments.
   */
  spawnBridgeFirePillar(x: number, y: number): void {
    for (let i = 0; i < 4; i++) {
      this.spawn(
        'PILLAR',
        x + (this.rand() - 0.5) * 18,
        y - i * 9,
        (this.rand() - 0.5) * 14,
        -48 - this.rand() * 34,
        0,
        22 + Math.floor(this.rand() * 12),
        10 + i * 2,
        PALETTE.logoYellow,
        PALETTE.logoRed,
      );
    }
    for (let i = 0; i < 6; i++) {
      this.spawn(
        'DEBRIS',
        x + (this.rand() - 0.5) * 22,
        y + 4,
        (this.rand() - 0.5) * 90,
        -65 - this.rand() * 95,
        380,
        32 + Math.floor(this.rand() * 16),
        4,
        PALETTE.bridgeRust,
        PALETTE.bridgeDark,
      );
    }
  }

  spawnScorePopup(x: number, y: number, points: number, color: string = PALETTE.logoYellow): void {
    this.spawnLabelPopup(x, y, `+${points}`, color);
  }

  spawnLabelPopup(x: number, y: number, text: string, color: string = PALETTE.logoYellow): void {
    for (const s of this.popups) {
      if (!s.active) {
        s.active = true;
        s.x = x;
        s.y = y;
        s.vy = -22;
        s.age = 0;
        s.maxAge = 44;
        s.text = text;
        s.color = color;
        return;
      }
    }
  }

  update(fixedDt: number): void {
    for (const p of this.particles) {
      if (!p.active) continue;
      p.age += 1;
      if (p.age >= p.maxAge) {
        p.active = false;
        continue;
      }
      p.vy += p.gravity * fixedDt;
      p.x += p.vx * fixedDt;
      p.y += p.vy * fixedDt;
    }

    for (const s of this.popups) {
      if (!s.active) continue;
      s.age += 1;
      if (s.age >= s.maxAge) {
        s.active = false;
        continue;
      }
      s.y += s.vy * fixedDt;
      s.vy *= 0.94;
    }
  }

  render(ctx: CanvasRenderingContext2D, camera: Camera): void {
    for (const p of this.particles) {
      if (!p.active) continue;
      const sx = camera.worldToScreenX(p.x);
      const sy = camera.worldToScreenY(p.y);
      if (sx < -24 || sx > camera.width + 24) continue;

      const t = p.age / p.maxAge;

      if (p.kind === 'EXPLOSION' || p.kind === 'PILLAR') {
        const radius = Math.max(2, Math.round(p.size * (t < 0.35 ? 0.55 + t * 1.4 : 1.15 - t * 0.75)));
        let outerColor: string = PALETTE.logoRed;
        let innerColor: string = PALETTE.logoOrange;
        if (t < 0.2) {
          outerColor = PALETTE.logoYellow;
          innerColor = '#ffffff';
        } else if (t < 0.45) {
          outerColor = PALETTE.logoOrange;
          innerColor = PALETTE.logoYellow;
        } else if (t < 0.75) {
          outerColor = PALETTE.logoRed;
          innerColor = PALETTE.logoOrange;
        } else {
          outerColor = PALETTE.mtnCharcoal;
          innerColor = PALETTE.logoRed;
        }

        // Expanding shockwave ring on early heavy explosions
        if (p.kind === 'EXPLOSION' && p.size >= 11 && t < 0.55) {
          const ringR = Math.round(p.size * (0.8 + t * 2.2));
          ctx.strokeStyle = t < 0.25 ? '#ffffff' : 'rgba(255, 210, 90, 0.75)';
          ctx.lineWidth = 1;
          ctx.strokeRect(sx - ringR, sy - ringR, ringR * 2, ringR * 2);
        }

        // Crisp square-stepped retro fireball disc
        ctx.fillStyle = outerColor;
        ctx.fillRect(sx - radius, sy - Math.round(radius * 0.7), radius * 2, Math.round(radius * 1.4));
        ctx.fillRect(sx - Math.round(radius * 0.7), sy - radius, Math.round(radius * 1.4), radius * 2);

        const ir = Math.max(1, Math.round(radius * 0.58));
        ctx.fillStyle = innerColor;
        ctx.fillRect(sx - ir, sy - ir, ir * 2, ir * 2);
      } else if (p.kind === 'SMOKE') {
        const r = Math.max(1, Math.round(p.size * (1 - t * 0.5)));
        ctx.fillStyle = t < 0.5 ? p.color : p.secondaryColor;
        ctx.fillRect(sx - r, sy - r, r * 2, r * 2);
      } else if (p.kind === 'MUZZLE') {
        const r = Math.max(2, Math.round(p.size * (1 - t * 0.6)));
        ctx.fillStyle = p.secondaryColor;
        ctx.fillRect(sx - r, sy - r, r * 2, r * 2);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(sx - Math.max(1, r - 2), sy - Math.max(1, r - 2), Math.max(2, (r - 2) * 2), Math.max(2, (r - 2) * 2));
      } else if (p.kind === 'SPLASH') {
        ctx.fillStyle = t < 0.5 ? p.color : p.secondaryColor;
        ctx.fillRect(sx, sy, p.size, p.size);
      } else if (p.kind === 'DEBRIS') {
        const spin = p.age % 6 < 3 ? p.color : p.secondaryColor;
        ctx.fillStyle = '#000000';
        ctx.fillRect(sx - 1, sy - 1, p.size + 2, p.size + 2);
        ctx.fillStyle = spin;
        ctx.fillRect(sx, sy, p.size, p.size);
      } else {
        ctx.fillStyle = t < 0.5 ? p.color : p.secondaryColor;
        ctx.fillRect(sx, sy, p.size, p.size);
      }
    }

    // Crisp floating pixel score popups
    ctx.font = 'bold 7px monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (const s of this.popups) {
      if (!s.active) continue;
      if (s.age > s.maxAge - 10 && s.age % 2 === 0) continue;
      const sx = camera.worldToScreenX(s.x);
      const sy = camera.worldToScreenY(s.y);
      ctx.fillStyle = '#000000';
      ctx.fillText(s.text, sx + 1, sy + 1);
      ctx.fillStyle = s.color;
      ctx.fillText(s.text, sx, sy);
    }
    ctx.textAlign = 'left';
  }
}
