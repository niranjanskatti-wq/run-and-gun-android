import type { AudioHooks } from '../audio/AudioHooks';
import type { Camera } from '../core/Camera';
import type { DifficultyMode } from '../core/Storage';
import type { ParticleSystem } from '../systems/ParticleSystem';
import type { HomingTarget } from '../systems/ProjectileSystem';

export interface KillstreakBlast {
  readonly x: number;
  readonly y: number;
  readonly radius: number;
  readonly damage: number;
  readonly armorMult: number;
}

/**
 * CombatDirector enforces fair Contra-style bullet density & telegraphs across difficulty modes.
 */
export class CombatDirector {
  getMaxEnemyBullets(difficulty: DifficultyMode): number {
    if (difficulty === 'VETERAN') return 22;
    if (difficulty === 'HARD') return 16;
    return 10;
  }

  getMinTelegraphTicks(difficulty: DifficultyMode): number {
    if (difficulty === 'VETERAN') return 14;
    if (difficulty === 'HARD') return 16;
    return 18;
  }

  canFire(activeBullets: number, difficulty: DifficultyMode): boolean {
    return activeBullets < this.getMaxEnemyBullets(difficulty);
  }
}

interface IncomingStrike {
  x: number;
  y: number;
  delayTicks: number;
  impacted: boolean;
}

/**
 * Tactical Killstreak Controller:
 * - 12 Kills: Unlocks AC-130 / Predator Missile Strike (4 diving precision strikes).
 * - 16 Kills: Upgrades to B-2 Stealth Bomber Carpet Bombing Run (shadow sweeps overhead + screen-wide fire line!).
 */
export class KillstreakSystem {
  kills = 0;
  readonly predatorThreshold = 12;
  readonly bomberThreshold = 16;

  private activeStrikes: IncomingStrike[] = [];
  private bomberActive = false;
  private bomberX = 0;
  private bomberDarkAlpha = 0;
  private notifiedPredator = false;
  private notifiedBomber = false;

  get readyKind(): 'NONE' | 'PREDATOR' | 'BOMBER' {
    if (this.kills >= this.bomberThreshold) return 'BOMBER';
    if (this.kills >= this.predatorThreshold) return 'PREDATOR';
    return 'NONE';
  }

  get progressText(): string {
    if (this.readyKind === 'BOMBER') return 'B-2 RDY';
    if (this.readyKind === 'PREDATOR') return 'AC-130';
    return `${this.kills}/${this.predatorThreshold}`;
  }

  reset(): void {
    this.kills = 0;
    this.activeStrikes = [];
    this.bomberActive = false;
    this.bomberDarkAlpha = 0;
    this.notifiedPredator = false;
    this.notifiedBomber = false;
  }

  registerKill(audio: AudioHooks): void {
    this.kills += 1;
    if (this.kills >= this.predatorThreshold && !this.notifiedPredator) {
      this.notifiedPredator = true;
      audio.onKillstreakReady();
    }
    if (this.kills >= this.bomberThreshold && !this.notifiedBomber) {
      this.notifiedBomber = true;
      audio.onKillstreakReady();
    }
  }

  tryActivate(
    camera: Camera,
    targets: readonly HomingTarget[],
    audio: AudioHooks,
  ): 'NONE' | 'PREDATOR' | 'BOMBER' {
    const kind = this.readyKind;
    if (kind === 'NONE') return 'NONE';

    this.kills = 0;
    this.notifiedPredator = false;
    this.notifiedBomber = false;

    if (kind === 'BOMBER') {
      // B-2 Stealth Bomber Carpet Bombing Run across entire viewport!
      this.bomberActive = true;
      this.bomberX = camera.leftEdge - 60;
      audio.onBomberRumble();
      for (let i = 0; i < 8; i++) {
        this.activeStrikes.push({
          x: camera.leftEdge + 40 + (i / 7) * (camera.width - 60),
          y: 168 + (i % 2) * 14,
          delayTicks: 18 + i * 9,
          impacted: false,
        });
      }
      return 'BOMBER';
    }

    // AC-130 / Predator Missile Strike targeting up to 4 priority threats!
    audio.onKillstreakLaunch();
    const sorted = [...targets]
      .filter((t) => t.x >= camera.leftEdge && t.x <= camera.rightEdge)
      .sort((a, b) => b.priority - a.priority)
      .slice(0, 4);

    for (let i = 0; i < 4; i++) {
      const t = sorted[i];
      this.activeStrikes.push({
        x: t ? t.x : camera.leftEdge + 110 + i * 78,
        y: t ? t.y : 165,
        delayTicks: 18 + i * 14,
        impacted: false,
      });
    }
    return 'PREDATOR';
  }

