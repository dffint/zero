export interface StateChangeDetail {
  reason: string;
  moveDir?: { dx: number; dy: number };
}

export class DungeonBus extends EventTarget {
  emitStateChanged(reason: string, moveDir?: { dx: number; dy: number }) {
    this.dispatchEvent(
      new CustomEvent<StateChangeDetail>("state-changed", {
        detail: { reason, moveDir },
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
}
