import type { Camera } from '../core/Camera';
import { VIRTUAL_HEIGHT } from '../core/Config';
import type { StageId, VfxQualityMode } from '../core/Storage';

interface RainDrop {
  x: number;
  y: number;
  speed: number;
  len: number;
}

interface ShockwaveRing {
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  alpha: number;
  color: string;
}

interface DebrisChunk {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  life: number;
}

/**
 * Phase 8 Next-Tier HD-2D Atmospheric & Depth Effects:
 * - Stage 1 Tropical Storm: slanted rain streaks, surface ripples, periodic lightning + thunder!
 * - Stage 2 Airbase Siege: burning orange horizon, twin volumetric searchlights, crimson base alarms!
 * - 1.25x Foreground Parallax Depth Layer (palms/vines/fireflies OR steel gantries/barbed wire/beacons).
 * - Real-time reflective water & wet tarmac shimmer pass.
 * - Shockwave distortion rings & tumbling physics debris chunks.
 */
export class WeatherAndReflections {
  private readonly raindrops: RainDrop[];
  private readonly shockwaves: ShockwaveRing[] = [];
  private readonly debris: DebrisChunk[] = [];
  private lightningAlpha = 0;
  private nextLightningTimer = 420;
  private hitStopTicks = 0;

  constructor() {
    this.raindrops = Array.from({ length: 68 }, (_, i) => ({
      x: (i * 53) % 560,
      y: (i * 37) % VIRTUAL_HEIGHT,
      speed: 260 + (i % 5) * 42,
      len: 7 + (i % 4) * 3,
    }));
  }

  triggerHitStop(ticks = 2): void {
    this.hitStopTicks = Math.max(this.hitStopTicks, ticks);
  }

  consumeHitStop(): boolean {
    if (this.hitStopTicks > 0) {
      this.hitStopTicks -= 1;
      return true;
    }
    return false;
  }

  spawnShockwave(x: number, y: number, maxRadius = 48, color = '#ffe8a0'): void {
    this.shockwaves.push({ x, y, radius: 6, maxRadius, alpha: 0.9, color });
  }

  spawnDebrisBurst(x: number, y: number, count: number, color = '#6c7480'): void {
    for (let i = 0; i < count; i++) {
      const ang = -Math.PI * 0.15 - Math.random() * Math.PI * 0.7;
      const spd = 75 + Math.random() * 145;
      this.debris.push({
        x,
        y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd,
        size: 2 + Math.floor(Math.random() * 3),
        color: i % 3 === 0 ? '#ff9820' : color,
        life: 32 + Math.floor(Math.random() * 24),
      });
    }
  }

  reset(): void {
    this.shockwaves.length = 0;
    this.debris.length = 0;
    this.lightningAlpha = 0;
    this.nextLightningTimer = 420;
    this.hitStopTicks = 0;
  }

  update(fixedDt: number, quality: VfxQualityMode, stageId: StageId, onThunder?: () => void): void {
    if (quality === 'HIGH') {
      for (const r of this.raindrops) {
        r.y += r.speed * fixedDt;
        r.x -= r.speed * 0.24 * fixedDt;
        if (r.y > VIRTUAL_HEIGHT + 12) {
          r.y = -12;
          r.x = (r.x + 560) % 560;
        }
        if (r.x < -12) r.x += 560;
      }

      // Periodic lightning flash & distant thunder in Stage 1 tropical storm!
      if (stageId === 1) {
        this.nextLightningTimer -= 1;
        if (this.nextLightningTimer <= 0) {
          this.lightningAlpha = 0.55;
          this.nextLightningTimer = 680 + Math.floor(Math.random() * 380);
          onThunder?.();
        }
      }
      if (this.lightningAlpha > 0) {
        this.lightningAlpha = Math.max(0, this.lightningAlpha - fixedDt * 1.9);
      }
    }

    for (let i = this.shockwaves.length - 1; i >= 0; i--) {
      const s = this.shockwaves[i]!;
      s.radius += 165 * fixedDt;
      s.alpha = Math.max(0, 1 - s.radius / s.maxRadius);
      if (s.radius >= s.maxRadius) this.shockwaves.splice(i, 1);
    }

    for (let i = this.debris.length - 1; i >= 0; i--) {
      const d = this.debris[i]!;
      d.life -= 1;
      d.vy += 440 * fixedDt;
      d.x += d.vx * fixedDt;
      d.y += d.vy * fixedDt;
      if (d.life <= 0 || d.y > VIRTUAL_HEIGHT + 10) this.debris.splice(i, 1);
    }
  }

