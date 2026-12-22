import type { AudioHooks } from '../audio/AudioHooks';
import type { Camera } from '../core/Camera';
import { CAMERA_CONFIG, PLAYER_CONFIG } from '../core/Config';
import type { InputSnapshot } from '../core/InputManager';
import type { LevelData, SpawnPoint, WaterZone } from '../levels/LevelTypes';
import {
  clamp,
  rectsOverlap,
  type AimDirection,
  type Facing,
  type PlayerActionState,
  type PlayerDebugSnapshot,
  type Rect,
} from './EntityTypes';

export type PlayerTickOutcome = 'CONTINUE' | 'STAGE_CLEAR' | 'GAME_OVER';

/**
 * Deterministic arcade run-and-gun Player controller.
 * Bottom-center anchored so standing/prone/swimming hitbox changes never snag terrain.
 */
export class Player {
  private centerX = 0;
  private bottomY = 0;
  private vx = 0;
  private vy = 0;

  private facing: Facing = 1;
  private aimDir: AimDirection = 'E';
  private state: PlayerActionState = 'IDLE';

  private grounded = false;
  private onOneWay = false;
  private inWater = false;
  private activeWater: WaterZone | null = null;
  private submergedDucking = false;
  private waterDuckTicks = 0;
  private waterDuckCooldownTicks = 0;
  private waterReentryLockTicks = 0;

  private lives: number = PLAYER_CONFIG.startingLives;
  private readonly maxHp = 5;
  private hp = 5;
  private regenDelayTicks = 0; // 2.5s (150 ticks) quiet window before health recovers
  private regenStepTicks = 0;  // +1 HP every 1.0s (60 ticks) once recovering
  private invincibleTicks = 0;
  private jumpBufferTicks = 0;
  private dropThroughTicks = 0;

  private respawnWaitTicks = 0;
  private respawnDropActive = false;
  private respawnTarget: SpawnPoint = { x: 40, y: 128 };

  private fireCooldownTicks = 0;
  private muzzleFlashTicks = 0;
  private victoryPose = false;

  reset(spawn: SpawnPoint): void {
    this.centerX = spawn.x;
    this.bottomY = spawn.y;
    this.vx = 0;
    this.vy = 0;
    this.facing = 1;
    this.aimDir = 'E';
    this.state = 'IDLE';

    this.grounded = true;
    this.onOneWay = false;
    this.inWater = false;
    this.activeWater = null;
    this.submergedDucking = false;
    this.waterDuckTicks = 0;
    this.waterDuckCooldownTicks = 0;
    this.waterReentryLockTicks = 0;

    this.lives = PLAYER_CONFIG.startingLives;
    this.hp = this.maxHp;
    this.regenDelayTicks = 0;
    this.regenStepTicks = 0;
    this.invincibleTicks = 0;
    this.jumpBufferTicks = 0;
    this.dropThroughTicks = 0;

    this.respawnWaitTicks = 0;
    this.respawnDropActive = false;
    this.respawnTarget = { x: spawn.x, y: spawn.y };

    this.fireCooldownTicks = 0;
    this.muzzleFlashTicks = 0;
    this.victoryPose = false;
  }

  get x(): number {
    return this.centerX;
  }

  get y(): number {
    return this.bottomY;
  }

  get currentFacing(): Facing {
    return this.facing;
  }

  get currentLives(): number {
    return this.lives;
  }

  get currentHp(): number {
    return this.hp;
  }

  get currentMaxHp(): number {
    return this.maxHp;
  }

  get isRecovering(): boolean {
    return this.hp < this.maxHp && this.regenDelayTicks === 0 && this.state !== 'RESPAWNING';
  }

  grantExtraLife(): void {
    this.lives = Math.min(6, this.lives + 1);
  }

  get isInvincible(): boolean {
    return this.invincibleTicks > 0 || this.state === 'RESPAWNING';
  }

