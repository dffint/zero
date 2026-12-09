const PRESETS = [
  {
    label: "1. Inspect Squad & Locations",
    cypher: `MATCH (a:Animal)-[:IN_ZONE]->(z:Zone)
OPTIONAL MATCH (a)-[:CARRIES]->(i:Item)
RETURN a.emoji AS Icon, a.name AS Operative, a.trait AS Trait, z.name AS Zone, i.name AS Carrying;`
  },
  {
    label: "2. Query Locked Barriers",
    cypher: `MATCH (from:Zone)-[r:CONNECTS_TO]->(to:Zone)
WHERE r.locked = true
RETURN from.name AS From, r.lockType AS LockType, to.name AS To;`
  },
  {
    label: "3. Containers & Hidden Loot",
    cypher: `MATCH (c:Container)-[:CARRIES]->(i:Item), (c)-[:IN_ZONE]->(z:Zone)
RETURN c.name AS Container, c.lockType AS Lock, i.name AS CarriedItem, i.unlocks AS Unlocks, z.name AS Zone;`
  },
  {
    label: "4. Graph Distance to Exit",
    cypher: `MATCH path = (a:Animal)-[:IN_ZONE]->(start:Zone)-[:CONNECTS_TO*1..4]->(exit:Zone {isExit: true})
RETURN a.name AS Operative, length(path) AS Hops, exit.name AS Exit;`
  }
];

