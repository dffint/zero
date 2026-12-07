// src/rendering/core/render-loop.ts

export type FrameCallback = (deltaTimeMs: number, elapsedTimeMs: number) => void;

export class RenderLoop {
  private isRunning = false;
  private animFrameId: number | null = null;
  private lastTimeMs = 0;
  private startTimeMs = 0;
  private callback: FrameCallback;

  constructor(callback: FrameCallback) {
    this.callback = callback;
  }

  public start(): void {
    if (this.isRunning) return;
    this.isRunning = true;
    this.lastTimeMs = performance.now();
    this.startTimeMs = this.lastTimeMs;

    const tick = (currentTimeMs: number) => {
      if (!this.isRunning) return;
      const deltaTimeMs = Math.min(64, currentTimeMs - this.lastTimeMs);
      const elapsedTimeMs = currentTimeMs - this.startTimeMs;
      this.lastTimeMs = currentTimeMs;

      this.callback(deltaTimeMs, elapsedTimeMs);
      this.animFrameId = requestAnimationFrame(tick);
    };

    this.animFrameId = requestAnimationFrame(tick);
  }

  public stop(): void {
    this.isRunning = false;
    if (this.animFrameId !== null) {
      cancelAnimationFrame(this.animFrameId);
      this.animFrameId = null;
    }
  }

  public get running(): boolean {
    return this.isRunning;
  }
}