  get isVictoryPose(): boolean {
    return this.victoryPose;
  }

  setVictoryPose(active: boolean): void {
    this.victoryPose = active;
    if (active) {
      this.vx = 0;
      this.vy = 0;
      this.aimDir = 'N';
      this.state = 'IDLE';
    }
  }

  applyJetpackOverride(overrideVx: number | null, overrideVy: number | null): void {
    if (overrideVx !== null) this.vx = overrideVx;
    if (overrideVy !== null) this.vy = overrideVy;
    if (overrideVy !== null && this.vy < 20) this.grounded = false;
  }

  /**
   * Called by enemy bullet or contact collisions. Respects invincibility frames.
   * Player absorbs several shots before losing a life; health recovers after 2.5s out of danger.
   */
  takeEnemyHit(
    level: LevelData,
    camera: Camera,
    audio: AudioHooks,
    damage = 1,
  ): 'DAMAGED' | 'CONTINUE' | 'GAME_OVER' | 'IGNORED' {
    if (this.invincibleTicks > 0 || this.state === 'RESPAWNING' || this.victoryPose) {
      return 'IGNORED';
    }

    const dmg = Math.max(1, Math.round(damage));
    this.hp = Math.max(0, this.hp - dmg);
    // Reset recovery timer whenever damaged
    this.regenDelayTicks = 150;
    this.regenStepTicks = 60;

    if (this.hp > 0) {
      // Survived the hit: brief grace i-frames + shake + armor thud feedback
      this.invincibleTicks = 45; // 0.75s post-hit blink
      camera.shake(2.6, 0.16);
      audio.onHitArmor();
      return 'DAMAGED';
    }

    // Health depleted -> lose 1 life & respawn with full HP
    this.lives = Math.max(0, this.lives - 1);
    camera.shake(4.5, 0.32);
    audio.onPlayerDeath();

    if (this.lives <= 0) {
      return 'GAME_OVER';
    }

    this.beginRespawn(level, camera);
    return 'CONTINUE';
  }

  update(
    fixedDt: number,
    input: InputSnapshot,
    level: LevelData,
    camera: Camera,
    audio: AudioHooks,
  ): PlayerTickOutcome {
    // Decrement transient timers first
    if (this.invincibleTicks > 0) this.invincibleTicks -= 1;
    if (this.dropThroughTicks > 0) this.dropThroughTicks -= 1;
    if (this.waterReentryLockTicks > 0) this.waterReentryLockTicks -= 1;
    if (this.waterDuckCooldownTicks > 0) this.waterDuckCooldownTicks -= 1;
    if (this.fireCooldownTicks > 0) this.fireCooldownTicks -= 1;
    if (this.muzzleFlashTicks > 0) this.muzzleFlashTicks -= 1;

    // Health recovery tick (wait 2.5s after last hit, then recover +1 HP every 1.0s)
    if (this.state !== 'RESPAWNING' && this.hp > 0 && this.hp < this.maxHp) {
      if (this.regenDelayTicks > 0) {
        this.regenDelayTicks -= 1;
      } else {
        this.regenStepTicks -= 1;
        if (this.regenStepTicks <= 0) {
          this.hp = Math.min(this.maxHp, this.hp + 1);
          this.regenStepTicks = 60;
        }
      }
    }

    if (this.victoryPose) {
      this.state = 'IDLE';
      this.aimDir = 'N';
      return 'CONTINUE';
    }

    if (this.state === 'RESPAWNING') {
      this.updateRespawning(fixedDt, level, camera, audio);
      return 'CONTINUE';
    }

    // Horizontal facing update
    if (input.moveX !== 0) {
      this.facing = input.moveX;
    }

    // Handle drop-through BEFORE buffering a jump so Down+Jump on one-way ledges never hops up
    const wantsDropThrough =
      this.grounded && this.onOneWay && input.moveY === 1 && input.jumpPressed;

    if (wantsDropThrough) {
      this.dropThroughTicks = PLAYER_CONFIG.dropThroughFrames;
      this.jumpBufferTicks = 0;
      this.grounded = false;
      this.onOneWay = false;
      this.bottomY += 2;
      this.vy = 20;
      audio.onDropThrough();
    } else if (input.jumpPressed) {
      this.jumpBufferTicks = PLAYER_CONFIG.jumpBufferFrames;
    } else if (this.jumpBufferTicks > 0) {
      this.jumpBufferTicks -= 1;
    }

    // Update water vs land movement state
    if (this.inWater && this.activeWater) {
      this.updateSwimming(fixedDt, input, this.activeWater, level, camera, audio);
    } else {
      this.updateGroundAndAir(fixedDt, input, level, camera, audio);
    }

    // Resolve 8-way aim direction respecting prone & swimming restrictions
    this.aimDir = this.resolveAimDirection(input);

    // Track light muzzle flash pulse flag for debug view
    if (input.fireHeld && this.fireCooldownTicks === 0) {
      this.fireCooldownTicks = PLAYER_CONFIG.debugFireIntervalFrames;
      this.muzzleFlashTicks = PLAYER_CONFIG.debugMuzzleFlashFrames;
    }

    // Check abyss death pit or falling below viewport floor
    if (this.checkAbyssDeath(level)) {
      this.lives = Math.max(0, this.lives - 1);
      camera.shake(4.5, 0.32);
      audio.onPlayerDeath();

      if (this.lives <= 0) {
        return 'GAME_OVER';
      }

      this.beginRespawn(level, camera);
      return 'CONTINUE';
    }

    return 'CONTINUE';
  }

