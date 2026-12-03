const PALETTE_TABS = {
  Animals: [
    { label: "Animal", emoji: "🐒", name: "Milo", species: "Monkey", trait: "climber" },
    { label: "Animal", emoji: "🐍", name: "Sally", species: "Snake", trait: "climber" },
    { label: "Animal", emoji: "🐙", name: "Inky", species: "Octopus", trait: "aquatic" },
    { label: "Animal", emoji: "🐧", name: "Waddles", species: "Penguin", trait: "aquatic" },
    { label: "Animal", emoji: "🐘", name: "Ellie", species: "Elephant", trait: "heavy" },
    { label: "Animal", emoji: "🐻", name: "Brutus", species: "Bear", trait: "heavy" },
    { label: "Animal", emoji: "🦝", name: "Bandit", species: "Raccoon", trait: "lockpick" },
    { label: "Animal", emoji: "🦊", name: "Sly", species: "Fox", trait: "lockpick" }
  ],
  Items: [
    { label: "Item", emoji: "🥜", name: "Peanuts" },
    { label: "Item", emoji: "🐟", name: "Fish" },
    { label: "Item", emoji: "🍌", name: "Banana" },
    { label: "Item", emoji: "🍎", name: "Apple" },
    { label: "Item", emoji: "🪪", name: "Keycard", unlocks: "security_gate" },
    { label: "Item", emoji: "🔧", name: "Wrench", unlocks: "pipe_valve" },
    { label: "Item", emoji: "🗝️", name: "Brass Key", unlocks: "padlock" },
    { label: "Item", emoji: "🪙", name: "Token", unlocks: "coin_slot" }
  ],
  Containers: [
    { label: "Container", emoji: "🗄️", name: "Wall Safe", lockType: "safe_dial", locked: true },
    { label: "Container", emoji: "🧊", name: "Padlocked Fridge", lockType: "padlock", locked: true },
    { label: "Container", emoji: "📦", name: "Storage Crate", lockType: "heavy_grate", locked: true },
    { label: "Container", emoji: "🎰", name: "Vending Machine", lockType: "coin_slot", locked: true }
  ],
  Enclosures: [
    { label: "Zone", emoji: "🌿", name: "Primate Pen", biome: "grass" },
    { label: "Zone", emoji: "💧", name: "Aquarium", biome: "water" },
    { label: "Zone", emoji: "🏜️", name: "Savannah", biome: "sand" },
    { label: "Zone", emoji: "❄️", name: "Arctic Pool", biome: "ice" },
    { label: "Zone", emoji: "⛲", name: "Main Plaza", biome: "plaza" },
    { label: "Zone", emoji: "🍔", name: "Food Court", biome: "plaza" },
    { label: "Zone", emoji: "⚙️", name: "Pump Room", biome: "metal" },
    { label: "Zone", emoji: "🚪", name: "Service Exit", biome: "exit", isExit: true }
  ]
};

const EDGE_TYPES = [
  { type: "IN_ZONE",     color: "#10b981", desc: "Place in room" },
  { type: "CARRIES",     color: "#3b82f6", desc: "Hold item" },
  { type: "WANTS",       color: "#a855f7", desc: "Barter desire" },
  { type: "CONNECTS_TO", color: "#f59e0b", desc: "Door / pipe link" }
];

