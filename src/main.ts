import { AudioEngine } from './audio/AudioEngine';
import { Camera } from './core/Camera';
import { STATE_TIMING } from './core/Config';
import { GameLoop } from './core/GameLoop';
import { GameStateMachine } from './core/GameStateMachine';
import { InputManager, type InputSnapshot } from './core/InputManager';
import {
  loadSettings,
  recordHighScore,
  saveSettings,
  type StageId,
  type TouchVisibilityMode,
  type VfxQualityMode,
} from './core/Storage';
import { AircraftSystem } from './entities/Aircraft';
import { BattleTank } from './entities/BattleTank';
import { BossFortress, type BossClearBonus } from './entities/BossFortress';
import { BridgeSystem } from './entities/Bridge';
import { BunkerSystem, type BlastTrigger } from './entities/Bunkers';
import { EnemySystem } from './entities/Enemies';
import { rectsOverlap } from './entities/EntityTypes';
import { HeavyBunkerSystem } from './entities/HeavyBunkers';
import { HelicopterSystem } from './entities/Helicopters';
import { IronTitanBoss } from './entities/IronTitanBoss';
import { JetpackSystem } from './entities/JetpackSystem';
import { ORDNANCE_LABELS, OrdnanceSystem } from './entities/OrdnanceSystem';
import { AlliedWingman } from './entities/SoldierAI';
import { Player } from './entities/Player';
import { PlayerArsenal, WeaponEntitiesSystem } from './entities/Weapons';
import type { LevelData } from './levels/LevelTypes';
import { STAGE_1_JUNGLE } from './levels/Stage1Jungle';
import { STAGE_2_AIRBASE } from './levels/Stage2Airbase';
import { LightingVFX } from './rendering/LightingVFX';
import { PixelRenderer, type BossClearChoice } from './rendering/PixelRenderer';
import { WeatherAndReflections } from './rendering/WeatherAndReflections';
import { CombatDirector, KillstreakSystem } from './systems/KillstreakSystem';
import { ParticleSystem } from './systems/ParticleSystem';
import { ProjectileSystem, type HomingTarget } from './systems/ProjectileSystem';
import { ArmoryUI } from './ui/ArmoryUI';
import { HudOverlay } from './ui/HudOverlay';
import { TouchControls } from './ui/TouchControls';
import { createNoopUiHooks, type UiHooks } from './ui/UiHooks';

const ONE_UP_SCORE_STEP = 25000;

function tryLockAndroidLandscape(): void {
  const orientation = screen.orientation as ScreenOrientation & {
    lock?: (orientation: 'landscape') => Promise<void>;
  };
  if (typeof orientation?.lock === 'function') {
    orientation.lock('landscape').catch(() => {});
  }
}

function getLevelForStage(stageId: StageId): LevelData {
  return stageId === 2 ? STAGE_2_AIRBASE : STAGE_1_JUNGLE;
}