  getSnapshot(): PlayerDebugSnapshot {
    const visualBounds = this.computeVisualBounds();
    const hurtbox = this.computeHurtbox(visualBounds);
    const origin = this.computeAimOrigin(visualBounds);
    const visible = this.computeVisibility();

    return {
      state: this.state,
      facing: this.facing,
      aimDir: this.aimDir,
      grounded: this.grounded,
      onOneWay: this.onOneWay,
      inWater: this.inWater,
      submergedDucking: this.submergedDucking,
      lives: this.lives,
      hp: this.hp,
      maxHp: this.maxHp,
      isRecovering: this.isRecovering,
      invincibleTicks: this.invincibleTicks,
      visible,
      dropThroughTicks: this.dropThroughTicks,
      jumpBufferTicks: this.jumpBufferTicks,
      firingActive: this.fireCooldownTicks > 0,
      muzzleFlashTicks: this.muzzleFlashTicks,
      visualBounds,
      hurtbox,
      aimOriginX: origin.x,
      aimOriginY: origin.y,
      vx: this.vx,
      vy: this.vy,
    };
  }

  private updateGroundAndAir(
    fixedDt: number,
    input: InputSnapshot,
    level: LevelData,
    camera: Camera,
    audio: AudioHooks,
  ): void {
    const isProne = this.grounded && input.moveY === 1 && input.moveX === 0;

    if (isProne) {
      this.vx = 0;
    } else if (this.grounded) {
      this.vx = input.moveX * PLAYER_CONFIG.runSpeed;
    } else {
      this.vx = input.moveX * PLAYER_CONFIG.airSpeed;
    }

    // Consume 4-frame jump buffer whenever grounded
    if (this.grounded && this.jumpBufferTicks > 0) {
      this.vy = PLAYER_CONFIG.jumpVelocity;
      this.grounded = false;
      this.onOneWay = false;
      this.jumpBufferTicks = 0;
      audio.onJump(false);
    }

    // Horizontal motion + solid wall collision
    this.moveHorizontalAndCollide(this.vx * fixedDt, level, camera);

    // Vertical motion + gravity
    const prevBottomY = this.bottomY;
    this.vy = Math.min(this.vy + PLAYER_CONFIG.gravity * fixedDt, PLAYER_CONFIG.maxFallSpeed);
    const nextBottomY = this.bottomY + this.vy * fixedDt;

    this.resolveVerticalCollision(prevBottomY, nextBottomY, level, audio);

    // Check entering a water trench
    if (this.waterReentryLockTicks === 0 && this.vy >= -20) {
      const water = this.findOverlappingWater(level);
      if (water) {
        this.inWater = true;
        this.activeWater = water;
        this.grounded = false;
        this.onOneWay = false;
        this.submergedDucking = false;
        this.waterDuckTicks = 0;
        this.vy = 0;
        this.bottomY = water.y + PLAYER_CONFIG.swimSubmergeOffsetY;
        this.state = 'SWIMMING';
        audio.onSplash();
        return;
      }
    }

    // Derive crisp action state
    if (!this.grounded) {
      this.state = this.vy < 0 ? 'JUMP' : 'FALL';
    } else if (isProne) {
      this.state = 'PRONE';
    } else if (Math.abs(this.vx) > 0.1) {
      this.state = 'RUN';
    } else {
      this.state = 'IDLE';
    }
  }

