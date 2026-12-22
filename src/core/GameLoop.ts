import { FIXED_DT, MAX_FRAME_DELTA, MAX_SUBSTEPS_PER_FRAME } from './Config';

export interface LoopCallbacks {
  /** Called at a strictly fixed 60Hz interval with fixedDt === 1/60s. */
  fixedUpdate: (fixedDt: number, tick: number) => void;
  /** Called once per animation frame after fixed ticks complete. */
  render: (interpolationAlpha: number) => void;
}

export interface LoopMetrics {
  fps: number;
  ticksPerSecond: number;
  tickCount: number;
  lastFrameDeltaMs: number;
  accumulatorMs: number;
}

/**
 * Deterministic accumulator-based fixed-timestep game loop locked to 60Hz.
 * Identical physics execute on 60Hz, 120Hz, 144Hz, or variable refresh displays.
 */
export class GameLoop {
  private readonly callbacks: LoopCallbacks;
  private rafId: number | null = null;
  private running = false;
  private lastTimestampMs = 0;
  private accumulator = 0;
  private tickCount = 0;

  // Lightweight rolling telemetry sampled once every 500ms
  private sampleElapsed = 0;
  private sampleFrames = 0;
  private sampleTicks = 0;
  private fps = 60;
  private ticksPerSecond = 60;
  private lastFrameDeltaMs = 16.67;

  constructor(callbacks: LoopCallbacks) {
    this.callbacks = callbacks;
  }

  start(): void {
    if (this.running) {
      return;
    }
    this.running = true;
    this.lastTimestampMs = performance.now();
    this.accumulator = 0;
    this.rafId = requestAnimationFrame(this.frame);
  }

  stop(): void {
    if (!this.running) {
      return;
    }
    this.running = false;
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }

  resetTiming(): void {
    this.accumulator = 0;
    this.lastTimestampMs = performance.now();
  }

  getMetrics(): LoopMetrics {
    return {
      fps: this.fps,
      ticksPerSecond: this.ticksPerSecond,
      tickCount: this.tickCount,
      lastFrameDeltaMs: this.lastFrameDeltaMs,
      accumulatorMs: this.accumulator * 1000,
    };
  }

  private readonly frame = (timestampMs: number): void => {
    if (!this.running) {
      return;
    }

    const rawDeltaSec = Math.max(0, (timestampMs - this.lastTimestampMs) / 1000);
    this.lastTimestampMs = timestampMs;

    const clampedDeltaSec = Math.min(rawDeltaSec, MAX_FRAME_DELTA);
    this.lastFrameDeltaMs = rawDeltaSec * 1000;
    this.accumulator += clampedDeltaSec;

    let steps = 0;
    while (this.accumulator >= FIXED_DT && steps < MAX_SUBSTEPS_PER_FRAME) {
      this.tickCount += 1;
      this.callbacks.fixedUpdate(FIXED_DT, this.tickCount);
      this.accumulator -= FIXED_DT;
      steps += 1;
      this.sampleTicks += 1;
    }

    // Prevent runaway backlog if a tab was backgrounded under heavy throttling.
    if (steps === MAX_SUBSTEPS_PER_FRAME && this.accumulator >= FIXED_DT) {
      this.accumulator = 0;
    }

    const alpha = Math.max(0, Math.min(1, this.accumulator / FIXED_DT));
    this.callbacks.render(alpha);

    this.sampleFrames += 1;
    this.sampleElapsed += rawDeltaSec;
    if (this.sampleElapsed >= 0.5) {
      this.fps = Math.round(this.sampleFrames / this.sampleElapsed);
      this.ticksPerSecond = Math.round(this.sampleTicks / this.sampleElapsed);
      this.sampleElapsed = 0;
      this.sampleFrames = 0;
      this.sampleTicks = 0;
    }

    this.rafId = requestAnimationFrame(this.frame);
  };
}
