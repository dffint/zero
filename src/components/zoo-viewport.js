const TILE_SIZE = 56;
const COLS = 16;
const ROWS = 11;

// Deterministic procedural tile layout matching our Zoo Escape zones
const BIOME_PALETTES = {
  grass: ["#15803d", "#166534", "#14532d"],
  water: ["#0284c7", "#0369a1", "#075985"],
  plaza: ["#475569", "#334155", "#3f4c5e"],
  exit:  ["#7c2d12", "#9a3412", "#78350f"],
  wall:  ["#0f172a", "#1e293b"]
};

export class ZooViewport extends HTMLElement {
  constructor() {
    super();
    this.attachShadow({ mode: "open" });

    this.nodes = [];
    this.edges = [];
    this.selectedAnimalId = null;
    this.emojiCache = new Map();
    this.terrainGrid = this._generateTerrain();
    this.visualPositions = new Map();
    this.waypointQueues = new Map();

    this.shadowRoot.innerHTML = `
      <style>
        :host {
          display: flex;
          align-items: center;
          justify-content: center;
          width: 100%;
          height: 100%;
          background: #020617;
          position: relative;
          overflow: hidden;
          user-select: none;
        }
        canvas {
          border-radius: 12px;
          box-shadow: 0 20px 50px rgba(0, 0, 0, 0.65);
          border: 2px solid #1e293b;
          cursor: pointer;
          max-width: 96%;
          max-height: 94%;
        }
        .hint-pill {
          position: absolute;
          bottom: 14px;
          left: 14px;
          background: rgba(15, 23, 42, 0.9);
          border: 1px solid #334155;
          color: #cbd5e1;
          font-family: system-ui, sans-serif;
          font-size: 12px;
          padding: 6px 12px;
          border-radius: 999px;
          pointer-events: none;
        }
      </style>
      <canvas></canvas>
      <div class="hint-pill" id="hint">Click an animal (🐒 or 🐙) to inspect & highlight connected routes</div>
    `;

    this.canvas = this.shadowRoot.querySelector("canvas");
    this.ctx = this.canvas.getContext("2d");
    this.hintEl = this.shadowRoot.querySelector("#hint");
  }

  connectedCallback() {
    const dpr = window.devicePixelRatio || 1;
    this.canvas.width = COLS * TILE_SIZE * dpr;
    this.canvas.height = ROWS * TILE_SIZE * dpr;
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    this.canvas.addEventListener("click", (e) => this._handleClick(e));
    this._startAnimLoop();
    this._render();
  }

  setGraph({ nodes = [], edges = [] }) {
    this.nodes = nodes;
    this.edges = edges;
    this._render();
  }

  /**
   * Generates a seeded procedural tile grid with organic shade variation
   * for the Primate Enclosure (left), Touch Tank (bottom-left),
   * Main Plaza (center), and Service Exit (right).
   */
  _generateTerrain() {
    const grid = [];
    for (let r = 0; r < ROWS; r++) {
      const row = [];
      for (let c = 0; c < COLS; c++) {
        let biome = "wall";

        // Primate Enclosure (cols 1..5, rows 1..4)
        if (c >= 1 && c <= 5 && r >= 1 && r <= 4) biome = "grass";
        // Touch Tank Aquarium (cols 1..5, rows 6..9)
        else if (c >= 1 && c <= 5 && r >= 6 && r <= 9) biome = "water";
        // Main Plaza (cols 7..11, rows 2..8)
        else if (c >= 7 && c <= 11 && r >= 2 && r <= 8) biome = "plaza";
        // Service Exit Corridor (cols 13..14, rows 4..6)
        else if (c >= 13 && c <= 14 && r >= 4 && r <= 6) biome = "exit";
        // Gate doorways connecting rooms
        else if (c === 6 && r === 3) biome = "plaza";
        else if (c === 12 && r === 5) biome = "plaza";

        const palette = BIOME_PALETTES[biome];
        const shadeIndex = (r * 7 + c * 13) % palette.length;
        row.push({
          biome,
          color: palette[shadeIndex],
          decor: this._pickTileDecor(biome, r, c)
        });
      }
      grid.push(row);
    }
    return grid;
  }

  _pickTileDecor(biome, r, c) {
    const hash = (r * 31 + c * 17) % 19;
    if (biome === "grass" && hash === 0) return "🌱";
    if (biome === "water" && hash === 1) return "🫧";
    return null;
  }

