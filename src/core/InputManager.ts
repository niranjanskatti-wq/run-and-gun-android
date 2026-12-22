import { aimDirectionFromAxes, type AimDirection, type Facing } from '../entities/EntityTypes';
import { INPUT_CONFIG } from './Config';

export type TouchButton = 'fire' | 'jump' | 'pause' | 'confirm';
export type InputDevice = 'keyboard' | 'touch' | 'gamepad';

export interface InputSnapshot {
  readonly moveX: -1 | 0 | 1;
  readonly moveY: -1 | 0 | 1;
  readonly aimDir: AimDirection;
  readonly fireHeld: boolean;
  readonly firePressed: boolean;
  readonly jumpHeld: boolean;
  readonly jumpPressed: boolean;
  readonly pausePressed: boolean;
  readonly confirmPressed: boolean;
  readonly activeDevice: InputDevice;
  readonly gamepadConnected: boolean;
}

const KEY_CODES = {
  left: ['ArrowLeft', 'KeyA'],
  right: ['ArrowRight', 'KeyD'],
  up: ['ArrowUp', 'KeyW'],
  down: ['ArrowDown', 'KeyS'],
  fire: ['KeyJ', 'KeyZ'],
  jump: ['KeyK', 'KeyX', 'Space'],
  pause: ['Escape', 'KeyP'],
  confirm: ['Enter', 'Space'],
} as const;

const PREVENT_DEFAULT_CODES = new Set<string>([
  'ArrowLeft',
  'ArrowRight',
  'ArrowUp',
  'ArrowDown',
  'Space',
]);

/**
 * Unified input abstraction for Keyboard, Phase 4 Multi-Touch controls, and Standard Gamepad API.
 * Edge events (`*Pressed`) are latched between 60Hz ticks so rapid taps are never dropped.
 */
export class InputManager {
  private readonly target: Window;
  private readonly heldCodes = new Set<string>();

  // Multi-touch state populated by Phase 4 virtual joystick & buttons
  private touchAxisX = 0;
  private touchAxisY = 0;
  private touchAimOverride: AimDirection | null = null;
  private readonly touchButtons: Record<TouchButton, boolean> = {
    fire: false,
    jump: false,
    pause: false,
    confirm: false,
  };

  // Previous tick states for edge detection
  private prevFireHeld = false;
  private prevJumpHeld = false;
  private prevPauseHeld = false;
  private prevConfirmHeld = false;

  // Latched edges guaranteed to survive until next fixed tick consumes them
  private latchedFirePressed = false;
  private latchedJumpPressed = false;
  private latchedPausePressed = false;
  private latchedConfirmPressed = false;

  // Last non-neutral facing so neutral aim stays consistent
  private lastFacing: Facing = 1;
  private activeDevice: InputDevice = 'keyboard';
  private gamepadConnected = false;

  constructor(target: Window = window) {
    this.target = target;
    this.target.addEventListener('keydown', this.onKeyDown, { passive: false });
    this.target.addEventListener('keyup', this.onKeyUp);
    this.target.addEventListener('blur', this.onBlur);
    this.target.addEventListener('gamepadconnected', this.onGamepadConnected);
    this.target.addEventListener('gamepaddisconnected', this.onGamepadDisconnected);
  }

  destroy(): void {
    this.target.removeEventListener('keydown', this.onKeyDown);
    this.target.removeEventListener('keyup', this.onKeyUp);
    this.target.removeEventListener('blur', this.onBlur);
    this.target.removeEventListener('gamepadconnected', this.onGamepadConnected);
    this.target.removeEventListener('gamepaddisconnected', this.onGamepadDisconnected);
  }

  /**
   * Phase 4 hook: feed normalized analog or digital joystick axes in range [-1, 1].
   */
  setTouchAxis(x: number, y: number): void {
    this.touchAxisX = Math.max(-1, Math.min(1, x));
    this.touchAxisY = Math.max(-1, Math.min(1, y));
    if (Math.hypot(this.touchAxisX, this.touchAxisY) > INPUT_CONFIG.stickDeadzone) {
      this.activeDevice = 'touch';
    }
  }

  /**
   * Phase 4 hook: optionally force an explicit 8-way aim direction from touch controls.
   */
  setTouchAimOverride(dir: AimDirection | null): void {
    this.touchAimOverride = dir;
    if (dir !== null) {
      this.activeDevice = 'touch';
    }
  }

  /**
   * Phase 4 hook: set virtual button pressed state directly.
   */
  setTouchButton(button: TouchButton, pressed: boolean): void {
    const wasPressed = this.touchButtons[button];
    this.touchButtons[button] = pressed;
    if (pressed && !wasPressed) {
      this.activeDevice = 'touch';
      if (button === 'fire') this.latchedFirePressed = true;
      if (button === 'jump') this.latchedJumpPressed = true;
      if (button === 'pause') this.latchedPausePressed = true;
      if (button === 'confirm') this.latchedConfirmPressed = true;
    }
  }

