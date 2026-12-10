export interface StateChangeDetail {
  reason: string;
  moveDir?: { dx: number; dy: number };
  actorId?: string;
  summary?: string;
}

export class DungeonBus extends EventTarget {
  emitStateChanged(
    reason: string,
    extra?: { moveDir?: { dx: number; dy: number }; actorId?: string; summary?: string }
  ) {
    this.dispatchEvent(
      new CustomEvent<StateChangeDetail>("state-changed", {
        detail: { reason, ...extra },
      })
    );
  }

  emitCameraTurn(deltaYaw: number) {
    this.dispatchEvent(
      new CustomEvent<{ deltaYaw: number }>("camera-turn", {
        detail: { deltaYaw },
      })
    );
  }

  emitCameraHeading(yaw: number) {
    this.dispatchEvent(
      new CustomEvent<{ yaw: number }>("camera-heading", {
        detail: { yaw },
      })
    );
  }
}
