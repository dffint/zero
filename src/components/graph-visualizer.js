import {
  segmentsIntersect,
  pointToSegmentPush,
  inferRelationship
} from "./graph/edge-geometry.js";
import {
  drawGraphEdges,
  findEdgeAtPosition,
  buildEdgeTooltip
} from "./graph/edge-renderer.js";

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
    this.hoveredEdge = null;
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
        canvas.pointer {
          cursor: pointer !important;
        }
        .badge {
          position: absolute;
          bottom: 12px;
          left: 12px;
          background: rgba(15, 23, 42, 0.85);
          border: 1px solid #334155;
          color: #94a3b8;
          font-family: ui-monospace, monospace;
          font-size: 11.5px;
          padding: 4px 10px;
          border-radius: 999px;
          pointer-events: none;
        }
        .mini-legend {
          position: absolute;
          bottom: 12px;
          right: 12px;
          background: rgba(15, 23, 42, 0.88);
          border: 1px solid #334155;
          backdrop-filter: blur(4px);
          border-radius: 8px;
          padding: 5px 10px;
          display: flex;
          align-items: center;
          gap: 10px;
          font-family: system-ui, -apple-system, sans-serif;
          font-size: 10.5px;
          font-weight: 600;
          color: #94a3b8;
          pointer-events: none;
          box-shadow: 0 4px 12px rgba(0,0,0,0.3);
        }
        .legend-item {
          display: flex;
          align-items: center;
          gap: 4px;
        }
        .legend-swatch {
          display: inline-block;
          width: 14px;
          height: 3px;
          border-radius: 1px;
        }
        .legend-swatch.dashed {
          border-top: 2px dashed #f43f5e;
          height: 0;
        }
        .edge-tooltip {
          position: absolute;
          pointer-events: none;
          background: rgba(15, 23, 42, 0.95);
          border: 1px solid #38bdf8;
          box-shadow: 0 6px 16px rgba(0, 0, 0, 0.45);
          color: #f8fafc;
          padding: 5px 10px;
          border-radius: 6px;
          font-family: ui-monospace, monospace;
          font-size: 11px;
          transform: translate(-50%, -130%);
          white-space: nowrap;
          z-index: 10;
          display: none;
        }
        .drag-popover {
          position: absolute;
          z-index: 20;
          background: #0f172a;
          border: 1px solid #38bdf8;
          box-shadow: 0 8px 24px rgba(0, 0, 0, 0.55);
          border-radius: 10px;
          padding: 8px;
          display: flex;
          flex-direction: column;
          gap: 6px;
          transform: translate(-50%, -100%);
          margin-top: -10px;
          animation: popin 0.12s ease-out;
        }
        @keyframes popin {
          from { opacity: 0; transform: translate(-50%, -90%) scale(0.95); }
          to { opacity: 1; transform: translate(-50%, -100%) scale(1); }
        }
        .popover-title {
          font-family: system-ui, sans-serif;
          font-size: 10.5px;
          font-weight: 700;
          color: #94a3b8;
          text-align: center;
          margin-bottom: 2px;
        }
        .popover-btn {
          background: #1e293b;
          border: 1px solid #334155;
          color: #f8fafc;
          border-radius: 6px;
          padding: 5px 10px;
          font-family: system-ui, sans-serif;
          font-size: 11.5px;
          font-weight: 600;
          cursor: pointer;
          display: flex;
          align-items: center;
          gap: 6px;
          transition: background 0.1s ease, border-color 0.1s ease;
        }
        .popover-btn:hover {
          background: #334155;
          border-color: #38bdf8;
        }
        .popover-btn.carries:hover {
          background: rgba(16, 185, 129, 0.2);
          border-color: #10b981;
          color: #a7f3d0;
        }
        .popover-btn.wants:hover {
          background: rgba(244, 63, 94, 0.2);
          border-color: #f43f5e;
          color: #fecdd3;
        }
      </style>
      <canvas></canvas>
      <div class="badge" id="stats">0 nodes · 0 edges</div>
      <div class="edge-tooltip" id="edgeTooltip"></div>
      <div class="mini-legend">
        <div class="legend-item"><span class="legend-swatch" style="background:#38bdf8;"></span> IN_ZONE</div>
        <div class="legend-item"><span class="legend-swatch" style="background:#10b981;"></span> CARRIES</div>
        <div class="legend-item"><span class="legend-swatch dashed"></span> WANTS</div>
        <div class="legend-item"><span class="legend-swatch" style="background:#64748b;"></span> PATH</div>
        <div class="legend-item"><span class="legend-swatch" style="background:#eab308;"></span> 🔒 LOCKED</div>
      </div>
      <div id="popoverHost"></div>
    `;

    this.canvas = this.shadowRoot.querySelector("canvas");
    this.ctx = this.canvas.getContext("2d");
    this.statsEl = this.shadowRoot.querySelector("#stats");
    this.tooltipEl = this.shadowRoot.querySelector("#edgeTooltip");
    this.popoverHostEl = this.shadowRoot.querySelector("#popoverHost");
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
   * Updates graph data while preserving existing node coordinates.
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
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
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

    const clearPopover = () => {
      this.popoverHostEl.innerHTML = "";
    };

    this.canvas.addEventListener("mousedown", (e) => {
      clearPopover();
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

      const hitEdge = findEdgeAtPosition(pos, this.edges, this.nodeMap, 14);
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
        const hoveredEdge = findEdgeAtPosition(pos, this.edges, this.nodeMap, 14);
        this.hoveredEdge = hoveredEdge;

        if (hoveredEdge) {
          const s = this.nodeMap.get(hoveredEdge.source);
          const t = this.nodeMap.get(hoveredEdge.target);
          if (s && t) {
            this.tooltipEl.textContent = buildEdgeTooltip(hoveredEdge, s, t);
            this.tooltipEl.style.display = "block";
            this.tooltipEl.style.left = `${pos.x}px`;
            this.tooltipEl.style.top = `${pos.y}px`;
          }
        } else {
          this.tooltipEl.style.display = "none";
        }
      }
    });

    window.addEventListener("mouseup", (e) => {
      if (this.linkStartNode) {
        const mousePos = getMousePos(e);
        const targetNode = findNodeAt(mousePos);
        const sourceNode = this.linkStartNode;
        this.linkStartNode = null;

        if (targetNode && targetNode.id !== sourceNode.id) {
          const inferred = inferRelationship(sourceNode, targetNode);

          if (inferred?.type === "AMBIGUOUS_ANIMAL_ITEM") {
            // Present 2-button micro-popover
            this._showAmbiguousPopover(sourceNode, targetNode, mousePos);
            return;
          }

          let finalSource = sourceNode.id;
          let finalTarget = targetNode.id;
          let relType = inferred?.type || this.selectedEdgeType;

          if (inferred?.reverse) {
            finalSource = targetNode.id;
            finalTarget = sourceNode.id;
          }

          this.dispatchEvent(
            new CustomEvent("edge-create", {
              bubbles: true,
              composed: true,
              detail: {
                sourceId: finalSource,
                targetId: finalTarget,
                relType
              }
            })
          );
        }
      }
      this.draggedNode = null;
    });

    this.canvas.addEventListener("contextmenu", (e) => {
      e.preventDefault();
      clearPopover();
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
      const hitEdge = findEdgeAtPosition(pos, this.edges, this.nodeMap, 14);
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

  _showAmbiguousPopover(sourceNode, targetNode, pos) {
    this.popoverHostEl.innerHTML = `
      <div class="drag-popover" style="left: ${pos.x}px; top: ${pos.y}px;">
        <div class="popover-title">Create Relationship</div>
        <button class="popover-btn carries" data-type="CARRIES">
          <span>🎒</span> CARRIES (Inventory)
        </button>
        <button class="popover-btn wants" data-type="WANTS">
          <span>💭</span> WANTS (Craving)
        </button>
      </div>
    `;

    const popover = this.popoverHostEl.querySelector(".drag-popover");
    popover.querySelectorAll("button").forEach((btn) => {
      btn.addEventListener("click", () => {
        const relType = btn.dataset.type;
        this.dispatchEvent(
          new CustomEvent("edge-create", {
            bubbles: true,
            composed: true,
            detail: {
              sourceId: sourceNode.id,
              targetId: targetNode.id,
              relType
            }
          })
        );
        this.popoverHostEl.innerHTML = "";
      });
    });
  }

  _stepPhysics() {
    const w = this.canvas.clientWidth;
    const h = this.canvas.clientHeight;
    if (!w || !h) return;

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

        if (segmentsIntersect(a, b, c, d)) {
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
        const push = pointToSegmentPush(n, a, b, 75, alpha);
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

    // 1. Draw edges with visual encoding and portal badges
    drawGraphEdges(ctx, this.edges, this.nodeMap, this.selectedEdge, this.hoveredEdge);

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
