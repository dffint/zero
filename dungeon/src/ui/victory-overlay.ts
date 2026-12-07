import type { DungeonBus } from "../bus";
import type { DungeonRepository } from "../db/queries";

export class VictoryOverlay extends HTMLElement {
  private repo!: DungeonRepository;
  private bus!: DungeonBus;
  private onNextFloor?: () => void;

  init(repo: DungeonRepository, bus: DungeonBus, onNextFloor?: () => void) {
    this.repo = repo;
    this.bus = bus;
    this.onNextFloor = onNextFloor;
    this.bus.addEventListener("state-changed", () => void this.refresh());
  }

  async refresh() {
    if (!this.repo) return;
    const escaped = await this.repo.checkLevelEscaped();

    if (!escaped) {
      this.removeAttribute("open");
      this.innerHTML = "";
      return;
    }

    const roster = await this.repo.getTeamRoster();
    this.setAttribute("open", "");

    const heroList = roster
      .map((h) => `<li><strong>${h.name}</strong> ${h.role ? `(${h.role})` : ""} — ${h.hp}/${h.maxHp} HP</li>`)
      .join("");

    this.innerHTML = `
      <div class="victory-card">
        <h2>🏆 Party Escaped!</h2>
        <p>All teammates reached the Exit Sanctum together.</p>
        <ul>${heroList}</ul>
        <button type="button" id="next-floor-btn">Descend to Next Floor →</button>
      </div>
    `;

    const btn = this.querySelector<HTMLButtonElement>("#next-floor-btn");
    if (btn && this.onNextFloor) {
      btn.onclick = () => this.onNextFloor!();
    }
  }
}
