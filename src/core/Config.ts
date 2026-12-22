/**
 * Central engine, physics, camera, and debug palette constants.
 * Changing values here updates simulation and debug rendering uniformly.
 */

export const VIRTUAL_WIDTH = 426;
export const VIRTUAL_HEIGHT = 240;
export const MIN_VIRTUAL_WIDTH = 426;
export const MAX_VIRTUAL_WIDTH = 560;

export const FIXED_FPS = 60;
export const FIXED_DT = 1 / FIXED_FPS;
export const MAX_FRAME_DELTA = 0.05;
export const MAX_SUBSTEPS_PER_FRAME = 4;

export const CAMERA_CONFIG = {
  /** Player X ratio across the virtual viewport where forward scroll begins (~42%). */
  scrollThresholdRatio: 0.42,
  /** Offset in pixels from left camera edge before player is blocked. */
  leftWallPadding: 2,
  /** Right boundary padding inside viewport. */
  rightWallPadding: 2,
  /** Duration of screen shake seed step rate. */
  shakeFrequencyHz: 45,
} as const;

export const PLAYER_CONFIG = {
  startingLives: 5,

  // Visual silhouette dimensions (px)
  standVisualWidth: 20,
  standVisualHeight: 32,
  proneVisualWidth: 28,
  proneVisualHeight: 14,
  swimVisualWidth: 20,
  swimVisualHeight: 20,
  swimDuckVisualWidth: 20,
  swimDuckVisualHeight: 12,

  /** Hurtbox width as a fraction of visual width (~20% narrower for arcade fairness). */
  hurtboxWidthRatio: 0.8,
  /** Hurtbox height offsets relative to bottom-aligned visual box. */
  standHurtboxHeight: 28,
  proneHurtboxHeight: 9,
  swimHurtboxHeight: 16,
  swimDuckHurtboxHeight: 8,

  // Movement & physics (px/s, px/s^2)
  runSpeed: 98,
  airSpeed: 96,
  swimSpeed: 62,
  gravity: 680,
  respawnGravity: 540,
  maxFallSpeed: 310,
  jumpVelocity: -258,
  waterExitJumpVelocity: -242,

  // Timing in fixed 60Hz ticks
  /** 4-frame jump input buffer for snappy landing jumps. */
  jumpBufferFrames: 4,
  /** Ignore one-way ledges for 14 ticks (~0.23s) when dropping through. */
  dropThroughFrames: 14,
  /** 3 seconds of post-respawn blinking invincibility (180 ticks). */
  invincibilityFrames: 180,
  /** Blink cadence during invincibility (toggle visibility every N ticks). */
  blinkIntervalFrames: 4,
  /** Brief underwater duck duration when holding Down in water (72 ticks = 1.2s). */
  maxWaterDuckFrames: 72,
  /** Cooldown before underwater duck can re-trigger automatically (18 ticks = 0.3s). */
  waterDuckCooldownFrames: 18,
  /** Delay between losing a life in abyss and beginning top drop-in (24 ticks = 0.4s). */
  abyssRespawnDelayFrames: 24,
  /** Vertical offset above the screen where respawning player drops from. */
  respawnDropStartY: -28,
  /** Debug shot rate-of-fire cadence while fire is held (8 ticks = 7.5 shots/sec). */
  debugFireIntervalFrames: 8,
  /** Duration muzzle flash debug tracer stays visible (3 ticks). */
  debugMuzzleFlashFrames: 3,

  // Submersion & grounding tolerances
  oneWayLandingEpsilon: 3,
  swimSubmergeOffsetY: 9,
  swimDuckExtraY: 6,
  aimRayLength: 26,
} as const;

export const STATE_TIMING = {
  /** Duration of STAGE_INTRO banner before entering PLAYING (54 ticks = 0.9s). */
  stageIntroFrames: 54,
} as const;

export const INPUT_CONFIG = {
  /** Radial deadzone for analog gamepad sticks and touch joystick normalization. */
  stickDeadzone: 0.25,
  /** Directional snap threshold for converting analog X/Y into 8-way aim. */
  axisThreshold: 0.35,
} as const;

export const DEBUG_COLORS = {
  backdropTop: '#050814',
  backdropMid: '#0b1224',
  backdropHorizon: '#111c33',
  mountainSilhouette: '#182640',
  mountainCap: '#283d63',
  gridLine: 'rgba(255, 255, 255, 0.045)',

  solidFill: '#3b2e26',
  solidBorder: '#8c6d53',
  solidTop: '#6ec95a',
  solidHatch: 'rgba(0, 0, 0, 0.24)',

  oneWayFill: '#1e3a2d',
  oneWayTop: '#6bf77c',
  oneWayUnderside: '#2e6143',

  waterFill: 'rgba(22, 118, 224, 0.62)',
  waterDeepFill: 'rgba(10, 62, 148, 0.78)',
  waterSurface: '#7ce3ff',
  waterFoam: '#d9f8ff',

  abyssFill: 'rgba(24, 4, 10, 0.92)',
  abyssStripe: 'rgba(235, 58, 72, 0.42)',
  abyssBorder: '#ff4252',

  bossLockLine: '#ffbe3d',
  goalGate: '#56f0b8',
  cameraTriggerLine: 'rgba(255, 190, 61, 0.35)',

  playerStand: '#e85d4a',
  playerProne: '#f5a623',
  playerSwim: '#4ac1e8',
  playerRespawn: '#ffffff',
  playerTrim: '#fff2d9',
  hurtboxStroke: '#3dffb2',
  hurtboxFill: 'rgba(61, 255, 178, 0.14)',
  visualStroke: 'rgba(255, 255, 255, 0.55)',
  aimLine: '#ffe36e',
  aimTip: '#ff4f4f',
  muzzleFlash: '#ffffff',

  hudPanel: 'rgba(0, 0, 0, 0.62)',
  hudBorder: 'rgba(255, 255, 255, 0.2)',
  hudText: '#eef5ff',
  hudMuted: '#99aec9',
  hudAccent: '#ffe36e',
  hudDanger: '#ff5263',
  hudGood: '#6bf77c',
  hudWater: '#7ce3ff',
} as const;