  /**
   * Renders Stage 2 burning orange warzone night sky, sweeping searchlights & pulsing alarm lights.
   */
  renderStage2Backdrop(ctx: CanvasRenderingContext2D, vw: number, tickCount: number, camX: number): void {
    const grad = ctx.createLinearGradient(0, 0, 0, 190);
    grad.addColorStop(0, '#070b1a');
    grad.addColorStop(0.55, '#191428');
    grad.addColorStop(0.84, '#5a2818');
    grad.addColorStop(1, '#a04018');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, vw, VIRTUAL_HEIGHT);

    // Distant rotating radar tower silhouettes & blinking crimson beacons
    for (let i = 0; i < 6; i++) {
      const rx = Math.round(((i * 190 - camX * 0.25) % (vw + 180) + (vw + 180)) % (vw + 180) - 60);
      ctx.fillStyle = '#0e121e';
      ctx.fillRect(rx, 86, 10, 108);
      ctx.fillRect(rx - 14, 78, 38, 12);
      if (Math.floor(tickCount / 16 + i) % 2 === 0) {
        ctx.fillStyle = '#ff2828';
        ctx.fillRect(rx + 3, 74, 4, 4);
      }
    }

    // Twin volumetric sweeping searchlight cones across cloudy airbase sky
    for (let s = 0; s < 2; s++) {
      const base = s === 0 ? vw * 0.25 : vw * 0.72;
      const sway = Math.sin(tickCount * 0.015 + s * 2.2) * 110;
      const prev = ctx.globalAlpha;
      ctx.globalAlpha = 0.09;
      ctx.fillStyle = '#ffe8a8';
      ctx.beginPath();
      ctx.moveTo(base - 8, 194);
      ctx.lineTo(base + sway - 36, 0);
      ctx.lineTo(base + sway + 36, 0);
      ctx.lineTo(base + 8, 194);
      ctx.closePath();
      ctx.fill();
      ctx.globalAlpha = prev;
    }