  /**
   * Phase 4 hook: clear all virtual touch input (e.g. on blur, pause, or touch cancel).
   */
  clearTouchInput(): void {
    this.touchAxisX = 0;
    this.touchAxisY = 0;
    this.touchAimOverride = null;
    this.touchButtons.fire = false;
    this.touchButtons.jump = false;
    this.touchButtons.pause = false;
    this.touchButtons.confirm = false;
  }

  /**
   * Clears latched edge triggers without resetting held keys (used on state transitions).
   */
  consumeEdges(): void {
    this.latchedFirePressed = false;
    this.latchedJumpPressed = false;
    this.latchedPausePressed = false;
    this.latchedConfirmPressed = false;
    const held = this.readCombinedButtons();
    this.prevFireHeld = held.fire;
    this.prevJumpHeld = held.jump;
    this.prevPauseHeld = held.pause;
    this.prevConfirmHeld = held.confirm;
  }

  /**
   * Samples Keyboard + Touch + Gamepad and produces an immutable snapshot for one 60Hz tick.
   */
  sample(currentFacing: Facing): InputSnapshot {
    this.lastFacing = currentFacing;

    const gamepad = this.readGamepad();
    this.gamepadConnected = gamepad.connected;

    // Combine axes across keyboard, touch, and gamepad
    const kbX = (this.isAnyKeyHeld(KEY_CODES.right) ? 1 : 0) - (this.isAnyKeyHeld(KEY_CODES.left) ? 1 : 0);
    const kbY = (this.isAnyKeyHeld(KEY_CODES.down) ? 1 : 0) - (this.isAnyKeyHeld(KEY_CODES.up) ? 1 : 0);

    const touchX = this.axisToDigital(this.touchAxisX, this.touchAxisY, 'x');
    const touchY = this.axisToDigital(this.touchAxisX, this.touchAxisY, 'y');

    let moveX: -1 | 0 | 1 = 0;
    let moveY: -1 | 0 | 1 = 0;

    if (kbX !== 0 || kbY !== 0) {
      moveX = kbX as -1 | 0 | 1;
      moveY = kbY as -1 | 0 | 1;
    } else if (touchX !== 0 || touchY !== 0) {
      moveX = touchX;
      moveY = touchY;
    } else if (gamepad.moveX !== 0 || gamepad.moveY !== 0) {
      moveX = gamepad.moveX;
      moveY = gamepad.moveY;
      this.activeDevice = 'gamepad';
    }

    if (moveX !== 0) {
      this.lastFacing = moveX;
    }

    const aimDir =
      this.touchAimOverride !== null
        ? this.touchAimOverride
        : aimDirectionFromAxes(moveX, moveY, this.lastFacing);

    const held = this.readCombinedButtons(gamepad);

    const firePressed = this.latchedFirePressed || (held.fire && !this.prevFireHeld);
    const jumpPressed = this.latchedJumpPressed || (held.jump && !this.prevJumpHeld);
    const pausePressed = this.latchedPausePressed || (held.pause && !this.prevPauseHeld);
    const confirmPressed = this.latchedConfirmPressed || (held.confirm && !this.prevConfirmHeld);

    this.prevFireHeld = held.fire;
    this.prevJumpHeld = held.jump;
    this.prevPauseHeld = held.pause;
    this.prevConfirmHeld = held.confirm;

    this.latchedFirePressed = false;
    this.latchedJumpPressed = false;
    this.latchedPausePressed = false;
    this.latchedConfirmPressed = false;

    return {
      moveX,
      moveY,
      aimDir,
      fireHeld: held.fire,
      firePressed,
      jumpHeld: held.jump,
      jumpPressed,
      pausePressed,
      confirmPressed,
      activeDevice: this.activeDevice,
      gamepadConnected: this.gamepadConnected,
    };
  }

  private isAnyKeyHeld(codes: readonly string[]): boolean {
    for (const code of codes) {
      if (this.heldCodes.has(code)) {
        return true;
      }
    }
    return false;
  }

  private readCombinedButtons(gamepad?: GamepadState): {
    fire: boolean;
    jump: boolean;
    pause: boolean;
    confirm: boolean;
  } {
    const gp = gamepad ?? this.readGamepad();
    return {
      fire: this.isAnyKeyHeld(KEY_CODES.fire) || this.touchButtons.fire || gp.fire,
      jump: this.isAnyKeyHeld(KEY_CODES.jump) || this.touchButtons.jump || gp.jump,
      pause: this.isAnyKeyHeld(KEY_CODES.pause) || this.touchButtons.pause || gp.pause,
      confirm: this.isAnyKeyHeld(KEY_CODES.confirm) || this.touchButtons.confirm || gp.confirm,
    };
  }

