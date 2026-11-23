export class LevelTab extends HTMLElement {
  constructor() {
    super();
    this.attachShadow({ mode: "open" });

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
        }
        .form-row {
          display: flex;
          flex-direction: column;
          gap: 4px;
        }
        .form-label {
          font-size: 11px;
          color: #94a3b8;
          font-weight: 600;
        }
        .form-input {
          background: #0b1120;
          border: 1px solid #475569;
          color: #f8fafc;
          border-radius: 6px;
          padding: 7px 10px;
          font-size: 12.5px;
          font-family: inherit;
        }
        .form-input:focus {
          border-color: #38bdf8;
          outline: none;
        }
        .btn-action {
          background: #1e293b;
          border: 1px solid #334155;
          color: #f8fafc;
          border-radius: 6px;
          padding: 8px 14px;
          font-size: 12px;
          font-weight: 600;
          cursor: pointer;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          gap: 6px;
          transition: all 0.12s ease;
        }
        .btn-action:hover {
          border-color: #38bdf8;
          background: #334155;
        }
        .btn-action.success {
          background: #15803d;
          border-color: #22c55e;
          color: #ffffff;
        }
        .btn-action.primary {
          background: #0284c7;
          border-color: #38bdf8;
          color: #ffffff;
        }
        .tip-box {
          font-size: 11.5px;
          color: #64748b;
          line-height: 1.45;
          background: rgba(15, 23, 42, 0.4);
          padding: 10px;
          border-radius: 6px;
          border: 1px solid #1e293b;
        }
      </style>

      <div>
        <div class="section-title">Level Metadata</div>
        <div style="display:flex; flex-direction:column; gap:10px; margin-top:8px;">
          <div class="form-row">
            <label class="form-label">Level Title</label>
            <input id="titleInput" class="form-input" placeholder="e.g. Dual Valve Syndicate" value="Custom Heist" />
          </div>
          <div class="form-row">
            <label class="form-label">3-Star Par Moves</label>
            <input id="parInput" class="form-input" type="number" min="1" max="50" value="7" />
          </div>
        </div>
      </div>

      <div style="display:flex; flex-direction:column; gap:8px; margin-top:4px;">
        <button id="saveBtn" class="btn-action success">💾 Save Level to Server</button>
        <button id="exportCypherBtn" class="btn-action">📥 Export .cypher Script</button>
        <button id="newBtn" class="btn-action primary">+ Create New Level File</button>
      </div>

      <div class="tip-box">
        Saving serializes the live graph into declarative Cypher (.cypher), updates the canonical data/zoo-escape.rl store, and synchronizes the local server.
      </div>
    `;

    this.titleInput = this.shadowRoot.querySelector("#titleInput");
    this.parInput = this.shadowRoot.querySelector("#parInput");

    this.shadowRoot.querySelector("#saveBtn").addEventListener("click", () => {
      this.dispatchEvent(new CustomEvent("level-save-server", {
        bubbles: true,
        composed: true,
        detail: {
          title: this.titleInput.value.trim() || "Custom Heist",
          parMoves: Number(this.parInput.value) || 7
        }
      }));
    });

    this.shadowRoot.querySelector("#exportCypherBtn").addEventListener("click", () => {
      this.dispatchEvent(new CustomEvent("level-export-cypher", {
        bubbles: true,
        composed: true,
        detail: {
          title: this.titleInput.value.trim() || "Custom Heist",
          parMoves: Number(this.parInput.value) || 7
        }
      }));
    });

    this.shadowRoot.querySelector("#newBtn").addEventListener("click", () => {
      this.dispatchEvent(new CustomEvent("level-create-new", {
        bubbles: true,
        composed: true
      }));
    });
  }

  setLevelMeta({ title, parMoves }) {
    if (this.titleInput && title) this.titleInput.value = title;
    if (this.parInput && typeof parMoves === "number") this.parInput.value = parMoves;
  }
}

customElements.define("level-tab", LevelTab);
