import { inferRelationship } from "./graph/edge-geometry.js";
import { drawGraphEdges, findEdgeAtPosition, buildEdgeTooltip } from "./graph/edge-renderer.js";
import { stepPhysicsSimulation } from "./graph/graph-physics.js";
import { drawGraphNodes } from "./graph/node-renderer.js";

const LABEL_COLORS = {
  Animal: "#f59e0b",
  Zone: "#10b981",
  Item: "#3b82f6",
  Container: "#64748b",
  Guard: "#ef4444",
  Default: "#8b5cf6"
};

const DEFAULT_EMOJIS = {
  Animal: "🐾",
  Zone: "🗺️",
  Item: "🔑",
  Container: "🗄️",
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
          display: flex;
          flex-direction: column;
          width: 100%;
          height: 100%;
          position: relative;
          background: radial-gradient(circle at center, #1e293b 0%, #0f172a 100%);
          overflow: hidden;
          user-select: none;
        }
        .canvas-area {
          flex: 1;
          min-height: 0;
          width: 100%;
          position: relative;
          overflow: hidden;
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
        .graph-footer {
          height: 36px;
          flex-shrink: 0;
          width: 100%;
          background: #0b1120;
          border-top: 1px solid #1e293b;
          display: flex;
          align-items: center;
          justify-content: space-between;
          padding: 0 16px;
          z-index: 10;
          box-sizing: border-box;
        }
        .badge {
          background: rgba(15, 23, 42, 0.85);
          border: 1px solid #334155;
          color: #94a3b8;
          font-family: ui-monospace, monospace;
          font-size: 11.5px;
          padding: 3px 10px;
          border-radius: 999px;
          pointer-events: none;
        }
        .mini-legend {
          display: flex;
          align-items: center;
          gap: 12px;
          font-family: system-ui, -apple-system, sans-serif;
          font-size: 10.5px;
          font-weight: 600;
          color: #94a3b8;
          pointer-events: none;
        }
        .legend-item {
          display: flex;
          align-items: center;
          gap: 4px;
        }
        .legend-swatch {
          width: 10px;
          height: 10px;
          border-radius: 3px;
        }
        .legend-swatch.dashed {
          background: repeating-linear-gradient(
            45deg,
            #c084fc,
            #c084fc 2px,
            transparent 2px,
            transparent 4px
          );
        }
        .edge-tooltip {
          position: absolute;
          pointer-events: none;
          display: none;
          background: rgba(15, 23, 42, 0.95);
          border: 1px solid #38bdf8;
          border-radius: 6px;
          padding: 6px 10px;
          color: #f8fafc;
          font-family: ui-monospace, monospace;
          font-size: 11px;
          line-height: 1.35;
          box-shadow: 0 8px 20px rgba(0,0,0,0.45);
          max-width: 280px;
          white-space: pre-wrap;
          word-break: break-word;
          z-index: 100;
        }
        .drag-popover {
          position: absolute;
          background: rgba(15, 23, 42, 0.95);
          border: 1px solid #334155;
          border-radius: 8px;
          padding: 8px;
          box-shadow: 0 12px 28px rgba(0, 0, 0, 0.6);
          display: flex;
          flex-direction: column;
          gap: 6px;
          z-index: 150;
          transform: translate(-50%, -120%);
          backdrop-filter: blur(8px);
        }
        .popover-title {
          font-size: 11px;
          font-weight: 700;
          color: #94a3b8;
          text-transform: uppercase;
          letter-spacing: 0.05em;
          padding: 2px 4px;
        }
        .popover-btn {
          display: flex;
          align-items: center;
          gap: 6px;
          background: #1e293b;
          border: 1px solid #475569;
          color: #f8fafc;
          border-radius: 6px;
          padding: 6px 10px;
          font-size: 12px;
          font-weight: 600;
          cursor: pointer;
          transition: all 0.15s ease;
        }
        .popover-btn:hover {
          background: #334155;
          border-color: #38bdf8;
          color: #38bdf8;
        }
        .popover-btn.carries:hover {
          border-color: #10b981;
          color: #34d399;
        }
        .popover-btn.wants:hover {
          border-color: #c084fc;
          color: #e9d5ff;
        }
      </style>
      <div class="canvas-area">
        <canvas></canvas>
        <div class="edge-tooltip" id="edgeTooltip"></div>
        <div id="popoverHost"></div>
      </div>
      <footer class="graph-footer">
        <div class="badge" id="stats">0 nodes · 0 edges</div>
        <div class="mini-legend">
          <div class="legend-item"><span class="legend-swatch" style="background:#38bdf8;"></span> IN_ZONE</div>
          <div class="legend-item"><span class="legend-swatch" style="background:#10b981;"></span> CARRIES</div>
          <div class="legend-item"><span class="legend-swatch dashed"></span> WANTS</div>
          <div class="legend-item"><span class="legend-swatch" style="background:#64748b;"></span> PATH</div>
          <div class="legend-item"><span class="legend-swatch" style="background:#eab308;"></span> 🔒 LOCKED</div>
        </div>
      </footer>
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

    if (typeof ResizeObserver !== "undefined") {
      this._resizeObserver = new ResizeObserver((entries) => {
        for (const entry of entries) {
          const { width, height } = entry.contentRect;
          if (width > 0 && height > 0) {
            this._handleResize(width, height);
          }
        }
      });
      const target = this.shadowRoot.querySelector(".canvas-area") || this;
      this._resizeObserver.observe(target);
    }
  }

  disconnectedCallback() {
    cancelAnimationFrame(this.animFrameId);
    window.removeEventListener("resize", this._onResize);
    if (this._resizeObserver) {
      this._resizeObserver.disconnect();
      this._resizeObserver = null;
    }
  }

  setEdgeType(relType) {
    if (relType) this.selectedEdgeType = relType;
  }

  setGraph(payload = {}) {
    this.alpha = 0.85;
    const rawNodes = Array.isArray(payload.nodes) ? payload.nodes : [];
    const rawEdges = Array.isArray(payload.edges) ? payload.edges : [];

    // Filter out Level metadata nodes and IN_LEVEL partition edges from physics X-Ray
    const nodes = rawNodes.filter((n) => {
      const lbl = Array.isArray(n.labels) ? n.labels[0] : (n.labels || n.label);
      return lbl !== "Level";
    });
    const edges = rawEdges.filter((e) => e.type !== "IN_LEVEL");

    const w = this.canvas.clientWidth || 600;
    const h = this.canvas.clientHeight || 400;
    this._hasRealLayout = Boolean(this.canvas.clientWidth > 0 && this.canvas.clientHeight > 0);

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
    this.edges = edges;
    if (this.selectedEdge) {
      this.selectedEdge = this.edges.find((e) => e.id === this.selectedEdge.id) || null;
    }

    if (this.statsEl) {
      this.statsEl.textContent = `${this.nodes.length} nodes · ${this.edges.length} edges`;
    }
  }

  recenter() {
    const w = this.canvas.clientWidth;
    const h = this.canvas.clientHeight;
    if (!w || !h || !this.nodes || this.nodes.length === 0) return;

    let sumX = 0, sumY = 0;
    for (const n of this.nodes) {
      sumX += n.x;
      sumY += n.y;
    }
    const avgX = sumX / this.nodes.length;
    const avgY = sumY / this.nodes.length;

    const targetX = w / 2;
    const targetY = h / 2;

    const dx = targetX - avgX;
    const dy = targetY - avgY;

    for (const n of this.nodes) {
      n.x += dx;
      n.y += dy;
    }
    this.alpha = 0.85;
  }

  _handleResize(width, height) {
    if (this._lastWidth && this._lastHeight) {
      const deltaW = width - this._lastWidth;
      // If width changed significantly (e.g. drawer toggle, window resize)
      if (Math.abs(deltaW) > 8 && this.nodes && this.nodes.length > 0) {
        // Shift nodes by deltaW / 2 so the graph centroid glides with the changing viewport center
        const shiftX = deltaW / 2;
        for (const n of this.nodes) {
          n.x += shiftX;
          n.x = Math.max(36, Math.min(width - 36, n.x));
        }
        // Reheat simulation alpha so forces relax and adapt smoothly to the new layout width
        this.alpha = Math.max(this.alpha, 0.55);
      }
    }
    this._lastWidth = width;
    this._lastHeight = height;
    this._resize();
  }

  _resize() {
    const rect = this.getBoundingClientRect();
    if (rect.width > 0 && rect.height > 0) {
      this.canvas.width = rect.width;
      this.canvas.height = rect.height;
    }
  }

  _bindEvents() {
    this._onResize = () => this._resize();
    window.addEventListener("resize", this._onResize);

    const getMousePos = (e) => {
      const rect = this.canvas.getBoundingClientRect();
      return {
        x: e.clientX - rect.left,
        y: e.clientY - rect.top
      };
    };

    const findNodeAt = (pos) => {
      for (let i = this.nodes.length - 1; i >= 0; i--) {
        const n = this.nodes[i];
        const dist = Math.hypot(n.x - pos.x, n.y - pos.y);
        if (dist <= (n.radius || 24)) return n;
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
          detail: { edge: hitEdge, nodeMap: this.nodeMap, allEdges: this.edges }
        }));
      }
    });

    window.addEventListener("mousemove", (e) => {
      const pos = getMousePos(e);
      this.pointerPos = pos;

      if (this.linkStartNode) return;

      if (this.draggedNode) {
        const w = this.canvas.clientWidth || 600;
        const h = this.canvas.clientHeight || 400;
        this.draggedNode.x = Math.max(28, Math.min(w - 28, pos.x));
        this.draggedNode.y = Math.max(28, Math.min(h - 44, pos.y));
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

            const rect = this.canvas.getBoundingClientRect();
            const tipW = this.tooltipEl.offsetWidth || 220;
            const tipH = this.tooltipEl.offsetHeight || 36;

            let tipX = pos.x - tipW / 2;
            let tipY = pos.y - tipH - 12;

            if (tipY < 8) {
              tipY = pos.y + 16;
            }
            if (tipX < 8) tipX = 8;
            if (tipX + tipW > rect.width - 8) {
              tipX = Math.max(8, rect.width - tipW - 8);
            }

            this.tooltipEl.style.left = `${tipX}px`;
            this.tooltipEl.style.top = `${tipY}px`;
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

          // Enforce max 1 directed edge per direction (no duplicate parallel edges)
          const existingSameDir = this.edges.find(e =>
            e.source === finalSource && e.target === finalTarget && e.type === relType
          );
          if (existingSameDir) {
            this.selectedEdge = existingSameDir;
            this.selectedNode = null;
            this.dispatchEvent(new CustomEvent("edge-select", {
              bubbles: true,
              composed: true,
              detail: { edge: existingSameDir, nodeMap: this.nodeMap, allEdges: this.edges }
            }));
            return;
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
    if (!w || !h || this.nodes.length === 0) return;

    if (!this._hasRealLayout && w > 0 && h > 0) {
      this._hasRealLayout = true;
      this.recenter();
    }

    this.alpha = stepPhysicsSimulation({
      nodes: this.nodes,
      edges: this.edges,
      nodeMap: this.nodeMap,
      width: w,
      height: h,
      alpha: this.alpha,
      draggedNode: this.draggedNode
    });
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

    // 1. Edges with visual encoding and portal badges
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

    // 2. Nodes
    drawGraphNodes(ctx, this.nodes, this.selectedNode, this.hoveredNode, this.draggedNode);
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
