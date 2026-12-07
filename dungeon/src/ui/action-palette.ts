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

    // Render command buttons
    for (const cmd of state.commands ?? []) {
      const btn = document.createElement("button");
      btn.textContent = cmd.label;
      if (cmd.disabled) {
        btn.disabled = true;
        btn.dataset.locked = "true";
      } else {
        btn.onclick = () => this.runAction(() => this.repo.executeCommand(cmd));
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
  }
}