export class CypherRepl extends HTMLElement {
  constructor() {
    super();
    this.attachShadow({ mode: "open" });

    this.shadowRoot.innerHTML = `
      <style>
        :host {
          display: flex;
          flex-direction: column;
          height: 100%;
          min-height: 0;
          background: #0f172a;
          color: #e2e8f0;
          font-family: system-ui, -apple-system, sans-serif;
          border-left: 1px solid #1e293b;
          user-select: text;
          -webkit-user-select: text;
          overflow: hidden;
        }
        .header {
          padding: 10px 14px;
          background: #1e293b;
          border-bottom: 1px solid #334155;
          display: flex;
          justify-content: space-between;
          align-items: center;
          flex-shrink: 0;
        }
        .header h2 {
          margin: 0;
          font-size: 13px;
          font-weight: 700;
          letter-spacing: 0.04em;
          text-transform: uppercase;
          color: #38bdf8;
        }
        .status {
          font-family: ui-monospace, monospace;
          font-size: 11px;
          color: #4ade80;
        }
        .presets {
          padding: 8px 12px;
          display: flex;
          flex-wrap: wrap;
          gap: 4px;
          border-bottom: 1px solid #1e293b;
          background: #0b1120;
          flex-shrink: 0;
        }
        button {
          background: #1e293b;
          color: #cbd5e1;
          border: 1px solid #334155;
          border-radius: 6px;
          padding: 4px 8px;
          font-size: 11px;
          cursor: pointer;
          transition: all 0.15s ease;
          user-select: none;
          -webkit-user-select: none;
        }
        button:hover {
          background: #334155;
          color: #ffffff;
        }
        button.primary {
          background: #0284c7;
          border-color: #0369a1;
          color: #ffffff;
          font-weight: 600;
        }
        button.primary:hover {
          background: #0369a1;
        }
        .editor-box {
          padding: 8px 12px;
          display: flex;
          flex-direction: column;
          gap: 6px;
          border-bottom: 1px solid #1e293b;
          flex-shrink: 0;
        }
        textarea {
          width: 100%;
          height: 85px;
          min-height: 55px;
          max-height: 180px;
          box-sizing: border-box;
          background: #020617;
          color: #38bdf8;
          border: 1px solid #334155;
          border-radius: 8px;
          padding: 8px 10px;
          font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
          font-size: 12px;
          line-height: 1.4;
          resize: vertical;
          user-select: text;
          -webkit-user-select: text;
        }
        textarea:focus {
          outline: none;
          border-color: #38bdf8;
        }
        .toolbar {
          display: flex;
          justify-content: space-between;
          align-items: center;
          gap: 6px;
        }
        .toolbar-left, .toolbar-right {
          display: flex;
          align-items: center;
          gap: 6px;
        }
        .history-select {
          background: #1e293b;
          border: 1px solid #334155;
          color: #94a3b8;
          border-radius: 5px;
          padding: 3px 6px;
          font-size: 11px;
          font-family: inherit;
          max-width: 120px;
          cursor: pointer;
          outline: none;
          user-select: none;
        }
        .history-select:hover {
          background: #334155;
          color: #f8fafc;
        }
        .hint {
          font-size: 11px;
          color: #64748b;
        }
        .output-wrap {
          flex: 1;
          min-height: 0;
          padding: 8px 12px;
          overflow-y: auto;
          display: flex;
          flex-direction: column;
          gap: 6px;
          user-select: text;
          -webkit-user-select: text;
        }
        .output-header {
          display: flex;
          justify-content: space-between;
          align-items: center;
          flex-shrink: 0;
        }
        .output-actions {
          display: flex;
          align-items: center;
          gap: 4px;
        }
        .btn-output-action {
          background: #1e293b;
          border: 1px solid #334155;
          color: #94a3b8;
          border-radius: 4px;
          padding: 2px 6px;
          font-size: 10.5px;
          cursor: pointer;
          transition: all 0.15s ease;
        }
        .btn-output-action:hover {
          background: #334155;
          color: #f8fafc;
        }
        .btn-output-action.copied {
          background: #065f46;
          color: #34d399;
          border-color: #059669;
        }
        .meta {
          font-family: ui-monospace, monospace;
          font-size: 11px;
          color: #94a3b8;
        }
        pre {
          margin: 0;
          background: #020617;
          border: 1px solid #1e293b;
          border-radius: 8px;
          padding: 10px;
          font-family: ui-monospace, monospace;
          font-size: 11.5px;
          color: #a7f3d0;
          white-space: pre-wrap;
          word-break: break-word;
          flex: 1;
          overflow-y: auto;
          user-select: text;
          -webkit-user-select: text;
        }
        pre.error {
          color: #fca5a5;
          border-color: #7f1d1d;
        }
      </style>

      <div class="header">
        <h2>Relate WASM REPL</h2>
        <span class="status" id="status">Booting WASM...</span>
      </div>

      <div class="presets" id="presets"></div>

      <div class="editor-box">
        <textarea id="cypher" spellcheck="false" placeholder="Enter Cypher query..."></textarea>
        <div class="toolbar">
          <div class="toolbar-left">
            <select id="historySelect" class="history-select" title="Query History">
              <option value="" disabled selected>📜 History (0)</option>
            </select>
          </div>
          <div class="toolbar-right">
            <span class="hint">Cmd+Enter to run</span>
            <button class="primary" id="runBtn">▶ Run</button>
          </div>
        </div>
      </div>

      <div class="output-wrap">
        <div class="output-header">
          <div class="meta" id="meta">Ready for queries</div>
          <div class="output-actions">
            <button class="btn-output-action" id="btnCopyOutput" title="Copy output">📋 Copy</button>
            <button class="btn-output-action" id="btnClearOutput" title="Clear output">✕ Clear</button>
          </div>
        </div>
        <pre id="output">// Click a preset above or run Cypher.</pre>
      </div>
    `;

    this.textarea = this.shadowRoot.querySelector("#cypher");
    this.outputEl = this.shadowRoot.querySelector("#output");
    this.metaEl = this.shadowRoot.querySelector("#meta");
    this.statusEl = this.shadowRoot.querySelector("#status");
    this.historySelectEl = this.shadowRoot.querySelector("#historySelect");

    this.history = [];
    this.historyIndex = -1;
    this.draftQuery = "";

    this._renderPresets();
    this._bindEvents();
  }

  _renderPresets() {
    const container = this.shadowRoot.querySelector("#presets");
    PRESETS.forEach((preset) => {
      const btn = document.createElement("button");
      btn.textContent = preset.label;
      btn.addEventListener("click", () => {
        this.textarea.value = preset.cypher;
        this._emitRun();
      });
      container.appendChild(btn);
    });
  }

