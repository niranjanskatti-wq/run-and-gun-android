import { clamp } from '../entities/EntityTypes';
import { CAMERA_CONFIG, VIRTUAL_HEIGHT, VIRTUAL_WIDTH } from './Config';

/**
 * Classic forward-scrolling arcade horizontal camera.
 * - Advances when player crosses ~42% of the virtual screen width.
 * - Never scrolls backward past its furthest left-edge scroll position.
 * - Supports boss-arena horizontal lock and decaying screen shake.
 */
export class Camera {
  private scrollX = 0;
  private maxScrollX = 0;
  private levelWidth = VIRTUAL_WIDTH;
  private bossLockX: number | null = null;
  private bossLocked = false;

  // Deterministic decaying screen shake
  private shakeIntensity = 0;
  private shakeDuration = 0;
  private shakeTimer = 0;
  private shakeSeed = 0;
  private shakeOffsetX = 0;
  private shakeOffsetY = 0;

  readonly width = VIRTUAL_WIDTH;
  readonly height = VIRTUAL_HEIGHT;

  configure(levelWidth: number, bossLockX: number | null): void {
    this.levelWidth = Math.max(VIRTUAL_WIDTH, levelWidth);
    this.bossLockX =
      bossLockX === null ? null : clamp(bossLockX, 0, Math.max(0, this.levelWidth - VIRTUAL_WIDTH));
    this.bossLocked = false;
    this.reset(0);
  }

  reset(initialX = 0): void {
    const maxAllowed = Math.max(0, this.levelWidth - VIRTUAL_WIDTH);
    this.scrollX = clamp(initialX, 0, maxAllowed);
    this.maxScrollX = this.scrollX;
    this.bossLocked = false;
    this.shakeIntensity = 0;
    this.shakeDuration = 0;
    this.shakeTimer = 0;
    this.shakeOffsetX = 0;
    this.shakeOffsetY = 0;
  }

  get x(): number {
    return this.scrollX;
  }

  get renderX(): number {
    return Math.round(this.scrollX + this.shakeOffsetX);
  }

  get renderY(): number {
    return Math.round(this.shakeOffsetY);
  }

  get leftEdge(): number {
    return this.scrollX;
  }

  get rightEdge(): number {
    return this.scrollX + VIRTUAL_WIDTH;
  }

  get isBossLocked(): boolean {
    return this.bossLocked;
  }

  engageBossLock(): void {
    if (this.bossLockX === null || this.bossLocked) {
      return;
    }
    this.bossLocked = true;
    // Ensure lock position is at least current scroll so screen never snaps backward
    this.scrollX = Math.max(this.scrollX, this.bossLockX);
    this.maxScrollX = this.scrollX;
  }

  shake(intensity: number, durationSeconds: number): void {
    if (intensity <= 0 || durationSeconds <= 0) {
      return;
    }
    // Keep the stronger shake if one is already running
    if (intensity >= this.shakeIntensity || this.shakeTimer <= 0) {
      this.shakeIntensity = intensity;
      this.shakeDuration = durationSeconds;
      this.shakeTimer = durationSeconds;
    }
  }

  update(playerCenterX: number, bossTriggerX: number | null, fixedDt: number): void {
    if (!this.bossLocked && bossTriggerX !== null && playerCenterX >= bossTriggerX) {
      this.engageBossLock();
    }

    if (!this.bossLocked) {
      const triggerScreenX = VIRTUAL_WIDTH * CAMERA_CONFIG.scrollThresholdRatio;
      const desiredScrollX = playerCenterX - triggerScreenX;
      const hardMax =
        this.bossLockX !== null
          ? this.bossLockX
          : Math.max(0, this.levelWidth - VIRTUAL_WIDTH);

      if (desiredScrollX > this.maxScrollX) {
        this.maxScrollX = clamp(desiredScrollX, 0, hardMax);
      }
      this.scrollX = this.maxScrollX;

      if (this.bossLockX !== null && this.scrollX >= this.bossLockX) {
        this.bossLocked = true;
      }
    }

    this.updateShake(fixedDt);
  }

  worldToScreenX(worldX: number): number {
    return Math.round(worldX - this.scrollX - this.shakeOffsetX);
  }

  worldToScreenY(worldY: number): number {
    return Math.round(worldY - this.shakeOffsetY);
  }

  private updateShake(fixedDt: number): void {
    if (this.shakeTimer <= 0) {
      this.shakeOffsetX = 0;
      this.shakeOffsetY = 0;
      this.shakeIntensity = 0;
      return;
    }

    this.shakeTimer = Math.max(0, this.shakeTimer - fixedDt);
    const decay = this.shakeDuration > 0 ? this.shakeTimer / this.shakeDuration : 0;
    const mag = this.shakeIntensity * decay;

    this.shakeSeed += fixedDt * CAMERA_CONFIG.shakeFrequencyHz;
    this.shakeOffsetX = Math.sin(this.shakeSeed * 17.3) * mag;
    this.shakeOffsetY = Math.cos(this.shakeSeed * 23.7) * mag * 0.7;
  }
}
