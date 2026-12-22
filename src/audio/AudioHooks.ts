export type WeaponAudioType = 'DEFAULT' | 'M' | 'S' | 'L' | 'F';
export type WeaponPickupCode = 'R' | 'S' | 'M' | 'L' | 'F' | 'B';
export type ExplosionSize = 'small' | 'medium' | 'large';

/**
 * Phase 4 Audio Hook interface.
 * Wired cleanly into combat, physics, explosions, pickups, bridges, and boss events
 * so Web Audio / Android SFX attach later without altering gameplay code.
 */
export interface AudioHooks {
  // Core Phase 3 semantic combat hooks
  onShoot(weapon: WeaponAudioType, aimDir: string): void;
  onHitArmor(): void;
  onExplode(size: ExplosionSize): void;
  onPickup(weapon: WeaponPickupCode): void;
  onSplash(): void;
  onPlayerDeath(): void;
  onBossStart(): void;
  onBossClear(): void;
  onPauseToggle(paused: boolean): void;

  // Player traversal & flow hooks
  onJump(fromWater: boolean): void;
  onLand(onOneWay: boolean): void;
  onDropThrough(): void;
  onWaterDuck(): void;
  onRespawn(): void;
  onOneUp(): void;
  onGameOver(): void;
  onStartGame(): void;
}

export function createNoopAudioHooks(): AudioHooks {
  const noop = (): void => {
    // Intentionally silent fallback for headless tests.
  };
  return {
    onShoot: noop,
    onHitArmor: noop,
    onExplode: noop,
    onPickup: noop,
    onSplash: noop,
    onPlayerDeath: noop,
    onBossStart: noop,
    onBossClear: noop,
    onPauseToggle: noop,
    onJump: noop,
    onLand: noop,
    onDropThrough: noop,
    onWaterDuck: noop,
    onRespawn: noop,
    onOneUp: noop,
    onGameOver: noop,
    onStartGame: noop,
  };
}