  private updateSwimming(
    fixedDt: number,
    input: InputSnapshot,
    water: WaterZone,
    level: LevelData,
    camera: Camera,
    audio: AudioHooks,
  ): void {
    // Handle brief underwater duck when holding Down
    if (input.moveY === 1) {
      if (!this.submergedDucking && this.waterDuckCooldownTicks === 0) {
        this.submergedDucking = true;
        this.waterDuckTicks = PLAYER_CONFIG.maxWaterDuckFrames;
        audio.onWaterDuck();
      } else if (this.submergedDucking) {
        this.waterDuckTicks -= 1;
        if (this.waterDuckTicks <= 0) {
          this.submergedDucking = false;
          this.waterDuckCooldownTicks = PLAYER_CONFIG.waterDuckCooldownFrames;
        }
      }
    } else {
      this.submergedDucking = false;
      this.waterDuckTicks = 0;
      this.waterDuckCooldownTicks = 0;
    }

    // Reduced horizontal swim speed (locked slightly when ducked underwater)
    this.vx = this.submergedDucking ? 0 : input.moveX * PLAYER_CONFIG.swimSpeed;
    this.moveHorizontalAndCollide(this.vx * fixedDt, level, camera);

    // Exit jump from water surface cleanly onto shoreline banks or overhead ledges
    if (this.jumpBufferTicks > 0) {
      this.inWater = false;
      this.activeWater = null;
      this.submergedDucking = false;
      this.waterDuckTicks = 0;
      this.waterReentryLockTicks = 10;
      this.jumpBufferTicks = 0;
      this.vy = PLAYER_CONFIG.waterExitJumpVelocity;
      this.grounded = false;
      this.onOneWay = false;
      this.state = 'JUMP';
      audio.onSplash();
      audio.onJump(true);
      return;
    }

    // Check if player swam horizontally past the edge of the water trench
    const stillInside = this.centerX >= water.x - 4 && this.centerX <= water.x + water.w + 4;
    if (!stillInside) {
      this.inWater = false;
      this.activeWater = null;
      this.submergedDucking = false;
      this.state = 'FALL';
      audio.onSplash();
      return;
    }

    this.vy = 0;
    const duckExtra = this.submergedDucking ? PLAYER_CONFIG.swimDuckExtraY : 0;
    this.bottomY = water.y + PLAYER_CONFIG.swimSubmergeOffsetY + duckExtra;
    this.state = 'SWIMMING';
  }

