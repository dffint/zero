import { TILE_SIZE, COLS, ROWS, buildProceduralMap, computePositions, createBaseGroundGrid } from "./viewport/zoo-map-grid.js";
import { buildOrthogonalTilePath, buildAllCorridorPaths } from "./viewport/zoo-map-pathfinder.js";
import { drawChunkyPipe, drawGround, drawZoneChambers, drawBarriers, drawBarrierTooltip, drawEntities } from "./viewport/zoo-map-renderer.js";

function connectTilePath(c1, r1, c2, r2) {
  const steps = [];
  let c = c1, r = r1;
  while (c !== c2) {
    c += c < c2 ? 1 : -1;
    steps.push([c, r]);
  }
  while (r !== r2) {
    r += r < r2 ? 1 : -1;
    steps.push([c, r]);
  }
  return steps;
}

export class ZooViewport extends HTMLElement {
  constructor() {
    super();
    this.attachShadow({ mode: "open" });

    this.nodes = [];
    this.edges = [];
    this.selectedAnimalId = null;
    this.selectedZoneId = null;
    this.hoveredZoneId = null;
    this.barriers = [];
    this.hoveredBarrier = null;
    this.selectedBarrier = null;
    this.emojiCache = new Map();
    this.zoneRects = new Map();
    this.corridorPaths = new Map();
    this.lastAnimalZones = new Map();
    this.terrainGrid = createBaseGroundGrid();

    this.visualPositions = new Map();
    this.waypointQueues = new Map();

    this.shadowRoot.innerHTML = `
      <style>
        :host {
          display: flex; align-items: center; justify-content: center;
          width: 100%; height: 100%; background: #020617;
          position: relative; overflow: hidden; user-select: none;
        }
        canvas {
          border-radius: 14px; box-shadow: 0 24px 60px rgba(0,0,0,0.75);
          border: 2px solid #1e293b; cursor: pointer; max-width: 98%; max-height: 95%; aspect-ratio: 22 / 15;
        }
        .hint-pill {
          position: absolute; bottom: 12px; left: 14px;
          background: rgba(15,23,42,0.92); border: 1px solid #334155; color: #cbd5e1;
          font-family: system-ui, sans-serif; font-size: 12px; padding: 5px 12px;
          border-radius: 999px; pointer-events: none;
        }
      </style>
      <canvas></canvas>
      <div class="hint-pill" id="hint">Click an animal or lock to inspect actions</div>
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

    this.canvas.addEventListener("click", e => this._handleClick(e));
    this.canvas.addEventListener("mousemove", e => this._handleMouseMove(e));
    this.canvas.addEventListener("mouseleave", () => this._handleMouseLeave());

    this._startAnimLoop();
  }

  setGraph({ nodes = [], edges = [] }) {
    const prevZones = new Map(this.lastAnimalZones);
    const prevGates = new Map(this.lastAnimalGates);
    this.nodes = nodes;
    this.edges = edges;

    const { terrainGrid, zoneRects } = buildProceduralMap(this.nodes);
    this.terrainGrid = terrainGrid;
    this.zoneRects = zoneRects;
    this.corridorPaths = buildAllCorridorPaths(this.edges, this.zoneRects, ROWS, COLS);

    const currentAnimalZones = new Map();
    const currentAnimalGates = new Map();
    for (const e of this.edges) {
      if (e.type === "IN_ZONE") currentAnimalZones.set(e.source, e.target);
    }
    for (const n of this.nodes) {
      const isAnimal = Array.isArray(n.labels) ? n.labels.includes("Animal") : (n.labels === "Animal" || n.label === "Animal");
      if (isAnimal) {
        currentAnimalGates.set(n.id, n.props?.atGate ?? null);
      }
    }

    for (const [aid, newZoneId] of currentAnimalZones.entries()) {
      const oldZoneId = prevZones.get(aid);
      const oldGate = prevGates.get(aid);
      const newGate = currentAnimalGates.get(aid);

      if (oldZoneId && oldZoneId !== newZoneId) {
        this._queueCellByCellPath(aid, oldZoneId, newZoneId);
      } else if (newGate != null && newGate !== oldGate) {
        this._queuePathToGate(aid, newZoneId, newGate);
      }
    }
    this.lastAnimalZones = currentAnimalZones;
    this.lastAnimalGates = currentAnimalGates;
    this._render();
  }

  _getCorridorPath(zA, zB, trait = null, edgeId = null) {
    if (edgeId != null && this.corridorPaths.has(String(edgeId))) {
      return this.corridorPaths.get(String(edgeId));
    }
    const idA = zA.node?.id ?? zA.id;
    const idB = zB.node?.id ?? zB.id;
    const pairKey = [idA, idB].sort().join("_");
    const groupKey = `${Math.min(idA, idB)}_${Math.max(idA, idB)}_${trait || "standard"}`;
    const cached = this.corridorPaths.get(groupKey) || this.corridorPaths.get(pairKey);
    if (cached) {
      const dStart = Math.hypot(cached[0][0] - zA.cx, cached[0][1] - zA.cy);
      const dEnd = Math.hypot(cached[cached.length - 1][0] - zA.cx, cached[cached.length - 1][1] - zA.cy);
      return dStart <= dEnd ? cached : [...cached].reverse();
    }
    return buildOrthogonalTilePath(zA, zB, trait, ROWS, COLS);
  }

  _queuePathToGate(aid, currentZoneId, gateEdgeId) {
    const gateEdge = this.edges.find(e => e.id === gateEdgeId);
    if (!gateEdge) return;
    const destZoneId = gateEdge.source === currentZoneId ? gateEdge.target : gateEdge.source;
    const zA = this.zoneRects.get(currentZoneId);
    const zB = this.zoneRects.get(destZoneId);
    if (!zA || !zB) return;

    const trait = gateEdge.props?.trait || null;
    const fullPath = this._getCorridorPath(zA, zB, trait, gateEdge.id);
    const corridorTiles = fullPath.filter(([c, r]) => this.terrainGrid[r]?.[c]?.biome === "ground");
    if (corridorTiles.length === 0) return;

    const lockTile = zB.node.props?.isExit
      ? corridorTiles[Math.max(0, corridorTiles.length - 2)]
      : corridorTiles[Math.min(corridorTiles.length - 1, 1)];

    const lockIdx = fullPath.findIndex(([c, r]) => c === lockTile[0] && r === lockTile[1]);
    const pathToLock = lockIdx !== -1 ? fullPath.slice(0, lockIdx + 1) : fullPath;

    let tileCoords = pathToLock;
    const curr = this.visualPositions.get(aid);
    if (curr && pathToLock.length > 0) {
      const currTile = [Math.floor(curr.x / TILE_SIZE), Math.floor(curr.y / TILE_SIZE)];
      const firstTile = pathToLock[0];
      if (currTile[0] !== firstTile[0] || currTile[1] !== firstTile[1]) {
        const bridge = connectTilePath(currTile[0], currTile[1], firstTile[0], firstTile[1]);
        if (bridge.length > 0) {
          tileCoords = [...bridge.slice(0, -1), ...pathToLock];
        }
      }
    }

    const wps = tileCoords.map(([c, r]) => ({
      x: (c + 0.5) * TILE_SIZE,
      y: (r + 0.5) * TILE_SIZE,
      mode: trait
    }));
    this.waypointQueues.set(aid, wps);
  }

  _queueCellByCellPath(aid, fromZoneId, toZoneId) {
    const curr = this.visualPositions.get(aid);

    const bridgeAndFilterWaypoints = (tileCoords, mode) => {
      if (!tileCoords || tileCoords.length === 0) return [];
      let coords = tileCoords;
      if (curr) {
        let closestIdx = -1, minDist = Infinity;
        coords.forEach(([c, r], idx) => {
          const d = Math.hypot((c + 0.5) * TILE_SIZE - curr.x, (r + 0.5) * TILE_SIZE - curr.y);
          if (d < minDist) { minDist = d; closestIdx = idx; }
        });
        if (closestIdx >= 0 && minDist < TILE_SIZE * 0.9) {
          coords = coords.slice(closestIdx + 1);
        } else {
          const currTile = [Math.floor(curr.x / TILE_SIZE), Math.floor(curr.y / TILE_SIZE)];
          const firstTile = coords[0];
          if (currTile[0] !== firstTile[0] || currTile[1] !== firstTile[1]) {
            const bridge = connectTilePath(currTile[0], currTile[1], firstTile[0], firstTile[1]);
            if (bridge.length > 0) {
              coords = [...bridge.slice(0, -1), ...coords];
            }
          }
        }
      }
      return coords.map(([c, r]) => ({ x: (c + 0.5) * TILE_SIZE, y: (r + 0.5) * TILE_SIZE, mode }));
    };

    // Check direct 1-hop first
    const directConn = this.edges.find(
      e => e.type === "CONNECTS_TO" &&
      ((e.source === fromZoneId && e.target === toZoneId) || (e.source === toZoneId && e.target === fromZoneId))
    );

    if (directConn) {
      const zA = this.zoneRects.get(fromZoneId), zB = this.zoneRects.get(toZoneId);
      if (!zA || !zB) return;
      const trait = directConn.props?.trait || null;
      const tileCoords = this._getCorridorPath(zA, zB, trait, directConn.id);
      const wps = bridgeAndFilterWaypoints(tileCoords, trait);
      if (wps.length > 0) this.waypointQueues.set(aid, wps);
      return;
    }

    // Multi-hop BFS to find intermediate zones
    const queue = [[fromZoneId, []]];
    const visited = new Set([fromZoneId]);
    let foundPath = null;

    while (queue.length > 0) {
      const [currId, hops] = queue.shift();
      if (currId === toZoneId) {
        foundPath = hops;
        break;
      }
      const outgoing = this.edges.filter(
        e => e.type === "CONNECTS_TO" && (e.source === currId || e.target === currId)
      );
      for (const e of outgoing) {
        const nextId = e.source === currId ? e.target : e.source;
        if (!visited.has(nextId)) {
          visited.add(nextId);
          queue.push([nextId, [...hops, { from: currId, to: nextId, edge: e }]]);
        }
      }
    }

    if (foundPath && foundPath.length > 0) {
      const allCoords = [];
      for (let i = 0; i < foundPath.length; i++) {
        const hop = foundPath[i];
        const zA = this.zoneRects.get(hop.from), zB = this.zoneRects.get(hop.to);
        if (!zA || !zB) continue;
        const hopTrait = hop.edge?.props?.trait || null;
        const hopTiles = this._getCorridorPath(zA, zB, hopTrait, hop.edge?.id);

        if (allCoords.length > 0 && hopTiles.length > 0) {
          const prevEnd = allCoords[allCoords.length - 1];
          const nextStart = hopTiles[0];
          let c = Math.floor(prevEnd.x / TILE_SIZE);
          let r = Math.floor(prevEnd.y / TILE_SIZE);
          const targetC = nextStart[0], targetR = nextStart[1];
          while (c !== targetC) {
            c += c < targetC ? 1 : -1;
            if (c !== targetC || r !== targetR) {
              allCoords.push({ x: (c + 0.5) * TILE_SIZE, y: (r + 0.5) * TILE_SIZE, mode: hopTrait });
            }
          }
          while (r !== targetR) {
            r += r < targetR ? 1 : -1;
            if (c !== targetC || r !== targetR) {
              allCoords.push({ x: (c + 0.5) * TILE_SIZE, y: (r + 0.5) * TILE_SIZE, mode: hopTrait });
            }
          }
        }

        allCoords.push(...hopTiles.map(([c, r]) => ({
          x: (c + 0.5) * TILE_SIZE,
          y: (r + 0.5) * TILE_SIZE,
          mode: hopTrait
        })));
      }
      if (allCoords.length > 0) {
        let wps = allCoords;
        if (curr && wps.length > 1) {
          let closestIdx = -1, minDist = Infinity;
          wps.forEach((p, idx) => {
            const d = Math.hypot(p.x - curr.x, p.y - curr.y);
            if (d < minDist) { minDist = d; closestIdx = idx; }
          });
          if (closestIdx >= 0 && minDist < TILE_SIZE * 0.9) {
            wps = wps.slice(closestIdx + 1);
          }
        }
        if (wps.length > 0) this.waypointQueues.set(aid, wps);
        return;
      }
    }

    // Fallback direct
    const zA = this.zoneRects.get(fromZoneId), zB = this.zoneRects.get(toZoneId);
    if (!zA || !zB) return;
    const tileCoords = this._getCorridorPath(zA, zB, null);
    const wps = bridgeAndFilterWaypoints(tileCoords, null);
    if (wps.length > 0) this.waypointQueues.set(aid, wps);
  }

  hasActiveAnimations() {
    for (const queue of this.waypointQueues.values()) {
      if (queue && queue.length > 0) return true;
    }
    return false;
  }

  waitForAnimations(timeoutMs = 4000) {
    if (!this.hasActiveAnimations()) return Promise.resolve();
    return new Promise((resolve) => {
      const startTime = Date.now();
      const check = () => {
        if (!this.hasActiveAnimations() || (Date.now() - startTime >= timeoutMs)) {
          resolve();
        } else {
          requestAnimationFrame(check);
        }
      };
      requestAnimationFrame(check);
    });
  }

  queueRouteAnimation(name) {
    // Movement paths are dynamically scheduled cell-by-cell in setGraph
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
    return computePositions(
      this.nodes,
      this.edges,
      this.zoneRects,
      this.terrainGrid,
      (zA, zB, trait, edgeId) => this._getCorridorPath(zA, zB, trait, edgeId)
    );
  }

  _handleMouseMove(e) {
    const rect = this.canvas.getBoundingClientRect();
    const scaleX = (COLS * TILE_SIZE) / rect.width, scaleY = (ROWS * TILE_SIZE) / rect.height;
    const mouseX = (e.clientX - rect.left) * scaleX, mouseY = (e.clientY - rect.top) * scaleY;

    let foundBarrier = null;
    for (const b of this.barriers) {
      if (Math.hypot(mouseX - b.x, mouseY - b.y) <= b.radius) {
        foundBarrier = b;
        break;
      }
    }

    let foundZoneId = null;
    if (!foundBarrier && this.zoneRects) {
      for (const z of this.zoneRects.values()) {
        const rx = z.c0 * TILE_SIZE, ry = z.r0 * TILE_SIZE;
        const rw = z.w * TILE_SIZE, rh = z.h * TILE_SIZE;
        if (mouseX >= rx && mouseX <= rx + rw && mouseY >= ry && mouseY <= ry + rh) {
          foundZoneId = z.node.id;
          break;
        }
      }
    }

    let needsRender = false;
    if (foundBarrier !== this.hoveredBarrier) {
      this.hoveredBarrier = foundBarrier;
      needsRender = true;
    }
    if (foundZoneId !== this.hoveredZoneId) {
      this.hoveredZoneId = foundZoneId;
      needsRender = true;
    }

    this.canvas.style.cursor = (foundBarrier || foundZoneId) ? "pointer" : "default";
    if (needsRender) {
      this._render();
    }
  }

  _handleMouseLeave() {
    let needsRender = false;
    if (this.hoveredBarrier) {
      this.hoveredBarrier = null;
      needsRender = true;
    }
    if (this.hoveredZoneId) {
      this.hoveredZoneId = null;
      needsRender = true;
    }
    this.canvas.style.cursor = "default";
    if (needsRender) {
      this._render();
    }
  }

  _handleClick(e) {
    const rect = this.canvas.getBoundingClientRect();
    const scaleX = (COLS * TILE_SIZE) / rect.width, scaleY = (ROWS * TILE_SIZE) / rect.height;
    const clickX = (e.clientX - rect.left) * scaleX, clickY = (e.clientY - rect.top) * scaleY;

    // 1. Barrier click priority
    for (const b of this.barriers) {
      if (Math.hypot(clickX - b.x, clickY - b.y) <= b.radius) {
        this.selectedBarrier = b;
        this.selectedAnimalId = null;
        this.selectedZoneId = null;
        const status = b.isGate ? (b.isLocked ? "Locked" : "Unlocked") : "Passage";
        this.hintEl.textContent = `Selected Barrier: ${b.icon} ${status} (${b.lockType || b.trait || "Standard"})`;
        this.dispatchEvent(new CustomEvent("barrier-select", {
          bubbles: true,
          composed: true,
          detail: b
        }));
        this._render();
        return;
      }
    }

    this.selectedBarrier = null;
    const posMap = this._computePositions();
    const candidates = Array.from(posMap.values()).sort((a, b) => {
      const la = Array.isArray(a.node.labels) ? a.node.labels[0] : a.node.labels;
      const lb = Array.isArray(b.node.labels) ? b.node.labels[0] : b.node.labels;
      if (la === "Zone" && lb !== "Zone") return 1;
      if (la !== "Zone" && lb === "Zone") return -1;
      return 0;
    });

    let clicked = null;
    for (const entry of candidates) {
      const vPos = this.visualPositions.get(entry.node.id) || { x: (entry.gx + 0.5) * TILE_SIZE, y: (entry.gy + 0.5) * TILE_SIZE };
      if (Math.hypot(clickX - vPos.x, clickY - vPos.y) <= TILE_SIZE * 0.58) {
        clicked = entry.node;
        break;
      }
    }

    if (clicked) {
      this.selectedAnimalId = clicked.id;
      this.selectedZoneId = null;
      const label = Array.isArray(clicked.labels) ? clicked.labels[0] : "Node";
      const name = clicked.props?.name || clicked.id;
      const emoji = clicked.props?.emoji || "🐾";
      this.hintEl.textContent = `Selected: ${emoji} ${name} (${label})`;
      this.dispatchEvent(new CustomEvent("node-select", {
        detail: {
          id: clicked.id,
          label,
          labels: clicked.labels || [label],
          props: clicked.props || {}
        }
      }));
      this._render();
      return;
    }

    // 3. Chamber / Title bar click
    if (this.zoneRects) {
      for (const z of this.zoneRects.values()) {
        const rx = z.c0 * TILE_SIZE, ry = z.r0 * TILE_SIZE;
        const rw = z.w * TILE_SIZE, rh = z.h * TILE_SIZE;
        if (clickX >= rx && clickX <= rx + rw && clickY >= ry && clickY <= ry + rh) {
          this.selectedZoneId = z.node.id;
          this.selectedAnimalId = null;
          this.selectedBarrier = null;
          const name = z.node.props?.name || z.node.id;
          const emoji = z.node.props?.emoji || "🏛️";
          this.hintEl.textContent = `Selected Sector: ${emoji} ${name} (Zone)`;
          this.dispatchEvent(new CustomEvent("node-select", {
            detail: {
              id: z.node.id,
              label: "Zone",
              labels: ["Zone"],
              props: z.node.props || {}
            }
          }));
          this._render();
          return;
        }
      }
    }

    // Clicked outside
    this.selectedAnimalId = null;
    this.selectedZoneId = null;
    this.selectedBarrier = null;
    this.hintEl.textContent = "Click an animal, sector title, or lock to inspect actions";
    this._render();
  }

  _startAnimLoop() {
    const step = () => {
      let needs = false;
      const posMap = this._computePositions();
      for (const [id, targetGrid] of posMap.entries()) {
        const targetPx = { x: (targetGrid.gx + 0.5) * TILE_SIZE, y: (targetGrid.gy + 0.5) * TILE_SIZE };
        if (!this.visualPositions.has(id)) {
          this.visualPositions.set(id, { ...targetPx });
          needs = true;
          continue;
        }
        const curr = this.visualPositions.get(id);
        const queue = this.waypointQueues.get(id);
        const nextTarget = (queue && queue.length > 0) ? queue[0] : targetPx;
        const dx = nextTarget.x - curr.x, dy = nextTarget.y - curr.y;
        const dist = Math.hypot(dx, dy);
        if (dist > 1.5) {
          const speed = (queue && queue.length > 0) ? 4.2 : 5.5;
          curr.x += (dx / dist) * Math.min(speed, dist);
          curr.y += (dy / dist) * Math.min(speed, dist);
          curr.travelMode = (queue && queue.length > 0) ? nextTarget.mode : null;
          needs = true;
        } else if (queue && queue.length > 0) {
          curr.x = nextTarget.x;
          curr.y = nextTarget.y;
          queue.shift();
          needs = true;
        } else {
          curr.travelMode = null;
        }
      }
      if (needs) this._render();
      requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }

  _render() {
    const ctx = this.ctx, dpr = window.devicePixelRatio || 1;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, COLS * TILE_SIZE, ROWS * TILE_SIZE);

    // 1. Draw base terrain ground tiles first
    drawGround(ctx, this.terrainGrid);

    const drawnPipes = new Set();
    const collectedBarriers = [];

    // 2. Passageways and barriers
    for (const e of this.edges) {
      if (e.type !== "CONNECTS_TO") continue;
      const zA = this.zoneRects.get(e.source), zB = this.zoneRects.get(e.target);
      if (!zA || !zB) continue;
      const pairKey = [e.source, e.target].sort().join("_");
      const trait = e.props?.trait || null, locked = e.props?.locked === true;

      if (trait === "aquatic") {
        const path = this._getCorridorPath(zA, zB, "aquatic", e.id);
        drawChunkyPipe(ctx, path, "#0ea5e9", "#bae6fd", false);
        const entryTile = path[0], exitTile = path[path.length - 1];
        collectedBarriers.push(
          {
            gx: entryTile[0], gy: entryTile[1],
            x: (entryTile[0] + 0.5) * TILE_SIZE, y: (entryTile[1] + 0.5) * TILE_SIZE, radius: 18,
            icon: "🕳️", edge: e, sourceZone: zA.node, targetZone: zB.node, trait: "aquatic", isGate: false
          },
          {
            gx: exitTile[0], gy: exitTile[1],
            x: (exitTile[0] + 0.5) * TILE_SIZE, y: (exitTile[1] + 0.5) * TILE_SIZE, radius: 18,
            icon: "⛲", edge: e, sourceZone: zA.node, targetZone: zB.node, trait: "aquatic", isGate: false
          }
        );
      } else if (trait === "climber") {
        const path = this._getCorridorPath(zA, zB, "climber", e.id);
        drawChunkyPipe(ctx, path, "#9333ea", "#e9d5ff", true);
        const entryTile = path[0], exitTile = path[path.length - 1];
        collectedBarriers.push(
          {
            gx: entryTile[0], gy: entryTile[1],
            x: (entryTile[0] + 0.5) * TILE_SIZE, y: (entryTile[1] + 0.5) * TILE_SIZE, radius: 18,
            icon: "🪜", edge: e, sourceZone: zA.node, targetZone: zB.node, trait: "climber", isGate: false
          },
          {
            gx: exitTile[0], gy: exitTile[1],
            x: (exitTile[0] + 0.5) * TILE_SIZE, y: (exitTile[1] + 0.5) * TILE_SIZE, radius: 18,
            icon: "🪜", edge: e, sourceZone: zA.node, targetZone: zB.node, trait: "climber", isGate: false
          }
        );
      } else if (!drawnPipes.has(pairKey)) {
        drawnPipes.add(pairKey);
        const path = this._getCorridorPath(zA, zB, null, e.id);
        drawChunkyPipe(ctx, path, locked ? "#991b1b" : "#15803d", locked ? "#fca5a5" : "#86efac", false);
        const corridorTiles = path.filter(([c, r]) => this.terrainGrid[r]?.[c]?.biome === "ground");
        if (locked || e.props?.lockType) {
          const doorTile = zB.node.props?.isExit
            ? (corridorTiles[corridorTiles.length - 1] || path[path.length - 2] || path[1])
            : (corridorTiles[0] || path[1]);
          if (doorTile) {
            collectedBarriers.push({
              gx: doorTile[0], gy: doorTile[1],
              x: (doorTile[0] + 0.5) * TILE_SIZE, y: (doorTile[1] + 0.5) * TILE_SIZE, radius: 18,
              icon: locked ? "🔒" : "🔓",
              isGate: true,
              isLocked: locked,
              lockType: e.props?.lockType,
              edge: e,
              sourceZone: zA.node,
              targetZone: zB.node
            });
          }
        }
      }
    }

    this.barriers = collectedBarriers;

    // 3. Zone chambers (room walls and floor biomes on top of pipe ends)
    drawZoneChambers(ctx, this.terrainGrid, this.zoneRects, TILE_SIZE, this.selectedZoneId, this.hoveredZoneId);

    // Barriers & gates
    drawBarriers(
      ctx,
      this.barriers,
      this.selectedBarrier,
      this.hoveredBarrier,
      (emoji, sz) => this._getEmojiStamp(emoji, sz)
    );

    // Barrier hover tooltip
    if (this.hoveredBarrier) {
      drawBarrierTooltip(ctx, this.hoveredBarrier);
    }

    // Entities
    const posMap = this._computePositions();
    drawEntities(
      ctx,
      posMap,
      this.visualPositions,
      this.selectedAnimalId,
      (emoji, sz) => this._getEmojiStamp(emoji, sz)
    );
  }
}

customElements.define("zoo-viewport", ZooViewport);