  _bindEvents() {
    this.shadowRoot.querySelector("#runBtn").addEventListener("click", () => {
      this._emitRun();
    });

    this.historySelectEl?.addEventListener("change", () => {
      if (this.historySelectEl.value) {
        this.setQuery(this.historySelectEl.value);
      }
    });

    this.shadowRoot.querySelector("#btnCopyOutput")?.addEventListener("click", () => {
      const text = this.outputEl?.textContent || "";
      if (!text) return;
      if (navigator?.clipboard?.writeText) {
        navigator.clipboard.writeText(text).catch(() => {});
      }
      const btn = this.shadowRoot.querySelector("#btnCopyOutput");
      if (btn) {
        const orig = btn.textContent;
        btn.textContent = "✓ Copied!";
        btn.classList.add("copied");
        setTimeout(() => {
          btn.textContent = orig;
          btn.classList.remove("copied");
        }, 1200);
      }
    });

    this.shadowRoot.querySelector("#btnClearOutput")?.addEventListener("click", () => {
      if (this.outputEl) {
        this.outputEl.textContent = "// Output cleared";
        this.outputEl.classList.remove("error");
      }
      if (this.metaEl) {
        this.metaEl.textContent = "Cleared";
      }
    });

    this.textarea.addEventListener("keydown", (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
        e.preventDefault();
        this._emitRun();
        return;
      }

      if (e.key === "ArrowUp") {
        const isAtStart = this.textarea.selectionStart === 0 && this.textarea.selectionEnd === 0;
        const isSingleLine = !this.textarea.value.includes("\n");
        if (this.history.length > 0 && (isAtStart || isSingleLine)) {
          if (this.historyIndex === -1) {
            this.draftQuery = this.textarea.value;
          }
          if (this.historyIndex < this.history.length - 1) {
            e.preventDefault();
            this.historyIndex++;
            const histItem = this.history[this.history.length - 1 - this.historyIndex];
            this.textarea.value = histItem;
            if (typeof this.textarea.setSelectionRange === "function") {
              this.textarea.setSelectionRange(histItem.length, histItem.length);
            }
          }
        }
      } else if (e.key === "ArrowDown") {
        const isAtEnd = this.textarea.selectionStart === this.textarea.value.length;
        const isSingleLine = !this.textarea.value.includes("\n");
        if (this.historyIndex >= 0 && (isAtEnd || isSingleLine)) {
          e.preventDefault();
          this.historyIndex--;
          if (this.historyIndex >= 0) {
            const histItem = this.history[this.history.length - 1 - this.historyIndex];
            this.textarea.value = histItem;
            if (typeof this.textarea.setSelectionRange === "function") {
              this.textarea.setSelectionRange(histItem.length, histItem.length);
            }
          } else {
            this.textarea.value = this.draftQuery || "";
            if (typeof this.textarea.setSelectionRange === "function") {
              this.textarea.setSelectionRange(this.textarea.value.length, this.textarea.value.length);
            }
          }
        }
      }
    });
  }

  addToHistory(cypher) {
    const clean = (cypher || "").trim();
    if (!clean) return;
    if (this.history.length === 0 || this.history[this.history.length - 1] !== clean) {
      this.history.push(clean);
      if (this.history.length > 50) this.history.shift();
      this._updateHistoryDropdown();
    }
    this.historyIndex = -1;
    this.draftQuery = "";
  }

  _updateHistoryDropdown() {
    if (!this.historySelectEl) return;
    this.historySelectEl.innerHTML = `<option value="" disabled selected>📜 History (${this.history.length})</option>`;
    this.history.slice().reverse().forEach((q, idx) => {
      const opt = document.createElement("option");
      opt.value = q;
      const preview = q.replace(/\s+/g, " ").slice(0, 24);
      opt.textContent = `${this.history.length - idx}. ${preview}${q.length > 24 ? "…" : ""}`;
      this.historySelectEl.appendChild(opt);
    });
  }

  setQuery(cypher) {
    if (this.textarea) {
      this.textarea.value = cypher || "";
      if (typeof this.textarea.focus === "function") {
        this.textarea.focus();
      }
    }
  }

  _emitRun() {
    const cypher = this.textarea.value.trim();
    if (!cypher) return;
    this.addToHistory(cypher);
    this.dispatchEvent(new CustomEvent("run-cypher", { detail: { cypher }, bubbles: true, composed: true }));
  }

  setReady(isReady) {
    this.statusEl.textContent = isReady ? "● WASM Ready" : "Booting...";
  }

  showResult({ data, durationMs }) {
    this.outputEl.classList.remove("error");
    this.metaEl.textContent = `Executed in ${durationMs} ms`;
    this.outputEl.textContent = JSON.stringify(data, null, 2);
  }

  showError(message) {
    this.outputEl.classList.add("error");
    this.metaEl.textContent = "Query Error";
    this.outputEl.textContent = message;
  }

  inspectNode(node) {
    this.metaEl.textContent = `Selected Node #${node.id} (${node.label})`;
    this.outputEl.classList.remove("error");
    this.outputEl.textContent = JSON.stringify(node.props, null, 2);
  }
}

customElements.define("cypher-repl", CypherRepl);
