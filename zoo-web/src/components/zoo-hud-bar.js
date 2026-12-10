export class ZooHudBar extends HTMLElement {
  constructor() {
    super();
    this.attachShadow({ mode: "open" });
    this.shadowRoot.innerHTML = `
      <style>
        :host {
          display: flex;
          align-items: center;
          gap: 10px;
          background: rgba(15, 23, 42, 0.92);
          border: 1px solid #334155;
          border-radius: 999px;
          padding: 4px 12px;
          color: #f8fafc;
          font-family: system-ui, sans-serif;
          font-size: 12px;
          box-shadow: 0 2px 8px rgba(0, 0, 0, 0.35);
          white-space: nowrap;
        }
        select {
          background: #1e293b;
          border: 1px solid #475569;
          color: #38bdf8;
          border-radius: 999px;
          padding: 3px 10px;
          font-size: 12px;
          font-weight: 700;
          cursor: pointer;
          outline: none;
        }
        select:hover {
          border-color: #38bdf8;
        }
        .pill {
          display: flex;
          align-items: center;
          gap: 5px;
          font-weight: 600;
        }
        .divider {
          width: 1px;
          height: 14px;
          background: #334155;
        }
        button {
          background: #1e293b;
          border: 1px solid #475569;
          color: #e2e8f0;
          border-radius: 999px;
          padding: 3px 10px;
          font-size: 11px;
          font-weight: 600;
          cursor: pointer;
        }
        button:hover {
          background: #334155;
          color: #ffffff;
        }
        button.primary {
          background: #16a34a;
          border-color: #4ade80;
          color: #ffffff;
        }
        button.primary:hover {
          background: #15803d;
        }
        .pill.clickable {
          cursor: pointer;
        }
        .pill.clickable:hover {
          background: #334155;
          color: #f8fafc;
        }
      </style>

      <select id="levelSelect" title="Select Campaign or Custom Level"></select>
      <div class="divider"></div>
      <div class="pill" id="escaped">🐾 0 / 2</div>
      <div class="divider"></div>
      <div class="pill" id="moves">⏱ 0 / Par 7</div>
      <button id="resetBtn" title="Restart Current Level">↻ Reset</button>
      <button id="nextLevelBtn" class="primary" style="display:none;" title="Advance to Next Level">Next Level ▶</button>
    `;

    this.levelSelectEl = this.shadowRoot.querySelector("#levelSelect");
    this.escapedEl = this.shadowRoot.querySelector("#escaped");
    this.movesEl = this.shadowRoot.querySelector("#moves");
    this.nextLevelBtn = this.shadowRoot.querySelector("#nextLevelBtn");

    this.levelSelectEl.addEventListener("change", () => {
      const selectedId = Number(this.levelSelectEl.value);
      this.dispatchEvent(new CustomEvent("level-change", { detail: { levelId: selectedId } }));
    });

    this.shadowRoot.querySelector("#resetBtn").addEventListener("click", () => {
      this.dispatchEvent(new CustomEvent("reset-game"));
    });

    this.nextLevelBtn?.addEventListener("click", () => {
      this.dispatchEvent(new CustomEvent("next-level"));
    });

    this.escapedEl.addEventListener("click", () => {
      if (this._hasWon) {
        this.dispatchEvent(new CustomEvent("show-victory"));
      }
    });
  }

  /**
   * Populates the dropdown with all built-in + custom saved levels
   * and highlights the currently active level.
   */
  setLevels(levels = [], currentLevelId = 1) {
    this.levelSelectEl.innerHTML = "";
    levels.forEach((lvl) => {
      const opt = document.createElement("option");
      opt.value = lvl.id;
      opt.textContent = `Level ${lvl.id}: ${lvl.title || `Heist ${lvl.id}`}`;
      if (lvl.id === currentLevelId) opt.selected = true;
      this.levelSelectEl.appendChild(opt);
    });
  }

  updateState({ escaped = 0, total = 2, moves = 0, parMoves = 7, currentLevelId = null, hasWon = false, hasNextLevel = false }) {
    this._hasWon = Boolean(hasWon);
    this.escapedEl.textContent = hasWon ? `🎉 Free! ${escaped}/${total}` : `🐾 ${escaped} / ${total}`;
    if (hasWon) {
      this.escapedEl.classList.add("clickable");
      this.escapedEl.title = "Level Cleared! Click to view victory summary";
    } else {
      this.escapedEl.classList.remove("clickable");
      this.escapedEl.title = "Operatives Escaped";
    }

    this.movesEl.textContent = `⏱ ${moves} / Par ${parMoves}`;
    this.movesEl.style.color = moves <= parMoves ? "#4ade80" : "#fbbf24";

    if (this.nextLevelBtn) {
      this.nextLevelBtn.style.display = (hasWon && hasNextLevel) ? "inline-block" : "none";
    }

    if (currentLevelId != null && Number(this.levelSelectEl.value) !== currentLevelId) {
      this.levelSelectEl.value = String(currentLevelId);
    }
  }
}

customElements.define("zoo-hud-bar", ZooHudBar);
