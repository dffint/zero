import type { HeroTemplate } from "../gen/layout";

export interface LevelManifestEntry {
  id: string;
  title: string;
  roomCount: number;
  cypherUrl?: string;
  party?: HeroTemplate[];
}

export class LevelSelect extends HTMLElement {
  private levels: LevelManifestEntry[] = [];
  private onSelect!: (level: LevelManifestEntry) => void;

  async init(
    onSelect: (level: LevelManifestEntry) => void,
    preloadedLevels?: LevelManifestEntry[]
  ) {
    this.onSelect = onSelect;

    if (preloadedLevels) {
      this.levels = preloadedLevels;
    } else {
      try {
        const res = await fetch("/dungeons/manifest.json");
        if (res.ok) this.levels = await res.json();
      } catch {
        // Fallback when manifest.json hasn't been generated yet
      }

      if (this.levels.length === 0) {
        this.levels = [
          { id: "floor-01", title: "Floor 1: Sunken Crypt", roomCount: 6 },
          {
            id: "floor-02",
            title: "Floor 2: Overgrown Ruins",
            roomCount: 9,
            party: [
              { id: "h_cleric", name: "Bram", role: "cleric", glb: "skeleton.glb", hp: 18, maxHp: 18 },
              { id: "h_ranger", name: "Sera", role: "ranger", glb: "skeleton.glb", hp: 16, maxHp: 16 },
              { id: "h_mage", name: "Vael", role: "mage", glb: "skeleton.glb", hp: 12, maxHp: 12 },
            ],
          },
        ];
      }
    }

    this.render();
  }

  getLevels(): LevelManifestEntry[] {
    return this.levels;
  }

  setSelectedId(id: string) {
    const select = this.querySelector("select");
    if (select) select.value = id;
  }

  getSelectedId(): string {
    return this.querySelector("select")?.value ?? "";
  }

  private render() {
    this.innerHTML = "";
    const select = document.createElement("select");
    select.setAttribute("aria-label", "Select Dungeon Floor");

    for (const lvl of this.levels) {
      const opt = document.createElement("option");
      opt.value = lvl.id;
      opt.textContent = lvl.title;
      select.appendChild(opt);
    }

    const randomOpt = document.createElement("option");
    randomOpt.value = "__random__";
    randomOpt.textContent = "🎲 Random Endless Floor";
    select.appendChild(randomOpt);

    select.onchange = () => {
      if (select.value === "__random__") {
        const seed = `endless-${Date.now().toString(36)}`;
        this.onSelect({ id: seed, title: `Endless (${seed})`, roomCount: 10 });
      } else {
        const chosen = this.levels.find((l) => l.id === select.value);
        if (chosen) this.onSelect(chosen);
      }
    };

    this.appendChild(select);
  }
}