  update(
    fixedDt: number,
    camera: Camera,
    particles: ParticleSystem,
    audio: AudioHooks,
  ): KillstreakBlast[] {
    const blasts: KillstreakBlast[] = [];

    if (this.bomberActive) {
      this.bomberDarkAlpha = Math.min(0.45, this.bomberDarkAlpha + fixedDt * 1.4);
      this.bomberX += 340 * fixedDt;
      if (this.bomberX > camera.rightEdge + 120) {
        this.bomberActive = false;
      }
    } else if (this.bomberDarkAlpha > 0) {
      this.bomberDarkAlpha = Math.max(0, this.bomberDarkAlpha - fixedDt * 0.9);
    }

    for (const s of this.activeStrikes) {
      if (s.impacted) continue;
      s.delayTicks -= 1;
      if (s.delayTicks <= 0) {
        s.impacted = true;
        audio.onExplode('large');
        camera.shake(6.8, 0.3);
        particles.spawnExplosion(s.x, s.y, 'large');
        particles.spawnBridgeFirePillar(s.x, s.y + 8);
        blasts.push({ x: s.x, y: s.y, radius: 68, damage: 18, armorMult: 2.5 });
      }
    }
    this.activeStrikes = this.activeStrikes.filter((s) => !s.impacted);
    return blasts;
  }

  render(ctx: CanvasRenderingContext2D, camera: Camera, tickCount: number): void {
    // Momentary darkening shadow during B-2 Stealth Bomber pass
    if (this.bomberDarkAlpha > 0.01) {
      const prev = ctx.globalAlpha;
      ctx.globalAlpha = this.bomberDarkAlpha;
      ctx.fillStyle = '#04060c';
      ctx.fillRect(0, 0, camera.width, 240);
      ctx.globalAlpha = prev;
    }

    // Sleek dark triangular B-2 Spirit Stealth Bomber silhouette sweeping overhead
    if (this.bomberActive) {
      const bx = camera.worldToScreenX(this.bomberX);
      const by = 48;
      ctx.fillStyle = '#0b0d14';
      ctx.beginPath();
      ctx.moveTo(bx + 34, by);
      ctx.lineTo(bx - 12, by - 36);
      ctx.lineTo(bx - 28, by - 28);
      ctx.lineTo(bx - 16, by);
      ctx.lineTo(bx - 28, by + 28);
      ctx.lineTo(bx - 12, by + 36);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#384660';
      ctx.lineWidth = 1;
      ctx.stroke();
      // Subtle amber wingtip navigation strobe
      if (tickCount % 4 < 2) {
        ctx.fillStyle = '#ff3828';
        ctx.fillRect(bx - 12, by - 34, 3, 3);
        ctx.fillStyle = '#48ff68';
        ctx.fillRect(bx - 12, by + 31, 3, 3);
      }
    }

    // Incoming precision target crosshairs & streaking warheads
    for (const s of this.activeStrikes) {
      const tx = camera.worldToScreenX(s.x);
      const ty = camera.worldToScreenY(s.y);
      const r = 10 + (s.delayTicks % 6);
      ctx.strokeStyle = '#ff3030';
      ctx.lineWidth = 1;
      ctx.strokeRect(tx - r, ty - r, r * 2, r * 2);
      ctx.fillStyle = '#ffe058';
      ctx.fillRect(tx - 1, ty - r - 2, 2, r * 2 + 4);
      ctx.fillRect(tx - r - 2, ty - 1, r * 2 + 4, 2);

      // Diving warhead streak
      if (s.delayTicks < 18) {
        const my = ty - s.delayTicks * 11;
        ctx.fillStyle = '#fff0a0';
        ctx.fillRect(tx - 2, my - 8, 4, 12);
        ctx.fillStyle = '#ff5828';
        ctx.fillRect(tx - 1, my - 16, 2, 8);
      }
    }
  }
}
