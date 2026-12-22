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
  type TouchVisibilityMode,
} from './core/Storage';
import { BossFortress, type BossClearBonus } from './entities/BossFortress';
import { BridgeSystem } from './entities/Bridge';
import { EnemySystem } from './entities/Enemies';
import { rectsOverlap } from './entities/EntityTypes';
import { Player } from './entities/Player';
import { PlayerArsenal, WeaponEntitiesSystem } from './entities/Weapons';
import { STAGE_1_JUNGLE } from './levels/Stage1Jungle';
import { LightingVFX } from './rendering/LightingVFX';
import { PixelRenderer, type BossClearChoice } from './rendering/PixelRenderer';
import { ParticleSystem } from './systems/ParticleSystem';
import { ProjectileSystem } from './systems/ProjectileSystem';
import { HudOverlay } from './ui/HudOverlay';
import { TouchControls } from './ui/TouchControls';
import { createNoopUiHooks, type UiHooks } from './ui/UiHooks';

const ONE_UP_SCORE_STEP = 20000;

function tryLockAndroidLandscape(): void {
  const orientation = screen.orientation as ScreenOrientation & {
    lock?: (orientation: 'landscape') => Promise<void>;
  };
  if (typeof orientation?.lock === 'function') {
    orientation.lock('landscape').catch(() => {
      // Outside fullscreen or non-locked WebView environments decline silently.
    });
  }
}

