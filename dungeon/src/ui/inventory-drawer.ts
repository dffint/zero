import type { DungeonBus } from "../bus";
import type { DungeonRepository } from "../db/queries";

export class InventoryDrawer extends HTMLElement {
  private repo!: DungeonRepository;
  private bus!: DungeonBus;

  init(repo: DungeonRepository, bus: DungeonBus) {
    this.repo = repo;
    this.bus = bus;
    this.bus.addEventListener("state-changed", () => void this.refresh());
  }

  async refresh() {
    if (!this.repo) return;
    const [items, roomState] = await Promise.all([
      this.repo.getInventory(),
      this.repo.getRoomState(),
    ]);
    const actorId = this.repo.getActiveHeroId();
    const teammates = roomState.teammates ?? [];
    const isOpen = this.hasAttribute("open");

    this.innerHTML = "";

    const toggleBtn = document.createElement("button");
    toggleBtn.type = "button";
    toggleBtn.textContent = isOpen ? `✕ Bag (${items.length})` : `🎒 Bag (${items.length})`;
    toggleBtn.onclick = () => {
      if (this.hasAttribute("open")) this.removeAttribute("open");
      else this.setAttribute("open", "");
      void this.refresh();
    };
    this.appendChild(toggleBtn);

    const list = document.createElement("ul");
    if (items.length === 0) {
      const empty = document.createElement("li");
      empty.textContent = "Empty";
      list.appendChild(empty);
    } else {
      for (const item of items) {
        const li = document.createElement("li");

        const label = document.createElement("span");
        label.textContent = `${item.name} `;
        li.appendChild(label);

        // DROP Command
        const dropBtn = document.createElement("button");
        dropBtn.type = "button";
        dropBtn.textContent = "Drop";
        dropBtn.onclick = () =>
          void this.repo.executeCommand({
            type: "DROP",
            label: `Drop ${item.name}`,
            actorId,
            targetId: item.id,
          });
        li.appendChild(dropBtn);

        // TRADE Commands for each teammate
        for (const ally of teammates) {
          const giveBtn = document.createElement("button");
          giveBtn.type = "button";
          giveBtn.textContent = `Give → ${ally.name}`;
          giveBtn.onclick = () =>
            void this.repo.executeCommand({
              type: "TRADE",
              label: `Give → ${ally.name}`,
              actorId,
              targetId: item.id,
              payload: { recipientId: ally.id },
            });
          li.appendChild(giveBtn);
        }

        list.appendChild(li);
      }
    }
    this.appendChild(list);
  }
}
