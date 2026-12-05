export type DungeonEventMap = {
  "state-changed": CustomEvent<{ reason: string }>;
};

export class DungeonBus extends EventTarget {
  emitStateChanged(reason: string) {
    this.dispatchEvent(new CustomEvent("state-changed", { detail: { reason } }));
  }
}
