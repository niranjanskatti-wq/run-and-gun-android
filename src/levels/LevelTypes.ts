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
  /** Player X coordinate where Phase 3 detonation sequence begins. */
  readonly triggerX: number;
}

export type WeaponCode = 'R' | 'S' | 'M' | 'L' | 'F' | 'B';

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

export interface LevelData {
  readonly id: string;
  readonly name: string;
  readonly width: number;
  readonly height: number;
  readonly playerSpawn: SpawnPoint;
  /** Camera left-edge X coordinate where boss lock clamps scrolling. */
  readonly bossLockX: number | null;
  /** Player center X that activates boss lock when crossed. */
  readonly bossLockTriggerX: number | null;
  /** Optional debug finish beacon X coordinate to verify BOSS_CLEAR state. */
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
}