function bootstrap(): void {
  const canvas = document.getElementById('game-canvas');
  const appRoot = document.getElementById('app');
  if (!(canvas instanceof HTMLCanvasElement) || !appRoot) {
    throw new Error('Missing #game-canvas or #app element');
  }

  const settings = loadSettings();
  const baseLevel = STAGE_1_JUNGLE;
  const debugMode = new URLSearchParams(window.location.search).get('debug') === '1';

  const fsm = new GameStateMachine('TITLE');
  const input = new InputManager(window);
  const camera = new Camera();
  const renderer = new PixelRenderer(canvas);
  const player = new Player();
  const audio = new AudioEngine(settings.muted);
  const ui: UiHooks = createNoopUiHooks();

  // Phase 3 combat systems
  const particles = new ParticleSystem();
  const lighting = new LightingVFX();
  const projectiles = new ProjectileSystem();
  const arsenal = new PlayerArsenal();
  const weaponEntities = new WeaponEntitiesSystem();
  const enemies = new EnemySystem();
  const bridges = new BridgeSystem();
  const boss = new BossFortress();

  camera.setViewportWidth(renderer.virtualWidth);
  particles.onExplosion = (x, y, size) => {
    const radius = size === 'large' ? 42 : size === 'medium' ? 28 : 18;
    const duration = size === 'large' ? 22 : size === 'medium' ? 16 : 11;
    lighting.spawnGlow(x, y, radius, size === 'large' ? 'RED' : 'WARM', duration);
    if (size !== 'small') {
      lighting.stampScorch(x, y + 4, size === 'large' ? 10 : 7);
    }
  };

  let coarsePointerDetected =
    typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches;
  let lastSnapshot: InputSnapshot = input.sample(player.currentFacing);
  let wasBossLocked = false;
  let lastReportedLives = player.currentLives;
  let wasInWater = false;
  let titleFlashAlpha = 0;

  let score = 0;
  let nextOneUpScore = ONE_UP_SCORE_STEP;
  let highScore = settings.highScores[0]?.score ?? 0;
  let isNewHighScore = false;
  let loopNumber = settings.difficulty === 'HARD' ? 2 : 1;
  let diedDuringStage = false;
  let bossClearBonus: BossClearBonus | null = null;
  let bossClearChoice: BossClearChoice = 'NEXT_LOOP';
  let prevMenuMoveY: -1 | 0 | 1 = 0;

  const isTouchControlsShown = (): boolean => {
    if (settings.touchMode === 'ON') return true;
    if (settings.touchMode === 'OFF') return false;
    return coarsePointerDetected;
  };

  const addScore = (points: number): void => {
    score += points;
    if (score > highScore) {
      highScore = score;
    }
    while (score >= nextOneUpScore) {
      nextOneUpScore += ONE_UP_SCORE_STEP;
      player.grantExtraLife();
      audio.onOneUp();
      particles.spawnLabelPopup(player.x, player.y - 34, '1UP!', '#58ff88');
      lastReportedLives = player.currentLives;
      ui.onLivesChange(lastReportedLives);
    }
  };

  const resetStage = (targetLoop: number, keepScore: boolean): void => {
    loopNumber = targetLoop;
    if (!keepScore) {
      score = 0;
      nextOneUpScore = ONE_UP_SCORE_STEP;
      isNewHighScore = false;
    }
    diedDuringStage = false;
    bossClearBonus = null;
    bossClearChoice = 'NEXT_LOOP';

    camera.configure(baseLevel.width, baseLevel.bossLockX);
    player.reset(baseLevel.playerSpawn);
    arsenal.resetFull();
    particles.reset();
    lighting.reset();
    projectiles.reset();
    weaponEntities.reset(baseLevel);
    enemies.reset(baseLevel, loopNumber);
    bridges.reset(baseLevel);
    boss.reset(loopNumber);

    wasBossLocked = false;
    wasInWater = false;
    lastReportedLives = player.currentLives;
    ui.onLivesChange(player.currentLives);
    input.consumeEdges();
  };

  const touchControls = new TouchControls(appRoot, input, () => {
    audio.unlock();
    if (!coarsePointerDetected) {
      coarsePointerDetected = true;
    }
  });

  const syncTouchVisibility = (): void => {
    touchControls.setVisible(fsm.is('PLAYING') && isTouchControlsShown());
  };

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
    onResume: () => {
      audio.unlock();
      if (fsm.is('PAUSED')) {
        audio.onPauseToggle(false);
        fsm.transition('PLAYING');
      }
    },
    onRestartStage: () => {
      audio.unlock();
      const baseLoop = settings.difficulty === 'HARD' ? 2 : 1;
      resetStage(baseLoop, false);
      audio.onPauseToggle(false);
      audio.startStageMusic();
      titleFlashAlpha = 0.75;
      fsm.transition('STAGE_INTRO');
    },
    onReturnTitle: () => {
      audio.unlock();
      audio.onPauseToggle(false);
      audio.stopMusic();
      resetStage(settings.difficulty === 'HARD' ? 2 : 1, false);
      fsm.transition('TITLE');
    },
    onChangeDifficulty: (mode) => {
      audio.unlock();
      settings.difficulty = mode;
      loopNumber = mode === 'HARD' ? 2 : 1;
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
    getHighScores: () => settings.highScores,
    getMuted: () => settings.muted,
    getDifficulty: () => settings.difficulty,
    getTouchMode: () => settings.touchMode,
    onModalStateChange: () => {
      audio.unlock();
      input.consumeEdges();
    },
  });

  resetStage(loopNumber, false);

  fsm.subscribe(({ previous, next }) => {
    ui.onStateChange(previous, next);
    hud.updateState(next);
    input.consumeEdges();
    if (next === 'PAUSED' || next !== 'PLAYING') {
      touchControls.resetAll();
    }
    syncTouchVisibility();
  });

  // Unlock Web Audio cleanly on first trusted gesture
  const unlockOnce = (): void => {
    audio.unlock();
  };
  window.addEventListener('pointerdown', unlockOnce, { passive: true });
  window.addEventListener('keydown', unlockOnce, { passive: true });

  // Handle direct canvas taps (TITLE start, GAME_OVER retry, BOSS_CLEAR button select)
  const onCanvasPointerDown = (event: PointerEvent): void => {
    audio.unlock();
    if (hud.isStarModalOpen) return;

    if (event.pointerType === 'touch') {
      coarsePointerDetected = true;
      tryLockAndroidLandscape();
    }

    if (fsm.is('BOSS_CLEAR') && fsm.elapsedTicks > 12) {
      const vp = renderer.clientToVirtual(event.clientX, event.clientY);
      if (vp.y >= 176 && vp.y <= 202) {
        bossClearChoice = 'PLAY_AGAIN';
      } else if (vp.y >= 152 && vp.y < 176) {
        bossClearChoice = 'NEXT_LOOP';
      }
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

  const onFirstTouch = (): void => {
    coarsePointerDetected = true;
    syncTouchVisibility();
  };
  window.addEventListener('touchstart', onFirstTouch, { passive: true, once: true });

  const finalizeScoreRecord = (): void => {
    const result = recordHighScore(settings, score, loopNumber, settings.difficulty);
    isNewHighScore = result.isNewRecord;
    highScore = result.topScore;
  };

  const loop = new GameLoop({
    fixedUpdate: (fixedDt, tickCount) => {
      fsm.tick();
      camera.setViewportWidth(renderer.virtualWidth);
      if (titleFlashAlpha > 0) {
        titleFlashAlpha = Math.max(0, titleFlashAlpha - fixedDt * 2.8);
      }

      const snapshot = input.sample(player.currentFacing);
      lastSnapshot = snapshot;

      switch (fsm.state) {
        case 'TITLE': {
          lighting.update(fixedDt, baseLevel, camera.width);
          if (!hud.isStarModalOpen && snapshot.confirmPressed) {
            const startLoop = settings.difficulty === 'HARD' ? 2 : 1;
            resetStage(startLoop, false);
            titleFlashAlpha = 0.95;
            audio.onStartGame();
            fsm.transition('STAGE_INTRO');
          }
          break;
        }
        case 'STAGE_INTRO': {
          lighting.update(fixedDt, baseLevel, camera.width);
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

          const playableLevel = bridges.filterPlayableLevel(baseLevel);

          const prevLives = player.currentLives;
          const outcome = player.update(fixedDt, snapshot, playableLevel, camera, audio);
          const pSnap = player.getSnapshot();

          if (pSnap.inWater !== wasInWater) {
            wasInWater = pSnap.inWater;
            particles.spawnWaterSplash(player.x, pSnap.visualBounds.y + pSnap.visualBounds.h - 6, 9);
          }

          if (player.currentLives < prevLives) {
            arsenal.resetOnDeath();
            diedDuringStage = true;
            lastReportedLives = player.currentLives;
            ui.onLivesChange(lastReportedLives);
          }

          arsenal.tick();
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
            );
            if (fired) {
              lighting.spawnShellCasing(pSnap.aimOriginX, pSnap.aimOriginY, pSnap.facing);
              const bloomKind =
                arsenal.equipped === 'L' ? 'CYAN' : arsenal.equipped === 'S' ? 'RED' : 'WARM';
              lighting.spawnGlow(pSnap.aimOriginX, pSnap.aimOriginY, 22, bloomKind, 5);
            }
          }

          camera.update(player.x, baseLevel.bossLockTriggerX, fixedDt);
          if (!wasBossLocked && camera.isBossLocked) {
            wasBossLocked = true;
            ui.onBossLock();
          }

          bridges.update(player.x, camera, particles, audio);
          projectiles.update(fixedDt, camera);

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

          const handlePlayerHit = (): void => {
            if (arsenal.barrierTicks > 0 || player.isInvincible || boss.phase === 'DYING') {
              return;
            }
            const hitResult = player.takeEnemyHit(playableLevel, camera, audio);
            if (hitResult === 'CONTINUE') {
              arsenal.resetOnDeath();
              diedDuringStage = true;
              lastReportedLives = player.currentLives;
              ui.onLivesChange(lastReportedLives);
            } else if (hitResult === 'GAME_OVER') {
              arsenal.resetOnDeath();
              lastReportedLives = 0;
              ui.onLivesChange(0);
              finalizeScoreRecord();
              audio.onGameOver();
              fsm.transition('GAME_OVER');
            }
          };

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
          );

          if (fsm.is('PLAYING') && boss.phase !== 'DYING') {
            for (const b of projectiles.enemyBullets) {
              if (!b.active) continue;
              const bRect = projectiles.getBulletRect(b.x, b.y, b.radius);
              if (rectsOverlap(bRect, pSnap.hurtbox)) {
                if (arsenal.barrierTicks > 0) {
                  b.active = false;
                  particles.spawnArmorSpark(b.x, b.y);
                } else if (!player.isInvincible) {
                  b.active = false;
                  handlePlayerHit();
                  break;
                }
              }
            }
          }

          if (fsm.is('PLAYING')) {
            const bossResult = boss.update(
              loopNumber,
              camera,
              player.x,
              pSnap.hurtbox.y + pSnap.hurtbox.h / 2,
              enemies,
              projectiles,
              particles,
              audio,
              addScore,
              () => {
                player.setVictoryPose(true);
              },
            );

            if (bossResult === 'VICTORY_FINISHED') {
              bossClearBonus = boss.getBonusBreakdown(diedDuringStage, player.currentLives);
              addScore(bossClearBonus.totalBonus);
              finalizeScoreRecord();
              bossClearChoice = 'NEXT_LOOP';
              prevMenuMoveY = 0;
              fsm.transition('BOSS_CLEAR');
            }
          }

          particles.update(fixedDt);
          lighting.update(fixedDt, playableLevel, camera.width);

          if (outcome === 'GAME_OVER' && fsm.is('PLAYING')) {
            arsenal.resetOnDeath();
            finalizeScoreRecord();
            audio.onGameOver();
            fsm.transition('GAME_OVER');
          }
          break;
        }
        case 'PAUSED': {
          if (snapshot.pausePressed) {
            audio.onPauseToggle(false);
            fsm.transition('PLAYING');
          }
          break;
        }
        case 'BOSS_CLEAR': {
          particles.update(fixedDt);
          lighting.update(fixedDt, baseLevel, camera.width);
          if (snapshot.moveY !== 0 && snapshot.moveY !== prevMenuMoveY) {
            bossClearChoice = bossClearChoice === 'NEXT_LOOP' ? 'PLAY_AGAIN' : 'NEXT_LOOP';
          }
          prevMenuMoveY = snapshot.moveY;

          if (fsm.elapsedTicks > 15 && snapshot.confirmPressed) {
            if (bossClearChoice === 'NEXT_LOOP') {
              resetStage(loopNumber + 1, true);
            } else {
              resetStage(settings.difficulty === 'HARD' ? 2 : 1, false);
            }
            audio.startStageMusic();
            titleFlashAlpha = 0.85;
            fsm.transition('STAGE_INTRO');
          }
          break;
        }
        case 'GAME_OVER': {
          particles.update(fixedDt);
          lighting.update(fixedDt, baseLevel, camera.width);
          if (fsm.elapsedTicks > 15 && snapshot.confirmPressed) {
            resetStage(settings.difficulty === 'HARD' ? 2 : 1, false);
            audio.startStageMusic();
            titleFlashAlpha = 0.85;
            fsm.transition('STAGE_INTRO');
          }
          break;
        }
      }

      const metrics = loop.getMetrics();
      ui.onSnapshot({
        gameState: fsm.state,
        lives: player.currentLives,
        fps: metrics.fps,
        ticksPerSecond: metrics.ticksPerSecond,
        cameraX: camera.x,
        bossLocked: camera.isBossLocked,
        player: player.getSnapshot(),
      });
    },

    render: () => {
      const metrics = loop.getMetrics();
      renderer.render({
        level: baseLevel,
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
        equippedWeapon: arsenal.equipped,
        rapidStacks: arsenal.rapidStacks,
        barrierTicks: arsenal.barrierTicks,
        victoryPose: player.isVictoryPose,
        projectiles,
        particles,
        lighting,
        weaponEntities,
        enemies,
        bridges,
        boss,
        bossClearBonus,
        bossClearChoice,
      });
    },
  });

  // Pause automatically & clear touch inputs when tab/app goes to background
  const onVisibilityChange = (): void => {
    if (document.hidden) {
      touchControls.resetAll();
      input.clearTouchInput();
      if (fsm.is('PLAYING')) {
        audio.onPauseToggle(true);
        fsm.transition('PAUSED');
      }
    } else {
      loop.resetTiming();
    }
  };
  document.addEventListener('visibilitychange', onVisibilityChange);

  window.addEventListener('beforeunload', () => {
    loop.stop();
    audio.destroy();
    hud.destroy();
    touchControls.destroy();
    canvas.removeEventListener('pointerdown', onCanvasPointerDown);
    window.removeEventListener('pointerdown', unlockOnce);
    window.removeEventListener('keydown', unlockOnce);
    document.removeEventListener('visibilitychange', onVisibilityChange);
    input.destroy();
    renderer.destroy();
  });

  syncTouchVisibility();
  loop.start();
}

bootstrap();
