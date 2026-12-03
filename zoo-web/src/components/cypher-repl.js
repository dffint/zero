const PRESETS = [
  {
    label: "1. Seed Zoo Escape",
    cypher: `MATCH (n) DETACH DELETE n;
CREATE
  (milo:Animal {name: 'Milo', species: 'Monkey', emoji: '🐒', stealth: 8}),
  (ink:Animal {name: 'Inky', species: 'Octopus', emoji: '🐙', stealth: 10}),
  (guard:Guard {name: 'Bob', emoji: '👮', alert: false}),
  (key:Item {name: 'Keycard', emoji: '🪪'}),
  (cage:Zone {name: 'Primate Enclosure', emoji: '🌿', locked: true, gx: 3, gy: 2}),
  (tank:Zone {name: 'Touch Tank', emoji: '💧', locked: false, gx: 3, gy: 7}),
  (plaza:Zone {name: 'Main Plaza', emoji: '⛲', locked: false, gx: 9, gy: 5}),
  (exit:Zone {name: 'Service Exit', emoji: '🚪', locked: true, gx: 13, gy: 5}),

  (milo)-[:IN_ZONE]->(cage),
  (ink)-[:IN_ZONE]->(tank),
  (guard)-[:IN_ZONE]->(plaza),
  (guard)-[:CARRIES]->(key),
  (tank)-[:PIPE_TO]->(plaza),
  (cage)-[:GATE_TO {gateId: 'north_gate', locked: true}]->(plaza),
  (plaza)-[:GATE_TO {gateId: 'exit_gate', locked: true}]->(exit);`
  },
  {
    label: "2. Octopus Steals Key",
    cypher: `MATCH (guard:Guard {name:'Bob'})-[c:CARRIES]->(key:Item {name:'Keycard'})
    WITH c, key
    MATCH (ink:Animal {name:'Inky'})
    MERGE (ink)-[:CARRIES]->(key)
    DELETE c
    RETURN ink.name AS thief, key.name AS stolenItem;`
  },
  {
    label: "3. Unlock Escape Route",
    cypher: `MATCH (ink:Animal {name: 'Inky'})-[:CARRIES]->(key:Item),
      (milo:Animal {name: 'Milo'})-[:IN_ZONE]->(cage)-[g1:GATE_TO]->(plaza)-[g2:GATE_TO]->(exit:Zone {name: 'Service Exit'})
SET g1.locked = false, g2.locked = false, exit.locked = false
CREATE (ink)-[:ALLIED_WITH]->(milo)
RETURN milo.name AS ally, exit.name AS escapeTarget, exit.locked AS isLocked;`
  },
  {
    label: "4. Check Valid Escapes",
    cypher: `MATCH path = (a:Animal)-[:IN_ZONE]->(start)-[r*1..3]->(exit:Zone {name: 'Service Exit'})
WHERE exit.locked = false
RETURN a.name AS escapee, a.emoji AS icon, length(path) AS hops;`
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
          background: #0f172a;
          color: #e2e8f0;
          font-family: system-ui, -apple-system, sans-serif;
          border-left: 1px solid #1e293b;
        }
        .header {
          padding: 12px 16px;
          background: #1e293b;
          border-bottom: 1px solid #334155;
          display: flex;
          justify-content: space-between;
          align-items: center;
        }
        .header h2 {
          margin: 0;
          font-size: 14px;
          font-weight: 700;
          letter-spacing: 0.04em;
          text-transform: uppercase;
          color: #38bdf8;
        }
        .status {
          font-family: ui-monospace, monospace;
          font-size: 12px;
          color: #4ade80;
        }
        .presets {
          padding: 10px 16px;
          display: flex;
          flex-wrap: wrap;
          gap: 6px;
          border-bottom: 1px solid #1e293b;
          background: #0b1120;
        }
        button {
          background: #1e293b;
          color: #cbd5e1;
          border: 1px solid #334155;
          border-radius: 6px;
          padding: 5px 10px;
          font-size: 12px;
          cursor: pointer;
          transition: all 0.15s ease;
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
          padding: 12px 16px;
          display: flex;
          flex-direction: column;
          gap: 8px;
          border-bottom: 1px solid #1e293b;
        }
        textarea {
          width: 100%;
          height: 150px;
          box-sizing: border-box;
          background: #020617;
          color: #38bdf8;
          border: 1px solid #334155;
          border-radius: 8px;
          padding: 10px;
          font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
          font-size: 12.5px;
          line-height: 1.45;
          resize: vertical;
        }
        textarea:focus {
          outline: none;
          border-color: #38bdf8;
        }
        .toolbar {
          display: flex;
          justify-content: space-between;
          align-items: center;
        }
        .hint {
          font-size: 11px;
          color: #64748b;
        }
        .output-wrap {
          flex: 1;
          min-height: 0;
          padding: 12px 16px;
          overflow-y: auto;
          display: flex;
          flex-direction: column;
          gap: 8px;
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
          padding: 12px;
          font-family: ui-monospace, monospace;
          font-size: 12px;
          color: #a7f3d0;
          white-space: pre-wrap;
          word-break: break-word;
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
          <span class="hint">Press Cmd/Ctrl + Enter to run</span>
          <button class="primary" id="runBtn">▶ Run Cypher</button>
        </div>
      </div>

      <div class="output-wrap">
        <div class="meta" id="meta">Ready for queries</div>
        <pre id="output">// Click "1. Seed Zoo Escape" above to populate the graph.</pre>
      </div>
    `;

    this.textarea = this.shadowRoot.querySelector("#cypher");
    this.outputEl = this.shadowRoot.querySelector("#output");
    this.metaEl = this.shadowRoot.querySelector("#meta");
    this.statusEl = this.shadowRoot.querySelector("#status");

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

    this.textarea.addEventListener("keydown", (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
        e.preventDefault();
        this._emitRun();
      }
    });
  }

  _emitRun() {
    const cypher = this.textarea.value.trim();
    if (!cypher) return;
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
