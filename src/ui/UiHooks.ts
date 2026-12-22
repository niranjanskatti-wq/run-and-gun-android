import type { GameState } from '../core/GameStateMachine';
import type { PlayerDebugSnapshot } from '../entities/EntityTypes';

export interface UiSnapshot {
  gameState: GameState;
  lives: number;
  fps: number;
  ticksPerSecond: number;
  cameraX: number;
  bossLocked: boolean;
  player: PlayerDebugSnapshot;
}

/**
 * Phase 4 UI Hook interface.
 * Decouples simulation from Android HUD, medals, pause modal, and virtual arcade button chrome.
 */
export interface UiHooks {
  onStateChange(previous: GameState, next: GameState): void;
  onLivesChange(lives: number): void;
  onSnapshot(snapshot: UiSnapshot): void;
  onBossLock(): void;
}

export function createNoopUiHooks(): UiHooks {
  const noop = (): void => {
    // Intentionally no DOM HUD chrome until Phase 4 UI integration.
  };
  return {
    onStateChange: noop,
    onLivesChange: noop,
    onSnapshot: noop,
    onBossLock: noop,
  };
}
