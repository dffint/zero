// src/components/studio/level-tab.js
import { solveLevel } from "../../core/solver.js";

export class LevelTab extends HTMLElement {
  constructor() {
    super();
    this.attachShadow({ mode: "open" });

    this._lastSolveResult = null;
    this._graph = null;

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
        .btn-tiny {
          background: #0f172a;
          border: 1px solid #334155;
          color: #38bdf8;
          border-radius: 4px;
          padding: 2px 7px;
          font-size: 10px;
          font-weight: 700;
          cursor: pointer;
          transition: all 0.12s ease;
        }
        .btn-tiny:hover:not(:disabled) {
          background: #1e293b;
          border-color: #38bdf8;
          color: #ffffff;
        }
        .btn-tiny:disabled {
          opacity: 0.45;
          cursor: not-allowed;
        }
        .solvability-card {
          background: #020617;
          border: 1px solid #1e293b;
          border-radius: 6px;
          padding: 10px 12px;
          display: flex;
          flex-direction: column;
          gap: 6px;
        }
        .solvability-header {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 8px;
        }
        .solvability-label {
          font-size: 11px;
          font-weight: 700;
          color: #94a3b8;
          text-transform: uppercase;
          letter-spacing: 0.04em;
        }
        .solvability-badge {
          font-size: 11px;
          font-weight: 700;
          padding: 2px 8px;
          border-radius: 9999px;
          display: inline-flex;
          align-items: center;
          gap: 4px;
          white-space: nowrap;
        }
        .solvability-badge.solvable {
          background: rgba(34, 197, 94, 0.15);
          border: 1px solid #22c55e;
          color: #4ade80;
        }
        .solvability-badge.unsolvable {
          background: rgba(245, 158, 11, 0.15);
          border: 1px solid #f59e0b;
          color: #fbbf24;
        }
        .solvability-badge.pending {
          background: rgba(148, 163, 184, 0.15);
          border: 1px solid #64748b;
          color: #94a3b8;
        }
        .solvability-detail {
          font-size: 11px;
          color: #94a3b8;
          line-height: 1.4;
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

      <div class="solvability-card" id="solvabilityCard">
        <div class="solvability-header">
          <span class="solvability-label">Solvability</span>
          <span id="solvabilityBadge" class="solvability-badge pending">⏳ Checking...</span>
        </div>
        <div id="solvabilityDetail" class="solvability-detail">Waiting for level snapshot...</div>
      </div>

      <div>
        <div class="section-title">Level Metadata</div>
        <div style="display:flex; flex-direction:column; gap:10px; margin-top:8px;">
          <div class="form-row">
            <label class="form-label">Level Title</label>
            <input id="titleInput" class="form-input" placeholder="e.g. Dual Valve Syndicate" value="Custom Heist" />
          </div>
          <div class="form-row">
            <div style="display:flex; align-items:center; justify-content:space-between;">
              <label class="form-label">3-Star Par Moves</label>
              <button id="autoParBtn" class="btn-tiny" type="button" title="Auto-grade optimal par moves">⚡ Auto-Par</button>
            </div>
            <input id="parInput" class="form-input" type="number" min="1" max="50" value="7" />
          </div>
        </div>
      </div>

      <div style="display:flex; flex-direction:column; gap:8px; margin-top:4px;">
        <button id="saveBtn" class="btn-action success">💾 Save Level to Server</button>
        <button id="exportCypherBtn" class="btn-action">📥 Export .cypher Script</button>
        <button id="newBtn" class="btn-action primary">+ Create New Level</button>
      </div>

      <div class="tip-box">
        Saving serializes the live graph into declarative Cypher (.cypher), updates the canonical data/zoo-escape.rl store, and synchronizes the local server.
      </div>
    `;

    this.titleInput = this.shadowRoot.querySelector("#titleInput");
    this.parInput = this.shadowRoot.querySelector("#parInput");
    this.autoParBtn = this.shadowRoot.querySelector("#autoParBtn");

    this.autoParBtn?.addEventListener("click", () => {
      if (this._lastSolveResult?.solvable && typeof this._lastSolveResult.parMoves === "number") {
        this.parInput.value = this._lastSolveResult.parMoves;
      }
    });

    this.shadowRoot.querySelector("#saveBtn").addEventListener("click", () => {
      if (this._lastSolveResult && !this._lastSolveResult.solvable) {
        const proceed = window.confirm(
          `⚠️ Warning: This level is currently unsolvable!\n\nReason: ${this._lastSolveResult.reason || "Deadlock: No valid path to exit."}\n\nDo you want to save draft anyway?`
        );
        if (!proceed) return;
      }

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
      if (this._lastSolveResult && !this._lastSolveResult.solvable) {
        const proceed = window.confirm(
          `⚠️ Warning: This level is currently unsolvable!\n\nReason: ${this._lastSolveResult.reason || "Deadlock: No valid path to exit."}\n\nDo you want to export draft anyway?`
        );
        if (!proceed) return;
      }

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

  updateGraph(graph) {
    this._graph = graph;
    if (!graph || !Array.isArray(graph.nodes) || graph.nodes.length === 0) {
      this._lastSolveResult = null;
      this._renderSolvability({ solvable: false, reason: "Graph is empty." });
      return;
    }

    const res = solveLevel(graph);
    this._lastSolveResult = res;
    this._renderSolvability(res);
  }

  _renderSolvability(res) {
    const badge = this.shadowRoot.querySelector("#solvabilityBadge");
    const detail = this.shadowRoot.querySelector("#solvabilityDetail");
    if (!badge || !detail) return;

    if (res.solvable) {
      badge.className = "solvability-badge solvable";
      badge.textContent = `✅ Solvable · ${res.parMoves} moves`;
      detail.textContent = `Optimal Par is ${res.parMoves} moves (${res.statesExplored} states explored).`;
      if (this.autoParBtn) {
        this.autoParBtn.disabled = false;
        this.autoParBtn.title = `Auto-fill optimal par (${res.parMoves} moves)`;
      }
    } else {
      badge.className = "solvability-badge unsolvable";
      badge.textContent = `⚠️ Unsolvable`;
      detail.textContent = res.reason || "Deadlock: No path to exit.";
      if (this.autoParBtn) {
        this.autoParBtn.disabled = true;
        this.autoParBtn.title = "Level is unsolvable; auto-par disabled";
      }
    }
  }
}

customElements.define("level-tab", LevelTab);
