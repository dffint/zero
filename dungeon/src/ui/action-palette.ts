import type { DungeonBus } from "../bus";
import type { DungeonRepository, RoomExit } from "../db/queries";

function deltaToCardinal(dx: number, dy: number): string {
  if (dx === 0 && dy === -1) return "North";
  if (dx === 1 && dy === 0) return "East";
  if (dx === 0 && dy === 1) return "South";
  if (dx === -1 && dy === 0) return "West";
  return `(${dx},${dy})`;
}

export class ActionPalette extends HTMLElement {
  private repo!: DungeonRepository;
  private bus!: DungeonBus;
  private busy = false;

  init(repo: DungeonRepository, bus: DungeonBus) {
    this.repo = repo;
    this.bus = bus;
    this.bus.addEventListener("state-changed", () => {
      void this.refresh();
    });
  }

  private setBusy(state: boolean) {
    this.busy = state;
    for (const btn of this.querySelectorAll("button")) {
      if (!btn.dataset.locked) {
        btn.disabled = state;
      }
    }
  }

  private async runAction(fn: () => Promise<void>) {
    if (this.busy) return;
    this.setBusy(true);
    try {
      await fn();
    } finally {
      this.setBusy(false);
    }
  }

  async refresh() {
    if (!this.repo) return;
    const state = await this.repo.getRoomState();

    this.innerHTML = "";

    const header = document.createElement("h3");
    header.textContent = `${state.zone.name} (${state.zone.x}, ${state.zone.y})`;
    this.appendChild(header);

    const hasKey = (state.inventory ?? []).some((i) => i.kind === "item");

    // 1. Render Exit Actions
    for (const exit of state.exits) {
      const btn = document.createElement("button");
      const dir = deltaToCardinal(exit.dx, exit.dy);

      if (exit.locked) {
        if (hasKey) {
          btn.textContent = `Unlock ${dir}`;
          btn.onclick = () => this.runAction(() => this.repo.unlockExit(exit.targetId));
        } else {
          btn.textContent = `Move ${dir} [Locked]`;
          btn.disabled = true;
          btn.dataset.locked = "true";
        }
      } else {
        btn.textContent = `Move ${dir} (${exit.type})`;
        btn.onclick = () =>
          this.runAction(() =>
            this.repo.movePlayer(exit.targetId, { dx: exit.dx, dy: exit.dy })
          );
      }
      this.appendChild(btn);
    }

    // Camera Turn Controls
    const turnLeftBtn = document.createElement("button");
    turnLeftBtn.textContent = "↺ Turn Left";
    turnLeftBtn.onclick = () => this.bus.emitCameraTurn(Math.PI / 2);

    const turnRightBtn = document.createElement("button");
    turnRightBtn.textContent = "↻ Turn Right";
    turnRightBtn.onclick = () => this.bus.emitCameraTurn(-Math.PI / 2);

    this.appendChild(turnLeftBtn);
    this.appendChild(turnRightBtn);

    // 2. Render Entity Interaction Actions
    for (const entity of state.entities) {
      const btn = document.createElement("button");
      if (entity.kind === "item") {
        btn.textContent = `Take: ${entity.name}`;
        btn.onclick = () => this.runAction(() => this.repo.takeItem(entity.id));
      } else {
        btn.textContent = `Interact: ${entity.name} (${entity.state})`;
        btn.onclick = () => this.runAction(() => this.repo.interactEntity(entity.id));
      }
      this.appendChild(btn);
    }
  }
}
