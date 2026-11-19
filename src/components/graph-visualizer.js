const LABEL_COLORS = {
  Animal: "#f59e0b",
  Zone: "#10b981",
  Item: "#3b82f6",
  Guard: "#ef4444",
  Default: "#8b5cf6"
};

const DEFAULT_EMOJIS = {
  Animal: "🐾",
  Zone: "🗺️",
  Item: "🔑",
  Guard: "👮",
  Default: "⚪"
};

const PALETTE_TABS = {
  Animals: [
    { label: "Animal", emoji: "🐒", name: "Milo", trait: "climber" },
    { label: "Animal", emoji: "🐙", name: "Inky", trait: "aquatic" },
    { label: "Animal", emoji: "🐘", name: "Ellie", trait: "heavy" },
    { label: "Animal", emoji: "🦜", name: "Pip", trait: "flyer" },
    { label: "Animal", emoji: "🦝", name: "Bandit", trait: "lockpick" },
    { label: "Animal", emoji: "🐧", name: "Waddles", trait: "aquatic" },
    { label: "Animal", emoji: "🦒", name: "Stretch", trait: "tall" },
    { label: "Animal", emoji: "🐻", name: "Brutus", trait: "tall" },
    { label: "Animal", emoji: "🦍", name: "Gary", trait: "tall" },
    { label: "Animal", emoji: "🐍", name: "Sally", trait: "climber" },
    { label: "Guard", emoji: "👮", name: "Guard" },
    { label: "Guard", emoji: "🤖", name: "Robbie"}
  ],
  Items: [
    { label: "Item", emoji: "🥜", name: "Peanuts" },
    { label: "Item", emoji: "🐟", name: "Fish" },
    { label: "Item", emoji: "🍌", name: "Banana" },
    { label: "Item", emoji: "🍎", name: "Apple" },
    { label: "Item", emoji: "🪪", name: "Keycard", unlocks: "security_gate" },
    { label: "Item", emoji: "🔧", name: "Wrench", unlocks: "pipe_valve" },
    { label: "Item", emoji: "🗝️", name: "Brass Key", unlocks: "cage_lock" },
    { label: "Item", emoji: "📻", name: "Radio", unlocks: "distraction" }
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

export class GraphVisualizer extends HTMLElement {
  constructor() {
    super();
    this.attachShadow({ mode: "open" });

    this.nodes = [];
    this.edges = [];
    this.nodeMap = new Map();
    this.draggedNode = null;
    this.hoveredNode = null;
    this.selectedNode = null;
    this.selectedEdge = null;
    this.animFrameId = null;
    this.alpha = 1.0;
    this.editMode = true;
    this.linkStartNode = null;
    this.pointerPos = { x: 0, y: 0 };

    this.shadowRoot.innerHTML = `
      <style>
        :host {
          display: block;
          width: 100%;
          height: 100%;
          position: relative;
          background: radial-gradient(circle at center, #1e293b 0%, #0f172a 100%);
          overflow: hidden;
          user-select: none;
        }
        canvas {
          display: block;
          width: 100%;
          height: 100%;
          cursor: grab;
        }
        canvas:active {
          cursor: grabbing;
        }
        .badge {
          position: absolute;
          bottom: 12px;
          left: 12px;
          background: rgba(15, 23, 42, 0.85);
          border: 1px solid #334155;
          color: #94a3b8;
          font-family: ui-monospace, monospace;
          font-size: 12px;
          padding: 4px 10px;
          border-radius: 999px;
          pointer-events: none;
        }
        .side-inspector {
          position: absolute;
          top: 12px;
          right: 12px;
          bottom: 12px;
          width: 320px;
          background: rgba(15, 23, 42, 0.94);
          backdrop-filter: blur(12px);
          -webkit-backdrop-filter: blur(12px);
          border: 1px solid #334155;
          border-radius: 14px;
          box-shadow: 0 16px 36px rgba(0, 0, 0, 0.6);
          display: flex;
          flex-direction: column;
          z-index: 15;
          font-family: system-ui, -apple-system, sans-serif;
          color: #f1f5f9;
          overflow: hidden;
        }
        .inspector-header {
          display: flex;
          align-items: center;
          justify-content: space-between;
          padding: 10px 14px;
          border-bottom: 1px solid #334155;
          background: rgba(30, 41, 59, 0.7);
        }
        .inspector-title {
          font-size: 13px;
          font-weight: 700;
          color: #38bdf8;
          display: flex;
          align-items: center;
          gap: 6px;
        }
        .inspector-body {
          flex: 1;
          overflow-y: auto;
          padding: 12px;
          display: flex;
          flex-direction: column;
          gap: 14px;
        }
        .inspector-body::-webkit-scrollbar {
          width: 6px;
        }
        .inspector-body::-webkit-scrollbar-thumb {
          background: #334155;
          border-radius: 3px;
        }
        .section-box {
          background: #1e293b;
          border: 1px solid #334155;
          border-radius: 10px;
          padding: 10px;
          display: flex;
          flex-direction: column;
          gap: 8px;
        }
        .section-title {
          font-size: 10.5px;
          font-weight: 700;
          text-transform: uppercase;
          letter-spacing: 0.05em;
          color: #94a3b8;
          display: flex;
          justify-content: space-between;
          align-items: center;
        }
        .form-row {
          display: flex;
          flex-direction: column;
          gap: 4px;
        }
        .form-row.inline {
          flex-direction: row;
          align-items: center;
          justify-content: space-between;
        }
        .form-label {
          font-size: 11px;
          color: #94a3b8;
          font-weight: 600;
        }
        .form-input, .form-select, .form-textarea {
          background: #0f172a;
          border: 1px solid #475569;
          color: #f8fafc;
          border-radius: 6px;
          padding: 5px 8px;
          font-size: 12px;
          font-family: inherit;
        }
        .form-textarea {
          min-height: 48px;
          resize: vertical;
        }
        .form-input:focus, .form-select:focus, .form-textarea:focus {
          border-color: #38bdf8;
          outline: none;
        }
        .edge-pills {
          display: flex;
          flex-wrap: wrap;
          gap: 5px;
        }
        .edge-pill {
          background: #1e293b;
          border: 1px solid #334155;
          color: #cbd5e1;
          border-radius: 999px;
          padding: 4px 8px;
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
          padding: 6px 2px;
          display: flex;
          flex-direction: column;
          align-items: center;
          gap: 2px;
          cursor: pointer;
          transition: transform 0.1s ease, border-color 0.12s ease;
        }
        .tile-btn:hover {
          background: #334155;
          border-color: #38bdf8;
          transform: translateY(-1px);
        }
        .tile-btn .emo {
          font-size: 18px;
          line-height: 1.1;
        }
        .tile-btn .lbl {
          font-size: 9px;
          color: #cbd5e1;
          font-weight: 600;
          max-width: 56px;
          overflow: hidden;
          text-overflow: ellipsis;
          white-space: nowrap;
        }
        .btn-action {
          background: #1e293b;
          border: 1px solid #334155;
          color: #f8fafc;
          border-radius: 6px;
          padding: 6px 10px;
          font-size: 11.5px;
          font-weight: 600;
          cursor: pointer;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          gap: 5px;
        }
        .btn-action:hover {
          border-color: #38bdf8;
          background: #334155;
        }
        .btn-action.danger {
          color: #fca5a5;
          border-color: #991b1b;
          background: rgba(153, 27, 27, 0.2);
        }
        .btn-action.danger:hover {
          border-color: #ef4444;
          background: rgba(239, 68, 68, 0.3);
        }
        .btn-action.success {
          background: #15803d;
          border-color: #22c55e;
          color: #ffffff;
        }
        .empty-state {
          color: #64748b;
          font-size: 11.5px;
          font-style: italic;
          padding: 6px 0;
          text-align: center;
        }
      </style>
      <canvas></canvas>
      <div class="badge" id="stats">0 nodes · 0 edges</div>
      
      <div class="side-inspector" id="sideInspector">
        <div class="inspector-header">
          <div class="inspector-title" id="inspectorHeaderTitle">🕸️ Graph Inspector</div>
          <button class="edge-pill" id="clearSelectBtn" style="font-size:10px; padding:2px 8px;">Deselect</button>
        </div>
        <div class="inspector-body">
          <!-- Active Selection (Node or Edge) -->
          <div class="section-box" id="selectionBox">
            <div class="section-title">
              <span id="selectionKind">Selection</span>
              <span id="selectionBadge" style="font-size:9.5px; color:#38bdf8;">None</span>
            </div>
            <div id="selectionForm">
              <div class="empty-state">Click a node or edge to edit its properties</div>
            </div>
          </div>

          <!-- Shift+Drag Tool -->
          <div class="section-box">
            <div class="section-title">Shift+Drag Edge Tool</div>
            <div class="edge-pills" id="edgePills"></div>
            <div style="font-size:10px; color:#94a3b8;">Tip: Hold Shift and drag from one node to another to create relationship.</div>
          </div>

          <!-- Spawn Palette -->
          <div class="section-box">
            <div class="section-title">Spawn Node</div>
            <div class="edge-pills" id="paletteTabs"></div>
            <div class="palette-grid" id="paletteGrid"></div>
          </div>

          <!-- Level Meta & Persistence -->
          <div class="section-box">
            <div class="section-title">Level Settings</div>
            <div style="display:flex; gap:6px;">
              <input id="levelTitleInput" placeholder="Level Title" value="Custom Heist" class="form-input" style="flex:1; min-width:0;" />
              <input id="levelParInput" type="number" value="7" min="1" max="50" title="3-Star Par Moves" class="form-input" style="width:48px; text-align:center;" />
            </div>
            <div style="display:flex; gap:6px;">
              <button id="saveServerBtn" class="btn-action success" style="flex:1;">💾 Save to Server</button>
              <button id="newLevelBtn" class="btn-action" title="Create next level">+ New</button>
            </div>
          </div>
        </div>
      </div>
    `;

    this.canvas = this.shadowRoot.querySelector("canvas");
    this.ctx = this.canvas.getContext("2d");
    this.statsEl = this.shadowRoot.querySelector("#stats");
    this.selectionFormEl = this.shadowRoot.querySelector("#selectionForm");
    this.selectionKindEl = this.shadowRoot.querySelector("#selectionKind");
    this.selectionBadgeEl = this.shadowRoot.querySelector("#selectionBadge");

    this.selectedEdgeType = "CONNECTS_TO";

    const edgePillsEl = this.shadowRoot.querySelector("#edgePills");
    const paletteGridEl = this.shadowRoot.querySelector("#paletteGrid");
    const tabsEl = this.shadowRoot.querySelector("#paletteTabs");

    this.shadowRoot.querySelector("#clearSelectBtn").addEventListener("click", () => {
      this.selectedNode = null;
      this.selectedEdge = null;
      this._renderSelection();
    });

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
      });
      edgePillsEl.appendChild(pill);
    });

    let activeTab = "Animals";
    const renderPaletteGrid = () => {
      paletteGridEl.innerHTML = "";
      (PALETTE_TABS[activeTab] || []).forEach((preset) => {
        const btn = document.createElement("button");
        btn.className = "tile-btn";
        btn.title = `Spawn ${preset.label}: ${preset.name}`;
        btn.innerHTML = `<span class="emo">${preset.emoji}</span><span class="lbl">${preset.name}</span>`;
        btn.addEventListener("click", () => {
          this.dispatchEvent(new CustomEvent("node-create", { detail: { ...preset } }));
        });
        paletteGridEl.appendChild(btn);
      });
    };

    Object.keys(PALETTE_TABS).forEach((tabName) => {
      const tabBtn = document.createElement("button");
      tabBtn.className = "edge-pill" + (tabName === activeTab ? " active" : "");
      tabBtn.style.setProperty("--pill-color", "#0284c7");
      tabBtn.textContent = tabName;
      tabBtn.addEventListener("click", () => {
        activeTab = tabName;
        tabsEl.querySelectorAll("button").forEach((b) => b.classList.remove("active"));
        tabBtn.classList.add("active");
        renderPaletteGrid();
      });
      tabsEl.appendChild(tabBtn);
    });

    renderPaletteGrid();

    this.shadowRoot.querySelector("#saveServerBtn").addEventListener("click", () => {
      this.dispatchEvent(
        new CustomEvent("level-save-server", {
          detail: {
            title: this.shadowRoot.querySelector("#levelTitleInput").value.trim() || "Custom Heist",
            parMoves: Number(this.shadowRoot.querySelector("#levelParInput").value) || 7
          }
        })
      );
    });

    this.shadowRoot.querySelector("#newLevelBtn").addEventListener("click", () => {
      this.dispatchEvent(new CustomEvent("level-create-new"));
    });
  }

  connectedCallback() {
    this._resize();
    this._bindEvents();
    this._startLoop();
  }

  disconnectedCallback() {
    cancelAnimationFrame(this.animFrameId);
    window.removeEventListener("resize", this._onResize);
  }

  /**
   * Updates the graph data while preserving existing node positions
   * so the layout settles smoothly instead of resetting every query.
   */
  setGraph(payload = {}) {
    this.alpha = 0.85;
    const nodes = Array.isArray(payload.nodes) ? payload.nodes : [];
    const edges = Array.isArray(payload.edges) ? payload.edges : [];
    const w = this.canvas.clientWidth || 600;
    const h = this.canvas.clientHeight || 400;

    const nextNodes = nodes.map((raw, index) => {
      const nodeId = raw.id ?? index;
      const existing = this.nodeMap.get(nodeId);

      const primaryLabel = Array.isArray(raw.labels)
        ? raw.labels[0]
        : typeof raw.labels === "string"
          ? raw.labels
          : "Default";

      const props = raw.props?.properties || raw.props || {};

      return {
        id: nodeId,
        label: primaryLabel,
        props,
        name: props.name || props.id || `${primaryLabel} #${nodeId}`,
        emoji: props.emoji || DEFAULT_EMOJIS[primaryLabel] || DEFAULT_EMOJIS.Default,
        color: LABEL_COLORS[primaryLabel] || LABEL_COLORS.Default,
        x: existing ? existing.x : w / 2 + (Math.random() - 0.5) * 180,
        y: existing ? existing.y : h / 2 + (Math.random() - 0.5) * 180,
        vx: existing ? existing.vx : 0,
        vy: existing ? existing.vy : 0,
        radius: 24
      };
    });

    this.nodes = nextNodes;
    this.nodeMap = new Map(nextNodes.map((n) => [n.id, n]));
    this.edges = edges.filter(
      (e) => this.nodeMap.has(e.source) && this.nodeMap.has(e.target)
    );

    this.statsEl.textContent = `${this.nodes.length} nodes · ${this.edges.length} edges`;

    // Keep active selection fresh
    if (this.selectedNode) {
      this.selectedNode = this.nodeMap.get(this.selectedNode.id) || null;
    }
    if (this.selectedEdge) {
      this.selectedEdge = this.edges.find((e) => e.id === this.selectedEdge.id) || null;
    }
    this._renderSelection();
  }

  setLevelMeta({ title, parMoves }) {
    const titleEl = this.shadowRoot.querySelector("#levelTitleInput");
    const parEl = this.shadowRoot.querySelector("#levelParInput");
    if (titleEl) titleEl.value = title || "";
    if (parEl && typeof parMoves === "number") parEl.value = parMoves;
  }

  _resize() {
    const rect = this.getBoundingClientRect();
    const dpr = window.devicePixelRatio || 1;
    this.canvas.width = rect.width * dpr;
    this.canvas.height = rect.height * dpr;
    this.ctx.setTransform(dpr, 0, 0, 0, 0, 0);
  }

  _renderSelection() {
    if (this.selectedNode) {
      const n = this.selectedNode;
      const p = n.props || {};
      this.selectionKindEl.textContent = `${n.label || 'Node'} Inspector`;
      this.selectionBadgeEl.textContent = `ID #${n.id}`;

      let extraFields = '';
      if (n.label === 'Animal') {
        extraFields = `
          <div class="form-row">
            <label class="form-label">Trait</label>
            <select class="form-select" data-field="trait">
              <option value="" ${!p.trait ? 'selected' : ''}>None</option>
              <option value="climber" ${p.trait === 'climber' ? 'selected' : ''}>climber (vent/bars)</option>
              <option value="aquatic" ${p.trait === 'aquatic' ? 'selected' : ''}>aquatic (pipes/water)</option>
              <option value="heavy" ${p.trait === 'heavy' ? 'selected' : ''}>heavy (strength/brute)</option>
              <option value="flyer" ${p.trait === 'flyer' ? 'selected' : ''}>flyer</option>
              <option value="tall" ${p.trait === 'tall' ? 'selected' : ''}>tall</option>
              <option value="lockpick" ${p.trait === 'lockpick' ? 'selected' : ''}>lockpick</option>
            </select>
          </div>
          <div class="form-row">
            <label class="form-label">Catchphrase / Dialogue</label>
            <textarea class="form-textarea" data-field="dialogue" placeholder="Catchphrase when selected...">${p.dialogue || ''}</textarea>
          </div>
          <div class="form-row">
            <label class="form-label">Desire Dialogue (Wants)</label>
            <textarea class="form-textarea" data-field="wantDialogue" placeholder="Dialogue when wanting trade...">${p.wantDialogue || ''}</textarea>
          </div>
        `;
      } else if (n.label === 'Item') {
        extraFields = `
          <div class="form-row">
            <label class="form-label">Unlocks Lock Type</label>
            <select class="form-select" data-field="unlocks">
              <option value="" ${!p.unlocks ? 'selected' : ''}>None (Barter Only)</option>
              <option value="pipe_valve" ${p.unlocks === 'pipe_valve' ? 'selected' : ''}>pipe_valve (Wrench)</option>
              <option value="security_gate" ${p.unlocks === 'security_gate' ? 'selected' : ''}>security_gate (Keycard)</option>
              <option value="cage_lock" ${p.unlocks === 'cage_lock' ? 'selected' : ''}>cage_lock (Brass Key)</option>
              <option value="distraction" ${p.unlocks === 'distraction' ? 'selected' : ''}>distraction (Radio)</option>
            </select>
          </div>
        `;
      } else if (n.label === 'Zone') {
        extraFields = `
          <div class="form-row">
            <label class="form-label">Biome</label>
            <input class="form-input" data-field="biome" value="${p.biome || 'plaza'}" />
          </div>
          <div class="form-row inline">
            <label class="form-label">Is Service Exit?</label>
            <input type="checkbox" data-field="isExit" ${p.isExit ? 'checked' : ''} />
          </div>
        `;
      }

      this.selectionFormEl.innerHTML = `
        <div style="display:flex; flex-direction:column; gap:8px;">
          <div class="form-row inline">
            <label class="form-label">Emoji</label>
            <input class="form-input" data-field="emoji" value="${n.emoji || ''}" style="width:52px; text-align:center; font-size:16px;" />
          </div>
          <div class="form-row">
            <label class="form-label">Name</label>
            <input class="form-input" data-field="name" value="${n.name || ''}" />
          </div>
          ${extraFields}
          <div style="display:flex; gap:6px; margin-top:4px;">
            <button id="applyNodePropsBtn" class="btn-action success" style="flex:1;">Save Properties</button>
            <button id="deleteNodeBtn" class="btn-action danger">🗑️ Delete</button>
          </div>
        </div>
      `;

      this.selectionFormEl.querySelector('#applyNodePropsBtn').addEventListener('click', () => {
        const updated = {};
        this.selectionFormEl.querySelectorAll('[data-field]').forEach((input) => {
          const f = input.dataset.field;
          if (input.type === 'checkbox') {
            updated[f] = input.checked;
          } else {
            updated[f] = input.value.trim();
          }
        });
        this.dispatchEvent(new CustomEvent('node-update', {
          detail: { id: n.id, props: updated }
        }));
      });

      this.selectionFormEl.querySelector('#deleteNodeBtn').addEventListener('click', () => {
        const id = n.id;
        this.selectedNode = null;
        this._renderSelection();
        this.dispatchEvent(new CustomEvent('node-delete', { detail: { id } }));
      });
      return;
    }

    if (this.selectedEdge) {
      const e = this.selectedEdge;
      const s = this.nodeMap.get(e.source);
      const t = this.nodeMap.get(e.target);
      const p = e.props || {};

      this.selectionKindEl.textContent = `Edge :${e.type}`;
      this.selectionBadgeEl.textContent = `${s?.name || e.source} ➔ ${t?.name || e.target}`;

      this.selectionFormEl.innerHTML = `
        <div style="display:flex; flex-direction:column; gap:8px;">
          <div class="form-row inline">
            <label class="form-label">Locked?</label>
            <input type="checkbox" id="edgeLockedInput" ${p.locked ? 'checked' : ''} />
          </div>
          <div class="form-row">
            <label class="form-label">Lock Mechanism (lockType)</label>
            <select class="form-select" id="edgeLockTypeInput">
              <option value="" ${!p.lockType ? 'selected' : ''}>None (Unlocked / Trait)</option>
              <option value="pipe_valve" ${p.lockType === 'pipe_valve' ? 'selected' : ''}>pipe_valve (Wrench)</option>
              <option value="security_gate" ${p.lockType === 'security_gate' ? 'selected' : ''}>security_gate (Keycard)</option>
              <option value="cage_lock" ${p.lockType === 'cage_lock' ? 'selected' : ''}>cage_lock (Brass Key)</option>
            </select>
          </div>
          <div class="form-row">
            <label class="form-label">Required Animal Trait</label>
            <select class="form-select" id="edgeTraitInput">
              <option value="" ${!p.trait ? 'selected' : ''}>None (Any Animal)</option>
              <option value="climber" ${p.trait === 'climber' ? 'selected' : ''}>climber (vent/bars)</option>
              <option value="aquatic" ${p.trait === 'aquatic' ? 'selected' : ''}>aquatic (pipes/water)</option>
              <option value="heavy" ${p.trait === 'heavy' ? 'selected' : ''}>heavy (break obstacles)</option>
              <option value="flyer" ${p.trait === 'flyer' ? 'selected' : ''}>flyer</option>
            </select>
          </div>
          <div class="form-row inline">
            <label class="form-label">Icon / Emoji</label>
            <input class="form-input" id="edgeIconInput" value="${p.icon || '➡️'}" style="width:52px; text-align:center;" />
          </div>
          <div class="section-title" style="margin-top:4px;">Presets</div>
          <div class="edge-pills">
            <button class="edge-pill" data-preset="door">🚪 Door</button>
            <button class="edge-pill" data-preset="locked">🔒 Gate</button>
            <button class="edge-pill" data-preset="valve">🚰 Valve</button>
            <button class="edge-pill" data-preset="cage">🗝️ Cage</button>
            <button class="edge-pill" data-preset="pipe">🕳️ Pipe</button>
            <button class="edge-pill" data-preset="vent">🪜 Vent</button>
          </div>
          <div style="display:flex; gap:6px; margin-top:6px;">
            <button id="applyEdgePropsBtn" class="btn-action success" style="flex:1;">Save Edge</button>
            <button id="deleteEdgeBtn" class="btn-action danger">🗑️ Delete</button>
          </div>
        </div>
      `;

      this.selectionFormEl.querySelectorAll('[data-preset]').forEach((btn) => {
        btn.addEventListener('click', () => {
          this.dispatchEvent(new CustomEvent('edge-update', {
            detail: { id: e.id, preset: btn.dataset.preset }
          }));
        });
      });

      this.selectionFormEl.querySelector('#applyEdgePropsBtn').addEventListener('click', () => {
        const locked = this.selectionFormEl.querySelector('#edgeLockedInput').checked;
        const lockType = this.selectionFormEl.querySelector('#edgeLockTypeInput').value;
        const trait = this.selectionFormEl.querySelector('#edgeTraitInput').value;
        const icon = this.selectionFormEl.querySelector('#edgeIconInput').value.trim() || '➡️';

        const updatedProps = { locked, icon };
        if (lockType) updatedProps.lockType = lockType;
        if (trait) updatedProps.trait = trait;

        this.dispatchEvent(new CustomEvent('edge-update', {
          detail: { id: e.id, props: updatedProps }
        }));
      });

      this.selectionFormEl.querySelector('#deleteEdgeBtn').addEventListener('click', () => {
        const id = e.id;
        this.selectedEdge = null;
        this._renderSelection();
        this.dispatchEvent(new CustomEvent('edge-delete', { detail: { id } }));
      });
      return;
    }

    this.selectionKindEl.textContent = 'Selection';
    this.selectionBadgeEl.textContent = 'None';
    this.selectionFormEl.innerHTML = `<div class="empty-state">Click a node or edge to edit its properties</div>`;
  }

  _bindEvents() {
    this._onResize = () => this._resize();
    window.addEventListener("resize", this._onResize);

    const getMousePos = (e) => {
      const rect = this.canvas.getBoundingClientRect();
      return { x: e.clientX - rect.left, y: e.clientY - rect.top };
    };

    const findNodeAt = (pos) => {
      for (let i = this.nodes.length - 1; i >= 0; i--) {
        const n = this.nodes[i];
        if (Math.hypot(n.x - pos.x, n.y - pos.y) <= n.radius + 4) return n;
      }
      return null;
    };

    const _pointToSegmentPush = (pos, s, t, tolerance) => {
      const px = pos.x, py = pos.y;
      const sx = s.x, sy = s.y, tx = t.x, ty = t.y;
      const vx = tx - sx, vy = ty - sy;
      const wx = px - sx, wy = py - sy;
      const c1 = vx * wx + vy * wy;
      if (c1 <= 0) return Math.hypot(px - sx, py - sy) <= tolerance;
      const c2 = vx * vx + vy * vy;
      if (c2 <= c1) return Math.hypot(px - tx, py - ty) <= tolerance;
      const b = c1 / c2;
      const pbx = sx + b * vx;
      const pby = sy + b * vy;
      return Math.hypot(px - pbx, py - pby) <= tolerance;
    };

    const findEdgeAt = (pos) => {
      for (const edge of this.edges) {
        const s = this.nodeMap.get(edge.source);
        const t = this.nodeMap.get(edge.target);
        if (!s || !t) continue;
        if (_pointToSegmentPush(pos, s, t, 14)) return edge;
      }
      return null;
    };

    this.canvas.addEventListener("mousedown", (e) => {
      const pos = getMousePos(e);
      const hitNode = findNodeAt(pos);

      if (hitNode) {
        this.alpha = Math.max(this.alpha, 0.35);
        this.selectedNode = hitNode;
        this.selectedEdge = null;
        this._renderSelection();
        this.dispatchEvent(new CustomEvent("node-select", { detail: hitNode }));

        if (e.shiftKey) {
          this.linkStartNode = hitNode;
          this.pointerPos = pos;
        } else {
          this.draggedNode = hitNode;
        }
        return;
      }

      const hitEdge = findEdgeAt(pos);
      if (hitEdge) {
        this.selectedEdge = hitEdge;
        this.selectedNode = null;
        this._renderSelection();
        return;
      }

      // Clicked blank canvas background: keep current selection or deselect if not dragging
    });

    window.addEventListener("mousemove", (e) => {
      const pos = getMousePos(e);
      this.pointerPos = pos;

      if (this.linkStartNode) {
        return;
      }

      if (this.draggedNode) {
        this.draggedNode.x = pos.x;
        this.draggedNode.y = pos.y;
        this.draggedNode.vx = 0;
        this.draggedNode.vy = 0;
      } else {
        this.hoveredNode = findNodeAt(pos);
      }
    });

    window.addEventListener("mouseup", (e) => {
      if (this.linkStartNode) {
        const targetNode = findNodeAt(getMousePos(e));
        if (targetNode && targetNode.id !== this.linkStartNode.id) {
          const relType = this.selectedEdgeType;
          this.dispatchEvent(
            new CustomEvent("edge-create", {
              detail: {
                sourceId: this.linkStartNode.id,
                targetId: targetNode.id,
                relType
              }
            })
          );
        }
        this.linkStartNode = null;
      }
      this.draggedNode = null;
    });

    this.canvas.addEventListener("contextmenu", (e) => {
      e.preventDefault();
      const pos = getMousePos(e);
      const hitNode = findNodeAt(pos);
      if (hitNode) {
        if (this.selectedNode?.id === hitNode.id) {
          this.selectedNode = null;
          this._renderSelection();
        }
        this.dispatchEvent(new CustomEvent("node-delete", { detail: { id: hitNode.id } }));
        return;
      }
      const hitEdge = findEdgeAt(pos);
      if (hitEdge) {
        if (this.selectedEdge?.id === hitEdge.id) {
          this.selectedEdge = null;
          this._renderSelection();
        }
        this.dispatchEvent(new CustomEvent("edge-delete", { detail: { id: hitEdge.id } }));
      }
    });
  }

  _stepPhysics() {
    const w = this.canvas.clientWidth;
    const h = this.canvas.clientHeight;
    if (!w || !h) return;

    // Cool down simulation over time; freeze when settled unless dragging
    if (!this.draggedNode) {
      this.alpha *= 0.985;
      if (this.alpha < 0.015) return;
    }

    const alpha = this.alpha;

    const centerX = w / 2;
    const centerY = h / 2;

    // 1. Node-to-node repulsion + gentle center gravity
    for (let i = 0; i < this.nodes.length; i++) {
      const a = this.nodes[i];
      a.vx += (centerX - a.x) * 0.0008 * alpha;
      a.vy += (centerY - a.y) * 0.0008 * alpha;

      for (let j = i + 1; j < this.nodes.length; j++) {
        const b = this.nodes[j];
        const dx = b.x - a.x || 0.1;
        const dy = b.y - a.y || 0.1;
        const dist = Math.hypot(dx, dy);
        const minDist = 185;

        if (dist < minDist) {
          const force = ((minDist - dist) / dist) * 0.15 * alpha;
          a.vx -= dx * force;
          a.vy -= dy * force;
          b.vx += dx * force;
          b.vy += dy * force;
        }
      }
    }

    // 2. Spring attraction along relationship edges
    for (const edge of this.edges) {
      const s = this.nodeMap.get(edge.source);
      const t = this.nodeMap.get(edge.target);
      if (!s || !t) continue;

      const dx = t.x - s.x;
      const dy = t.y - s.y;
      const dist = Math.hypot(dx, dy) || 1;
      const targetLength = 190;
      const spring = ((dist - targetLength) / dist) * 0.025 * alpha;

      s.vx += dx * spring;
      s.vy += dy * spring;
      t.vx -= dx * spring;
      t.vy -= dy * spring;
    }

    // 3. Edge-to-edge crossing repulsion (untangles crossed lines)
    for (let i = 0; i < this.edges.length; i++) {
      const e1 = this.edges[i];
      const a = this.nodeMap.get(e1.source);
      const b = this.nodeMap.get(e1.target);
      if (!a || !b) continue;

      for (let j = i + 1; j < this.edges.length; j++) {
        const e2 = this.edges[j];
        // Skip edges that share an endpoint
        if (
          e1.source === e2.source ||
          e1.source === e2.target ||
          e1.target === e2.source ||
          e1.target === e2.target
        ) {
          continue;
        }

        const c = this.nodeMap.get(e2.source);
        const d = this.nodeMap.get(e2.target);
        if (!c || !d) continue;

        if (this._segmentsIntersect(a, b, c, d)) {
          // Push midpoints of the two crossing edges apart
          const mid1X = (a.x + b.x) / 2;
          const mid1Y = (a.y + b.y) / 2;
          const mid2X = (c.x + d.x) / 2;
          const mid2Y = (c.y + d.y) / 2;

          let dx = mid1X - mid2X;
          let dy = mid1Y - mid2Y;
          const dist = Math.hypot(dx, dy) || 1;
          dx /= dist;
          dy /= dist;

          const push = 1.2 * alpha;
          a.vx += dx * push;
          a.vy += dy * push;
          b.vx += dx * push;
          b.vy += dy * push;
          c.vx -= dx * push;
          c.vy -= dy * push;
          d.vx -= dx * push;
          d.vy -= dy * push;
        }
      }
    }

    // 4. Node-to-edge repulsion (keeps nodes from sitting on top of arrows)
    for (const edge of this.edges) {
      const a = this.nodeMap.get(edge.source);
      const b = this.nodeMap.get(edge.target);
      if (!a || !b) continue;

      for (const n of this.nodes) {
        if (n === a || n === b) continue;
        const push = this._pointToSegmentPush(n, a, b, 75);
        if (push) {
          n.vx += push.fx;
          n.vy += push.fy;
          a.vx -= push.fx * 0.3;
          a.vy -= push.fy * 0.3;
          b.vx -= push.fx * 0.3;
          b.vy -= push.fy * 0.3;
        }
      }
    }

    // 5. Clamp velocity, apply damping, and keep inside viewport cushion
    const MAX_VEL = 6;
    const MARGIN = 56;

    for (const n of this.nodes) {
      if (n === this.draggedNode) continue;

      // Damping
      n.vx *= 0.82;
      n.vy *= 0.82;

      // Soft wall repulsion so nodes never slam into or past borders
      if (n.x < MARGIN) n.vx += (MARGIN - n.x) * 0.08;
      if (n.x > w - MARGIN) n.vx -= (n.x - (w - MARGIN)) * 0.08;
      if (n.y < MARGIN) n.vy += (MARGIN - n.y) * 0.08;
      if (n.y > h - MARGIN) n.vy -= (n.y - (h - MARGIN)) * 0.08;

      // Hard speed cap prevents physics explosions on edge mutations
      const speed = Math.hypot(n.vx, n.vy);
      if (speed > MAX_VEL) {
        n.vx = (n.vx / speed) * MAX_VEL;
        n.vy = (n.vy / speed) * MAX_VEL;
      }

      n.x = Math.max(36, Math.min(w - 36, n.x + n.vx));
      n.y = Math.max(36, Math.min(h - 36, n.y + n.vy));
    }
  }

  _segmentsIntersect(a, b, c, d) {
    const ccw = (p1, p2, p3) =>
      (p3.y - p1.y) * (p2.x - p1.x) > (p2.y - p1.y) * (p3.x - p1.x);
    return (
      ccw(a, c, d) !== ccw(b, c, d) &&
      ccw(a, b, c) !== ccw(a, b, d)
    );
  }

  _pointToSegmentPush(p, a, b, minClearance) {
    const abx = b.x - a.x;
    const aby = b.y - a.y;
    const lenSq = abx * abx + aby * aby || 1;
    const t = Math.max(0.1, Math.min(0.9, ((p.x - a.x) * abx + (p.y - a.y) * aby) / lenSq));

    const closestX = a.x + t * abx;
    const closestY = a.y + t * aby;
    const dx = p.x - closestX;
    const dy = p.y - closestY;
    const dist = Math.hypot(dx, dy);

    if (dist < minClearance) {
      const strength = ((minClearance - dist) / minClearance) * 0.9 * (this.alpha ?? 1);
      const nx = dist > 0.01 ? dx / dist : 0;
      const ny = dist > 0.01 ? dy / dist : -1;
      return { fx: nx * strength, fy: ny * strength };
    }
    return null;
  }


  _draw() {
    const ctx = this.ctx;
    const w = this.canvas.clientWidth;
    const h = this.canvas.clientHeight;
    if (!w || !h) return;

    const dpr = window.devicePixelRatio || 1;
    const targetW = Math.round(w * dpr);
    const targetH = Math.round(h * dpr);

    // Keep backing buffer locked to exact CSS layout size so circles never stretch
    if (this.canvas.width !== targetW || this.canvas.height !== targetH) {
      this.canvas.width = targetW;
      this.canvas.height = targetH;
    }

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);

    // 1. Draw edges & relationship labels
    const drawnPairs = new Set();

    for (const edge of this.edges) {
      const s = this.nodeMap.get(edge.source);
      const t = this.nodeMap.get(edge.target);
      if (!s || !t) continue;

      // Identify reciprocal/bidirectional edges between the same two nodes
      const pairKey = edge.source < edge.target 
        ? `${edge.source}-${edge.target}-${edge.type}`
        : `${edge.target}-${edge.source}-${edge.type}`;
      
      const isReverse = edge.source > edge.target;
      const reverseEdge = this.edges.find(
        (other) => other !== edge && 
                   other.source === edge.target && 
                   other.target === edge.source && 
                   other.type === edge.type
      );
      const isBidirectional = Boolean(reverseEdge || edge.props?.bidirectional);

      if (isBidirectional) {
        if (drawnPairs.has(pairKey)) continue;
        drawnPairs.add(pairKey);
      }

      const rS = s.radius || 24;
      const rT = t.radius || 24;
      const angle = Math.atan2(t.y - s.y, t.x - s.x);

      const isSelected = this.selectedEdge && (
        this.selectedEdge.id === edge.id || 
        (reverseEdge && this.selectedEdge.id === reverseEdge.id)
      );

      // Endpoints trimmed to node boundary
      const startX = s.x + Math.cos(angle) * (rS + (isBidirectional ? 6 : 0));
      const startY = s.y + Math.sin(angle) * (rS + (isBidirectional ? 6 : 0));
      const endX = t.x - Math.cos(angle) * (rT + 6);
      const endY = t.y - Math.sin(angle) * (rT + 6);

      ctx.strokeStyle = isSelected ? "#38bdf8" : "#64748b";
      ctx.lineWidth = isSelected ? 3.5 : 2;
      ctx.beginPath();
      ctx.moveTo(startX, startY);
      ctx.lineTo(endX, endY);
      ctx.stroke();

      // Forward Arrowhead (at target)
      ctx.fillStyle = isSelected ? "#38bdf8" : "#94a3b8";
      ctx.beginPath();
      ctx.moveTo(endX, endY);
      ctx.lineTo(endX - 10 * Math.cos(angle - 0.35), endY - 10 * Math.sin(angle - 0.35));
      ctx.lineTo(endX - 10 * Math.cos(angle + 0.35), endY - 10 * Math.sin(angle + 0.35));
      ctx.closePath();
      ctx.fill();

      // Backward Arrowhead (at source) if bidirectional
      if (isBidirectional) {
        ctx.beginPath();
        ctx.moveTo(startX, startY);
        ctx.lineTo(startX + 10 * Math.cos(angle - 0.35), startY + 10 * Math.sin(angle - 0.35));
        ctx.lineTo(startX + 10 * Math.cos(angle + 0.35), startY + 10 * Math.sin(angle + 0.35));
        ctx.closePath();
        ctx.fill();
      }

      // Edge icon / label badge at midpoint
      const midX = (startX + endX) / 2;
      const midY = (startY + endY) / 2;

      // Optional icon display (e.g. 🚰, 🔒, 🚪, 🕳️)
      const edgeIcon = edge.props?.icon || (reverseEdge?.props?.icon) || "";
      const lockBadge = (edge.props?.locked || reverseEdge?.props?.locked) ? "🔒" : "";
      const labelText = lockBadge || edgeIcon 
        ? `${lockBadge} ${edgeIcon} :${edge.type}`.trim()
        : `:${edge.type}`;

      ctx.font = isSelected ? "bold 11px ui-monospace, monospace" : "11px ui-monospace, monospace";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";

      // Background pill for label legibility
      const textWidth = ctx.measureText(labelText).width;
      ctx.fillStyle = "rgba(15, 23, 42, 0.85)";
      ctx.fillRect(midX - textWidth / 2 - 4, midY - 16, textWidth + 8, 16);
      ctx.strokeStyle = isSelected ? "#38bdf8" : "rgba(100, 116, 139, 0.4)";
      ctx.lineWidth = 1;
      ctx.strokeRect(midX - textWidth / 2 - 4, midY - 16, textWidth + 8, 16);

      ctx.fillStyle = isSelected ? "#ffffff" : "#cbd5e1";
      ctx.fillText(labelText, midX, midY - 8);
    }

    // Draw active Shift+Drag relationship preview line
    if (this.linkStartNode) {
      ctx.save();
      ctx.strokeStyle = "#fbbf24";
      ctx.lineWidth = 3;
      ctx.setLineDash([6, 4]);
      ctx.beginPath();
      ctx.moveTo(this.linkStartNode.x, this.linkStartNode.y);
      ctx.lineTo(this.pointerPos.x, this.pointerPos.y);
      ctx.stroke();
      ctx.restore();
    }

    // 2. Draw nodes with emoji stamps
    for (const n of this.nodes) {
      const r = n.radius || 24;
      const isHovered = this.hoveredNode === n || this.draggedNode === n;

      ctx.beginPath();
      ctx.arc(n.x, n.y, r, 0, Math.PI * 2);
      ctx.fillStyle = "#1e293b";
      ctx.fill();
      ctx.lineWidth = isHovered ? 3.5 : 2.5;
      ctx.strokeStyle = isHovered ? "#ffffff" : (n.color || "#38bdf8");
      ctx.stroke();

      // Center emoji
      ctx.font = "22px sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(String(n.emoji || "🐾"), n.x, n.y + 1);

      // Node name underneath
      ctx.font = "600 12px system-ui, sans-serif";
      ctx.fillStyle = "#f8fafc";
      ctx.fillText(String(n.name || n.id), n.x, n.y + r + 14);
    }
  }

  _startLoop() {
    if (this.animFrameId) cancelAnimationFrame(this.animFrameId);
    const tick = () => {
      try {
        this._stepPhysics();
        this._draw();
      } catch (err) {
        console.error("[GraphVisualizer render error]", err);
      }
      this.animFrameId = requestAnimationFrame(tick);
    };
    this.animFrameId = requestAnimationFrame(tick);
  }

}

customElements.define("graph-visualizer", GraphVisualizer);
