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
    this.selectedNode = null;
    this.selectedEdge = null;
    this.animFrameId = null;
    this.alpha = 1.0;
    this.linkStartNode = null;
    this.pointerPos = { x: 0, y: 0 };
    this.selectedEdgeType = "CONNECTS_TO";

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
      </style>
      <canvas></canvas>
      <div class="badge" id="stats">0 nodes · 0 edges</div>
    `;

    this.canvas = this.shadowRoot.querySelector("canvas");
    this.ctx = this.canvas.getContext("2d");
    this.statsEl = this.shadowRoot.querySelector("#stats");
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

  setEdgeType(relType) {
    if (relType) this.selectedEdgeType = relType;
  }

  /**
   * Updates graph data while preserving existing node coordinates
   * so the layout settles smoothly instead of jarring resets.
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

    // Keep active selection pointer aligned
    if (this.selectedNode) {
      this.selectedNode = this.nodeMap.get(this.selectedNode.id) || null;
    }
    if (this.selectedEdge) {
      this.selectedEdge = this.edges.find((e) => e.id === this.selectedEdge.id) || null;
    }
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
        this.dispatchEvent(new CustomEvent("node-select", {
          bubbles: true,
          composed: true,
          detail: { node: hitNode, nodeMap: this.nodeMap }
        }));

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
        this.dispatchEvent(new CustomEvent("edge-select", {
          bubbles: true,
          composed: true,
          detail: { edge: hitEdge, nodeMap: this.nodeMap }
        }));
        return;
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
              bubbles: true,
              composed: true,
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
        }
        this.dispatchEvent(new CustomEvent("node-delete", {
          bubbles: true,
          composed: true,
          detail: { id: hitNode.id }
        }));
        return;
      }
      const hitEdge = findEdgeAt(pos);
      if (hitEdge) {
        if (this.selectedEdge?.id === hitEdge.id) {
          this.selectedEdge = null;
        }
        this.dispatchEvent(new CustomEvent("edge-delete", {
          bubbles: true,
          composed: true,
          detail: { id: hitEdge.id }
        }));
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

    // 4. Node-to-edge repulsion (keeps nodes off arrow segments)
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

    // 5. Clamp velocity, apply damping, inside viewport cushion
    const MAX_VEL = 6;
    const MARGIN = 56;

    for (const n of this.nodes) {
      if (n === this.draggedNode) continue;

      n.vx *= 0.82;
      n.vy *= 0.82;

      if (n.x < MARGIN) n.vx += (MARGIN - n.x) * 0.08;
      if (n.x > w - MARGIN) n.vx -= (n.x - (w - MARGIN)) * 0.08;
      if (n.y < MARGIN) n.vy += (MARGIN - n.y) * 0.08;
      if (n.y > h - MARGIN) n.vy -= (n.y - (h - MARGIN)) * 0.08;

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

    if (this.canvas.width !== targetW || this.canvas.height !== targetH) {
      this.canvas.width = targetW;
      this.canvas.height = targetH;
    }

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);

    // 1. Draw edges with bidirectional detection
    const drawnPairs = new Set();

    for (const edge of this.edges) {
      const s = this.nodeMap.get(edge.source);
      const t = this.nodeMap.get(edge.target);
      if (!s || !t) continue;

      const pairKey = edge.source < edge.target 
        ? `${edge.source}-${edge.target}-${edge.type}`
        : `${edge.target}-${edge.source}-${edge.type}`;
      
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

      // Forward Arrowhead
      ctx.fillStyle = isSelected ? "#38bdf8" : "#94a3b8";
      ctx.beginPath();
      ctx.moveTo(endX, endY);
      ctx.lineTo(endX - 10 * Math.cos(angle - 0.35), endY - 10 * Math.sin(angle - 0.35));
      ctx.lineTo(endX - 10 * Math.cos(angle + 0.35), endY - 10 * Math.sin(angle + 0.35));
      ctx.closePath();
      ctx.fill();

      // Backward Arrowhead if bidirectional
      if (isBidirectional) {
        ctx.beginPath();
        ctx.moveTo(startX, startY);
        ctx.lineTo(startX + 10 * Math.cos(angle - 0.35), startY + 10 * Math.sin(angle - 0.35));
        ctx.lineTo(startX + 10 * Math.cos(angle + 0.35), startY + 10 * Math.sin(angle + 0.35));
        ctx.closePath();
        ctx.fill();
      }

      // Midpoint Label
      const midX = (startX + endX) / 2;
      const midY = (startY + endY) / 2;

      const edgeIcon = edge.props?.icon || (reverseEdge?.props?.icon) || "";
      const lockBadge = (edge.props?.locked || reverseEdge?.props?.locked) ? "🔒" : "";
      const labelText = lockBadge || edgeIcon 
        ? `${lockBadge} ${edgeIcon} :${edge.type}`.trim()
        : `:${edge.type}`;

      ctx.font = isSelected ? "bold 11px ui-monospace, monospace" : "11px ui-monospace, monospace";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";

      const textWidth = ctx.measureText(labelText).width;
      ctx.fillStyle = "rgba(15, 23, 42, 0.85)";
      ctx.fillRect(midX - textWidth / 2 - 4, midY - 16, textWidth + 8, 16);
      ctx.strokeStyle = isSelected ? "#38bdf8" : "rgba(100, 116, 139, 0.4)";
      ctx.lineWidth = 1;
      ctx.strokeRect(midX - textWidth / 2 - 4, midY - 16, textWidth + 8, 16);

      ctx.fillStyle = isSelected ? "#ffffff" : "#cbd5e1";
      ctx.fillText(labelText, midX, midY - 8);
    }

    // Active Shift+Drag line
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

    // 2. Draw nodes
    for (const n of this.nodes) {
      const r = n.radius || 24;
      const isSelected = this.selectedNode && this.selectedNode.id === n.id;
      const isHovered = this.hoveredNode === n || this.draggedNode === n;

      ctx.beginPath();
      ctx.arc(n.x, n.y, r, 0, Math.PI * 2);
      ctx.fillStyle = "#1e293b";
      ctx.fill();
      ctx.lineWidth = isSelected ? 4 : (isHovered ? 3.5 : 2.5);
      ctx.strokeStyle = isSelected ? "#38bdf8" : (isHovered ? "#ffffff" : (n.color || "#38bdf8"));
      ctx.stroke();

      ctx.font = "22px sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(String(n.emoji || "🐾"), n.x, n.y + 1);

      ctx.font = isSelected ? "bold 12px system-ui, sans-serif" : "600 12px system-ui, sans-serif";
      ctx.fillStyle = isSelected ? "#38bdf8" : "#f8fafc";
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
