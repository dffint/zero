import type { DungeonBus } from "../bus";
import type { DungeonRepository } from "../db/queries";

export class TeamRoster extends HTMLElement {
  private repo!: DungeonRepository;
  private bus!: DungeonBus;

  init(repo: DungeonRepository, bus: DungeonBus) {
    this.repo = repo;
    this.bus = bus;
    this.bus.addEventListener("state-changed", () => void this.refresh());
  }

  async refresh() {
    if (!this.repo) return;
    const roster = await this.repo.getTeamRoster();
    this.innerHTML = "";

    for (const hero of roster) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.dataset.heroId = hero.id;
      if (hero.isActive) btn.setAttribute("aria-pressed", "true");

      btn.innerHTML = `
        <strong>${hero.name}</strong>
        <span>${hero.zoneName} • HP ${hero.hp}/${hero.maxHp}</span>
      `;

      btn.onclick = () => {
        if (!hero.isActive) {
          this.repo.setActiveHero(hero.id);
        }
      };
      this.appendChild(btn);
    }
  }
}
