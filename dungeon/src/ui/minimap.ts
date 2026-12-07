import type { DungeonBus } from "../bus";
import type { DungeonRepository } from "../db/queries";

export class DungeonMinimap extends HTMLElement {
  private repo!: DungeonRepository;
  private bus!: DungeonBus;

  init(repo: DungeonRepository, bus: DungeonBus) {
    this.repo = repo;
    this.bus = bus;
    this.bus.addEventListener("state-changed", () => void this.refresh());
  }

  async refresh() {
    if (!this.repo) return;
    const data = await this.repo.getMinimapState();
    const current = data.zones.find((z) => z.id === data.currentId) ?? { x: 0, y: 0 };

    const cell = 24;
    const roomSize = 14;
    const vx = current.x * cell - cell * 2.5;
    const vy = current.y * cell - cell * 2.5;

    const linesSvg = data.links
      .map(
        (l) =>
          `<line x1="${l.x1 * cell}" y1="${l.y1 * cell}" x2="${l.x2 * cell}" y2="${l.y2 * cell}" stroke="#64748b" stroke-width="3" />`
      )
      .join("");

    const roomsSvg = data.zones
      .map((z) => {
        const isCurrent = z.id === data.currentId;
        const fill = isCurrent ? "#f59e0b" : "#334155";
        return `<rect data-zone-id="${z.id}" x="${z.x * cell - roomSize / 2}" y="${z.y * cell - roomSize / 2}" width="${roomSize}" height="${roomSize}" rx="2" fill="${fill}" stroke="#94a3b8" stroke-width="1.5" />`;
      })
      .join("");

    this.innerHTML = `
      <svg viewBox="${vx} ${vy} ${cell * 5} ${cell * 5}" width="140" height="140">
        ${linesSvg}
        ${roomsSvg}
      </svg>
    `;
  }
}
