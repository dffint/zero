import { PALETTE_TABS } from "../../config/game-data.js";

export class PaletteTab extends HTMLElement {
  constructor() {
    super();
    this.attachShadow({ mode: "open" });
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
          color: #94a3b8;
          line-height: 1.5;
          background: rgba(15, 23, 42, 0.6);
          padding: 10px 12px;
          border-radius: 8px;
          border: 1px solid #1e293b;
          border-left: 3px solid #38bdf8;
        }
        kbd {
          background: #1e293b;
          border: 1px solid #334155;
          color: #f8fafc;
          padding: 1px 5px;
          border-radius: 4px;
          font-size: 10px;
          font-family: ui-monospace, monospace;
        }
      </style>

      <div>
        <div class="section-title">Spawn Entity</div>
        <div class="edge-pills" id="paletteTabs" style="margin-top:6px; margin-bottom:8px;"></div>
        <div class="palette-grid" id="paletteGrid"></div>
      </div>

      <div class="tip-box">
        <div style="font-weight:700; color:#38bdf8; margin-bottom:6px; display:flex; align-items:center; gap:6px;">
          <span>⚡ Canvas Shortcuts</span>
        </div>
        <div style="display:flex; flex-direction:column; gap:6px;">
          <div>• Hold <kbd>Shift</kbd> + drag between two nodes to automatically connect them (zone link, inventory, or craving).</div>
          <div>• <kbd>Ctrl</kbd> + click or right-click any node or link to delete it.</div>
          <div>• Click any entity below to spawn it into the level.</div>
        </div>
      </div>

    `;

    this._renderTabs();
    this._renderGrid();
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