    // Glowing runway guide beacons along tarmac horizon
    for (let bx = -((Math.floor(camX) % 44)); bx < vw; bx += 44) {
      const pulse = Math.floor(tickCount / 10 + bx / 44) % 2 === 0;
      ctx.fillStyle = pulse ? '#ffaa28' : '#703808';
      ctx.fillRect(bx, 190, 4, 2);
    }
  }

  /**
   * Real-time reflective water / wet tarmac shimmer pass reflecting fire & sky light!
   */
  renderReflections(
    ctx: CanvasRenderingContext2D,
    camera: Camera,
    stageId: StageId,
    quality: VfxQualityMode,
    tickCount: number,
  ): void {
    if (quality !== 'HIGH') return;
    const prev = ctx.globalAlpha;
    if (stageId === 2) {
      // Wet rain-slicked tarmac shimmer reflecting burning orange sky & crimson base alarm
      ctx.globalAlpha = 0.14;
      ctx.fillStyle = Math.floor(tickCount / 22) % 2 === 0 ? '#ff6820' : '#ff2838';
      for (let i = 0; i < 6; i++) {
        const px = Math.round(((i * 110 - camera.x * 0.6) % (camera.width + 120) + (camera.width + 120)) % (camera.width + 120) - 40);
        const shift = Math.round(Math.sin(tickCount * 0.12 + i) * 4);
        ctx.fillRect(px + shift, 196, 36, 2);
        ctx.fillRect(px - shift, 202, 24, 2);
      }
    } else {
      // Rippling moonlight & storm reflections on jungle river surface
      ctx.globalAlpha = 0.18;
      ctx.fillStyle = this.lightningAlpha > 0.1 ? '#ffffff' : '#90e8ff';
      for (let y = 208; y < 236; y += 6) {
        const shift = Math.round(Math.sin(tickCount * 0.1 + y * 0.3) * 8);
        ctx.fillRect(Math.round(camera.width * 0.62) + shift, y, 42 - (y - 208), 2);
      }
    }
    ctx.globalAlpha = prev;
  }

  /**
   * Renders shockwave distortion rings & tumbling physics debris chunks.
   */
  renderEffects(ctx: CanvasRenderingContext2D, camera: Camera): void {
    for (const d of this.debris) {
      ctx.fillStyle = d.color;
      ctx.fillRect(camera.worldToScreenX(d.x), camera.worldToScreenY(d.y), d.size, d.size);
    }

    for (const s of this.shockwaves) {
      const prev = ctx.globalAlpha;
      ctx.globalAlpha = s.alpha * 0.72;
      ctx.strokeStyle = s.color;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(camera.worldToScreenX(s.x), camera.worldToScreenY(s.y), s.radius, 0, Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha = prev;
      ctx.lineWidth = 1;
    }
  }

  /**
   * Renders slanted tropical/storm rain + 1.25x Foreground Parallax Depth Layer!
   * Strictly hugs top/bottom margins so hitboxes and center combat lane stay 100% readable.
   */
  renderWeatherAndForeground(
    ctx: CanvasRenderingContext2D,
    camera: Camera,
    stageId: StageId,
    quality: VfxQualityMode,
    tickCount: number,
  ): void {
    if (quality === 'HIGH') {
      // Wind-driven slanted pixel rain streaks
      const prev = ctx.globalAlpha;
      ctx.globalAlpha = stageId === 2 ? 0.28 : 0.22;
      ctx.strokeStyle = stageId === 2 ? '#c8e4ff' : '#9ed8ff';
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (const r of this.raindrops) {
        const sx = r.x % (camera.width + 20);
        ctx.moveTo(sx, r.y);
        ctx.lineTo(sx - 3, r.y + r.len);
      }
      ctx.stroke();
      ctx.globalAlpha = prev;

      // Occasional dramatic lightning sky flash
      if (this.lightningAlpha > 0.01) {
        ctx.globalAlpha = this.lightningAlpha;
        ctx.fillStyle = '#e8f4ff';
        ctx.fillRect(0, 0, camera.width, VIRTUAL_HEIGHT);
        ctx.globalAlpha = prev;
      }
    }

    // 1.25x Foreground Parallax Depth Layer (clean silhouette along bottom/top edges!)
    const fgShift = Math.round(camera.x * 1.25);
    if (stageId === 1) {
      // Overhanging silhouetted jungle palm fronds along very bottom edge & top corners
      ctx.fillStyle = '#06120a';
      for (let i = 0; i < 6; i++) {
        const fx = ((i * 150 - fgShift) % (camera.width + 160) + (camera.width + 160)) % (camera.width + 160) - 80;
        ctx.fillRect(fx, 228, 36, 12);
        ctx.fillRect(fx + 6, 222, 22, 8);
        ctx.fillRect(fx + 14, 217, 10, 6);
      }
    } else {
      // Dark steel runway gantry pillars & blinking red aviation warning beacons
      ctx.fillStyle = '#0a0c12';
      for (let i = 0; i < 5; i++) {
        const gx = ((i * 220 - fgShift) % (camera.width + 200) + (camera.width + 200)) % (camera.width + 200) - 60;
        ctx.fillRect(gx, 218, 12, 22);
        ctx.fillRect(gx - 22, 232, 56, 8); // foreground rail/wire beam
        if (Math.floor(tickCount / 14 + i) % 2 === 0) {
          ctx.fillStyle = '#ff2828';
          ctx.fillRect(gx + 4, 216, 4, 3);
          ctx.fillStyle = '#0a0c12';
        }
      }
    }
  }
}
