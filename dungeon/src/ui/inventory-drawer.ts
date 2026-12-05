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
    const items = await this.repo.getInventory();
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
        li.textContent = item.name;
        list.appendChild(li);
      }
    }
    this.appendChild(list);
  }
}