function bootstrap(): void {
  const canvas = document.getElementById('game-canvas');
  const appRoot = document.getElementById('app');
  if (!(canvas instanceof HTMLCanvasElement) || !appRoot) {
    throw new Error('Missing #game-canvas or #app element');
  }

  const settings = loadSettings();
  const debugMode = new URLSearchParams(window.location.search).get('debug') === '1';

  const fsm = new GameStateMachine('TITLE');
  const input = new InputManager(window);
  const camera = new Camera();
  const renderer = new PixelRenderer(canvas);
  const player = new Player();
  const audio = new AudioEngine(settings.muted);
  const ui: UiHooks = createNoopUiHooks();

  // Unified Phase 1–9 Combat, Warfare & HD-2D Systems
  const particles = new ParticleSystem();
  const lighting = new LightingVFX();
  const weather = new WeatherAndReflections();
  const projectiles = new ProjectileSystem();
  const arsenal = new PlayerArsenal();
  const ordnance = new OrdnanceSystem();
  const weaponEntities = new WeaponEntitiesSystem();
  const bunkers = new BunkerSystem();
  const heavyBunkers = new HeavyBunkerSystem();
  const jetpack = new JetpackSystem();
  const wingman = new AlliedWingman();
  const killstreak = new KillstreakSystem();
  const director = new CombatDirector();
  const helicopters = new HelicopterSystem();
  const aircraft = new AircraftSystem();
  const enemies = new EnemySystem();
  const bridges = new BridgeSystem();
  const boss = new BossFortress();
  const tank = new BattleTank();
  const ironTitan = new IronTitanBoss();

  let currentStage: StageId = settings.selectedStage;
  let baseLevel: LevelData = getLevelForStage(currentStage);

  camera.setViewportWidth(renderer.virtualWidth);
  particles.onExplosion = (x, y, size) => {
    const radius = size === 'large' ? 42 : size === 'medium' ? 28 : 18;
    const duration = size === 'large' ? 22 : size === 'medium' ? 16 : 11;
    lighting.spawnGlow(x, y, radius, size === 'large' ? 'RED' : 'WARM', duration);
    if (size !== 'small') {
      lighting.stampScorch(x, y + 4, size === 'large' ? 10 : 7);
      if (settings.vfxQuality === 'HIGH') {
        weather.spawnShockwave(x, y, size === 'large' ? 54 : 34, size === 'large' ? '#ffaa40' : '#ffe898');
        weather.spawnDebrisBurst(x, y, size === 'large' ? 8 : 4);
      }
    }
  };

  let coarsePointerDetected =
    typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches;
  let lastSnapshot: InputSnapshot = input.sample(player.currentFacing);
  let wasBossLocked = false;
  let wasInWater = false;
  let titleFlashAlpha = 0;

  let score = 0;
  let nextOneUpScore = ONE_UP_SCORE_STEP;
  let highScore = settings.highScores[0]?.score ?? 0;
  let isNewHighScore = false;
  let loopNumber = settings.difficulty === 'VETERAN' ? 3 : settings.difficulty === 'HARD' ? 2 : 1;
  let diedDuringStage = false;
  let bossClearBonus: BossClearBonus | null = null;
  let bossClearChoice: BossClearChoice = 'NEXT_LOOP';
  let prevMenuMoveY: -1 | 0 | 1 = 0;
  let portraitMood: 'NORMAL' | 'GRIT' | 'GRIN' = 'NORMAL';
  let portraitTimer = 0;

  const homingTargets: HomingTarget[] = [];

  const setMood = (mood: 'GRIT' | 'GRIN', ticks = 45): void => {
    portraitMood = mood;
    portraitTimer = ticks;
  };

  const isTouchControlsShown = (): boolean => {
    if (settings.touchMode === 'ON') return true;
    if (settings.touchMode === 'OFF') return false;
    return coarsePointerDetected;
  };

  const addScore = (points: number): void => {
    score += points;
    if (score > highScore) highScore = score;
    while (score >= nextOneUpScore) {
      nextOneUpScore += ONE_UP_SCORE_STEP;
      player.grantExtraLife();
      audio.onOneUp();
      particles.spawnLabelPopup(player.x, player.y - 34, '1UP!', '#58ff88');
      ui.onLivesChange(player.currentLives);
      setMood('GRIN', 60);
    }
  };

  const registerKill = (): void => {
    const prevReady = killstreak.readyKind;
    killstreak.registerKill(audio);
    if (killstreak.readyKind !== prevReady) {
      particles.spawnLabelPopup(
        player.x,
        player.y - 44,
        killstreak.readyKind === 'BOMBER' ? 'B-2 BOMBER READY!' : 'AC-130 READY!',
        '#ffe058',
      );
      setMood('GRIN', 70);
    }
  };

  const resetStage = (stageId: StageId, targetLoop: number, keepScore: boolean, keepLoadout = false): void => {
    currentStage = stageId;
    settings.selectedStage = stageId;
    saveSettings(settings);
    baseLevel = getLevelForStage(stageId);
    loopNumber = targetLoop;

    if (!keepScore) {
      score = 0;
      nextOneUpScore = ONE_UP_SCORE_STEP;
      isNewHighScore = false;
    }
    diedDuringStage = false;
    bossClearBonus = null;
    bossClearChoice = 'NEXT_LOOP';
    portraitMood = 'NORMAL';
    portraitTimer = 0;

    camera.configure(baseLevel.width, baseLevel.bossLockX);
    player.reset(baseLevel.playerSpawn);
    if (!keepLoadout) arsenal.resetFull();
    ordnance.resetFull();
    particles.reset();
    lighting.reset();
    weather.reset();
    projectiles.reset();
    weaponEntities.reset(baseLevel);
    bunkers.reset(baseLevel, loopNumber);
    heavyBunkers.reset(stageId === 2, loopNumber);
    jetpack.reset(baseLevel, stageId === 2, settings.jetpackEnabled);
    wingman.reset(player.x, player.y, settings.wingmanEnabled);
    killstreak.reset();
    helicopters.reset(baseLevel, loopNumber);
    aircraft.reset(baseLevel, loopNumber);
    enemies.reset(baseLevel, loopNumber);
    bridges.reset(baseLevel);
    boss.reset(loopNumber);
    tank.reset(loopNumber, stageId === 2);
    ironTitan.reset(loopNumber);

    wasBossLocked = false;
    wasInWater = false;
    ui.onLivesChange(player.currentLives);
    input.consumeEdges();
  };

  const touchControls = new TouchControls(appRoot, input, () => {
    audio.unlock();
    if (!coarsePointerDetected) coarsePointerDetected = true;
  });

  const syncTouchVisibility = (): void => {
    touchControls.setVisible(fsm.is('PLAYING') && !armory.isOpen && isTouchControlsShown());
  };

  const launchStage = (stageId: StageId, keepScore = false, keepLoadout = false): void => {
    const startLoop = settings.difficulty === 'VETERAN' ? 3 : settings.difficulty === 'HARD' ? 2 : 1;
    resetStage(stageId, startLoop, keepScore, keepLoadout);
    titleFlashAlpha = 0.85;
    audio.onStartGame();
    fsm.transition('STAGE_INTRO');
  };

  const openArmory = (): void => {
    if (!fsm.is('PLAYING') && !fsm.is('PAUSED')) return;
    touchControls.resetAll();
    audio.onPauseToggle(true);
    fsm.transition('PAUSED');
    armory.show();
    syncTouchVisibility();
  };

  const armory = new ArmoryUI(appRoot, {
    getPrimary: () => arsenal.primary,
    getSecondary: () => arsenal.secondary,
    getOrdnance: () => ordnance.selected,
    getJetpackEnabled: () => jetpack.enabled,
    getWingmanEnabled: () => wingman.enabled,
    onEquipSlot: (slot, id) => {
      arsenal.equipSlot(slot, id, audio);
      setMood('GRIN', 45);
    },
    onSelectOrdnance: (type) => ordnance.setType(type),
    onToggleJetpack: () => {
      settings.jetpackEnabled = !settings.jetpackEnabled;
      jetpack.enabled = settings.jetpackEnabled;
      saveSettings(settings);
      return settings.jetpackEnabled;
    },
    onToggleWingman: () => {
      settings.wingmanEnabled = !settings.wingmanEnabled;
      wingman.enabled = settings.wingmanEnabled;
      saveSettings(settings);
      return settings.wingmanEnabled;
    },
    onClose: () => {
      audio.onPauseToggle(false);
      if (fsm.is('PAUSED')) fsm.transition('PLAYING');
      syncTouchVisibility();
    },
  });

  const hud = new HudOverlay(appRoot, {
    onToggleMute: () => {
      audio.unlock();
      settings.muted = audio.toggleMute();
      saveSettings(settings);
      return settings.muted;
    },
    onPauseClick: () => {
      audio.unlock();
      if (fsm.is('PLAYING')) {
        touchControls.resetAll();
        audio.onPauseToggle(true);
        fsm.transition('PAUSED');
      }
    },
    onArmoryClick: () => {
      audio.unlock();
      openArmory();
    },
    onKillstreakClick: () => {
      audio.unlock();
      if (fsm.is('PLAYING')) {
        const res = killstreak.tryActivate(camera, homingTargets, audio);
        if (res !== 'NONE') setMood('GRIN', 75);
      }
    },
    onResume: () => {
      audio.unlock();
      if (fsm.is('PAUSED')) {
        armory.close();
        audio.onPauseToggle(false);
        fsm.transition('PLAYING');
      }
    },
    onRestartStage: () => {
      audio.unlock();
      armory.close();
      launchStage(currentStage, false, false);
    },
    onReturnTitle: () => {
      audio.unlock();
      armory.close();
      audio.onPauseToggle(false);
      audio.stopMusic();
      resetStage(currentStage, 1, false, false);
      fsm.transition('TITLE');
    },
    onSelectStage: (st, launchNow) => {
      audio.unlock();
      armory.close();
      settings.selectedStage = st;
      saveSettings(settings);
      if (launchNow) launchStage(st, false, false);
    },
    onChangeDifficulty: (mode) => {
      audio.unlock();
      settings.difficulty = mode;
      loopNumber = mode === 'VETERAN' ? 3 : mode === 'HARD' ? 2 : 1;
      saveSettings(settings);
    },
    onCycleTouchMode: (): TouchVisibilityMode => {
      audio.unlock();
      const order: readonly TouchVisibilityMode[] = ['AUTO', 'ON', 'OFF'];
      const next = order[(order.indexOf(settings.touchMode) + 1) % order.length]!;
      settings.touchMode = next;
      saveSettings(settings);
      syncTouchVisibility();
      return next;
    },
    onToggleVfxQuality: (): VfxQualityMode => {
      audio.unlock();
      settings.vfxQuality = settings.vfxQuality === 'HIGH' ? 'PERFORMANCE' : 'HIGH';
      saveSettings(settings);
      return settings.vfxQuality;
    },
    onToggleWingman: () => {
      audio.unlock();
      settings.wingmanEnabled = !settings.wingmanEnabled;
      wingman.enabled = settings.wingmanEnabled;
      saveSettings(settings);
      return settings.wingmanEnabled;
    },
    onToggleJetpack: () => {
      audio.unlock();
      settings.jetpackEnabled = !settings.jetpackEnabled;
      jetpack.enabled = settings.jetpackEnabled;
      saveSettings(settings);
      return settings.jetpackEnabled;
    },
    getHighScores: () => settings.highScores,
    getMuted: () => settings.muted,
    getDifficulty: () => settings.difficulty,
    getTouchMode: () => settings.touchMode,
    getVfxQuality: () => settings.vfxQuality,
    getWingmanEnabled: () => settings.wingmanEnabled,
    getJetpackEnabled: () => settings.jetpackEnabled,
    getSelectedStage: () => currentStage,
    onModalStateChange: () => {
      audio.unlock();
      input.consumeEdges();
    },
  });

  resetStage(currentStage, loopNumber, false, false);

  fsm.subscribe(({ previous, next }) => {
    ui.onStateChange(previous, next);
    hud.updateState(next);
    input.consumeEdges();
    if (next !== 'PLAYING') {
      touchControls.resetAll();
    }
    syncTouchVisibility();
  });

  window.addEventListener('pointerdown', () => audio.unlock(), { passive: true });
  window.addEventListener('keydown', () => audio.unlock(), { passive: true });

  const onCanvasPointerDown = (event: PointerEvent): void => {
    audio.unlock();
    if (hud.isStarModalOpen || armory.isOpen) return;

    if (event.pointerType === 'touch') {
      coarsePointerDetected = true;
      tryLockAndroidLandscape();
    }

    if (fsm.is('PLAYING')) {
      const vp = renderer.clientToVirtual(event.clientX, event.clientY);
      // Tap weapon badge in top-right HUD to quick-swap Primary <-> Secondary
      if (vp.x >= camera.width - 116 && vp.y >= 24 && vp.y <= 50) {
        arsenal.swapSlot(audio);
      }
      return;
    }

    if (fsm.is('BOSS_CLEAR') && fsm.elapsedTicks > 12) {
      const vp = renderer.clientToVirtual(event.clientX, event.clientY);
      if (vp.y >= 176 && vp.y <= 202) bossClearChoice = 'PLAY_AGAIN';
      else if (vp.y >= 152 && vp.y < 176) bossClearChoice = 'NEXT_LOOP';
      input.setTouchButton('confirm', true);
      window.setTimeout(() => input.setTouchButton('confirm', false), 60);
      return;
    }

    if (fsm.is('TITLE') || fsm.is('GAME_OVER')) {
      input.setTouchButton('confirm', true);
      window.setTimeout(() => input.setTouchButton('confirm', false), 60);
    }
  };
  canvas.addEventListener('pointerdown', onCanvasPointerDown);

  window.addEventListener('touchstart', () => {
    coarsePointerDetected = true;
    syncTouchVisibility();
  }, { passive: true, once: true });

  const finalizeScoreRecord = (): void => {
    const result = recordHighScore(settings, score, loopNumber, settings.difficulty);
    isNewHighScore = result.isNewRecord;
    highScore = result.topScore;
  };

  const loop = new GameLoop({
    fixedUpdate: (fixedDt, tickCount) => {
      fsm.tick();
      camera.setViewportWidth(renderer.virtualWidth);
      if (titleFlashAlpha > 0) titleFlashAlpha = Math.max(0, titleFlashAlpha - fixedDt * 2.8);
      if (portraitTimer > 0) {
        portraitTimer -= 1;
        if (portraitTimer === 0) portraitMood = 'NORMAL';
      }

      const snapshot = input.sample(player.currentFacing);
      lastSnapshot = snapshot;

      // Global Armory hotkey [B]
      if (snapshot.armoryPressed && fsm.is('PLAYING')) {
        openArmory();
        return;
      }

      switch (fsm.state) {
        case 'TITLE': {
          lighting.update(fixedDt, baseLevel, camera.width);
          weather.update(fixedDt, settings.vfxQuality, currentStage);
          if (!hud.isStarModalOpen && snapshot.confirmPressed) {
            launchStage(currentStage, false, false);
          }
          break;
        }
        case 'STAGE_INTRO': {
          lighting.update(fixedDt, baseLevel, camera.width);
          weather.update(fixedDt, settings.vfxQuality, currentStage);
          if (
            fsm.elapsedTicks >= STATE_TIMING.stageIntroFrames ||
            (fsm.elapsedTicks > 18 && snapshot.confirmPressed)
          ) {
            fsm.transition('PLAYING');
          }
          break;
        }
        case 'PLAYING': {
          if (snapshot.pausePressed) {
            audio.onPauseToggle(true);
            fsm.transition('PAUSED');
            break;
          }

          // Micro hit-stop freeze on thunderous heavy kills/explosions!
          if (weather.consumeHitStop()) {
            break;
          }

          const playableLevel = bridges.filterPlayableLevel(baseLevel);

          // 1. Jetpack Thrust / Double-Tap Air-Dash + Player movement
          const preSnap = player.getSnapshot();
          const jp = jetpack.updatePlayerJetpack(
            fixedDt,
            snapshot,
            preSnap.grounded,
            preSnap.inWater,
            preSnap.hurtbox,
            particles,
            audio,
          );
          if (jp.overrideVx !== null || jp.overrideVy !== null) {
            player.applyJetpackOverride(jp.overrideVx, jp.overrideVy);
          }

          const prevLives = player.currentLives;
          player.update(fixedDt, snapshot, playableLevel, camera, audio);
          const pSnap = player.getSnapshot();

          if (pSnap.inWater !== wasInWater) {
            wasInWater = pSnap.inWater;
            particles.spawnWaterSplash(player.x, pSnap.visualBounds.y + pSnap.visualBounds.h - 6, 9);
          }
          if (player.currentLives < prevLives) {
            arsenal.resetOnDeath();
            diedDuringStage = true;
            setMood('GRIT', 60);
            ui.onLivesChange(player.currentLives);
          }

          // 2. Dual-weapon swap + Bomb cycle + Killstreak activation + 34-weapon firing
          if (snapshot.swapWeaponPressed) arsenal.swapSlot(audio);
          if (snapshot.ordnanceTogglePressed) ordnance.cycleType(audio);
          if (snapshot.killstreakPressed) {
            const kRes = killstreak.tryActivate(camera, homingTargets, audio);
            if (kRes !== 'NONE') setMood('GRIN', 75);
          }
          hud.syncKillstreak(killstreak.progressText, killstreak.readyKind);

          arsenal.tick();
          ordnance.tick();
          const pendingBlasts: { x: number; y: number; radius: number; damage: number; armorMult: number }[] = [];

          if (pSnap.state !== 'RESPAWNING' && !player.isVictoryPose) {
            const fired = arsenal.tryFire(
              pSnap.aimOriginX,
              pSnap.aimOriginY,
              pSnap.aimDir,
              snapshot.firePressed,
              snapshot.fireHeld,
              projectiles,
              particles,
              audio,
              camera,
            );
            if (fired) {
              if (arsenal.equippedSpec.shellType !== 'NONE') {
                lighting.spawnShellCasing(pSnap.aimOriginX, pSnap.aimOriginY, pSnap.facing);
              }
              if (settings.vfxQuality === 'HIGH') {
                lighting.spawnGlow(pSnap.aimOriginX, pSnap.aimOriginY, 22, arsenal.equippedId === 'RAILGUN' ? 'CYAN' : 'WARM', 5);
              }
              if (arsenal.equippedId === 'RAILGUN') weather.triggerHitStop(2);
            }

            if (snapshot.grenadePressed) {
              const detBlasts = ordnance.tryThrowOrDetonate(
                pSnap.aimOriginX,
                pSnap.aimOriginY,
                pSnap.facing,
                pSnap.aimDir,
                jetpack.isThrusting,
                camera,
                particles,
                audio,
              );
              for (const db of detBlasts) {
                pendingBlasts.push(db);
                if (db.heavyHitStop) weather.triggerHitStop(3);
              }
            }
          }
          touchControls.setGrenadeCount(
            ordnance.count,
            ORDNANCE_LABELS[ordnance.selected],
            ordnance.hasPlantedC4,
          );

          // 3. Camera & Boss Lock
          camera.update(player.x, baseLevel.bossLockTriggerX, fixedDt);
          if (!wasBossLocked && camera.isBossLocked) {
            wasBossLocked = true;
            ui.onBossLock();
          }
          bridges.update(player.x, camera, particles, audio);

          // 4. Build live Homing / Lock-On Target list
          homingTargets.length = 0;
          aircraft.appendHomingTargets(homingTargets);
          helicopters.appendHomingTargets(homingTargets);
          jetpack.appendHomingTargets(homingTargets);
          heavyBunkers.appendHomingTargets(homingTargets);
          bunkers.appendHomingTargets(homingTargets);
          enemies.appendHomingTargets(homingTargets);
          if (currentStage === 1) boss.appendHomingTargets(homingTargets);
          else {
            tank.appendHomingTargets(homingTargets);
            ironTitan.appendHomingTargets(homingTargets);
          }

          // 5. Allied AI Wingman
          wingman.update(
            fixedDt,
            player.x,
            player.y,
            pSnap.facing,
            playableLevel,
            camera,
            homingTargets,
            projectiles,
            particles,
          );

          // 6. Projectiles + airburst/top-attack/intercept callbacks
          projectiles.update(
            fixedDt,
            camera,
            homingTargets,
            (tx, ty, color) => particles.spawnTrailPuff(tx, ty, color ?? '#e8eef8', 3),
            (bx, by, radius, dmg) => {
              particles.spawnExplosion(bx, by, radius > 38 ? 'large' : 'medium');
              audio.onExplode(radius > 38 ? 'large' : 'medium');
              camera.shake(radius > 38 ? 5.2 : 2.8, 0.22);
              pendingBlasts.push({ x: bx, y: by, radius, damage: dmg, armorMult: 1.8 });
              if (radius > 44) weather.triggerHitStop(2);
            },
          );

          const handlePlayerHit = (damage = 1): void => {
            if (arsenal.barrierTicks > 0 || player.isInvincible || boss.phase === 'DYING' || ironTitan.phase === 'DYING') return;
            setMood('GRIT', 55);
            const hitResult = player.takeEnemyHit(playableLevel, camera, audio, damage);
            if (hitResult === 'CONTINUE') {
              arsenal.resetOnDeath();
              diedDuringStage = true;
              ui.onLivesChange(player.currentLives);
            } else if (hitResult === 'GAME_OVER') {
              arsenal.resetOnDeath();
              ui.onLivesChange(0);
              finalizeScoreRecord();
              audio.onGameOver();
              fsm.transition('GAME_OVER');
            }
          };

          const handleBunkerLoot = (lx: number, ly: number, weapon: typeof baseLevel.weaponPods[number]['weaponType'] | null): void => {
            ordnance.addAmmo(3);
            particles.spawnLabelPopup(lx, ly - 10, '+3 BOMB', '#ffaa38');
            if (weapon) weaponEntities.spawnBadge(lx, ly, weapon);
          };

          // 7. Weapon Pods, Capsules, Badges
          weaponEntities.update(
            fixedDt,
            tickCount,
            camera,
            playableLevel,
            pSnap.hurtbox,
            player.x,
            arsenal,
            projectiles,
            particles,
            audio,
            addScore,
          );

          // 8. Standard Bunkers, Watchtowers, Fuel Barrels + Heavy Multi-Deck Bunkers/Silos/MLRS
          const bBlasts: BlastTrigger[] = bunkers.update(
            loopNumber,
            tickCount,
            camera,
            player.x,
            pSnap.hurtbox.y + pSnap.hurtbox.h / 2,
            projectiles,
            particles,
            audio,
            addScore,
            handleBunkerLoot,
          );
          for (const bl of bBlasts) pendingBlasts.push({ ...bl, armorMult: 1.5 });

          heavyBunkers.update(
            fixedDt,
            tickCount,
            settings.difficulty,
            director,
            camera,
            player.x,
            pSnap.hurtbox.y + pSnap.hurtbox.h / 2,
            projectiles,
            particles,
            audio,
            addScore,
            registerKill,
            (sx, sy, k) => enemies.spawnGroundRunner(sx, sy, k),
          );

          // 9. Ordnance & Killstreak explosions
          const ordBlasts = ordnance.update(fixedDt, playableLevel, camera, particles, audio);
          for (const ob of ordBlasts) {
            pendingBlasts.push(ob);
            if (ob.heavyHitStop) weather.triggerHitStop(2);
          }

          const ksBlasts = killstreak.update(fixedDt, camera, particles, audio);
          for (const kb of ksBlasts) {
            pendingBlasts.push(kb);
            weather.triggerHitStop(2);
          }

          // Process chained blast radii cleanly (capped safely at 10 per tick)
          let processed = 0;
          const chainTriggers: BlastTrigger[] = [];
          while (pendingBlasts.length > 0 && processed < 10) {
            const bl = pendingBlasts.shift()!;
            processed += 1;
            lighting.stampScorch(bl.x, bl.y + 4, 12);
            enemies.applySplashDamage(bl.x, bl.y, bl.radius, bl.damage, camera, particles, audio, addScore, registerKill);
            jetpack.applySplashDamage(bl.x, bl.y, bl.radius, bl.damage, camera, particles, audio, addScore, registerKill);
            helicopters.applySplashDamage(bl.x, bl.y, bl.radius, bl.damage, camera, particles, audio, addScore);
            bunkers.applySplashDamage(bl.x, bl.y, bl.radius, bl.damage * bl.armorMult, camera, particles, audio, addScore, handleBunkerLoot, chainTriggers);
            heavyBunkers.applySplashDamage(bl.x, bl.y, bl.radius, bl.damage, bl.armorMult, camera, particles, audio, addScore, registerKill);
            if (currentStage === 1) {
              boss.applySplashDamage(bl.x, bl.y, bl.radius, bl.damage * bl.armorMult, camera, enemies, projectiles, particles, audio, addScore, () => player.setVictoryPose(true));
            } else {
              tank.applySplashDamage(bl.x, bl.y, bl.radius, bl.damage, bl.armorMult, camera, particles, audio, addScore, registerKill);
              ironTitan.applySplashDamage(bl.x, bl.y, bl.radius, bl.damage, bl.armorMult, camera, projectiles, particles, audio, addScore, () => player.setVictoryPose(true));
            }
          }
          for (const ct of chainTriggers) pendingBlasts.push({ ...ct, armorMult: 1.5 });

          // 10. Helicopters, Enemy Jetpack Squads & Aircraft
          helicopters.update(
            fixedDt,
            tickCount,
            loopNumber,
            camera,
            playableLevel,
            player.x,
            pSnap.hurtbox.y + pSnap.hurtbox.h / 2,
            pSnap.hurtbox,
            arsenal.barrierTicks > 0,
            projectiles,
            particles,
            audio,
            handlePlayerHit,
            addScore,
            (rx, ry) => enemies.spawnGroundRunner(rx, ry, 'RIFLEMAN'),
          );

          jetpack.updateEnemies(
            fixedDt,
            loopNumber,
            settings.difficulty,
            director,
            camera,
            player.x,
            pSnap.hurtbox.y + pSnap.hurtbox.h / 2,
            pSnap.hurtbox,
            arsenal.barrierTicks > 0,
            projectiles,
            particles,
            audio,
            handlePlayerHit,
            addScore,
            registerKill,
          );

          aircraft.update(
            fixedDt,
            camera,
            playableLevel,
            player.x,
            pSnap.hurtbox,
            projectiles,
            particles,
            audio,
            addScore,
            (weapon) => {
              arsenal.applyPickup(weapon, audio);
              ordnance.addAmmo(3);
              setMood('GRIN', 45);
            },
          );

          // 11. Contra-Style Ground Enemies
          enemies.update(
            fixedDt,
            loopNumber,
            camera,
            playableLevel,
            player.x,
            pSnap.hurtbox.y + pSnap.hurtbox.h / 2,
            pSnap.hurtbox,
            arsenal.barrierTicks > 0,
            projectiles,
            particles,
            audio,
            handlePlayerHit,
            addScore,
            settings.difficulty,
            director,
            registerKill,
          );

          // 12. Enemy projectiles vs Player (with Ballistic Tactical Shield deflection!)
          if (fsm.is('PLAYING') && boss.phase !== 'DYING' && ironTitan.phase !== 'DYING') {
            for (const b of projectiles.enemyBullets) {
              if (!b.active) continue;
              const bRect = projectiles.getBulletRect(b.x, b.y, b.radius);
              if (rectsOverlap(bRect, pSnap.hurtbox)) {
                const frontal =
                  arsenal.hasBallisticShield &&
                  ((pSnap.facing === 1 && b.vx < 0) || (pSnap.facing === -1 && b.vx > 0));
                if (arsenal.barrierTicks > 0 || frontal) {
                  b.active = false;
                  audio.onHitArmor();
                  particles.spawnArmorSpark(b.x, b.y);
                } else if (!player.isInvincible) {
                  b.active = false;
                  const isHeavy =
                    b.kind === 'BOMB' || b.kind === 'ROCKET' || b.kind === 'TANK_SHELL' || b.kind === 'SILO_MISSILE';
                  if (isHeavy) {
                    particles.spawnExplosion(b.x, b.y, 'medium');
                    audio.onExplode('medium');
                  }
                  handlePlayerHit(isHeavy ? 2 : 1);
                  break;
                }
              } else if ((b.kind === 'BOMB' || b.kind === 'TANK_SHELL' || b.kind === 'SILO_MISSILE' || b.kind === 'ENEMY_GRENADE') && b.y >= 190) {
                b.active = false;
                particles.spawnExplosion(b.x, b.y, 'large');
                audio.onExplode('medium');
                camera.shake(3.4, 0.18);
                lighting.stampScorch(b.x, b.y, 10);
              }
            }
          }

          // 13. Stage Bosses & Stage 2 Battle Tank Mid-Boss
          if (fsm.is('PLAYING')) {
            if (currentStage === 1) {
              const bossRes = boss.update(
                loopNumber,
                camera,
                player.x,
                pSnap.hurtbox.y + pSnap.hurtbox.h / 2,
                enemies,
                projectiles,
                particles,
                audio,
                addScore,
                () => player.setVictoryPose(true),
              );
              if (bossRes === 'VICTORY_FINISHED') {
                bossClearBonus = boss.getBonusBreakdown(diedDuringStage, player.currentLives);
                addScore(bossClearBonus.totalBonus);
                finalizeScoreRecord();
                fsm.transition('BOSS_CLEAR');
              }
            } else {
              tank.update(
                fixedDt,
                tickCount,
                camera,
                player.x,
                pSnap.hurtbox.y + pSnap.hurtbox.h / 2,
                pSnap.hurtbox,
                projectiles,
                particles,
                audio,
                handlePlayerHit,
                addScore,
                registerKill,
              );
              const titanRes = ironTitan.update(
                fixedDt,
                loopNumber,
                camera,
                player.x,
                pSnap.hurtbox.y + pSnap.hurtbox.h / 2,
                projectiles,
                particles,
                audio,
                addScore,
                () => player.setVictoryPose(true),
                (tx, ty) => enemies.spawnGroundRunner(tx, ty, 'RUNNER'),
              );
              if (titanRes === 'CLEARED') {
                bossClearBonus = ironTitan.computeBonus(diedDuringStage, player.currentLives);
                addScore(bossClearBonus.totalBonus);
                finalizeScoreRecord();
                fsm.transition('BOSS_CLEAR');
              }
            }
          }

          particles.update(fixedDt);
          lighting.update(fixedDt, playableLevel, camera.width);
          weather.update(fixedDt, settings.vfxQuality, currentStage, () => audio.onThunder());
          break;
        }
        case 'PAUSED': {
          if (snapshot.pausePressed || snapshot.armoryPressed) {
            if (armory.isOpen) armory.close();
            else {
              audio.onPauseToggle(false);
              fsm.transition('PLAYING');
            }
          }
          break;
        }
        case 'BOSS_CLEAR': {
          particles.update(fixedDt);
          lighting.update(fixedDt, baseLevel, camera.width);
          weather.update(fixedDt, settings.vfxQuality, currentStage);
          if (snapshot.moveY !== prevMenuMoveY && snapshot.moveY !== 0) {
            bossClearChoice = snapshot.moveY > 0 ? 'PLAY_AGAIN' : 'NEXT_LOOP';
          }
          prevMenuMoveY = snapshot.moveY;
          if (fsm.elapsedTicks > 18 && snapshot.confirmPressed) {
            if (bossClearChoice === 'NEXT_LOOP' && currentStage === 1) {
              // Seamless Stage 1 -> Stage 2 progression keeping carried weapons & score!
              launchStage(2, true, true);
            } else if (bossClearChoice === 'NEXT_LOOP') {
              resetStage(1, loopNumber + 1, true, true);
              audio.onStartGame();
              fsm.transition('STAGE_INTRO');
            } else {
              launchStage(currentStage, false, false);
            }
          }
          break;
        }
        case 'GAME_OVER': {
          particles.update(fixedDt);
          lighting.update(fixedDt, baseLevel, camera.width);
          if (fsm.elapsedTicks > 18 && snapshot.confirmPressed) {
            launchStage(currentStage, false, false);
          }
          break;
        }
      }
    },
    render: () => {
      const metrics = loop.getMetrics();
      renderer.render({
        stageId: currentStage,
        vfxQuality: settings.vfxQuality,
        level: bridges.filterPlayableLevel(baseLevel),
        camera,
        player: player.getSnapshot(),
        gameState: fsm.state,
        input: lastSnapshot,
        tickCount: metrics.tickCount,
        fps: metrics.fps,
        ticksPerSecond: metrics.ticksPerSecond,
        stateElapsedTicks: fsm.elapsedTicks,
        touchModeActive: isTouchControlsShown(),
        titleFlashAlpha,
        debugMode,
        score,
        highScore,
        isNewHighScore,
        loopNumber,
        equippedId: arsenal.equippedId,
        inactiveId: arsenal.inactiveId,
        recoilKick: arsenal.recoilKick,
        chargeProgress: arsenal.chargeProgress,
        leverSpinTicks: arsenal.leverSpinTicks,
        hasShield: arsenal.hasBallisticShield,
        designatorBeam: arsenal.designatorBeam,
        portraitMood,
        rapidStacks: arsenal.rapidStacks,
        barrierTicks: arsenal.barrierTicks,
        victoryPose: player.isVictoryPose,
        projectiles,
        particles,
        lighting,
        weather,
        weaponEntities,
        ordnance,
        bunkers,
        heavyBunkers,
        jetpack,
        wingman,
        killstreak,
        helicopters,
        aircraft,
        enemies,
        bridges,
        boss,
        tank,
        ironTitan,
        bossClearBonus,
        bossClearChoice,
      });
    },
  });

  loop.start();
}

bootstrap();