  private axisToDigital(rawX: number, rawY: number, axis: 'x' | 'y'): -1 | 0 | 1 {
    const mag = Math.hypot(rawX, rawY);
    if (mag < INPUT_CONFIG.stickDeadzone) {
      return 0;
    }
    const nx = rawX / Math.max(mag, 1e-6);
    const ny = rawY / Math.max(mag, 1e-6);
    const val = axis === 'x' ? nx : ny;
    if (val <= -INPUT_CONFIG.axisThreshold) return -1;
    if (val >= INPUT_CONFIG.axisThreshold) return 1;
    return 0;
  }

  private readGamepad(): GamepadState {
    if (typeof navigator === 'undefined' || typeof navigator.getGamepads !== 'function') {
      return EMPTY_GAMEPAD_STATE;
    }
    const pads = navigator.getGamepads();
    let pad: Gamepad | null = null;
    for (const candidate of pads) {
      if (candidate && candidate.connected) {
        pad = candidate;
        break;
      }
    }
    if (!pad) {
      return EMPTY_GAMEPAD_STATE;
    }

    const dpadLeft = pad.buttons[14]?.pressed ?? false;
    const dpadRight = pad.buttons[15]?.pressed ?? false;
    const dpadUp = pad.buttons[12]?.pressed ?? false;
    const dpadDown = pad.buttons[13]?.pressed ?? false;

    const dpadX = (dpadRight ? 1 : 0) - (dpadLeft ? 1 : 0);
    const dpadY = (dpadDown ? 1 : 0) - (dpadUp ? 1 : 0);

    const stickX = this.axisToDigital(pad.axes[0] ?? 0, pad.axes[1] ?? 0, 'x');
    const stickY = this.axisToDigital(pad.axes[0] ?? 0, pad.axes[1] ?? 0, 'y');

    const moveX = (dpadX !== 0 ? dpadX : stickX) as -1 | 0 | 1;
    const moveY = (dpadY !== 0 ? dpadY : stickY) as -1 | 0 | 1;

    // Standard Gamepad layout: 0 = A/Cross (Jump), 1 = B/Circle or 2 = X/Square (Fire), 9 = Start (Pause/Confirm)
    const jump = pad.buttons[0]?.pressed ?? false;
    const fire = (pad.buttons[2]?.pressed ?? false) || (pad.buttons[1]?.pressed ?? false);
    const pause = pad.buttons[9]?.pressed ?? false;
    const confirm = pause || jump;

    if (jump || fire || pause) {
      this.activeDevice = 'gamepad';
    }

    return {
      connected: true,
      moveX,
      moveY,
      fire,
      jump,
      pause,
      confirm,
    };
  }

  private readonly onKeyDown = (event: KeyboardEvent): void => {
    if (PREVENT_DEFAULT_CODES.has(event.code)) {
      event.preventDefault();
    }

    const isFreshPress = !this.heldCodes.has(event.code);
    this.heldCodes.add(event.code);
    this.activeDevice = 'keyboard';

    if (!isFreshPress || event.repeat) {
      return;
    }

    if ((KEY_CODES.fire as readonly string[]).includes(event.code)) {
      this.latchedFirePressed = true;
    }
    if ((KEY_CODES.jump as readonly string[]).includes(event.code)) {
      this.latchedJumpPressed = true;
    }
    if ((KEY_CODES.pause as readonly string[]).includes(event.code)) {
      this.latchedPausePressed = true;
    }
    if ((KEY_CODES.confirm as readonly string[]).includes(event.code)) {
      this.latchedConfirmPressed = true;
    }
  };

  private readonly onKeyUp = (event: KeyboardEvent): void => {
    this.heldCodes.delete(event.code);
  };

  private readonly onBlur = (): void => {
    this.heldCodes.clear();
    this.clearTouchInput();
    this.consumeEdges();
  };

  private readonly onGamepadConnected = (): void => {
    this.gamepadConnected = true;
    this.activeDevice = 'gamepad';
  };

  private readonly onGamepadDisconnected = (): void => {
    this.gamepadConnected = false;
  };
}

interface GamepadState {
  readonly connected: boolean;
  readonly moveX: -1 | 0 | 1;
  readonly moveY: -1 | 0 | 1;
  readonly fire: boolean;
  readonly jump: boolean;
  readonly pause: boolean;
  readonly confirm: boolean;
}

const EMPTY_GAMEPAD_STATE: GamepadState = {
  connected: false,
  moveX: 0,
  moveY: 0,
  fire: false,
  jump: false,
  pause: false,
  confirm: false,
};
