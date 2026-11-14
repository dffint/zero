const TILE_SIZE = 50;
const COLS = 18;
const ROWS = 12;

const BIOME_PALETTES = {
  grass: { colors: ["#15803d", "#166534", "#14532d"], decor: "🌱" },
  water: { colors: ["#0284c7", "#0369a1", "#075985"], decor: "🫧" },
  sand:  { colors: ["#b45309", "#92400e", "#a16207"], decor: "🌵" },
  ice:   { colors: ["#38bdf8", "#7dd3fc", "#0ea5e9"], decor: "❄️" },
  plaza: { colors: ["#475569", "#334155", "#3f4c5e"], decor: null },
  metal: { colors: ["#374151", "#1f2937", "#4b5563"], decor: "⚙️" },
  exit:  { colors: ["#7c2d12", "#9a3412", "#78350f"], decor: null },
  wall:  { colors: ["#0f172a", "#1e293b"], decor: null }
};

// 8 clean 3x4 room sectors (4 columns x 2 rows) separated by 1-tile walls
const SECTOR_SLOTS = [
  { c0: 1,  r0: 1, w: 3, h: 4 }, // Slot 0: Top-Left
  { c0: 1,  r0: 7, w: 3, h: 4 }, // Slot 1: Bottom-Left
  { c0: 5,  r0: 1, w: 3, h: 4 }, // Slot 2: Top-Mid-Left
  { c0: 5,  r0: 7, w: 3, h: 4 }, // Slot 3: Bottom-Mid-Left
  { c0: 9,  r0: 1, w: 3, h: 4 }, // Slot 4: Top-Mid-Right
  { c0: 9,  r0: 7, w: 3, h: 4 }, // Slot 5: Bottom-Mid-Right
  { c0: 13, r0: 1, w: 4, h: 4 }, // Slot 6: Top-Right
  { c0: 13, r0: 7, w: 4, h: 4 }  // Slot 7: Bottom-Right (Preferred Exit)
];

