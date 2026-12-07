// src/components/zoo-viewport-3d.js

import { ThreeDioramaAdapter } from "../rendering/three/three-diorama-adapter.js";

export class ZooViewport3D extends HTMLElement {
  constructor() {
    super();
    this.attachShadow({ mode: "open" });

    this.adapter = null;
    this.latestSnapshot = { nodes: [], edges: [] };
    this.nodeMap = new Map();
    this.edges = [];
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
          background: #050811;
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
          background: rgba(15, 23, 42, 0.9);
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
          background: #34d399;
          border-radius: 50%;
          box-shadow: 0 0 8px #34d399;
        }
        .controls-toolbar {
          position: absolute;
          bottom: 14px;
          left: 14px;
          background: rgba(15, 23, 42, 0.9);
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
        .biome-legend {
          position: absolute;
          bottom: 14px;
          right: 14px;
          background: rgba(15, 23, 42, 0.9);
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
          <span>🏛️ 3D PHYSICAL DIORAMA</span>
        </div>
        <div class="controls-toolbar">
          <button class="toolbar-btn" id="btnRotate">🔄 Rotate 90°</button>
          <button class="toolbar-btn" id="btnReset">🎯 Reset Camera</button>
          <button class="toolbar-btn" id="btnIso">📐 Iso Angle</button>
        </div>
        <div class="biome-legend">
          <div class="legend-item"><span class="legend-dot" style="background:#15803d;"></span> Grass</div>
          <div class="legend-item"><span class="legend-dot" style="background:#0284c7;"></span> Water</div>
          <div class="legend-item"><span class="legend-dot" style="background:#475569;"></span> Plaza</div>
          <div class="legend-item"><span class="legend-dot" style="background:#9a3412;"></span> Exit</div>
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
      this.adapter.destroy();
      this.adapter = null;
    }
  }

  async _initAdapter() {
    if (this.adapter) return;

    const width = this.clientWidth || 800;
    const height = this.clientHeight || 600;

    this.adapter = new ThreeDioramaAdapter(width, height);
    await this.adapter.mount(this.viewportEl);

    // Initial render if snapshot already set
    if (this.latestSnapshot.nodes.length > 0) {
      this.adapter.setGraph(this.latestSnapshot);
    }

    // Set up ResizeObserver
    this.resizeObserver = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const { width, height } = entry.contentRect;
        if (width > 0 && height > 0 && this.adapter) {
          this.adapter.resize(width, height);
        }
      }
    });
    this.resizeObserver.observe(this);

    // Bind canvas mouse/pointer events for orbital camera and raycasting
    const canvas = this.viewportEl.querySelector("canvas");
    if (canvas) {
      canvas.addEventListener("pointerdown", (e) => {
        this.isDragging = false;
        this.dragStartTime = performance.now();
        this.adapter.cameraRig.handlePointerDown(e);
      });

      canvas.addEventListener("pointermove", (e) => {
        this.adapter.cameraRig.handlePointerMove(e);
        this.isDragging = true;
      });

      canvas.addEventListener("pointerup", (e) => {
        this.adapter.cameraRig.handlePointerUp(e);
        const dragDuration = performance.now() - this.dragStartTime;

        // If release was quick and minimal drag, treat as click
        if (dragDuration < 300) {
          this._handleCanvasClick(e);
        }
      });

      canvas.addEventListener("wheel", (e) => {
        this.adapter.cameraRig.handleWheel(e);
      }, { passive: false });
    }
  }

  _bindControls() {
    this.btnRotate?.addEventListener("click", () => {
      if (this.adapter) {
        this.adapter.cameraRig.rotateQuadrant("clockwise");
      }
    });

    this.btnReset?.addEventListener("click", () => {
      if (this.adapter) {
        this.adapter.cameraRig.setMode("tactical_isometric");
        this.adapter.cameraRig.focusOn({ x: 0, y: 0, z: 0 });
      }
    });

    this.btnIso?.addEventListener("click", () => {
      if (this.adapter) {
        const nextMode =
          this.adapter.cameraRig.mode === "tactical_isometric"
            ? "free_orbit"
            : "tactical_isometric";
        this.adapter.cameraRig.setMode(nextMode);
      }
    });
  }

  _handleCanvasClick(e) {
    if (!this.adapter) return;

    const hit = this.adapter.raycast(e.clientX, e.clientY);
    if (!hit) {
      this.dispatchEvent(new CustomEvent("node-select", {
        detail: { nodeId: null, node: null },
        bubbles: true,
        composed: true
      }));
      return;
    }

    if (hit.type === "node") {
      const node = this.nodeMap.get(hit.id);
      this.adapter.setSelectedNode(hit.id);

      this.dispatchEvent(new CustomEvent("node-select", {
        detail: { nodeId: hit.id, node },
        bubbles: true,
        composed: true
      }));

      // If zone clicked, also dispatch zone-click
      const isZone = node?.labels?.includes("Zone") || node?.labels === "Zone";
      if (isZone) {
        this.dispatchEvent(new CustomEvent("zone-click", {
          detail: { zoneId: hit.id, zone: node },
          bubbles: true,
          composed: true
        }));
      }
    } else if (hit.type === "edge") {
      const edge = this.edges.find((e) => String(e.id) === String(hit.id));
      this.adapter.setSelectedEdge(hit.id);

      this.dispatchEvent(new CustomEvent("edge-select", {
        detail: { edgeId: hit.id, edge },
        bubbles: true,
        composed: true
      }));
    }
  }

  renderGraph(snapshot) {
    if (!snapshot) return;
    this.latestSnapshot = snapshot;
    this.nodeMap = new Map((snapshot.nodes || []).map((n) => [n.id, n]));
    this.edges = snapshot.edges || [];

    if (this.adapter) {
      this.adapter.setGraph(snapshot);
    }
  }

  setSelectedNode(nodeId) {
    if (this.adapter) {
      this.adapter.setSelectedNode(nodeId);
    }
  }

  setSelectedEdge(edgeId) {
    if (this.adapter) {
      this.adapter.setSelectedEdge(edgeId);
    }
  }

  highlightPath(nodeIds, edgeIds) {
    if (this.adapter) {
      this.adapter.highlightPath(nodeIds, edgeIds);
    }
  }

  pulseAction(edgeId, kind = "traverse") {
    if (this.adapter) {
      this.adapter.pulseAction(edgeId, kind);
    }
  }

  animateTraversal(entityId, from, to, durationMs, onComplete) {
    if (this.adapter) {
      this.adapter.animateTraversal(entityId, from, to, durationMs, onComplete);
    }
  }
}

if (typeof customElements !== "undefined" && !customElements.get("zoo-viewport-3d")) {
  customElements.define("zoo-viewport-3d", ZooViewport3D);
}
