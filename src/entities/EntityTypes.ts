export type AimDirection = 'E' | 'NE' | 'N' | 'NW' | 'W' | 'SW' | 'S' | 'SE';

export type Facing = -1 | 1;

export type PlayerActionState = 'IDLE' | 'RUN' | 'JUMP' | 'FALL' | 'PRONE' | 'SWIMMING' | 'RESPAWNING';

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface AimVector {
  x: number;
  y: number;
}

const INV_SQRT2 = Math.SQRT1_2;

export const AIM_VECTORS: Record<AimDirection, AimVector> = {
  E: { x: 1, y: 0 },
  NE: { x: INV_SQRT2, y: -INV_SQRT2 },
  N: { x: 0, y: -1 },
  NW: { x: -INV_SQRT2, y: -INV_SQRT2 },
  W: { x: -1, y: 0 },
  SW: { x: -INV_SQRT2, y: INV_SQRT2 },
  S: { x: 0, y: 1 },
  SE: { x: INV_SQRT2, y: INV_SQRT2 },
};

export function aimDirectionFromAxes(dx: -1 | 0 | 1, dy: -1 | 0 | 1, fallbackFacing: Facing): AimDirection {
  if (dx === 0 && dy === 0) {
    return fallbackFacing === 1 ? 'E' : 'W';
  }
  if (dx === 1 && dy === 0) return 'E';
  if (dx === 1 && dy === -1) return 'NE';
  if (dx === 0 && dy === -1) return 'N';
  if (dx === -1 && dy === -1) return 'NW';
  if (dx === -1 && dy === 0) return 'W';
  if (dx === -1 && dy === 1) return 'SW';
  if (dx === 0 && dy === 1) return 'S';
  return 'SE';
}

export function rectsOverlap(a: Rect, b: Rect): boolean {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}

export function clamp(value: number, min: number, max: number): number {
  if (value < min) return min;
  if (value > max) return max;
  return value;
}

export interface PlayerDebugSnapshot {
  state: PlayerActionState;
  facing: Facing;
  aimDir: AimDirection;
  grounded: boolean;
  onOneWay: boolean;
  inWater: boolean;
  submergedDucking: boolean;
  lives: number;
  hp: number;
  maxHp: number;
  isRecovering: boolean;
  invincibleTicks: number;
  visible: boolean;
  dropThroughTicks: number;
  jumpBufferTicks: number;
  firingActive: boolean;
  muzzleFlashTicks: number;
  visualBounds: Rect;
  hurtbox: Rect;
  aimOriginX: number;
  aimOriginY: number;
  vx: number;
  vy: number;
}