export class PaletteTab extends HTMLElement {
  constructor() {
    super();
    this.attachShadow({ mode: "open" });
    this.selectedEdgeType = "CONNECTS_TO";
    this.activeTab = "Animals";

    this.shadowRoot.innerHTML = `
      <style>
        :host {
          display: flex;
          flex-direction: column;
          gap: 14px;
          color: #f1f5f9;
          font-family: system-ui, -apple-system, sans-serif;
        }
        .section-title {
          font-size: 11px;
          font-weight: 700;
          text-transform: uppercase;
          letter-spacing: 0.05em;
          color: #94a3b8;
          display: flex;
          justify-content: space-between;
          align-items: center;
        }
        .edge-pills {
          display: flex;
          flex-wrap: wrap;
          gap: 6px;
        }
        .edge-pill {
          background: #1e293b;
          border: 1px solid #334155;
          color: #cbd5e1;
          border-radius: 999px;
          padding: 4px 10px;
          font-family: ui-monospace, monospace;
          font-size: 11px;
          font-weight: 600;
          cursor: pointer;
          transition: all 0.12s ease;
        }
        .edge-pill:hover {
          border-color: #94a3b8;
          color: #ffffff;
        }
        .edge-pill.active {
          background: var(--pill-color, #0284c7);
          border-color: #ffffff;
          color: #ffffff;
        }
        .palette-grid {
          display: grid;
          grid-template-columns: repeat(4, 1fr);
          gap: 6px;
        }
        .tile-btn {
          background: #0f172a;
          border: 1px solid #334155;
          border-radius: 8px;
          padding: 8px 4px;
          display: flex;
          flex-direction: column;
          align-items: center;
          gap: 3px;
          cursor: pointer;
          transition: transform 0.1s ease, border-color 0.12s ease, background 0.12s ease;
        }
        .tile-btn:hover {
          background: #1e293b;
          border-color: #38bdf8;
          transform: translateY(-1px);
        }
        .tile-btn .emo {
          font-size: 20px;
          line-height: 1.1;
        }
        .tile-btn .lbl {
          font-size: 9.5px;
          color: #cbd5e1;
          font-weight: 600;
          max-width: 58px;
          overflow: hidden;
          text-overflow: ellipsis;
          white-space: nowrap;
        }
        .tip-box {
          font-size: 11px;
          color: #64748b;
          line-height: 1.4;
          background: rgba(15, 23, 42, 0.4);
          padding: 8px 10px;
          border-radius: 6px;
          border-left: 2px solid #38bdf8;
        }
      </style>

      <div>
        <div class="section-title">Shift+Drag Relationship Type</div>
        <div class="edge-pills" id="edgePills" style="margin-top:6px;"></div>
        <div class="tip-box" style="margin-top:8px;">
          Hold <kbd style="background:#334155;color:#fff;padding:1px 4px;border-radius:3px;">Shift</kbd> and drag between two nodes on the canvas to draw this relationship.
        </div>
      </div>

      <div>
        <div class="section-title">Spawn Entity</div>
        <div class="edge-pills" id="paletteTabs" style="margin-top:6px; margin-bottom:8px;"></div>
        <div class="palette-grid" id="paletteGrid"></div>
      </div>
    `;

    this._renderEdgePills();
    this._renderTabs();
    this._renderGrid();
  }

  _renderEdgePills() {
    const edgePillsEl = this.shadowRoot.querySelector("#edgePills");
    edgePillsEl.innerHTML = "";
    EDGE_TYPES.forEach(({ type, color, desc }) => {
      const pill = document.createElement("button");
      pill.className = "edge-pill" + (type === this.selectedEdgeType ? " active" : "");
      pill.style.setProperty("--pill-color", color);
      pill.textContent = `:${type}`;
      pill.title = desc;
      pill.addEventListener("click", () => {
        this.selectedEdgeType = type;
        edgePillsEl.querySelectorAll(".edge-pill").forEach((el) => el.classList.remove("active"));
        pill.classList.add("active");
        this.dispatchEvent(new CustomEvent("edge-type-change", {
          bubbles: true,
          composed: true,
          detail: { relType: type }
        }));
      });
      edgePillsEl.appendChild(pill);
    });
  }

  _renderTabs() {
    const tabsEl = this.shadowRoot.querySelector("#paletteTabs");
    tabsEl.innerHTML = "";
    Object.keys(PALETTE_TABS).forEach((tabName) => {
      const tabBtn = document.createElement("button");
      tabBtn.className = "edge-pill" + (tabName === this.activeTab ? " active" : "");
      tabBtn.style.setProperty("--pill-color", "#0284c7");
      tabBtn.textContent = tabName;
      tabBtn.addEventListener("click", () => {
        this.activeTab = tabName;
        tabsEl.querySelectorAll("button").forEach((b) => b.classList.remove("active"));
        tabBtn.classList.add("active");
        this._renderGrid();
      });
      tabsEl.appendChild(tabBtn);
    });
  }

  _renderGrid() {
    const paletteGridEl = this.shadowRoot.querySelector("#paletteGrid");
    paletteGridEl.innerHTML = "";
    (PALETTE_TABS[this.activeTab] || []).forEach((preset) => {
      const btn = document.createElement("button");
      btn.className = "tile-btn";
      btn.title = `Spawn ${preset.label}: ${preset.name}`;
      btn.innerHTML = `<span class="emo">${preset.emoji}</span><span class="lbl">${preset.name}</span>`;
      btn.addEventListener("click", () => {
        this.dispatchEvent(new CustomEvent("node-create", {
          bubbles: true,
          composed: true,
          detail: { ...preset }
        }));
      });
      paletteGridEl.appendChild(btn);
    });
  }
}

customElements.define("palette-tab", PaletteTab);
