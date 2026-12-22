import type { LevelData } from './LevelTypes';

/**
 * Full hand-crafted Stage 1: Jungle (~3,800px wide).
 * - Opening cliff terrace matches the art-bible gameplay screenshot composition
 * - High-road / low-road jungle routing, sniper perches, and foaming blue water trenches
 * - Two marked bridge spans (5 & 6 segments) ready for Phase 3 detonation animations
 * - Pre-placed metadata for Weapon Pods, Flying Capsules, Enemies, and Boss Fortress Core
 */
export const STAGE_1_JUNGLE: LevelData = {
  id: 'stage-01-jungle',
  name: 'STAGE 1: JUNGLE',
  width: 3800,
  height: 240,
  playerSpawn: { x: 84, y: 120 },
  bossLockX: 3374,
  bossLockTriggerX: 3553,
  stageGoalX: 3748,

  // Background rock cliff walls & steel boss fortress facade
  decorBlocks: [
    // Opening cliff wall behind floating ledges (matches Image 1 boulder composition)
    { x: 0, y: 120, w: 96, h: 88, kind: 'rock' },
    { x: 96, y: 120, w: 96, h: 86, kind: 'rock' },
    { x: 192, y: 120, w: 96, h: 88, kind: 'rock' },
    { x: 288, y: 120, w: 128, h: 86, kind: 'rock' },
    { x: 416, y: 120, w: 64, h: 88, kind: 'rock' },

    // High-road / low-road jungle rock columns
    { x: 480, y: 120, w: 96, h: 120, kind: 'rockDark' },
    { x: 576, y: 140, w: 96, h: 100, kind: 'rock' },
    { x: 704, y: 120, w: 144, h: 84, kind: 'rock' },
    { x: 848, y: 152, w: 96, h: 88, kind: 'rockDark' },
    { x: 944, y: 120, w: 240, h: 84, kind: 'rock' },

    // Bridge 1 masonry abutments
    { x: 1152, y: 136, w: 32, h: 104, kind: 'rockDark' },
    { x: 1344, y: 136, w: 32, h: 104, kind: 'rockDark' },

    // Mid-stage river cliffside & island pillars
    { x: 1376, y: 136, w: 112, h: 104, kind: 'rock' },
    { x: 1648, y: 148, w: 64, h: 56, kind: 'rockDark' },
    { x: 1824, y: 184, w: 112, h: 56, kind: 'rock' },
    { x: 1936, y: 148, w: 144, h: 92, kind: 'rock' },

    // Bridge 2 masonry abutments
    { x: 2048, y: 148, w: 32, h: 92, kind: 'rockDark' },
    { x: 2272, y: 148, w: 32, h: 92, kind: 'rockDark' },

    // Fortress approach cliffs
    { x: 2304, y: 148, w: 224, h: 92, kind: 'rock' },
    { x: 2528, y: 120, w: 160, h: 120, kind: 'rockDark' },
    { x: 2880, y: 148, w: 128, h: 92, kind: 'rock' },

    // Steel boss fortress bunker facade
    { x: 3568, y: 24, w: 232, h: 168, kind: 'fortress' },
    { x: 3632, y: 56, w: 168, h: 136, kind: 'fortress' },
  ],

  solids: [
    // Opening safe plateau (prone & spawn zone)
    { x: 0, y: 120, w: 96, h: 120, style: 'jungle', label: 'SOLID' },
    // Shoreline rock banks along opening terrace
    { x: 384, y: 188, w: 192, h: 52, style: 'jungle' },
    // Zone 2 stepped cliff bank after water pool
    { x: 704, y: 188, w: 144, h: 52, style: 'jungle' },
    // Bridge 1 west landing cliff
    { x: 1008, y: 152, w: 176, h: 88, style: 'jungle' },
    // Bridge 1 east landing cliff
    { x: 1344, y: 136, w: 144, h: 104, style: 'jungle' },
    { x: 1488, y: 184, w: 48, h: 56, style: 'jungle' },
    // Raised river island
    { x: 1648, y: 192, w: 64, h: 48, style: 'jungle' },
    // Eastern river shore climbing up toward Bridge 2
    { x: 1824, y: 184, w: 112, h: 56, style: 'jungle' },
    { x: 1936, y: 148, w: 144, h: 92, style: 'jungle' },
    // Bridge 2 east landing cliff
    { x: 2272, y: 148, w: 112, h: 92, style: 'jungle' },
    { x: 2384, y: 184, w: 304, h: 56, style: 'jungle' },
    // Eastern channel bank before abyss stones
    { x: 2880, y: 188, w: 128, h: 52, style: 'jungle' },
    // Boss fortress solid approach & arena floor
    { x: 3152, y: 192, w: 648, h: 48, style: 'fortress', label: 'ARENA' },
    // Right boundary wall behind boss core
    { x: 3784, y: 0, w: 16, h: 240, style: 'fortress' },
  ],

  oneWayLedges: [
    // === ZONE 1: Classic Screenshot Opening Cliff ===
    { x: 96, y: 120, w: 384, style: 'grass', label: 'ONE-WAY' },
    { x: 96, y: 156, w: 80, style: 'grass' },
    { x: 274, y: 156, w: 84, style: 'grass' },
    { x: 144, y: 184, w: 36, style: 'grass' },
    { x: 228, y: 184, w: 36, style: 'grass' },
    { x: 178, y: 198, w: 50, style: 'grass' },

    // === ZONE 2: High Road / Low Road Jungle ===
    { x: 520, y: 120, w: 148, style: 'grass' },
    { x: 584, y: 156, w: 88, style: 'grass' },
    { x: 640, y: 176, w: 60, style: 'grass' },
    { x: 720, y: 120, w: 160, style: 'grass' },
    { x: 760, y: 154, w: 96, style: 'grass' },
    { x: 856, y: 168, w: 72, style: 'grass' },
    { x: 928, y: 120, w: 112, style: 'grass' },
    { x: 1052, y: 104, w: 88, style: 'grass' },

    // === ZONE 3: Bridge 1 Deck (5 segments x 32px = 160px) ===
    { x: 1184, y: 136, w: 160, style: 'bridge', label: 'BRIDGE 1' },

    // === ZONE 4: Twin River Trench & Overhead Ruins ===
    { x: 1440, y: 104, w: 96, style: 'grass' },
    { x: 1552, y: 174, w: 76, style: 'grass' },
    { x: 1584, y: 138, w: 84, style: 'grass' },
    { x: 1724, y: 174, w: 80, style: 'grass' },
    { x: 1744, y: 138, w: 88, style: 'grass' },
    { x: 1864, y: 148, w: 64, style: 'grass' },
    { x: 1968, y: 112, w: 88, style: 'grass' },

    // === ZONE 5: Bridge 2 Deck (6 segments x 32px = 192px) ===
    { x: 2080, y: 148, w: 192, style: 'bridge', label: 'BRIDGE 2' },

    // === ZONE 6: Jungle Fortress Approach ===
    { x: 2336, y: 116, w: 96, style: 'grass' },
    { x: 2432, y: 150, w: 112, style: 'grass' },
    { x: 2560, y: 120, w: 128, style: 'grass' },
    { x: 2716, y: 174, w: 68, style: 'grass' },
    { x: 2800, y: 174, w: 64, style: 'grass' },
    { x: 2744, y: 138, w: 88, style: 'grass' },
    { x: 2912, y: 152, w: 84, style: 'grass' },
    // Abyss pit stepping stones (gaps <= 30px)
    { x: 3036, y: 176, w: 42, style: 'fortress' },
    { x: 3098, y: 164, w: 40, style: 'fortress' },
    // High sniper balcony approaching boss fortress
    { x: 3200, y: 152, w: 96, style: 'fortress' },
    { x: 3328, y: 152, w: 80, style: 'fortress' },

    // === ZONE 7: Boss Arena Tactical Ledges ===
    { x: 3424, y: 150, w: 80, style: 'fortress' },
    { x: 3532, y: 150, w: 72, style: 'fortress' },
  ],

  waterZones: [
    // Opening shoreline foaming royal-blue water along bottom (matches Image 1)
    { x: 96, y: 204, w: 288, h: 36 },
    // Zone 2 water pool between cliffs
    { x: 576, y: 204, w: 128, h: 36 },
    // Zone 2->3 moat before Bridge 1
    { x: 848, y: 204, w: 160, h: 36 },
    // Gorge water beneath Bridge 1
    { x: 1184, y: 214, w: 160, h: 26 },
    // Zone 4 wide swimming river trench
    { x: 1536, y: 204, w: 288, h: 36 },
    // Gorge water beneath Bridge 2
    { x: 2080, y: 214, w: 192, h: 26 },
    // Zone 6 fortress moat channel
    { x: 2688, y: 204, w: 192, h: 36 },
  ],

  abyssZones: [
    // Under Bridge 1 (lethal once Phase 3 explodes segments)
    { x: 1184, y: 224, w: 160, h: 16 },
    // Under Bridge 2 (lethal once Phase 3 explodes segments)
    { x: 2080, y: 224, w: 192, h: 16 },
    // Open fortress ravine gap with stepping stones
    { x: 3008, y: 218, w: 144, h: 22 },
  ],

  safeRespawnPoints: [
    { x: 48, y: 120 },
    { x: 160, y: 120 },
    { x: 320, y: 120 },
    { x: 432, y: 120 },
    { x: 556, y: 120 },
    { x: 760, y: 120 },
    { x: 960, y: 120 },
    { x: 1080, y: 152 },
    { x: 1388, y: 136 },
    { x: 1512, y: 184 },
    { x: 1680, y: 192 },
    { x: 1864, y: 184 },
    { x: 1996, y: 148 },
    { x: 2320, y: 148 },
    { x: 2480, y: 184 },
    { x: 2620, y: 120 },
    { x: 2940, y: 188 },
    { x: 3212, y: 192 },
    { x: 3392, y: 192 },
    { x: 3488, y: 192 },
  ],

  zoneMarkers: [
    { x: 28, label: 'CLIFF TERRACE' },
    { x: 520, label: 'JUNGLE SPLIT' },
    { x: 1220, label: 'BRIDGE 1' },
    { x: 1570, label: 'RIVER TRENCH' },
    { x: 2120, label: 'BRIDGE 2' },
    { x: 2420, label: 'APPROACH' },
    { x: 3036, label: 'RAVINE' },
    { x: 3480, label: 'BOSS FORTRESS' },
  ],

  // === Phase 3 Destructible Bridges ===
  bridgeSpans: [
    {
      id: 'bridge-1',
      x: 1184,
      y: 136,
      segmentCount: 5,
      segmentWidth: 32,
      triggerX: 1196,
    },
    {
      id: 'bridge-2',
      x: 2080,
      y: 148,
      segmentCount: 6,
      segmentWidth: 32,
      triggerX: 2092,
    },
  ],

  // === Embedded Silver Weapon Pods ===
  weaponPods: [
    // Opening pod positioned directly between floating ledges
    { id: 'pod-1', x: 190, y: 148, weaponType: 'H' },
    { id: 'pod-2', x: 1668, y: 154, weaponType: 'M' },
    { id: 'pod-3', x: 2472, y: 154, weaponType: 'Z' },
    { id: 'pod-4', x: 2936, y: 154, weaponType: 'L' },
  ],

  // === Flying Weapon Capsule Triggers ===
  capsuleTriggers: [
    { id: 'cap-1', triggerX: 460, spawnY: 64, weaponType: 'S' },
    { id: 'cap-2', triggerX: 1480, spawnY: 58, weaponType: 'R' },
    { id: 'cap-3', triggerX: 2360, spawnY: 60, weaponType: 'F' },
    { id: 'cap-4', triggerX: 3180, spawnY: 64, weaponType: 'B' },
  ],

  // === Enemy & Boss Spawners ===
  enemySpawns: [
    { id: 'run-1', type: 'RUNNER', x: 214, y: 120, facing: -1 },
    { id: 'run-2', type: 'RUNNER', x: 356, y: 120, facing: -1 },
    { id: 'snp-1', type: 'SNIPER', x: 640, y: 120, facing: -1 },
    { id: 'tur-1', type: 'TURRET', x: 792, y: 154, facing: -1 },
    { id: 'run-3', type: 'RUNNER', x: 1020, y: 120, facing: -1 },
    { id: 'snp-2', type: 'SNIPER', x: 1108, y: 104, facing: -1 },
    { id: 'run-4', type: 'RUNNER', x: 1412, y: 136, facing: -1 },
    { id: 'tur-2', type: 'TURRET', x: 1680, y: 192, facing: -1 },
    { id: 'snp-3', type: 'SNIPER', x: 2012, y: 112, facing: -1 },
    { id: 'run-5', type: 'RUNNER', x: 2368, y: 116, facing: -1 },
    { id: 'tur-3', type: 'TURRET', x: 2612, y: 120, facing: -1 },
    { id: 'snp-4', type: 'SNIPER', x: 2784, y: 138, facing: -1 },
    { id: 'run-6', type: 'RUNNER', x: 2948, y: 152, facing: -1 },
    { id: 'wc-1', type: 'WALL_CANNON', x: 3632, y: 116, facing: -1 },
    { id: 'wc-2', type: 'WALL_CANNON', x: 3632, y: 148, facing: -1 },
    { id: 'boss-core', type: 'BOSS_CORE', x: 3696, y: 154, facing: -1 },
  ],

  // === Phase 6 Destructible Military Bunkers ===
  bunkers: [
    // Beat 2: First Concrete Pillbox Bunker defending cliff split
    { id: 'bunker-1', x: 726, y: 188, facing: -1, loot: 'F' },
    // Beat 5: Heavy Bunker Gauntlet after Bridge 2
    { id: 'bunker-2', x: 2510, y: 184, facing: -1, loot: 'Z' },
    { id: 'bunker-3', x: 3250, y: 192, facing: -1, loot: 'H' },
  ],

  // === Phase 6 Collapsible Watchtowers ===
  watchtowers: [
    { id: 'tower-1', x: 1024, y: 152, height: 66 },
    { id: 'tower-2', x: 2948, y: 188, height: 62 },
  ],

  // === Phase 6 Volatile Red Fuel Barrels ===
  fuelBarrels: [
    { id: 'barrel-1', x: 312, y: 120 },
    { id: 'barrel-2', x: 328, y: 120 },
    { id: 'barrel-3', x: 708, y: 188 },
    { id: 'barrel-4', x: 1004, y: 152 },
    { id: 'barrel-5', x: 2492, y: 184 },
    { id: 'barrel-6', x: 3230, y: 192 },
  ],

  // === Phase 6 Helicopters (Transport Troop Drop & Attack Gunship Mini-Boss) ===
  helicopterSpawns: [
    // Beat 3: Troop Transport Chopper right after Bridge 1
    { id: 'heli-trans-1', kind: 'TRANSPORT', triggerX: 1260, hoverY: 62 },
    // Beat 4: Mid-Stage Attack Gunship Helicopter Mini-Boss
    { id: 'heli-atk-1', kind: 'ATTACK', triggerX: 1620, hoverY: 56 },
  ],

  // === Phase 6 Aircraft (Cargo Supply Drops & Supersonic Airstrike Jet) ===
  aircraftTriggers: [
    // Beat 4: Supply Cargo Plane dropping heavy weapons & +3 Grenades
    { id: 'cargo-1', kind: 'CARGO_DROP', triggerX: 1520, altitudeY: 40, weaponType: 'H' },
    // Beat 5: Supersonic Fighter Jet Airstrike Run over Bunker Gauntlet
    { id: 'jet-1', kind: 'JET_STRIKE', triggerX: 2560, altitudeY: 44 },
    // Second Cargo Plane ahead of Boss Fortress
    { id: 'cargo-2', kind: 'CARGO_DROP', triggerX: 3060, altitudeY: 42, weaponType: 'Z' },
  ],
};
