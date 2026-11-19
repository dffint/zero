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
    this.animFrameId = null;
    this.alpha = 1.0;
    this.editMode = false;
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
        .editor-panel {
          position: absolute;
          top: 14px;
          right: 14px;
          z-index: 12;
          display: flex;
          flex-direction: column;
          align-items: flex-end;
          gap: 8px;
          font-family: system-ui, sans-serif;
        }
        .edit-toggle {
          background: rgba(15, 23, 42, 0.92);
          border: 1px solid #334155;
          color: #e2e8f0;
          border-radius: 999px;
          padding: 6px 14px;
          font-size: 12px;
          font-weight: 700;
          cursor: pointer;
          box-shadow: 0 6px 20px rgba(0, 0, 0, 0.45);
        }
        .edit-toggle.active {
          background: #d97706;
          border-color: #fbbf24;
          color: #ffffff;
        }
        .drawer {
          background: rgba(15, 23, 42, 0.95);
          border: 1px solid #334155;
          border-radius: 14px;
          padding: 12px;
          width: 236px;
          box-shadow: 0 14px 36px rgba(0, 0, 0, 0.65);
          display: flex;
          flex-direction: column;
          gap: 10px;
        }
        .drawer.hidden {
          display: none;
        }
        .section-title {
          font-size: 10px;
          font-weight: 700;
          text-transform: uppercase;
          letter-spacing: 0.06em;
          color: #94a3b8;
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
          padding: 4px 9px;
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
          background: #1e293b;
          border: 1px solid #334155;
          border-radius: 10px;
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
          font-size: 20px;
          line-height: 1.1;
        }
        .tile-btn .lbl {
          font-size: 9.5px;
          color: #cbd5e1;
          font-weight: 600;
          max-width: 48px;
          overflow: hidden;
          text-overflow: ellipsis;
          white-space: nowrap;
        }
        .edge-popover {
          position: absolute;
          z-index: 25;
          background: rgba(15, 23, 42, 0.96);
          border: 1px solid #38bdf8;
          border-radius: 12px;
          padding: 8px;
          display: flex;
          flex-direction: column;
          gap: 5px;
          box-shadow: 0 12px 32px rgba(0,0,0,0.75);
          font-family: system-ui, sans-serif;
          min-width: 165px;
        }
        .edge-popover.hidden { display: none; }
        .edge-popover .pop-title { font-size: 10px; font-weight: 700; text-transform: uppercase; color: #94a3b8; padding: 0 4px 4px; border-bottom: 1px solid #1e293b; }
        .edge-popover button { background: #1e293b; border: 1px solid #334155; color: #f8fafc; border-radius: 6px; padding: 5px 8px; font-size: 11.5px; font-weight: 600; text-align: left; cursor: pointer; }
        .edge-popover button:hover { background: #334155; border-color: #38bdf8; }
        .edge-popover button.danger { color: #fca5a5; border-color: #7f1d1d; }
      </style>
      <canvas></canvas>
      <div class="badge" id="stats">0 nodes · 0 edges</div>
      <div class="edge-popover hidden" id="edgePopover">
        <div class="pop-title" id="popTitle">Connector Settings</div>
        <button data-preset="door">🚪 Open Doorway</button>
        <button data-preset="locked">🔒 Locked Security Gate</button>
        <button data-preset="pipe">🕳️ Aquatic Pipe (🐙)</button>
        <button data-preset="vent">🪜 Climber Air Vent (🐒)</button>
        <button data-preset="delete" class="danger">🗑️ Delete Relationship</button>
      </div>
      <div class="editor-panel">
        <button class="edit-toggle" id="toggleEditBtn">🛠️ Edit Graph: OFF</button>
        <div class="drawer hidden" id="editorDrawer">
          <div class="section-title">1. Shift+Drag Edge Verb</div>
          <div class="edge-pills" id="edgePills"></div>
          <div class="section-title">2. Spawn Node</div>
          <div class="tab-bar" id="paletteTabs" style="display:flex; gap:4px;"></div>
          <div class="palette-grid" id="paletteGrid"></div>
          <div class="section-title">3. Server Level File</div>
          <div style="display:flex; gap:5px;">
            <input id="levelTitleInput" placeholder="Level Title" value="Custom Heist"
              style="flex:1;min-width:0;background:#1e293b;color:#f8fafc;border:1px solid #475569;border-radius:6px;padding:4px 6px;font-size:11px;" />
            <input id="levelParInput" type="number" value="7" min="1" max="50" title="3-Star Par Moves"
              style="width:44px;background:#1e293b;color:#f8fafc;border:1px solid #475569;border-radius:6px;padding:4px;font-size:11px;text-align:center;" />
          </div>
          <div style="display:flex; gap:6px;">
            <button id="saveServerBtn" class="edge-pill" style="flex:1;background:#16a34a;border-color:#4ade80;color:#fff;text-align:center;">💾 Save to Server</button>
            <button id="newLevelBtn" class="edge-pill" style="background:#0284c7;border-color:#38bdf8;color:#fff;text-align:center;" title="Create next level file on disk">+ New</button>
          </div>
        </div>
      </div>
    `;

    this.canvas = this.shadowRoot.querySelector("canvas");
    this.ctx = this.canvas.getContext("2d");
    this.statsEl = this.shadowRoot.querySelector("#stats");

    this.selectedEdgeType = "WANTS";

    const toggleEditBtn = this.shadowRoot.querySelector("#toggleEditBtn");
    const editorDrawer = this.shadowRoot.querySelector("#editorDrawer");
    const edgePillsEl = this.shadowRoot.querySelector("#edgePills");
    const paletteGridEl = this.shadowRoot.querySelector("#paletteGrid");

    toggleEditBtn.addEventListener("click", () => {
      this.editMode = !this.editMode;
      toggleEditBtn.textContent = this.editMode ? "🛠️ Edit Graph: ON" : "🛠️ Edit Graph: OFF";
      toggleEditBtn.classList.toggle("active", this.editMode);
      editorDrawer.classList.toggle("hidden", !this.editMode);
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

    const tabsEl = this.shadowRoot.querySelector("#paletteTabs");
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

    this.activePopoverEdge = null;
    this.popoverEl = this.shadowRoot.querySelector("#edgePopover");
    this.popoverEl.querySelectorAll("button").forEach((btn) => {
      btn.addEventListener("click", () => {
        const edge = this.activePopoverEdge;
        this.popoverEl.classList.add("hidden");
        this.activePopoverEdge = null;
        if (!edge) return;
        const preset = btn.dataset.preset;
        if (preset === "delete") {
          this.dispatchEvent(new CustomEvent("edge-delete", { detail: { id: edge.id } }));
        } else {
          this.dispatchEvent(new CustomEvent("edge-update", { detail: { id: edge.id, preset } }));
        }
      });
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

    this.canvas.addEventListener("mousedown", (e) => {
      const pos = getMousePos(e);
      const hit = findNodeAt(pos);

      // Hide any open edge popover first
      if (this.popoverEl) {
        this.popoverEl.classList.add("hidden");
        this.activePopoverEdge = null;
      }

      if (hit) {
        this.alpha = Math.max(this.alpha, 0.35);
        this.dispatchEvent(new CustomEvent("node-select", { detail: hit }));

        if (this.editMode && e.shiftKey) {
          this.linkStartNode = hit;
          this.pointerPos = pos;
        } else {
          this.draggedNode = hit;
        }
        return;
      }

      // Edge popover in edit mode
      if (this.editMode) {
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
        const hitEdge = this.edges.find(edge => {
          const s = this.nodeMap.get(edge.source);
          const t = this.nodeMap.get(edge.target);
          return s && t && _pointToSegmentPush(pos, s, t, 18);
        });
        if (hitEdge) {
          this.activePopoverEdge = hitEdge;
          const popTitle = this.shadowRoot.querySelector("#popTitle");
          if (popTitle) popTitle.textContent = `[:${hitEdge.type}] Options`;
          if (this.popoverEl) {
            this.popoverEl.style.left = `${Math.min(this.canvas.clientWidth - 180, pos.x + 8)}px`;
            this.popoverEl.style.top = `${Math.min(this.canvas.clientHeight - 190, pos.y + 8)}px`;
            this.popoverEl.classList.remove("hidden");
          }
        }
      }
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
        if (_pointToSegmentPush(pos, s, t, 12)) return edge;
      }
      return null;
    };

    this.canvas.addEventListener("contextmenu", (e) => {
      if (!this.editMode) return;
      e.preventDefault();
      const pos = getMousePos(e);
      const hitNode = findNodeAt(pos);
      if (hitNode) {
        this.dispatchEvent(new CustomEvent("node-delete", { detail: { id: hitNode.id } }));
        return;
      }
      const hitEdge = findEdgeAt(pos);
      if (hitEdge) {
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
    for (const edge of this.edges) {
      const s = this.nodeMap.get(edge.source);
      const t = this.nodeMap.get(edge.target);
      if (!s || !t) continue;

      const rS = s.radius || 24;
      const rT = t.radius || 24;
      const angle = Math.atan2(t.y - s.y, t.x - s.x);

      const startX = s.x + Math.cos(angle) * rS;
      const startY = s.y + Math.sin(angle) * rS;
      const endX = t.x - Math.cos(angle) * (rT + 6);
      const endY = t.y - Math.sin(angle) * (rT + 6);

      ctx.strokeStyle = "#64748b";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(startX, startY);
      ctx.lineTo(endX, endY);
      ctx.stroke();

      // Arrowhead
      ctx.fillStyle = "#94a3b8";
      ctx.beginPath();
      ctx.moveTo(endX, endY);
      ctx.lineTo(endX - 10 * Math.cos(angle - 0.35), endY - 10 * Math.sin(angle - 0.35));
      ctx.lineTo(endX - 10 * Math.cos(angle + 0.35), endY - 10 * Math.sin(angle + 0.35));
      ctx.closePath();
      ctx.fill();

      // Edge label
      const midX = (startX + endX) / 2;
      const midY = (startY + endY) / 2;
      ctx.font = "11px ui-monospace, monospace";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillStyle = "#cbd5e1";
      ctx.fillText(String(edge.type || ""), midX, midY - 8);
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