  private updateRespawning(
    fixedDt: number,
    level: LevelData,
    camera: Camera,
    audio: AudioHooks,
  ): void {
    if (!this.respawnDropActive) {
      this.respawnWaitTicks -= 1;
      if (this.respawnWaitTicks <= 0) {
        this.respawnTarget = this.selectSafeRespawnPoint(level, camera);
        this.centerX = clamp(
          this.respawnTarget.x,
          camera.leftEdge + 16,
          camera.rightEdge - 16,
        );
        this.bottomY = PLAYER_CONFIG.respawnDropStartY;
        this.vx = 0;
        this.vy = 40;
        this.invincibleTicks = PLAYER_CONFIG.invincibilityFrames;
        this.respawnDropActive = true;
      }
      return;
    }

    const prevBottomY = this.bottomY;
    this.vy = Math.min(this.vy + PLAYER_CONFIG.respawnGravity * fixedDt, 240);
    this.bottomY += this.vy * fixedDt;

    if (prevBottomY <= this.respawnTarget.y && this.bottomY >= this.respawnTarget.y) {
      this.bottomY = this.respawnTarget.y;
      this.vy = 0;
      this.grounded = true;
      this.onOneWay = level.oneWayLedges.some(
        (l) =>
          Math.abs(l.y - this.respawnTarget.y) <= 1 &&
          this.centerX >= l.x &&
          this.centerX <= l.x + l.w,
      );
      this.respawnDropActive = false;
      this.invincibleTicks = PLAYER_CONFIG.invincibilityFrames;
      this.state = 'IDLE';
      audio.onRespawn();
    }
  }

  private moveHorizontalAndCollide(deltaX: number, level: LevelData, camera: Camera): void {
    const hurtW = this.getCurrentHurtboxWidth();
    const halfHurtW = hurtW / 2;
    const height = this.getCurrentHurtboxHeight();

    this.centerX += deltaX;

    // Solid side-wall collision (bottomY - 1 avoids snagging on flush ground tops)
    const bodyTop = this.bottomY - height + 1;
    const bodyBottom = this.bottomY - 1;

    for (const solid of level.solids) {
      const overlapsY = bodyBottom > solid.y && bodyTop < solid.y + solid.h;
      if (!overlapsY) continue;

      const left = this.centerX - halfHurtW;
      const right = this.centerX + halfHurtW;

      if (right > solid.x && left < solid.x + solid.w) {
        if (deltaX > 0) {
          this.centerX = solid.x - halfHurtW;
        } else if (deltaX < 0) {
          this.centerX = solid.x + solid.w + halfHurtW;
        } else {
          const pushLeft = right - solid.x;
          const pushRight = solid.x + solid.w - left;
          this.centerX += pushLeft < pushRight ? -pushLeft : pushRight;
        }
        this.vx = 0;
      }
    }

    // Enforce left camera edge (cannot retreat off-screen) & right level/camera clamp
    const minX = camera.leftEdge + CAMERA_CONFIG.leftWallPadding + halfHurtW;
    const maxX = Math.min(camera.rightEdge, level.width) - CAMERA_CONFIG.rightWallPadding - halfHurtW;
    this.centerX = clamp(this.centerX, minX, maxX);
  }