  /**
   * Pre-renders each emoji onto an offscreen canvas once for crisp 60fps stamping.
   */
  _getEmojiStamp(emoji, size = 34) {
    const key = `${emoji}_${size}`;
    if (this.emojiCache.has(key)) return this.emojiCache.get(key);

    const off = document.createElement("canvas");
    const pad = 12;
    off.width = size + pad * 2;
    off.height = size + pad * 2;
    const octx = off.getContext("2d");

    octx.font = `${size}px sans-serif`;
    octx.textAlign = "center";
    octx.textBaseline = "middle";
    octx.fillText(emoji, off.width / 2, off.height / 2 + 2);

    this.emojiCache.set(key, off);
    return off;
  }

  /**
   * Resolves grid coordinates (gx, gy) for Zones and entities sitting inside them.
   */
  _computePositions() {
    const posMap = new Map();
    const zoneOccupants = new Map();

    // 1. Place Zone nodes at their canonical room centers
    for (const n of this.nodes) {
      const label = Array.isArray(n.labels) ? n.labels[0] : n.labels;
      const props = n.props || {};
      if (label === "Zone") {
        const gx = props.gx ?? 9;
        const gy = props.gy ?? 5;
        posMap.set(n.id, { gx, gy, node: n });
      }
    }

    // 2. Place Animals, Guards, and Items inside their [:IN_ZONE] or [:CARRIES] parent
    for (const n of this.nodes) {
      if (posMap.has(n.id)) continue;
      const inZoneEdge = this.edges.find(
        (e) => e.source === n.id && (e.type === "IN_ZONE" || e.type === "CARRIES")
      );

      let base = { gx: 9, gy: 5 };
      if (inZoneEdge && posMap.has(inZoneEdge.target)) {
        base = posMap.get(inZoneEdge.target);
      } else {
        // Check if carried by someone who is in a zone
        const carrierEdge = this.edges.find(
          (e) => e.target === n.id && e.type === "CARRIES"
        );
        if (carrierEdge) {
          const carrierZone = this.edges.find(
            (e) => e.source === carrierEdge.source && e.type === "IN_ZONE"
          );
          if (carrierZone && posMap.has(carrierZone.target)) {
            base = posMap.get(carrierZone.target);
          }
        }
      }

      const count = zoneOccupants.get(`${base.gx},${base.gy}`) || 0;
      zoneOccupants.set(`${base.gx},${base.gy}`, count + 1);

      // Offset multiple occupants slightly so they stand side-by-side in the room
      const offsets = [
        [0, 0],
        [1, 0],
        [-1, 0],
        [0, 1]
      ];
      const [ox, oy] = offsets[count % offsets.length];
      posMap.set(n.id, { gx: base.gx + ox, gy: base.gy + oy, node: n });
    }

    return posMap;
  }

  _handleClick(e) {
    const rect = this.canvas.getBoundingClientRect();
    const scaleX = (COLS * TILE_SIZE) / rect.width;
    const scaleY = (ROWS * TILE_SIZE) / rect.height;
    const clickX = (e.clientX - rect.left) * scaleX;
    const clickY = (e.clientY - rect.top) * scaleY;

    const posMap = this._computePositions();

    // Prioritize clickable entities (Animal, Guard, Item) ahead of background Zones
    const candidates = Array.from(posMap.values()).sort((a, b) => {
      const labelA = Array.isArray(a.node.labels) ? a.node.labels[0] : a.node.labels;
      const labelB = Array.isArray(b.node.labels) ? b.node.labels[0] : b.node.labels;
      if (labelA === "Zone" && labelB !== "Zone") return 1;
      if (labelA !== "Zone" && labelB === "Zone") return -1;
      return 0;
    });

    let clickedNode = null;
    for (const entry of candidates) {
      const cx = (entry.gx + 0.5) * TILE_SIZE;
      const cy = (entry.gy + 0.5) * TILE_SIZE;
      if (Math.hypot(clickX - cx, clickY - cy) <= TILE_SIZE * 0.55) {
        clickedNode = entry.node;
        break;
      }
    }

    if (clickedNode) {
      this.selectedAnimalId = clickedNode.id;
      const label = Array.isArray(clickedNode.labels) ? clickedNode.labels[0] : "Node";
      const name = clickedNode.props?.name || clickedNode.id;
      const emoji = clickedNode.props?.emoji || "🐾";
      this.hintEl.textContent = `Selected: ${emoji} ${name} (${label})`;
      this.dispatchEvent(
        new CustomEvent("node-select", {
          detail: {
            id: clickedNode.id,
            label,
            props: clickedNode.props || {}
          }
        })
      );
      this._render();
    }
  }

  _render() {
    const ctx = this.ctx;
    const dpr = window.devicePixelRatio || 1;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, COLS * TILE_SIZE, ROWS * TILE_SIZE);

    // 1. Draw procedural terrain tiles
    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        const tile = this.terrainGrid[r][c];
        const x = c * TILE_SIZE;
        const y = r * TILE_SIZE;

