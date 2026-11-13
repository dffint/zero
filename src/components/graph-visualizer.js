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
        .editor-bar {
          position: absolute;
          top: 14px;
          right: 14px;
          z-index: 12;
          display: flex;
          align-items: center;
          gap: 6px;
          background: rgba(15, 23, 42, 0.92);
          border: 1px solid #334155;
          border-radius: 10px;
          padding: 6px 10px;
          font-family: system-ui, sans-serif;
          font-size: 12px;
          color: #e2e8f0;
          flex-wrap: wrap;
        }
        .editor-bar select, .editor-bar input, .editor-bar button {
          background: #1e293b;
          border: 1px solid #475569;
          color: #f8fafc;
          border-radius: 6px;
          padding: 4px 8px;
          font-size: 11px;
        }
        .editor-bar button {
          cursor: pointer;
          font-weight: 600;
        }
        .editor-bar button.active {
          background: #d97706;
          border-color: #fbbf24;
          color: #ffffff;
        }
      </style>
      <canvas></canvas>
      <div class="badge" id="stats">0 nodes · 0 edges</div>
      <div class="editor-bar">
        <button id="toggleEditBtn">🛠️ Edit: OFF</button>
        <select id="edgeTypeSelect" title="Relationship type for Shift+Drag">
          <option value="WANTS">[:WANTS]</option>
          <option value="CARRIES">[:CARRIES]</option>
          <option value="IN_ZONE">[:IN_ZONE]</option>
          <option value="CONNECTS_TO">[:CONNECTS_TO]</option>
        </select>
        <span style="color:#64748b;">|</span>
        <select id="newLabelSelect">
          <option value="Animal">Animal</option>
          <option value="Item">Item</option>
          <option value="Guard">Guard</option>
          <option value="Zone">Zone</option>
        </select>
        <input id="newEmojiInput" value="🦜" style="width:32px; text-align:center;" title="Emoji" />
        <input id="newNameInput" placeholder="Name (e.g. Pip)" style="width:95px;" />
        <button id="addNodeBtn">+ Node</button>
      </div>
    `;

    this.canvas = this.shadowRoot.querySelector("canvas");
    this.ctx = this.canvas.getContext("2d");
    this.statsEl = this.shadowRoot.querySelector("#stats");

    const toggleEditBtn = this.shadowRoot.querySelector("#toggleEditBtn");
    const edgeTypeSelect = this.shadowRoot.querySelector("#edgeTypeSelect");

    toggleEditBtn.addEventListener("click", () => {
      this.editMode = !this.editMode;
      toggleEditBtn.textContent = this.editMode ? "🛠️ Edit: ON (Shift+Drag)" : "🛠️ Edit: OFF";
      toggleEditBtn.classList.toggle("active", this.editMode);
    });

    this.shadowRoot.querySelector("#addNodeBtn").addEventListener("click", () => {
      const label = this.shadowRoot.querySelector("#newLabelSelect").value;
      const emoji = this.shadowRoot.querySelector("#newEmojiInput").value.trim() || "🐾";
      const nameInput = this.shadowRoot.querySelector("#newNameInput");
      const name = nameInput.value.trim() || `${label}_${Math.floor(Math.random() * 90 + 10)}`;
      nameInput.value = "";

      this.dispatchEvent(
        new CustomEvent("node-create", {
          detail: { label, emoji, name }
        })
      );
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
      if (!hit) return;

      this.alpha = Math.max(this.alpha, 0.35);
      this.dispatchEvent(new CustomEvent("node-select", { detail: hit }));

      if (this.editMode && e.shiftKey) {
        this.linkStartNode = hit;
        this.pointerPos = pos;
      } else {
        this.draggedNode = hit;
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
          const relType = this.shadowRoot.querySelector("#edgeTypeSelect").value;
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