  private resolveVerticalCollision(
    prevBottomY: number,
    nextBottomY: number,
    level: LevelData,
    audio: AudioHooks,
  ): void {
    const halfHurtW = this.getCurrentHurtboxWidth() / 2;
    const height = this.getCurrentHurtboxHeight();
    const left = this.centerX - halfHurtW;
    const right = this.centerX + halfHurtW;

    const wasGrounded = this.grounded;
    let landed = false;
    let landedOnOneWay = false;
    let bestFloorY = Number.POSITIVE_INFINITY;

    if (this.vy >= 0) {
      // Check solid ground tops
      for (const solid of level.solids) {
        if (right <= solid.x || left >= solid.x + solid.w) continue;
        if (prevBottomY <= solid.y + PLAYER_CONFIG.oneWayLandingEpsilon && nextBottomY >= solid.y) {
          if (solid.y < bestFloorY) {
            bestFloorY = solid.y;
            landed = true;
            landedOnOneWay = false;
          }
        }
      }

      // Check one-way ledges unless currently dropping through
      if (this.dropThroughTicks === 0) {
        for (const ledge of level.oneWayLedges) {
          if (right <= ledge.x || left >= ledge.x + ledge.w) continue;
          if (
            prevBottomY <= ledge.y + PLAYER_CONFIG.oneWayLandingEpsilon &&
            nextBottomY >= ledge.y
          ) {
            if (ledge.y < bestFloorY) {
              bestFloorY = ledge.y;
              landed = true;
              landedOnOneWay = true;
            }
          }
        }
      }

      if (landed) {
        this.bottomY = bestFloorY;
        this.vy = 0;
        this.grounded = true;
        this.onOneWay = landedOnOneWay;
        if (!wasGrounded) {
          audio.onLand(landedOnOneWay);
        }
        return;
      }

      this.bottomY = nextBottomY;
      this.grounded = false;
      this.onOneWay = false;
      return;
    }

    // Moving upward: check solid ceilings only (one-way ledges are passable from underneath)
    const nextTopY = nextBottomY - height;
    const prevTopY = prevBottomY - height;
    let hitCeiling = false;
    let bestCeilingBottom = Number.NEGATIVE_INFINITY;

    for (const solid of level.solids) {
      if (right <= solid.x || left >= solid.x + solid.w) continue;
      const solidBottom = solid.y + solid.h;
      if (prevTopY >= solidBottom - 2 && nextTopY <= solidBottom) {
        if (solidBottom > bestCeilingBottom) {
          bestCeilingBottom = solidBottom;
          hitCeiling = true;
        }
      }
    }

    if (hitCeiling) {
      this.bottomY = bestCeilingBottom + height;
      this.vy = 0;
    } else {
      this.bottomY = nextBottomY;
    }
    this.grounded = false;
    this.onOneWay = false;
  }

  private resolveAimDirection(input: InputSnapshot): AimDirection {
    // Prone locks aim horizontally along facing direction
    if (this.state === 'PRONE') {
      return this.facing === 1 ? 'E' : 'W';
    }

    // Swimming allows E, W, N, NE, NW (clamps downward directions to horizontal)
    if (this.state === 'SWIMMING') {
      if (input.aimDir === 'S') {
        return this.facing === 1 ? 'E' : 'W';
      }
      if (input.aimDir === 'SE') return 'E';
      if (input.aimDir === 'SW') return 'W';
      return input.aimDir;
    }

    // Standing / running / mid-air support all 8 directions (E, NE, N, NW, W, SW, S, SE)
    return input.aimDir;
  }

  private findOverlappingWater(level: LevelData): WaterZone | null {
    const hurtbox = this.computeHurtbox(this.computeVisualBounds());
    for (const water of level.waterZones) {
      if (
        this.centerX >= water.x &&
        this.centerX <= water.x + water.w &&
        hurtbox.y + hurtbox.h >= water.y + 4 &&
        hurtbox.y <= water.y + water.h
      ) {
        return water;
      }
    }
    return null;
  }

  private checkAbyssDeath(level: LevelData): boolean {
    const hurtbox = this.computeHurtbox(this.computeVisualBounds());
    for (const abyss of level.abyssZones) {
      if (rectsOverlap(hurtbox, abyss)) {
        return true;
      }
    }
    return this.bottomY - 8 > level.height + 16;
  }

  private beginRespawn(level: LevelData, camera: Camera): void {
    this.state = 'RESPAWNING';
    this.inWater = false;
    this.activeWater = null;
    this.submergedDucking = false;
    this.grounded = false;
    this.onOneWay = false;
    this.vx = 0;
    this.vy = 0;
    this.jumpBufferTicks = 0;
    this.dropThroughTicks = 0;
    this.muzzleFlashTicks = 0;
    this.hp = this.maxHp;
    this.regenDelayTicks = 0;
    this.regenStepTicks = 60;
    this.respawnWaitTicks = PLAYER_CONFIG.abyssRespawnDelayFrames;
    this.respawnDropActive = false;
    this.respawnTarget = this.selectSafeRespawnPoint(level, camera);
  }

