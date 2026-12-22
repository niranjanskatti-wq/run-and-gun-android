export type GameState =
  | 'TITLE'
  | 'STAGE_INTRO'
  | 'PLAYING'
  | 'PAUSED'
  | 'BOSS_CLEAR'
  | 'GAME_OVER';

export interface StateChangeEvent {
  previous: GameState;
  next: GameState;
}

export type StateChangeListener = (event: StateChangeEvent) => void;

const ALLOWED_TRANSITIONS: Record<GameState, readonly GameState[]> = {
  TITLE: ['STAGE_INTRO', 'PLAYING'],
  STAGE_INTRO: ['PLAYING', 'PAUSED', 'TITLE'],
  PLAYING: ['PAUSED', 'BOSS_CLEAR', 'GAME_OVER', 'TITLE', 'STAGE_INTRO'],
  PAUSED: ['PLAYING', 'STAGE_INTRO', 'TITLE'],
  BOSS_CLEAR: ['TITLE', 'STAGE_INTRO', 'PLAYING'],
  GAME_OVER: ['TITLE', 'STAGE_INTRO', 'PLAYING'],
};

/**
 * Finite state machine governing high-level game flow with explicit transition guards.
 */
export class GameStateMachine {
  private currentState: GameState;
  private previousState: GameState;
  private stateElapsedTicks = 0;
  private readonly listeners = new Set<StateChangeListener>();

  constructor(initialState: GameState = 'TITLE') {
    this.currentState = initialState;
    this.previousState = initialState;
  }

  get state(): GameState {
    return this.currentState;
  }

  get previous(): GameState {
    return this.previousState;
  }

  get elapsedTicks(): number {
    return this.stateElapsedTicks;
  }

  is(state: GameState): boolean {
    return this.currentState === state;
  }

  canTransition(next: GameState): boolean {
    if (next === this.currentState) {
      return false;
    }
    return ALLOWED_TRANSITIONS[this.currentState].includes(next);
  }

  transition(next: GameState): boolean {
    if (!this.canTransition(next)) {
      return false;
    }
    const previous = this.currentState;
    this.previousState = previous;
    this.currentState = next;
    this.stateElapsedTicks = 0;
    for (const listener of this.listeners) {
      listener({ previous, next });
    }
    return true;
  }

  tick(): void {
    this.stateElapsedTicks += 1;
  }

  subscribe(listener: StateChangeListener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }
}
