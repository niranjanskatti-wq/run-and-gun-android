export interface SolidRect {
  x: number;
  y: number;
  w: number;
  h: number;
  style?: 'jungle' | 'fortress';
  label?: string;
}

export interface OneWayLedge {
  x: number;
  y: number;
  w: number;
  style?: 'grass' | 'bridge' | 'fortress';
  label?: string;
}

export interface WaterZone {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface AbyssZone {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface SpawnPoint {
  x: number;
  y: number;
}

export interface ZoneMarker {
  x: number;
  label: string;
}

export interface DecorBlock {
  x: number;
  y: number;
  w: number;
  h: number;
  kind: 'rock' | 'rockDark' | 'fortress';
}

export interface BridgeSpan {
  readonly id: string;
  readonly x: number;
  readonly y: number;
  readonly segmentCount: number;
  readonly segmentWidth: number;
  readonly triggerX: number;
}

export type WeaponCode = 'R' | 'S' | 'M' | 'H' | 'F' | 'Z' | 'L' | 'B';

export interface WeaponPodMarker {
  readonly id: string;
  readonly x: number;
  readonly y: number;
  readonly weaponType: WeaponCode;
}

export interface CapsuleTrigger {
  readonly id: string;
  readonly triggerX: number;
  readonly spawnY: number;
  readonly weaponType: WeaponCode;
}

export type EnemyMarkerType = 'RUNNER' | 'SNIPER' | 'TURRET' | 'WALL_CANNON' | 'BOSS_CORE';

export interface EnemySpawnMarker {
  readonly id: string;
  readonly type: EnemyMarkerType;
  readonly x: number;
  readonly y: number;
  readonly facing: -1 | 1;
}

// === Phase 6 Heavy Warfare Set Pieces ===
export interface BunkerMarker {
  readonly id: string;
  readonly x: number;
  readonly y: number;
  readonly facing: -1 | 1;
  readonly loot?: WeaponCode;
}

export interface WatchtowerMarker {
  readonly id: string;
  readonly x: number;
  readonly y: number;
  readonly height: number;
}

export interface FuelBarrelMarker {
  readonly id: string;
  readonly x: number;
  readonly y: number;
}

export interface HelicopterSpawnMarker {
  readonly id: string;
  readonly kind: 'ATTACK' | 'TRANSPORT';
  readonly triggerX: number;
  readonly hoverY: number;
}

export interface AircraftTriggerMarker {
  readonly id: string;
  readonly kind: 'JET_STRIKE' | 'CARGO_DROP';
  readonly triggerX: number;
  readonly altitudeY: number;
  readonly weaponType?: WeaponCode;
}

export interface LevelData {
  readonly id: string;
  readonly name: string;
  readonly width: number;
  readonly height: number;
  readonly playerSpawn: SpawnPoint;
  readonly bossLockX: number | null;
  readonly bossLockTriggerX: number | null;
  readonly stageGoalX: number | null;
  readonly solids: readonly SolidRect[];
  readonly oneWayLedges: readonly OneWayLedge[];
  readonly waterZones: readonly WaterZone[];
  readonly abyssZones: readonly AbyssZone[];
  readonly safeRespawnPoints: readonly SpawnPoint[];
  readonly zoneMarkers: readonly ZoneMarker[];
  readonly decorBlocks: readonly DecorBlock[];
  readonly bridgeSpans: readonly BridgeSpan[];
  readonly weaponPods: readonly WeaponPodMarker[];
  readonly capsuleTriggers: readonly CapsuleTrigger[];
  readonly enemySpawns: readonly EnemySpawnMarker[];
  readonly bunkers: readonly BunkerMarker[];
  readonly watchtowers: readonly WatchtowerMarker[];
  readonly fuelBarrels: readonly FuelBarrelMarker[];
  readonly helicopterSpawns: readonly HelicopterSpawnMarker[];
  readonly aircraftTriggers: readonly AircraftTriggerMarker[];
}