  private selectSafeRespawnPoint(level: LevelData, camera: Camera): SpawnPoint {
    const minVisibleX = camera.leftEdge + 20;
    const maxVisibleX = camera.rightEdge - 20;
    const visibleCandidates = level.safeRespawnPoints.filter(
      (pt) => pt.x >= minVisibleX && pt.x <= maxVisibleX,
    );

    if (visibleCandidates.length > 0) {
      // Pick the leftmost visible safe point so the player can cleanly re-attempt the gap ahead
      return visibleCandidates.reduce((best, pt) => (pt.x < best.x ? pt : best));
    }

    // Fallback: closest safe point inside or near camera left edge
    return level.safeRespawnPoints.reduce((best, pt) => {
      const distBest = Math.abs(best.x - (camera.leftEdge + 48));
      const distPt = Math.abs(pt.x - (camera.leftEdge + 48));
      return distPt < distBest ? pt : best;
    }, level.playerSpawn);
  }

  private computeVisualBounds(): Rect {
    let w: number = PLAYER_CONFIG.standVisualWidth;
    let h: number = PLAYER_CONFIG.standVisualHeight;

    if (this.state === 'PRONE') {
      w = PLAYER_CONFIG.proneVisualWidth;
      h = PLAYER_CONFIG.proneVisualHeight;
    } else if (this.state === 'SWIMMING') {
      w = this.submergedDucking
        ? PLAYER_CONFIG.swimDuckVisualWidth
        : PLAYER_CONFIG.swimVisualWidth;
      h = this.submergedDucking
        ? PLAYER_CONFIG.swimDuckVisualHeight
        : PLAYER_CONFIG.swimVisualHeight;
    }

    return {
      x: this.centerX - w / 2,
      y: this.bottomY - h,
      w,
      h,
    };
  }

  private getCurrentHurtboxWidth(): number {
    const vw =
      this.state === 'PRONE'
        ? PLAYER_CONFIG.proneVisualWidth
        : PLAYER_CONFIG.standVisualWidth;
    return Math.round(vw * PLAYER_CONFIG.hurtboxWidthRatio);
  }

  private getCurrentHurtboxHeight(): number {
    if (this.state === 'PRONE') return PLAYER_CONFIG.proneHurtboxHeight;
    if (this.state === 'SWIMMING') {
      return this.submergedDucking
        ? PLAYER_CONFIG.swimDuckHurtboxHeight
        : PLAYER_CONFIG.swimHurtboxHeight;
    }
    return PLAYER_CONFIG.standHurtboxHeight;
  }

  private computeHurtbox(visual: Rect): Rect {
    const hw = Math.round(visual.w * PLAYER_CONFIG.hurtboxWidthRatio);
    const hh = this.getCurrentHurtboxHeight();
    return {
      x: this.centerX - hw / 2,
      y: this.bottomY - hh,
      w: hw,
      h: hh,
    };
  }

  private computeAimOrigin(visual: Rect): { x: number; y: number } {
    if (this.state === 'PRONE') {
      return {
        x: this.centerX + this.facing * 8,
        y: visual.y + 6,
      };
    }
    if (this.state === 'SWIMMING') {
      return {
        x: this.centerX + this.facing * 4,
        y: visual.y + 7,
      };
    }
    return {
      x: this.centerX + this.facing * 3,
      y: visual.y + 12,
    };
  }

  private computeVisibility(): boolean {
    if (this.state === 'RESPAWNING' && !this.respawnDropActive) {
      return false;
    }
    if (this.invincibleTicks > 0) {
      return Math.floor(this.invincibleTicks / PLAYER_CONFIG.blinkIntervalFrames) % 2 === 0;
    }
    return true;
  }
}