        ctx.fillStyle = tile.color;
        ctx.fillRect(x, y, TILE_SIZE, TILE_SIZE);

        // Subtle grid seam
        ctx.strokeStyle = "rgba(15, 23, 42, 0.25)";
        ctx.lineWidth = 1;
        ctx.strokeRect(x, y, TILE_SIZE, TILE_SIZE);

        if (tile.decor) {
          ctx.font = "14px sans-serif";
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.globalAlpha = 0.45;
          ctx.fillText(tile.decor, x + TILE_SIZE / 2, y + TILE_SIZE / 2);
          ctx.globalAlpha = 1;
        }
      }
    }

    // 2. Draw Pipe Dream-style tiled network
    this._drawPipeNetwork();

    // 3. Draw Gate Statuses directly from Relate [:CONNECTS_TO] edges
    const gate1 = this.edges.find((e) => e.type === "CONNECTS_TO" && e.props?.gateId === "north_gate");
    const gate2 = this.edges.find((e) => e.type === "CONNECTS_TO" && e.props?.gateId === "exit_gate");

    this._drawGate(6, 3, gate1 ? gate1.props?.locked !== false : true);
    this._drawGate(12, 5, gate2 ? gate2.props?.locked !== false : true);

    // 4. Draw Entities (Animals, Guards, Items)
    const posMap = this._computePositions();
    for (const [id, { gx, gy, node }] of posMap.entries()) {
      const label = Array.isArray(node.labels) ? node.labels[0] : node.labels;
      if (label === "Zone") continue; // Zones are represented by the rooms themselves

      const props = node.props || {};
      if (label === "Animal" && props.escaped) continue;

      const vPos = this.visualPositions.get(id) || {
        x: (gx + 0.5) * TILE_SIZE,
        y: (gy + 0.5) * TILE_SIZE
      };
      const cx = vPos.x;
      const cy = vPos.y + (this.waypointQueues.get(id)?.length > 0 ? Math.sin(performance.now() * 0.015) * 3 : 0);
      const emoji = props.emoji || "🐾";

      // Selection ring
      if (id === this.selectedAnimalId) {
        ctx.beginPath();
        ctx.arc(cx, cy, 24, 0, Math.PI * 2);
        ctx.strokeStyle = "#facc15";
        ctx.lineWidth = 3;
        ctx.stroke();
      }

      // Grounding shadow
      ctx.beginPath();
      ctx.ellipse(cx, cy + 16, 15, 6, 0, 0, Math.PI * 2);
      ctx.fillStyle = "rgba(0, 0, 0, 0.35)";
      ctx.fill();

      // Stamped Emoji
      const stamp = this._getEmojiStamp(emoji, 34);
      ctx.drawImage(stamp, cx - stamp.width / 2, cy - stamp.height / 2);

      // Name tag pill
      if (props.name) {
        ctx.font = "600 10px system-ui, sans-serif";
        ctx.textAlign = "center";
        ctx.fillStyle = "rgba(15, 23, 42, 0.85)";
        ctx.fillRect(cx - 26, cy + 19, 52, 13);
        ctx.fillStyle = "#f8fafc";
        ctx.fillText(props.name, cx, cy + 28);
      }
    }
  }

  _drawGate(gx, gy, isLocked) {
    const ctx = this.ctx;
    const x = gx * TILE_SIZE;
    const y = gy * TILE_SIZE;
    ctx.fillStyle = isLocked ? "rgba(239, 68, 68, 0.35)" : "rgba(34, 197, 94, 0.25)";
    ctx.fillRect(x + 4, y + 4, TILE_SIZE - 8, TILE_SIZE - 8);

    const stamp = this._getEmojiStamp(isLocked ? "🔒" : "🔓", 24);
    ctx.drawImage(
      stamp,
      x + TILE_SIZE / 2 - stamp.width / 2,
      y + TILE_SIZE / 2 - stamp.height / 2
    );
  }

  /**
   * Renders Pipe Dream-style tiled metallic pipes, elbow flanges, and drain grates
   * connecting the Touch Tank, Main Plaza Fountain, and Gate Lockboxes.
   */
  _drawPipeNetwork() {
    // Route 1: Touch Tank (3,8) -> down to row 9 -> right to col 8 -> up to Plaza Fountain (8,6)
    const mainPipePath = [
      [3, 8], [3, 9], [4, 9], [5, 9], [6, 9], [7, 9], [8, 9], [8, 8], [8, 7], [8, 6]
    ];

    // Route 2: Branch from (6,9) up to North Gate Lockbox (6,4)
    const northBranch = [
      [6, 9], [6, 8], [6, 7], [6, 6], [6, 5], [6, 4]
    ];

    // Route 3: Branch from Plaza Fountain (8,6) -> (12,6) right next to Exit Gate
    const exitBranch = [
      [8, 6], [9, 6], [10, 6], [11, 6], [12, 6]
    ];

    this._renderPipeSegmentList(mainPipePath);
    this._renderPipeSegmentList(northBranch);
    this._renderPipeSegmentList(exitBranch);

    // Draw entry/exit drain grates & fountain outlet
    this._drawPipeGrate(3, 8, "🕳️"); // Touch Tank Drain
    this._drawPipeGrate(8, 6, "⛲"); // Main Plaza Fountain
    this._drawPipeGrate(6, 4, "⚙️"); // North Gate Valve
    this._drawPipeGrate(12, 6, "⚙️"); // Exit Gate Valve
  }

  _renderPipeSegmentList(coords) {
    const ctx = this.ctx;
    ctx.save();
    ctx.lineCap = "round";
    ctx.lineJoin = "round";

    const points = coords.map(([c, r]) => ({
      x: (c + 0.5) * TILE_SIZE,
      y: (r + 0.5) * TILE_SIZE
    }));

    // Outer dark iron pipe casing
    ctx.strokeStyle = "#1e293b";
    ctx.lineWidth = 18;
    ctx.beginPath();
    points.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
    ctx.stroke();

    // Inner copper/steel pipe body
    ctx.strokeStyle = "#0ea5e9";
    ctx.lineWidth = 12;
    ctx.beginPath();
    points.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
    ctx.stroke();

    // Specular water-flow highlight along center
    ctx.strokeStyle = "#bae6fd";
    ctx.lineWidth = 3;
    ctx.beginPath();
    points.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
    ctx.stroke();

    // Pipe Dream flanged collar rings at every tile seam & elbow
    for (const p of points) {
      ctx.fillStyle = "#334155";
      ctx.strokeStyle = "#94a3b8";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(p.x, p.y, 10, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    ctx.restore();
  }

  _drawPipeGrate(gx, gy, icon) {
    const stamp = this._getEmojiStamp(icon, 22);
    const cx = (gx + 0.5) * TILE_SIZE;
    const cy = (gy + 0.5) * TILE_SIZE;
    this.ctx.drawImage(stamp, cx - stamp.width / 2, cy - stamp.height / 2);
  }

  queueRouteAnimation(animalName, routeKey) {
    const animal = this.nodes.find((n) => n.props?.name === animalName);
    if (!animal) return;

    const routes = {
      tank_to_plaza: [
        [3, 8], [3, 9], [4, 9], [5, 9], [6, 9], [7, 9], [8, 9], [8, 8], [8, 7], [8, 6]
      ],
      cage_to_plaza: [
        [3, 2], [4, 2], [5, 2], [6, 2], [7, 2], [8, 2], [9, 2], [9, 3], [9, 4], [9, 5]
      ],
      plaza_to_exit: [
        [9, 5], [10, 5], [11, 5], [12, 5], [13, 5]
      ],
      unlock_valves: [
        [9, 5], [9, 5]
      ]
    };

    const gridPts = routes[routeKey];
    if (!gridPts) return;

    this.waypointQueues.set(
      animal.id,
      gridPts.map(([c, r]) => ({
        x: (c + 0.5) * TILE_SIZE,
        y: (r + 0.5) * TILE_SIZE
      }))
    );
  }

  _startAnimLoop() {
    const step = () => {
      let needsRedraw = false;
      const posMap = this._computePositions();

      for (const [id, targetGrid] of posMap.entries()) {
        const targetPx = {
          x: (targetGrid.gx + 0.5) * TILE_SIZE,
          y: (targetGrid.gy + 0.5) * TILE_SIZE
        };

        if (!this.visualPositions.has(id)) {
          this.visualPositions.set(id, { ...targetPx });
          needsRedraw = true;
          continue;
        }

        const curr = this.visualPositions.get(id);
        const queue = this.waypointQueues.get(id);
        const nextTarget = queue && queue.length > 0 ? queue[0] : targetPx;

        const dx = nextTarget.x - curr.x;
        const dy = nextTarget.y - curr.y;
        const dist = Math.hypot(dx, dy);

        if (dist > 2) {
          const speed = queue && queue.length > 0 ? 5.5 : 4.5;
          curr.x += (dx / dist) * Math.min(speed, dist);
          curr.y += (dy / dist) * Math.min(speed, dist);
          needsRedraw = true;
        } else if (queue && queue.length > 0) {
          curr.x = nextTarget.x;
          curr.y = nextTarget.y;
          queue.shift();
          needsRedraw = true;
        }
      }

      if (needsRedraw) this._render();
      requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }
}

customElements.define("zoo-viewport", ZooViewport);
