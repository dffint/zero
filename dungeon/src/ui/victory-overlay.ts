import type { DungeonBus, StateChangeDetail } from "../bus";
import type { DungeonRepository } from "../db/queries";

export class VictoryOverlay extends HTMLElement {
  private repo!: DungeonRepository;
  private bus!: DungeonBus;
  private onNextFloor?: () => void;
  private dismissed = false;

  private onKeyDown = (e: KeyboardEvent) => {
    if (e.key === "Escape" && this.hasAttribute("open")) {
      this.dismiss();
    }
  };

  connectedCallback() {
    window.addEventListener("keydown", this.onKeyDown);
  }

  disconnectedCallback() {
    window.removeEventListener("keydown", this.onKeyDown);
  }

  init(repo: DungeonRepository, bus: DungeonBus, onNextFloor?: () => void) {
    this.repo = repo;
    this.bus = bus;
    this.onNextFloor = onNextFloor;

    this.bus.addEventListener("state-changed", (e: Event) => {
      const detail = (e as CustomEvent<StateChangeDetail>).detail;
      if (detail?.reason === "level-loaded") {
        this.dismissed = false;
      }
      void this.refresh();
    });

    this.onclick = (e) => {
      if (e.target === this) {
        this.dismiss();
      }
    };
  }

  dismiss() {
    this.dismissed = true;
    this.removeAttribute("open");
  }

  async refresh() {
    if (!this.repo) return;
    const escaped = await this.repo.checkLevelEscaped();

    if (!escaped) {
      this.dismissed = false;
      this.removeAttribute("open");
      this.innerHTML = "";
      return;
    }

    if (this.dismissed) {
      return;
    }

    const roster = await this.repo.getTeamRoster();
    this.setAttribute("open", "");

    const heroList = roster
      .map((h) => `<li><strong>${h.name}</strong> ${h.role ? `(${h.role})` : ""} — ${h.hp}/${h.maxHp} HP</li>`)
      .join("");

    this.innerHTML = `
      <div class="victory-card">
        <button type="button" class="close-btn" id="close-victory-btn" aria-label="Close modal">✕</button>
        <h2>🏆 Party Escaped!</h2>
        <p>All teammates reached the Exit Sanctum together.</p>
        <ul>${heroList}</ul>
        <button type="button" id="next-floor-btn">Descend to Next Floor →</button>
      </div>
    `;

    const closeBtn = this.querySelector<HTMLButtonElement>("#close-victory-btn");
    if (closeBtn) {
      closeBtn.onclick = (e) => {
        e.stopPropagation();
        this.dismiss();
      };
    }

    const nextBtn = this.querySelector<HTMLButtonElement>("#next-floor-btn");
    if (nextBtn && this.onNextFloor) {
      nextBtn.onclick = () => this.onNextFloor!();
    }
  }
}