export class ZooViewport extends HTMLElement {
  constructor() {
    super();
    this.attachShadow({ mode: "open" });

    this.nodes = [];
    this.edges = [];
    this.selectedAnimalId = null;
    this.emojiCache = new Map();
    this.zoneRects = new Map(); // zoneId -> { c0, r0, w, h, cx, cy, biome, node }
    this.terrainGrid = this._createBlankWallGrid();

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
          max-height: 92%;
        }
        .hint-pill {
          position: absolute;
          bottom: 12px;
          left: 14px;
          background: rgba(15, 23, 42, 0.9);
          border: 1px solid #334155;
          color: #cbd5e1;
          font-family: system-ui, sans-serif;
          font-size: 12px;
          padding: 5px 12px;
          border-radius: 999px;
          pointer-events: none;
        }
      </style>
      <canvas></canvas>
      <div class="hint-pill" id="hint">Click an animal to see available graph actions</div>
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
  }

  setGraph({ nodes = [], edges = [] }) {
    this.nodes = nodes;
    this.edges = edges;
    this._rebuildProceduralMap();
    this._render();
  }

  _createBlankWallGrid() {
    const grid = [];
    for (let r = 0; r < ROWS; r++) {
      const row = [];
      for (let c = 0; c < COLS; c++) {
        const shade = (r * 7 + c * 13) % 2;
        row.push({ biome: "wall", color: BIOME_PALETTES.wall.colors[shade], decor: null });
      }
      grid.push(row);
    }
    return grid;
  }

  _inferBiome(zoneProps = {}) {
    if (zoneProps.biome && BIOME_PALETTES[zoneProps.biome]) return zoneProps.biome;
    if (zoneProps.isExit) return "exit";
    const name = (zoneProps.name || "").toLowerCase();
    if (name.includes("tank") || name.includes("aquarium") || name.includes("pool")) return "water";
    if (name.includes("plaza") || name.includes("court")) return "plaza";
    if (name.includes("savannah") || name.includes("desert")) return "sand";
    if (name.includes("arctic") || name.includes("ice")) return "ice";
    if (name.includes("pump") || name.includes("maint")) return "metal";
    return "grass";
  }

  /**
   * Procedurally assigns every :Zone node in Relate to a sector room,
   * paints its biome tiles, and carves doorways for adjacent connections.
   */
  _rebuildProceduralMap() {
    this.terrainGrid = this._createBlankWallGrid();
    this.zoneRects.clear();

    const zones = this.nodes.filter((n) => {
      const lbl = Array.isArray(n.labels) ? n.labels[0] : n.labels;
      return lbl === "Zone";
    });

    // Sort non-exit zones first, placing exit zones on the far right
    const regularZones = zones.filter((z) => !z.props?.isExit);
    const exitZones = zones.filter((z) => z.props?.isExit);

    const assignments = [];
    regularZones.forEach((z, idx) => {
      if (idx < SECTOR_SLOTS.length) {
        assignments.push({ zone: z, slot: SECTOR_SLOTS[idx] });
      }
    });

    // Place exit zone(s) in the rightmost available slots (Slot 7, then Slot 6)
    exitZones.forEach((z, idx) => {
      const preferredSlotIdx = Math.max(0, SECTOR_SLOTS.length - 1 - idx);
      assignments.push({ zone: z, slot: SECTOR_SLOTS[preferredSlotIdx] });
    });

    for (const { zone, slot } of assignments) {
      const biome = this._inferBiome(zone.props);
      const palette = BIOME_PALETTES[biome] || BIOME_PALETTES.grass;

      for (let r = slot.r0; r < slot.r0 + slot.h; r++) {
        for (let c = slot.c0; c < slot.c0 + slot.w; c++) {
          const shadeIdx = (r * 7 + c * 13) % palette.colors.length;
          const isCornerDecor =
            palette.decor && (r * 31 + c * 17) % 11 === 0;
          this.terrainGrid[r][c] = {
            biome,
            color: palette.colors[shadeIdx],
            decor: isCornerDecor ? palette.decor : null
          };
        }
      }

      this.zoneRects.set(zone.id, {
        ...slot,
        cx: slot.c0 + Math.floor(slot.w / 2),
        cy: slot.r0 + Math.floor(slot.h / 2),
        biome,
        node: zone
      });
    }
  }

  _getEmojiStamp(emoji, size = 30) {
    const key = `${emoji}_${size}`;
    if (this.emojiCache.has(key)) return this.emojiCache.get(key);

    const off = document.createElement("canvas");
    const pad = 10;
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

  _computePositions() {
    const posMap = new Map();
    const zoneOccupants = new Map();

    // 1. Register Zone centers
    for (const [zoneId, rect] of this.zoneRects.entries()) {
      posMap.set(zoneId, { gx: rect.cx, gy: rect.cy, node: rect.node });
    }

    // 2. Place Animals, Guards, and Items inside their respective Zone room
    for (const n of this.nodes) {
      if (posMap.has(n.id)) continue;

      let zoneId = null;
      const inZoneEdge = this.edges.find((e) => e.source === n.id && e.type === "IN_ZONE");
      if (inZoneEdge) {
        zoneId = inZoneEdge.target;
      } else {
        const carrierEdge = this.edges.find((e) => e.target === n.id && e.type === "CARRIES");
        if (carrierEdge) {
          const carrierZone = this.edges.find(
            (e) => e.source === carrierEdge.source && e.type === "IN_ZONE"
          );
          if (carrierZone) zoneId = carrierZone.target;
        }
      }

      const rect = this.zoneRects.get(zoneId) || { c0: 1, r0: 1, w: 3, h: 4, cx: 2, cy: 2 };
      const count = zoneOccupants.get(zoneId) || 0;
      zoneOccupants.set(zoneId, count + 1);

      // Distribute up to 6 occupants cleanly inside the 3x4 room
      const localOffsets = [
        [0, 0],
        [1, 0],
        [-1, 0],
        [0, -1],
        [1, -1],
        [-1, 1]
      ];
      const [ox, oy] = localOffsets[count % localOffsets.length];
      const gx = Math.max(rect.c0, Math.min(rect.c0 + rect.w - 1, rect.cx + ox));
      const gy = Math.max(rect.r0, Math.min(rect.r0 + rect.h - 1, rect.cy + oy));

      posMap.set(n.id, { gx, gy, node: n });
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

    const candidates = Array.from(posMap.values()).sort((a, b) => {
      const labelA = Array.isArray(a.node.labels) ? a.node.labels[0] : a.node.labels;
      const labelB = Array.isArray(b.node.labels) ? b.node.labels[0] : b.node.labels;
      if (labelA === "Zone" && labelB !== "Zone") return 1;
      if (labelA !== "Zone" && labelB === "Zone") return -1;
      return 0;
    });

    let clickedNode = null;
    for (const entry of candidates) {
      const vPos = this.visualPositions.get(entry.node.id) || {
        x: (entry.gx + 0.5) * TILE_SIZE,
        y: (entry.gy + 0.5) * TILE_SIZE
      };
      if (Math.hypot(clickX - vPos.x, clickY - vPos.y) <= TILE_SIZE * 0.55) {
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
          detail: { id: clickedNode.id, label, props: clickedNode.props || {} }
        })
      );
      this._render();
    }
  }

  queueRouteAnimation(animalName, routeKey) {
    const animal = this.nodes.find((n) => n.props?.name === animalName);
    if (!animal) return;
    // Trigger gentle hop bounce during transition
    const curr = this.visualPositions.get(animal.id);
    if (curr) {
      this.waypointQueues.set(animal.id, [{ x: curr.x, y: curr.y - 12 }]);
    }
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

        if (dist > 1.5) {
          curr.x += (dx / dist) * Math.min(6, dist);
          curr.y += (dy / dist) * Math.min(6, dist);
          needsRedraw = true;
        } else if (queue && queue.length > 0) {
          queue.shift();
          needsRedraw = true;
        }
      }

      if (needsRedraw) this._render();
      requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }

  _render() {
    const ctx = this.ctx;
    const dpr = window.devicePixelRatio || 1;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, COLS * TILE_SIZE, ROWS * TILE_SIZE);

    // 1. Draw procedural terrain grid
    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        const tile = this.terrainGrid[r][c];
        const x = c * TILE_SIZE;
        const y = r * TILE_SIZE;

        ctx.fillStyle = tile.color;
        ctx.fillRect(x, y, TILE_SIZE, TILE_SIZE);

        ctx.strokeStyle = "rgba(15, 23, 42, 0.25)";
        ctx.lineWidth = 1;
        ctx.strokeRect(x, y, TILE_SIZE, TILE_SIZE);

        if (tile.decor) {
          ctx.font = "13px sans-serif";
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.globalAlpha = 0.4;
          ctx.fillText(tile.decor, x + TILE_SIZE / 2, y + TILE_SIZE / 2);
          ctx.globalAlpha = 1;
        }
      }
    }

    // 2. Draw room header signs for every procedural Zone
    for (const rect of this.zoneRects.values()) {
      const rx = rect.c0 * TILE_SIZE;
      const ry = rect.r0 * TILE_SIZE;
      const rw = rect.w * TILE_SIZE;

      ctx.strokeStyle = "rgba(255, 255, 255, 0.18)";
      ctx.lineWidth = 2;
      ctx.strokeRect(rx + 1, ry + 1, rw - 2, rect.h * TILE_SIZE - 2);

      ctx.fillStyle = "rgba(15, 23, 42, 0.78)";
      ctx.fillRect(rx + 4, ry + 4, rw - 8, 16);
      ctx.font = "700 10px system-ui, sans-serif";
      ctx.fillStyle = "#e2e8f0";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      const title = `${rect.node.props?.emoji || ""} ${rect.node.props?.name || "Zone"}`;
      ctx.fillText(title, rx + rw / 2, ry + 12);
    }

    // 3. Dynamically render Pipe Dream pipes, vents & locked gates from [:CONNECTS_TO] edges
    const drawnPairs = new Set();
    for (const edge of this.edges) {
      if (edge.type !== "CONNECTS_TO") continue;
      const zA = this.zoneRects.get(edge.source);
      const zB = this.zoneRects.get(edge.target);
      if (!zA || !zB) continue;

      const pairKey = [edge.source, edge.target].sort().join("_");
      const isPipeOrVent = edge.props?.trait === "aquatic" || edge.props?.trait === "climber";
      const isLocked = edge.props?.locked === true;

      const ax = (zA.cx + 0.5) * TILE_SIZE;
      const ay = (zA.cy + 0.5) * TILE_SIZE;
      const bx = (zB.cx + 0.5) * TILE_SIZE;
      const by = (zB.cy + 0.5) * TILE_SIZE;

      if (isPipeOrVent) {
        // Draw orthogonal Pipe Dream connector between room centers
        const midX = bx;
        const midY = ay;
        ctx.save();
        ctx.lineCap = "round";
        ctx.lineJoin = "round";
        ctx.strokeStyle = edge.props?.trait === "aquatic" ? "#0ea5e9" : "#a855f7";
        ctx.lineWidth = edge.props?.trait === "aquatic" ? 10 : 5;
        if (edge.props?.trait === "climber") ctx.setLineDash([8, 6]);

        ctx.beginPath();
        ctx.moveTo(ax, ay);
        ctx.lineTo(midX, midY);
        ctx.lineTo(bx, by);
        ctx.stroke();

        // Pipe Dream elbow joint collar
        ctx.setLineDash([]);
        ctx.fillStyle = "#334155";
        ctx.strokeStyle = "#cbd5e1";
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(midX, midY, 8, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      } else if (!drawnPairs.has(pairKey)) {
        drawnPairs.add(pairKey);
        // Draw corridor bridge + Lock Badge at midpoint
        const mx = (ax + bx) / 2;
        const my = (ay + by) / 2;

        ctx.save();
        ctx.strokeStyle = isLocked ? "rgba(239, 68, 68, 0.55)" : "rgba(34, 197, 94, 0.55)";
        ctx.lineWidth = 14;
        ctx.beginPath();
        ctx.moveTo(ax, ay);
        ctx.lineTo(bx, by);
        ctx.stroke();
        ctx.restore();

        const lockStamp = this._getEmojiStamp(isLocked ? "🔒" : "🔓", 22);
        ctx.drawImage(lockStamp, mx - lockStamp.width / 2, my - lockStamp.height / 2);
      }
    }

    // 4. Draw Entities (Animals, Guards, Items)
    const posMap = this._computePositions();
    for (const [id, { gx, gy, node }] of posMap.entries()) {
      const label = Array.isArray(node.labels) ? node.labels[0] : node.labels;
      if (label === "Zone") continue;

      const vPos = this.visualPositions.get(id) || {
        x: (gx + 0.5) * TILE_SIZE,
        y: (gy + 0.5) * TILE_SIZE
      };
      const cx = vPos.x;
      const cy = vPos.y;
      const props = node.props || {};
      const emoji = props.escaped ? "🎉" : (props.emoji || "🐾");

      if (id === this.selectedAnimalId) {
        ctx.beginPath();
        ctx.arc(cx, cy, 22, 0, Math.PI * 2);
        ctx.strokeStyle = "#facc15";
        ctx.lineWidth = 3;
        ctx.stroke();
      }

      // Grounding shadow
      ctx.beginPath();
      ctx.ellipse(cx, cy + 15, 14, 5, 0, 0, Math.PI * 2);
      ctx.fillStyle = "rgba(0, 0, 0, 0.35)";
      ctx.fill();

      const stamp = this._getEmojiStamp(emoji, 30);
      ctx.drawImage(stamp, cx - stamp.width / 2, cy - stamp.height / 2);

      if (props.name) {
        ctx.font = "600 9.5px system-ui, sans-serif";
        ctx.textAlign = "center";
        ctx.fillStyle = "rgba(15, 23, 42, 0.85)";
        ctx.fillRect(cx - 24, cy + 17, 48, 12);
        ctx.fillStyle = "#f8fafc";
        ctx.fillText(props.name, cx, cy + 25);
      }
    }
  }
}

customElements.define("zoo-viewport", ZooViewport);
