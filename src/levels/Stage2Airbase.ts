import type { LevelData } from './LevelTypes';

/**
 * STAGE 2: "OPERATION IRON HORIZON" — Modern Coastal Military Airbase Assault (~4,600px wide).
 * Features:
 * 1. Outer Perimeter Breach: tarmac, bunkers, watchtowers, fuel tankers, Contra squads
 * 2. Runway Gauntlet & SAM Site: overhead F-22/F-35 airstrikes, Blackhawk/Hind drops, Missile Silo & MLRS
 * 3. Mid-Boss Zone (~2,200px): M1A2-Style Heavy Battle Tank
 * 4. Hangar Catwalk Assault: multi-tier steel walkways, cranes, ammo crates, Multi-Deck Bunker
 * 5. Sea-Wall & Boss Arena (~3,980px): "IRON TITAN" Armored Command Gunship Dreadnought
 */
export const STAGE_2_AIRBASE: LevelData = {
  id: 'stage-2-airbase',
  name: 'STAGE 2: AIRBASE',
  width: 4600,
  height: 240,
  playerSpawn: { x: 64, y: 152 },
  bossLockTriggerX: 4140,
  bossLockX: 3980,
  stageGoalX: 4460,

  safeRespawnPoints: [
    { x: 64, y: 152 },
    { x: 660, y: 120 },
    { x: 1160, y: 120 },
    { x: 1960, y: 120 },
    { x: 3060, y: 120 },
    { x: 4040, y: 120 },
  ],

  zoneMarkers: [
    { x: 0, label: 'PERIMETER' },
    { x: 1080, label: 'RUNWAY SAM' },
    { x: 2020, label: 'TANK BAY' },
    { x: 3000, label: 'HANGARS' },
    { x: 3980, label: 'IRON TITAN' },
  ],

  decorBlocks: [
    { x: 0, y: 192, w: 3960, h: 48, kind: 'fortress' },
    { x: 380, y: 92, w: 180, h: 100, kind: 'fortress' },
    { x: 1120, y: 84, w: 220, h: 108, kind: 'fortress' },
    { x: 2480, y: 76, w: 240, h: 116, kind: 'fortress' },
    { x: 3180, y: 86, w: 200, h: 106, kind: 'fortress' },
    { x: 3960, y: 180, w: 640, h: 60, kind: 'rockDark' },
  ],

  solids: [
    { x: 0, y: 192, w: 1020, h: 48, style: 'fortress' },
    { x: 1080, y: 192, w: 1860, h: 48, style: 'fortress' },
    { x: 3000, y: 192, w: 960, h: 48, style: 'fortress' },
    { x: 3960, y: 192, w: 640, h: 48, style: 'fortress' },
    { x: 640, y: 162, w: 72, h: 30, style: 'fortress' },
    { x: 1640, y: 160, w: 80, h: 32, style: 'fortress' },
    { x: 3420, y: 164, w: 64, h: 28, style: 'fortress' },
  ],

  oneWayLedges: [
    { x: 140, y: 148, w: 120, style: 'fortress' },
    { x: 320, y: 120, w: 150, style: 'fortress' },
    { x: 520, y: 144, w: 100, style: 'fortress' },
    { x: 820, y: 132, w: 140, style: 'fortress' },
    { x: 1140, y: 136, w: 160, style: 'fortress' },
    { x: 1360, y: 108, w: 130, style: 'fortress' },
    { x: 1780, y: 138, w: 150, style: 'fortress' },
    { x: 2040, y: 142, w: 120, style: 'fortress' },
    { x: 2380, y: 126, w: 150, style: 'fortress' },
    { x: 2560, y: 98, w: 160, style: 'fortress' },
    { x: 2780, y: 134, w: 140, style: 'fortress' },
    { x: 3080, y: 138, w: 160, style: 'fortress' },
    { x: 3320, y: 110, w: 130, style: 'fortress' },
    { x: 3620, y: 136, w: 180, style: 'fortress' },
    { x: 4010, y: 140, w: 110, style: 'fortress' },
    { x: 4160, y: 112, w: 100, style: 'fortress' },
  ],

  waterZones: [
    { x: 1020, y: 202, w: 60, h: 38 },
    { x: 2940, y: 202, w: 60, h: 38 },
  ],

  abyssZones: [
    { x: 1020, y: 232, w: 60, h: 20 },
    { x: 2940, y: 232, w: 60, h: 20 },
  ],

  bridgeSpans: [
    { id: 'airbase-bridge-1', x: 1020, y: 192, segmentCount: 3, segmentWidth: 20, triggerX: 990 },
    { id: 'airbase-bridge-2', x: 2940, y: 192, segmentCount: 3, segmentWidth: 20, triggerX: 2910 },
  ],

  weaponPods: [
    { id: 's2-pod-1', x: 390, y: 148, weaponType: 'H' },
    { id: 's2-pod-2', x: 1210, y: 152, weaponType: 'S' },
    { id: 's2-pod-3', x: 2560, y: 146, weaponType: 'Z' },
    { id: 's2-pod-4', x: 3560, y: 150, weaponType: 'L' },
  ],

  capsuleTriggers: [
    { id: 's2-cap-1', triggerX: 200, spawnY: 84, weaponType: 'M' },
    { id: 's2-cap-2', triggerX: 1850, spawnY: 76, weaponType: 'B' },
    { id: 's2-cap-3', triggerX: 3080, spawnY: 80, weaponType: 'F' },
  ],

  enemySpawns: [
    { id: 's2-r1', x: 290, y: 192, type: 'RUNNER', facing: -1 },
    { id: 's2-s1', x: 400, y: 120, type: 'SNIPER', facing: -1 },
    { id: 's2-r2', x: 560, y: 144, type: 'RUNNER', facing: -1 },
    { id: 's2-t1', x: 700, y: 156, type: 'TURRET', facing: -1 },
    { id: 's2-r3', x: 900, y: 132, type: 'RUNNER', facing: -1 },
    { id: 's2-s2', x: 1200, y: 136, type: 'SNIPER', facing: -1 },
    { id: 's2-r4', x: 1420, y: 108, type: 'RUNNER', facing: -1 },
    { id: 's2-t2', x: 1680, y: 154, type: 'WALL_CANNON', facing: -1 },
    { id: 's2-r5', x: 1860, y: 138, type: 'RUNNER', facing: -1 },
    { id: 's2-s3', x: 2100, y: 142, type: 'SNIPER', facing: -1 },
    { id: 's2-r6', x: 2440, y: 126, type: 'RUNNER', facing: -1 },
    { id: 's2-s4', x: 2640, y: 98, type: 'SNIPER', facing: -1 },
    { id: 's2-t3', x: 2860, y: 128, type: 'TURRET', facing: -1 },
    { id: 's2-r7', x: 3150, y: 138, type: 'RUNNER', facing: -1 },
    { id: 's2-s5', x: 3380, y: 110, type: 'SNIPER', facing: -1 },
    { id: 's2-t4', x: 3452, y: 158, type: 'WALL_CANNON', facing: -1 },
    { id: 's2-r8', x: 3700, y: 136, type: 'RUNNER', facing: -1 },
    { id: 's2-boss-core', x: 4280, y: 108, type: 'BOSS_CORE', facing: -1 },
  ],

  bunkers: [
    { id: 's2-bk-1', x: 480, y: 192, facing: -1, loot: 'M' },
    { id: 's2-bk-2', x: 1380, y: 192, facing: -1, loot: 'H' },
    { id: 's2-bk-3', x: 2620, y: 192, facing: -1, loot: 'Z' },
    { id: 's2-bk-4', x: 3600, y: 192, facing: -1, loot: 'R' },
  ],

  watchtowers: [
    { id: 's2-wt-1', x: 930, y: 192, height: 64 },
    { id: 's2-wt-2', x: 1960, y: 192, height: 72 },
    { id: 's2-wt-3', x: 3260, y: 192, height: 68 },
  ],

  fuelBarrels: [
    { id: 's2-fb-1', x: 452, y: 192 },
    { id: 's2-fb-2', x: 548, y: 192 },
    { id: 's2-fb-3', x: 1352, y: 192 },
    { id: 's2-fb-4', x: 1450, y: 192 },
    { id: 's2-fb-5', x: 2590, y: 192 },
    { id: 's2-fb-6', x: 2690, y: 192 },
    { id: 's2-fb-7', x: 3568, y: 192 },
  ],

  helicopterSpawns: [
    { id: 's2-trans-1', triggerX: 780, kind: 'TRANSPORT', hoverY: 62 },
    { id: 's2-atk-1', triggerX: 1580, kind: 'ATTACK', hoverY: 56 },
    { id: 's2-trans-2', triggerX: 2980, kind: 'TRANSPORT', hoverY: 58 },
    { id: 's2-atk-2', triggerX: 3520, kind: 'ATTACK', hoverY: 54 },
  ],

  aircraftTriggers: [
    { id: 's2-cargo-1', triggerX: 460, kind: 'CARGO_DROP', altitudeY: 46, weaponType: 'H' },
    { id: 's2-jet-1', triggerX: 1180, kind: 'JET_STRIKE', altitudeY: 40 },
    { id: 's2-cargo-2', triggerX: 2180, kind: 'CARGO_DROP', altitudeY: 44, weaponType: 'S' },
    { id: 's2-jet-2', triggerX: 2740, kind: 'JET_STRIKE', altitudeY: 38 },
    { id: 's2-jet-3', triggerX: 3420, kind: 'JET_STRIKE', altitudeY: 42 },
  ],
};
