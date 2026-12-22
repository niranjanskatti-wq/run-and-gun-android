import type { WeaponAudioProfile } from '../data/WeaponCatalog';

export type WeaponAudioType = 'DEFAULT' | 'M' | 'S' | 'H' | 'F' | 'Z' | 'L';
export type WeaponPickupCode = 'R' | 'S' | 'M' | 'H' | 'F' | 'Z' | 'L' | 'B';
export type ExplosionSize = 'small' | 'medium' | 'large';

/**
 * Audio Hook interface wired into combat, physics, explosions, pickups, bridges,
 * Phase 6 Heavy Warfare, Phase 7 CoD/US Military Arsenal & Killstreak, and Phase 8 Storm/Tank SFX.
 */
export interface AudioHooks {
  onShoot(weapon: WeaponAudioType, aimDir: string): void;
  onShootProfile(profile: WeaponAudioProfile): void;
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

  // Phase 7, 8 & 9 Arsenal, Ordnance, Killstreak, Weather & Jetpack SFX
  onC4Plant(): void;
  onC4Detonate(): void;
  onKillstreakReady(): void;
  onKillstreakLaunch(): void;
  onMinigunSpin(): void;
  onThunder(): void;
  onTankFire(): void;
  onJetpackThrust(): void;
  onRailgunCharge(): void;
  onDroneBuzz(): void;
  onSiloOpen(): void;
  onNapalmCrackle(): void;
  onBunkerBusterThud(): void;
  onBomberRumble(): void;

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
    onShootProfile: noop,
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
    onC4Plant: noop,
    onC4Detonate: noop,
    onKillstreakReady: noop,
    onKillstreakLaunch: noop,
    onMinigunSpin: noop,
    onThunder: noop,
    onTankFire: noop,
    onJetpackThrust: noop,
    onRailgunCharge: noop,
    onDroneBuzz: noop,
    onSiloOpen: noop,
    onNapalmCrackle: noop,
    onBunkerBusterThud: noop,
    onBomberRumble: noop,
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
