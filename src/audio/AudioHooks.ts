export type WeaponAudioType = 'DEFAULT' | 'M' | 'S' | 'H' | 'F' | 'Z' | 'L';
export type WeaponPickupCode = 'R' | 'S' | 'M' | 'H' | 'F' | 'Z' | 'L' | 'B';
export type ExplosionSize = 'small' | 'medium' | 'large';

/**
 * Audio Hook interface wired into combat, physics, explosions, pickups, bridges,
 * grenades, bunkers, helicopters, fighter jets, and boss events.
 */
export interface AudioHooks {
  onShoot(weapon: WeaponAudioType, aimDir: string): void;
  onHitArmor(): void;
  onExplode(size: ExplosionSize): void;
  onPickup(weapon: WeaponPickupCode): void;
  onSplash(): void;
  onPlayerDeath(): void;
  onBossStart(): void;
  onBossClear(): void;
  onPauseToggle(paused: boolean): void;

  // Phase 6 Heavy Warfare SFX
  onGrenadeThrow(): void;
  onGrenadeBounce(): void;
  onBunkerCrumble(): void;
  onHeliRotorTick(): void;
  onJetFlyby(): void;
  onAirstrikeWarning(): void;
  onWeaponSwap(): void;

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
    onGrenadeThrow: noop,
    onGrenadeBounce: noop,
    onBunkerCrumble: noop,
    onHeliRotorTick: noop,
    onJetFlyby: noop,
    onAirstrikeWarning: noop,
    onWeaponSwap: noop,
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
