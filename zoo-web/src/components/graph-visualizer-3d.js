// src/components/graph-visualizer-3d.js

import { ThreeStrataAdapter } from "../rendering/three/three-strata-adapter.js";

export class GraphVisualizer3D extends HTMLElement {
  constructor() {
    super();
    this.attachShadow({ mode: "open" });

    this.adapter = null;
    this.latestSnapshot = { nodes: [], edges: [] };
    this.nodeMap = new Map();
    this.edges = [];
    this.selectedEdgeType = "CONNECTS_TO";
    this.resizeObserver = null;
    this.isDragging = false;
    this.dragStartTime = 0;

    this.shadowRoot.innerHTML = `
      <style>
        :host {
          display: block;
          width: 100%;
          height: 100%;
          position: relative;
          background: #020617;
          overflow: hidden;
          user-select: none;
        }
        .viewport-container {
          width: 100%;
          height: 100%;
          position: absolute;
          inset: 0;
        }
        canvas {
          display: block;
          width: 100% !important;
          height: 100% !important;
          cursor: grab;
        }
        canvas:active {
          cursor: grabbing;
        }
        .hud-overlay {
          position: absolute;
          inset: 0;
          pointer-events: none;
        }
        .badge {
          position: absolute;
          top: 14px;
          left: 14px;
          background: rgba(15, 23, 42, 0.88);
          border: 1px solid #334155;
          backdrop-filter: blur(8px);
          color: #38bdf8;
          font-family: ui-monospace, monospace;
          font-size: 11px;
          font-weight: 600;
          padding: 6px 12px;
          border-radius: 999px;
          display: flex;
          align-items: center;
          gap: 6px;
          box-shadow: 0 4px 14px rgba(0,0,0,0.4);
        }
        .badge-dot {
          width: 6px;
          height: 6px;
          background: #38bdf8;
          border-radius: 50%;
          box-shadow: 0 0 8px #38bdf8;
        }
        .controls-toolbar {
          position: absolute;
          bottom: 14px;
          left: 14px;
          background: rgba(15, 23, 42, 0.88);
          border: 1px solid #334155;
          backdrop-filter: blur(8px);
          border-radius: 10px;
          padding: 4px;
          display: flex;
          gap: 4px;
          pointer-events: auto;
        }
        .toolbar-btn {
          background: #1e293b;
          border: 1px solid #334155;
          color: #94a3b8;
          font-family: system-ui, -apple-system, sans-serif;
          font-size: 11px;
          font-weight: 500;
          padding: 5px 9px;
          border-radius: 6px;
          cursor: pointer;
          transition: all 0.15s ease;
          display: flex;
          align-items: center;
          gap: 4px;
        }
        .toolbar-btn:hover {
          background: #334155;
          color: #f8fafc;
          border-color: #475569;
        }
        .strata-legend {
          position: absolute;
          bottom: 14px;
          right: 14px;
          background: rgba(15, 23, 42, 0.88);
          border: 1px solid #334155;
          backdrop-filter: blur(8px);
          border-radius: 10px;
          padding: 6px 12px;
          display: flex;
          align-items: center;
          gap: 12px;
          font-family: system-ui, -apple-system, sans-serif;
          font-size: 10.5px;
          font-weight: 600;
          color: #94a3b8;
          pointer-events: none;
          box-shadow: 0 4px 14px rgba(0,0,0,0.4);
        }
        .legend-item {
          display: flex;
          align-items: center;
          gap: 6px;
        }
        .legend-dot {
          width: 8px;
          height: 8px;
          border-radius: 50%;
        }
      </style>
      <div class="viewport-container" id="viewport"></div>
      <div class="hud-overlay">
        <div class="badge">
          <span class="badge-dot"></span>
          <span>RELATE 3D STRATA GRAPH</span>
        </div>
        <div class="controls-toolbar">
          <button class="toolbar-btn" id="btnRotate">🔄 Rotate 90°</button>
          <button class="toolbar-btn" id="btnReset">📐 Reset View</button>
          <button class="toolbar-btn" id="btnIso">🧊 Isometric</button>
        </div>
        <div class="strata-legend">
          <div class="legend-item"><span class="legend-dot" style="background:#10b981;"></span> Z=0 Topology</div>
          <div class="legend-item"><span class="legend-dot" style="background:#f59e0b;"></span> Z=80 Actors</div>
          <div class="legend-item"><span class="legend-dot" style="background:#3b82f6;"></span> Z=160 Assets</div>
        </div>
      </div>
    `;

    this.viewportEl = this.shadowRoot.querySelector("#viewport");
    this.btnRotate = this.shadowRoot.querySelector("#btnRotate");
    this.btnReset = this.shadowRoot.querySelector("#btnReset");
    this.btnIso = this.shadowRoot.querySelector("#btnIso");
  }

  connectedCallback() {
    this._initAdapter();
    this._bindControls();
  }

  disconnectedCallback() {
    if (this.resizeObserver) {
      this.resizeObserver.disconnect();
      this.resizeObserver = null;
    }
    if (this.adapter) {
      this.adapter.dispose();
      this.adapter = null;
    }
  }

