import { clamp } from '../entities/EntityTypes';
import {
  CAMERA_CONFIG,
  MAX_VIRTUAL_WIDTH,
  MIN_VIRTUAL_WIDTH,
  VIRTUAL_HEIGHT,
  VIRTUAL_WIDTH,
} from './Config';

/**
 * Classic forward-scrolling horizontal arcade camera with dynamic ultrawide viewport support.
 * - Fixed 240px virtual height; dynamic width (426..560px) fills modern phones edge-to-edge.
 * - Advances when player crosses ~42% of the viewport width.
 * - Never scrolls backward past its furthest left-edge scroll position.
 * - Automatically right-aligns boss lock to the fortress end across all aspect ratios.
 */
export class Camera {
  private scrollX = 0;
  private maxScrollX = 0;
  private levelWidth = VIRTUAL_WIDTH;
  private viewWidth = VIRTUAL_WIDTH;
  private bossLockConfigured = false;
  private bossLockX: number | null = null;
  private bossLocked = false;

  // Deterministic decaying screen shake
  private shakeIntensity = 0;
  private shakeDuration = 0;
  private shakeTimer = 0;
  private shakeSeed = 0;
  private shakeOffsetX = 0;
  private shakeOffsetY = 0;

  readonly height = VIRTUAL_HEIGHT;

  get width(): number {
    return this.viewWidth;
  }

  setViewportWidth(width: number): void {
    const nextWidth = clamp(Math.round(width), MIN_VIRTUAL_WIDTH, MAX_VIRTUAL_WIDTH);
    if (nextWidth === this.viewWidth) return;
    this.viewWidth = nextWidth;

    const maxAllowed = Math.max(0, this.levelWidth - this.viewWidth);
    if (this.bossLockConfigured) {
      this.bossLockX = maxAllowed;
    }
    this.scrollX = clamp(this.scrollX, 0, maxAllowed);
    this.maxScrollX = clamp(this.maxScrollX, 0, maxAllowed);
    if (this.bossLocked && this.bossLockX !== null) {
      this.scrollX = this.bossLockX;
      this.maxScrollX = this.bossLockX;
    }
  }

  configure(levelWidth: number, bossLockX: number | null): void {
    this.levelWidth = Math.max(this.viewWidth, levelWidth);
    this.bossLockConfigured = bossLockX !== null;
    this.bossLockX =
      bossLockX === null ? null : Math.max(0, this.levelWidth - this.viewWidth);
    this.bossLocked = false;
    this.reset(0);
  }

  reset(initialX = 0): void {
    const maxAllowed = Math.max(0, this.levelWidth - this.viewWidth);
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
    return this.scrollX + this.viewWidth;
  }

  get isBossLocked(): boolean {
    return this.bossLocked;
  }

  engageBossLock(): void {
    if (this.bossLockX === null || this.bossLocked) {
      return;
    }
    this.bossLocked = true;
    this.scrollX = Math.max(this.scrollX, this.bossLockX);
    this.maxScrollX = this.scrollX;
  }

  shake(intensity: number, durationSeconds: number): void {
    if (intensity <= 0 || durationSeconds <= 0) {
      return;
    }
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
      const triggerScreenX = this.viewWidth * CAMERA_CONFIG.scrollThresholdRatio;
      const desiredScrollX = playerCenterX - triggerScreenX;
      const hardMax =
        this.bossLockX !== null
          ? this.bossLockX
          : Math.max(0, this.levelWidth - this.viewWidth);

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