  async _initAdapter() {
    if (this.adapter) return;

    const width = this.clientWidth || 800;
    const height = this.clientHeight || 600;
    this.adapter = new ThreeStrataAdapter(width, height);
    await this.adapter.mount(this.viewportEl);

    if (this.latestSnapshot.nodes.length > 0) {
      this.adapter.setGraph(this.latestSnapshot);
    }

    this.resizeObserver = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const { width: w, height: h } = entry.contentRect;
        if (w > 0 && h > 0 && this.adapter) {
          this.adapter.resize(w, h);
        }
      }
    });
    this.resizeObserver.observe(this);

    this._bindPointerEvents();
  }

  _bindControls() {
    this.btnRotate?.addEventListener("click", () => {
      this.adapter?.cameraRig.rotateQuadrant("clockwise");
    });

    this.btnReset?.addEventListener("click", () => {
      this.adapter?.cameraRig.setMode("free_orbit");
      this.adapter?.cameraRig.focusOn({ x: 0, y: 0, z: 80 });
    });

    this.btnIso?.addEventListener("click", () => {
      this.adapter?.cameraRig.setMode("tactical_isometric");
      this.adapter?.cameraRig.focusOn({ x: 0, y: 0, z: 80 });
    });
  }

  _bindPointerEvents() {
    const canvas = this.viewportEl.querySelector("canvas");
    if (!canvas) return;

    let downX = 0;
    let downY = 0;

    canvas.addEventListener("pointerdown", (e) => {
      this.isDragging = false;
      this.dragStartTime = performance.now();
      downX = e.clientX;
      downY = e.clientY;
      this.adapter?.cameraRig.handlePointerDown(e);
    });

    window.addEventListener("pointermove", (e) => {
      if (this.adapter?.cameraRig) {
        const moved = this.adapter.cameraRig.handlePointerMove(e);
        if (moved) this.isDragging = true;
      }
    });

    window.addEventListener("pointerup", (e) => {
      this.adapter?.cameraRig.handlePointerUp();

      const elapsed = performance.now() - this.dragStartTime;
      const dist = Math.hypot(e.clientX - downX, e.clientY - downY);

      // Distinguish tap/click from drag
      if (!this.isDragging && dist < 5 && elapsed < 350) {
        this._handleClick(e.clientX, e.clientY);
      }
      this.isDragging = false;
    });

    canvas.addEventListener("wheel", (e) => {
      this.adapter?.cameraRig.handleWheel(e);
    }, { passive: false });
  }

  _handleClick(clientX, clientY) {
    if (!this.adapter) return;

    const hit = this.adapter.raycast(clientX, clientY);
    if (!hit) return;

    if (hit.kind === "entity_avatar") {
      const node = this.nodeMap.get(hit.targetId);
      if (node) {
        this.adapter.setSelectedNode(node.id);
        this.dispatchEvent(new CustomEvent("node-select", {
          bubbles: true,
          composed: true,
          detail: { node, nodeMap: this.nodeMap }
        }));
      }
    } else if (hit.kind === "conduit") {
      const edge = this.edges.find((e) => String(e.id) === String(hit.targetId));
      if (edge) {
        this.adapter.setSelectedEdge(edge.id);
        this.dispatchEvent(new CustomEvent("edge-select", {
          bubbles: true,
          composed: true,
          detail: { edge, nodeMap: this.nodeMap, allEdges: this.edges }
        }));
      }
    }
  }

  setEdgeType(relType) {
    if (relType) this.selectedEdgeType = relType;
  }

  setGraph(payload = {}) {
    const rawNodes = Array.isArray(payload.nodes) ? payload.nodes : [];
    const rawEdges = Array.isArray(payload.edges) ? payload.edges : [];

    // Filter out Level metadata nodes and IN_LEVEL partition edges
    const nodes = rawNodes.filter((n) => {
      const lbl = Array.isArray(n.labels) ? n.labels[0] : (n.labels || n.label);
      return lbl !== "Level";
    });
    const edges = rawEdges.filter((e) => e.type !== "IN_LEVEL");

    this.nodeMap.clear();
    for (const n of nodes) {
      const primaryLabel = Array.isArray(n.labels)
        ? n.labels[0]
        : (n.label || n.labels || "Default");
      const props = n.props?.properties || n.props || {};
      this.nodeMap.set(n.id, {
        id: n.id,
        label: primaryLabel,
        labels: Array.isArray(n.labels) ? n.labels : [primaryLabel],
        props
      });
    }

    this.edges = edges;
    this.latestSnapshot = { nodes, edges };

    if (this.adapter) {
      this.adapter.setGraph(this.latestSnapshot);
    }
  }

  setSelectedNode(nodeId) {
    this.adapter?.setSelectedNode(nodeId);
  }

  setSelectedEdge(edgeId) {
    this.adapter?.setSelectedEdge(edgeId);
  }
}

customElements.define("graph-visualizer-3d", GraphVisualizer3D);
