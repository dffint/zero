import { TILE_SIZE, COLS, ROWS, buildProceduralMap, computePositions, createBaseGroundGrid } from "./viewport/zoo-map-grid.js";
import { buildOrthogonalTilePath, buildAllCorridorPaths, routeInsideChamber } from "./viewport/zoo-map-pathfinder.js";
import { drawChunkyPipe, drawPassageDirection, drawGround, drawZoneChambers, drawBarriers, drawBarrierTooltip, drawEntities } from "./viewport/zoo-map-renderer.js";

export class ZooViewport extends HTMLElement {
  constructor() {
    super();
    this.attachShadow({ mode: "open" });

    this.nodes = [];
    this.edges = [];
    this.selectedAnimalId = null;
    this.selectedZoneId = null;
    this.hoveredZoneId = null;
    this.hoveredEntity = null;
    this.barriers = [];
    this.hoveredBarrier = null;
    this.selectedBarrier = null;
    this.passages = [];
    this.hoveredPassage = null;
    this.selectedPassage = null;
    this.emojiCache = new Map();
    this.zoneRects = new Map();
    this.corridorPaths = new Map();
    this.lastAnimalZones = new Map();
    this.lastAnimalGates = new Map();
    this.terrainGrid = createBaseGroundGrid();

    this.visualPositions = new Map();
    this.waypointQueues = new Map();
    this.animSpeedMultiplier = 1.0;

    this.shadowRoot.innerHTML = `
      <style>
        :host {
          display: flex; flex-direction: column;
          width: 100%; height: 100%; background: #020617;
          position: relative; overflow: hidden; user-select: none;
        }
        .canvas-area {
          flex: 1; min-height: 0; width: 100%;
          display: flex; align-items: center; justify-content: center;
          position: relative; overflow: hidden;
          padding: 8px 12px; box-sizing: border-box;
        }
        canvas {
          border-radius: 12px; box-shadow: 0 20px 50px rgba(0,0,0,0.75);
          border: 2px solid #1e293b; cursor: default;
          max-width: 98%; max-height: 98%; aspect-ratio: 22 / 16;
        }
        .intel-bar {
          height: 32px; flex-shrink: 0; width: 100%;
          background: #0b1120; border-top: 1px solid #1e293b;
          display: flex; align-items: center; padding: 0 16px; gap: 8px;
          color: #94a3b8; font-family: system-ui, -apple-system, sans-serif;
          font-size: 12px; z-index: 5;
        }
        .intel-icon { font-size: 14px; flex-shrink: 0; }
        .intel-text {
          white-space: nowrap; overflow: hidden; text-overflow: ellipsis; flex: 1;
        }
      </style>
      <div class="canvas-area">
        <canvas></canvas>
      </div>
      <footer class="intel-bar">
        <span class="intel-icon" id="intelIcon">💡</span>
        <span class="intel-text" id="hint">Hover over squad, passages, or sectors to inspect • Click to select</span>
      </footer>
    `;

    this.canvas = this.shadowRoot.querySelector("canvas");
    this.ctx = this.canvas.getContext("2d");
    this.hintEl = this.shadowRoot.querySelector("#hint");
    this.intelIcon = this.shadowRoot.querySelector("#intelIcon");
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

    // Filter out Level metadata nodes and IN_LEVEL partition edges from the viewport
    this.nodes = nodes.filter((n) => {
      const lbl = Array.isArray(n.labels) ? n.labels[0] : (n.labels || n.label);
      return lbl !== "Level";
    });
    this.edges = edges.filter((e) => e.type !== "IN_LEVEL");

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
        this._queueCellByCellPath(aid, oldZoneId, newZoneId, oldGate);
      } else if (newGate != null && newGate !== oldGate) {
        this._queuePathToGate(aid, newZoneId, newGate, oldGate);
      } else if (oldGate != null && newGate == null) {
        this._queueReturnFromGate(aid, newZoneId, oldGate);
      }
    }
    this.lastAnimalZones = currentAnimalZones;
    this.lastAnimalGates = currentAnimalGates;
    this._render();
  }

  _getCorridorPath(zA, zB, trait = null, edgeId = null) {
    let path = null;
    if (edgeId != null && this.corridorPaths.has(String(edgeId))) {
      path = this.corridorPaths.get(String(edgeId));
    } else {
      const idA = zA.node?.id ?? zA.id;
      const idB = zB.node?.id ?? zB.id;
      const pairKey = [idA, idB].sort().join("_");
      const groupKey = `${Math.min(idA, idB)}_${Math.max(idA, idB)}_${trait || "standard"}`;
      path = this.corridorPaths.get(groupKey) || this.corridorPaths.get(pairKey);
    }
    if (path && path.length > 0) {
      const dStart = Math.hypot(path[0][0] - zA.cx, path[0][1] - zA.cy);
      const dEnd = Math.hypot(path[path.length - 1][0] - zA.cx, path[path.length - 1][1] - zA.cy);
      return dStart <= dEnd ? path : [...path].reverse();
    }
    return buildOrthogonalTilePath(zA, zB, trait, ROWS, COLS);
  }

  _getCorridorBacktrack(currentZoneId, gateEdgeId, curr) {
    const gateEdge = this.edges.find(e => e.id === gateEdgeId);
    if (!gateEdge) return null;
    const destZoneId = gateEdge.source === currentZoneId ? gateEdge.target : gateEdge.source;
    const zA = this.zoneRects.get(currentZoneId);
    const zB = this.zoneRects.get(destZoneId);
    if (!zA || !zB) return null;

    const trait = gateEdge.props?.trait || null;
    const fullPath = this._getCorridorPath(zA, zB, trait, gateEdge.id);
    if (!fullPath || fullPath.length === 0) return null;

    let closestIdx = -1;
    if (curr) {
      let minDist = Infinity;
      fullPath.forEach(([c, r], idx) => {
        const d = Math.hypot((c + 0.5) * TILE_SIZE - curr.x, (r + 0.5) * TILE_SIZE - curr.y);
        if (d < minDist) {
          minDist = d;
          closestIdx = idx;
        }
      });
    }

    if (closestIdx < 0) {
      const corridorTiles = fullPath.filter(([c, r]) => this.terrainGrid[r]?.[c]?.biome === "ground");
      const lockTile = zB.node?.props?.isExit
        ? corridorTiles[Math.max(0, corridorTiles.length - 2)]
        : corridorTiles[Math.min(corridorTiles.length - 1, 1)];
      closestIdx = lockTile ? fullPath.findIndex(([c, r]) => c === lockTile[0] && r === lockTile[1]) : fullPath.length - 1;
      if (closestIdx < 0) closestIdx = fullPath.length - 1;
    }

    const backtrackTiles = fullPath.slice(0, closestIdx + 1).reverse();
    return {
      tiles: backtrackTiles,
      mode: trait,
      doorwayTile: fullPath[0]
    };
  }

  _setWaypointQueueFromSegments(aid, segmentList, curr) {
    const rawWps = [];
    for (const seg of segmentList) {
      if (!seg || !seg.tiles || seg.tiles.length === 0) continue;
      for (const [c, r] of seg.tiles) {
        if (rawWps.length > 0) {
          const last = rawWps[rawWps.length - 1];
          const lastC = Math.floor(last.x / TILE_SIZE);
          const lastR = Math.floor(last.y / TILE_SIZE);
          if (lastC === c && lastR === r) {
            if (seg.mode) last.mode = seg.mode;
            continue;
          }
        }
        rawWps.push({
          x: (c + 0.5) * TILE_SIZE,
          y: (r + 0.5) * TILE_SIZE,
          mode: seg.mode || null
        });
      }
    }

    let wps = rawWps;
    if (curr && wps.length > 1) {
      const d0 = Math.hypot(wps[0].x - curr.x, wps[0].y - curr.y);
      if (d0 < TILE_SIZE * 0.75) {
        wps = wps.slice(1);
      }
    }

    if (wps.length > 0) {
      this.waypointQueues.set(aid, wps);
    }
  }

  _queuePathToGate(aid, currentZoneId, gateEdgeId, oldGateEdgeId = null) {
    const gateEdge = this.edges.find(e => e.id === gateEdgeId);
    if (!gateEdge) return;
    const destZoneId = gateEdge.source === currentZoneId ? gateEdge.target : gateEdge.source;
    const zA = this.zoneRects.get(currentZoneId);
    const zB = this.zoneRects.get(destZoneId);
    if (!zA || !zB) return;

    const trait = gateEdge.props?.trait || null;
    const fullPath = this._getCorridorPath(zA, zB, trait, gateEdge.id);
    if (!fullPath || fullPath.length === 0) return;

    const animalNode = this.nodes.find(n => n.id === aid);
    const isAquaticRoute = trait === "aquatic";
    const isAnimalAquatic = animalNode?.props?.trait === "aquatic";

    let pathToTarget = fullPath;
    let animMode = trait;

    if (isAquaticRoute && !isAnimalAquatic) {
      const isInsideZA = ([c, r]) => (
        c >= zA.c0 && c < zA.c0 + zA.w &&
        r >= zA.r0 && r < zA.r0 + zA.h
      );
      const insideTiles = fullPath.filter(isInsideZA);
      const targetTile = insideTiles.length > 0 ? insideTiles[insideTiles.length - 1] : fullPath[0];
      const targetIdx = fullPath.findIndex(([c, r]) => c === targetTile[0] && r === targetTile[1]);
      pathToTarget = targetIdx !== -1 ? fullPath.slice(0, targetIdx + 1) : [targetTile];
      animMode = null;
    } else {
      const corridorTiles = fullPath.filter(([c, r]) => this.terrainGrid[r]?.[c]?.biome === "ground");
      if (corridorTiles.length === 0) return;

      const lockTile = zB.node?.props?.isExit
        ? corridorTiles[Math.max(0, corridorTiles.length - 2)]
        : corridorTiles[Math.min(corridorTiles.length - 1, 1)];

      const lockIdx = fullPath.findIndex(([c, r]) => c === lockTile[0] && r === lockTile[1]);
      pathToTarget = lockIdx !== -1 ? fullPath.slice(0, lockIdx + 1) : fullPath;
    }

    const curr = this.visualPositions.get(aid);
    const segments = [];

    if (oldGateEdgeId != null && oldGateEdgeId !== gateEdgeId) {
      const backtrack = this._getCorridorBacktrack(currentZoneId, oldGateEdgeId, curr);
      if (backtrack && backtrack.tiles.length > 0) {
        segments.push({ tiles: backtrack.tiles, mode: backtrack.mode });
        const fromTile = backtrack.doorwayTile;
        const toTile = fullPath[0];
        const chamberCrossing = routeInsideChamber(fromTile[0], fromTile[1], toTile[0], toTile[1], zA);
        segments.push({ tiles: chamberCrossing, mode: null });
      }
    } else if (curr) {
      const currTile = [Math.floor(curr.x / TILE_SIZE), Math.floor(curr.y / TILE_SIZE)];
      const toTile = fullPath[0];
      const chamberCrossing = routeInsideChamber(currTile[0], currTile[1], toTile[0], toTile[1], zA);
      segments.push({ tiles: chamberCrossing, mode: null });
    }

    segments.push({ tiles: pathToTarget, mode: animMode });
    this._setWaypointQueueFromSegments(aid, segments, curr);
  }

  _queueReturnFromGate(aid, currentZoneId, oldGateEdgeId) {
    const zA = this.zoneRects.get(currentZoneId);
    if (!zA) return;
    const curr = this.visualPositions.get(aid);
    const backtrack = this._getCorridorBacktrack(currentZoneId, oldGateEdgeId, curr);
    if (!backtrack) return;

    const segments = [{ tiles: backtrack.tiles, mode: backtrack.mode }];
    const doorway = backtrack.doorwayTile;

    const posMap = this._computePositions();
    const targetPos = posMap.get(aid);
    const targetTile = targetPos ? [targetPos.gx, targetPos.gy] : [zA.cx, zA.cy];

    const chamberWalk = routeInsideChamber(doorway[0], doorway[1], targetTile[0], targetTile[1], zA);
    segments.push({ tiles: chamberWalk, mode: null });

    this._setWaypointQueueFromSegments(aid, segments, curr);
  }

  _queueCellByCellPath(aid, fromZoneId, toZoneId, oldGateEdgeId = null) {
    const curr = this.visualPositions.get(aid);
    const animalNode = this.nodes.find(n => n.id === aid);
    const animalTrait = animalNode?.props?.trait || null;

    const connects = this.edges.filter(e => e.type === "CONNECTS_TO");
    const forwardEdges = connects.filter(e => e.source === fromZoneId && e.target === toZoneId);
    const reverseEdges = connects.filter(e => e.source === toZoneId && e.target === fromZoneId);

    const directConn = 
      forwardEdges.find(e => animalTrait && e.props?.trait === animalTrait) ||
      forwardEdges[0] ||
      reverseEdges.find(e => animalTrait && e.props?.trait === animalTrait) ||
      reverseEdges[0];

    let hops = [];
    if (directConn) {
      hops = [{ from: fromZoneId, to: toZoneId, edge: directConn }];
    } else {
      const queue = [[fromZoneId, []]];
      const visited = new Set([fromZoneId]);
      let foundPath = null;

      while (queue.length > 0) {
        const [currId, pathHops] = queue.shift();
        if (currId === toZoneId) {
          foundPath = pathHops;
          break;
        }
        const outgoing = this.edges.filter(
          e => e.type === "CONNECTS_TO" && (e.source === currId || e.target === currId)
        );
        outgoing.sort((a, b) => {
          const aFwd = a.source === currId ? 1 : 0;
          const bFwd = b.source === currId ? 1 : 0;
          const aTrait = animalTrait && a.props?.trait === animalTrait ? 2 : 0;
          const bTrait = animalTrait && b.props?.trait === animalTrait ? 2 : 0;
          return (bFwd + bTrait) - (aFwd + aTrait);
        });
        for (const e of outgoing) {
          const nextId = e.source === currId ? e.target : e.source;
          if (!visited.has(nextId)) {
            visited.add(nextId);
            queue.push([nextId, [...pathHops, { from: currId, to: nextId, edge: e }]]);
          }
        }
      }
      if (foundPath && foundPath.length > 0) {
        hops = foundPath;
      } else {
        hops = [{ from: fromZoneId, to: toZoneId, edge: null }];
      }
    }

    if (hops.length === 0) return;

    const segments = [];
    const firstHop = hops[0];
    const zStart = this.zoneRects.get(fromZoneId);
    const zNext = this.zoneRects.get(firstHop.to);
    if (!zStart || !zNext) return;

    const firstTrait = firstHop.edge?.props?.trait || null;
    const firstCorridor = this._getCorridorPath(zStart, zNext, firstTrait, firstHop.edge?.id);
    if (!firstCorridor || firstCorridor.length === 0) return;

    // Check if the animal is already at the gate on this very corridor
    const isContinuingFromSameGate =
      oldGateEdgeId != null &&
      firstHop.edge?.id != null &&
      String(firstHop.edge.id) === String(oldGateEdgeId);

    // 1. Initial starting segment (backtrack from old gate if changing corridors, or walk inside start chamber from slot)
    if (oldGateEdgeId != null && !isContinuingFromSameGate) {
      const backtrack = this._getCorridorBacktrack(fromZoneId, oldGateEdgeId, curr);
      if (backtrack && backtrack.tiles.length > 0) {
        segments.push({ tiles: backtrack.tiles, mode: backtrack.mode });
        const chamberWalk = routeInsideChamber(
          backtrack.doorwayTile[0], backtrack.doorwayTile[1],
          firstCorridor[0][0], firstCorridor[0][1],
          zStart
        );
        segments.push({ tiles: chamberWalk, mode: null });
      }
    } else if (!isContinuingFromSameGate && curr) {
      const currTile = [Math.floor(curr.x / TILE_SIZE), Math.floor(curr.y / TILE_SIZE)];
      const chamberWalk = routeInsideChamber(currTile[0], currTile[1], firstCorridor[0][0], firstCorridor[0][1], zStart);
      segments.push({ tiles: chamberWalk, mode: null });
    }

    // 2. Traverse hops (corridor + intermediate chamber crossings)
    let lastCorridorEnd = null;

    for (let i = 0; i < hops.length; i++) {
      const hop = hops[i];
      const zA = this.zoneRects.get(hop.from);
      const zB = this.zoneRects.get(hop.to);
      if (!zA || !zB) continue;

      const hopTrait = hop.edge?.props?.trait || null;
      const hopCorridor = this._getCorridorPath(zA, zB, hopTrait, hop.edge?.id);
      if (!hopCorridor || hopCorridor.length === 0) continue;

      if (lastCorridorEnd) {
        const chamberCrossing = routeInsideChamber(
          lastCorridorEnd[0], lastCorridorEnd[1],
          hopCorridor[0][0], hopCorridor[0][1],
          zA
        );
        segments.push({ tiles: chamberCrossing, mode: null });
      }

      let tilesToTraverse = hopCorridor;
      if (i === 0 && isContinuingFromSameGate) {
        let closestIdx = -1;
        if (curr) {
          let minDist = Infinity;
          hopCorridor.forEach(([c, r], idx) => {
            const d = Math.hypot((c + 0.5) * TILE_SIZE - curr.x, (r + 0.5) * TILE_SIZE - curr.y);
            if (d < minDist) {
              minDist = d;
              closestIdx = idx;
            }
          });
        }
        if (closestIdx < 0) {
          const corridorTiles = hopCorridor.filter(([c, r]) => this.terrainGrid[r]?.[c]?.biome === "ground");
          const lockTile = zB.node?.props?.isExit
            ? corridorTiles[Math.max(0, corridorTiles.length - 2)]
            : corridorTiles[Math.min(corridorTiles.length - 1, 1)];
          closestIdx = lockTile ? hopCorridor.findIndex(([c, r]) => c === lockTile[0] && r === lockTile[1]) : 0;
          if (closestIdx < 0) closestIdx = 0;
        }
        tilesToTraverse = hopCorridor.slice(closestIdx);
      }

      segments.push({ tiles: tilesToTraverse, mode: hopTrait });
      lastCorridorEnd = hopCorridor[hopCorridor.length - 1];
    }

    // 3. Final walk inside destination chamber to animal's target position/slot
    const zFinal = this.zoneRects.get(toZoneId);
    if (zFinal && lastCorridorEnd) {
      const posMap = this._computePositions();
      const targetPos = posMap.get(aid);
      const targetTile = targetPos ? [targetPos.gx, targetPos.gy] : [zFinal.cx, zFinal.cy];
      const finalChamberWalk = routeInsideChamber(
        lastCorridorEnd[0], lastCorridorEnd[1],
        targetTile[0], targetTile[1],
        zFinal
      );
      segments.push({ tiles: finalChamberWalk, mode: null });
    }

    this._setWaypointQueueFromSegments(aid, segments, curr);
  }

  hasActiveAnimations() {
    for (const queue of this.waypointQueues.values()) {
      if (queue && queue.length > 0) return true;
    }
    const posMap = this._computePositions();
    for (const [id, targetGrid] of posMap.entries()) {
      const curr = this.visualPositions?.get(id);
      if (!curr) continue;
      const targetPx = { x: (targetGrid.gx + 0.5) * TILE_SIZE, y: (targetGrid.gy + 0.5) * TILE_SIZE };
      if (Math.hypot(targetPx.x - curr.x, targetPx.y - curr.y) > 2.0) {
        return true;
      }
    }
    return false;
  }

  setAnimSpeedMultiplier(mult = 1.0) {
    this.animSpeedMultiplier = typeof mult === "number" && mult > 0 ? mult : 1.0;
  }

  waitForAnimations(timeoutMs = 15000) {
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

  _updateIntel(icon, htmlText) {
    if (this.intelIcon) this.intelIcon.textContent = icon;
    if (this.hintEl) {
      if (typeof this.hintEl.innerHTML !== "undefined") {
        this.hintEl.innerHTML = htmlText;
      } else {
        this.hintEl.textContent = htmlText;
      }
    }
  }

  _resetIntelToDefault() {
    if (this.selectedAnimalId) {
      const node = this.nodes.find(n => n.id === this.selectedAnimalId);
      const emoji = node?.props?.emoji || "🐾";
      const name = node?.props?.name || this.selectedAnimalId;
      this._updateIntel(emoji, `Selected: <span style="color:#38bdf8;font-weight:600">${name}</span> <span style="color:#64748b;font-size:11px;">#${this.selectedAnimalId}</span> • Hover objects to inspect`);
    } else if (this.selectedZoneId) {
      const z = this.zoneRects?.get(this.selectedZoneId);
      const emoji = z?.node?.props?.emoji || "🏛️";
      const name = z?.node?.props?.name || "Sector";
      this._updateIntel(emoji, `Selected Sector: <span style="color:#38bdf8;font-weight:600">${name}</span> <span style="color:#64748b;font-size:11px;">#${this.selectedZoneId}</span> • Hover objects to inspect`);
    } else if (this.selectedBarrier) {
      const b = this.selectedBarrier;
      const bId = b.edge?.id != null ? b.edge.id : b.id;
      const idTag = bId != null ? ` <span style="color:#64748b;font-size:11px;">#${bId}</span>` : "";
      if (b.isGate) {
        const lockNoun = b.lockType === "pipe_valve"
          ? "Pipe Valve"
          : b.lockType === "heavy_grate"
          ? "Heavy Grate"
          : b.lockType === "cage_lock"
          ? "Cage Lock"
          : (b.lockType || "Passageway Gate");
        const status = b.isLocked ? "Locked" : "Unlocked";
        this._updateIntel(b.icon || "🔒", `Selected Lock: <span style="color:#ef4444;font-weight:600">${lockNoun} (${status})</span>${idTag} • Hover objects to inspect`);
      } else {
        this._updateIntel(b.icon || "🕳️", `Selected Portal: <span style="color:#38bdf8;font-weight:600">${b.trait || "Route Portal"}</span>${idTag} • Hover objects to inspect`);
      }
    } else if (this.selectedPassage) {
      const p = this.selectedPassage;
      const srcName = p.sourceZone?.props?.name || "Sector";
      const tgtName = p.targetZone?.props?.name || "Sector";
      const isBidi = p.isBidirectional !== false && !p.trait && p.edge?.props?.oneWay !== true;
      const dirText = isBidi ? `${srcName} ⇄ ${tgtName} (Two-Way)` : `${srcName} ➔ ${tgtName} (One-Way)`;
      const routeTitle = p.trait === "aquatic" ? "Water Pipe" : p.trait === "climber" ? "Climbing Vent" : "Passageway";
      const icon = p.trait === "aquatic" ? "🌊" : p.trait === "climber" ? "🪜" : "🚪";
      const pId = p.edge?.id != null ? p.edge.id : null;
      const idTag = pId != null ? ` <span style="color:#64748b;font-size:11px;">#${pId}</span>` : "";
      this._updateIntel(icon, `Selected Route: <span style="color:#fde047;font-weight:600">${routeTitle} (${dirText})</span>${idTag} • Hover objects to inspect`);
    } else {
      this._updateIntel("💡", "Hover over squad, passages, or sectors to inspect • Click to select");
    }
  }

  _handleMouseMove(e) {
    const rect = this.canvas.getBoundingClientRect();
    const scaleX = (COLS * TILE_SIZE) / rect.width, scaleY = (ROWS * TILE_SIZE) / rect.height;
    const mouseX = (e.clientX - rect.left) * scaleX, mouseY = (e.clientY - rect.top) * scaleY;

    // 1. Dynamic Entity hover check (animals, items, containers, guards have top z-order)
    let foundEntity = null;
    const posMap = this._computePositions();
    const candidates = Array.from(posMap.values()).sort((a, b) => {
      const la = Array.isArray(a.node.labels) ? a.node.labels[0] : a.node.labels;
      const lb = Array.isArray(b.node.labels) ? b.node.labels[0] : b.node.labels;
      if (la === "Zone" && lb !== "Zone") return 1;
      if (la !== "Zone" && lb === "Zone") return -1;
      return 0;
    });

    for (const entry of candidates) {
      const isZone = Array.isArray(entry.node.labels) ? entry.node.labels.includes("Zone") : entry.node.label === "Zone";
      if (isZone) continue;
      const vPos = this.visualPositions.get(entry.node.id) || { x: (entry.gx + 0.5) * TILE_SIZE, y: (entry.gy + 0.5) * TILE_SIZE };
      if (Math.hypot(mouseX - vPos.x, mouseY - vPos.y) <= TILE_SIZE * 0.58) {
        foundEntity = entry.node;
        break;
      }
    }

    // 2. Barrier hover check (only when not hovering an entity)
    let foundBarrier = null;
    if (!foundEntity) {
      for (const b of this.barriers) {
        if (Math.hypot(mouseX - b.x, mouseY - b.y) <= b.radius) {
          foundBarrier = b;
          break;
        }
      }
    }

    // 3. Corridor / Passage hover check (entire corridor outside chambers)
    let foundPassage = null;
    if (!foundEntity && !foundBarrier && this.passages) {
      for (const p of this.passages) {
        const tilesToCheck = p.corridorTiles && p.corridorTiles.length > 0 ? p.corridorTiles : p.path;
        for (const [c, r] of tilesToCheck) {
          const tx = (c + 0.5) * TILE_SIZE, ty = (r + 0.5) * TILE_SIZE;
          if (Math.abs(mouseX - tx) <= TILE_SIZE * 0.48 && Math.abs(mouseY - ty) <= TILE_SIZE * 0.48) {
            foundPassage = p;
            break;
          }
        }
        if (foundPassage) break;
      }
    }

    // 4. Chamber / Title bar hover check
    let foundZoneId = null;
    if (!foundBarrier && !foundEntity && !foundPassage && this.zoneRects) {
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
    if (foundPassage !== this.hoveredPassage) {
      this.hoveredPassage = foundPassage;
      needsRender = true;
    }
    if (foundEntity !== this.hoveredEntity) {
      this.hoveredEntity = foundEntity;
      needsRender = true;
    }
    if (foundZoneId !== this.hoveredZoneId) {
      this.hoveredZoneId = foundZoneId;
      needsRender = true;
    }

    const isInteractive = Boolean(foundBarrier || foundPassage || foundEntity || foundZoneId);
    this.canvas.style.cursor = isInteractive ? "pointer" : "default";

    // Update Tactical Intel Bar
    if (foundBarrier) {
      const b = foundBarrier;
      const srcName = b.sourceZone?.props?.name || "Sector";
      const tgtName = b.targetZone?.props?.name || "Sector";
      const isBidi = b.isBidirectional !== false && !b.trait && b.edge?.props?.oneWay !== true;
      const dirText = isBidi ? `${srcName} ⇄ ${tgtName} (Two-Way)` : `${srcName} ➔ ${tgtName} (One-Way)`;

      if (b.isGate) {
        const lockNoun = b.lockType === "pipe_valve"
          ? "Pipe Valve"
          : b.lockType === "heavy_grate"
          ? "Heavy Grate"
          : b.lockType === "cage_lock"
          ? "Cage Lock"
          : b.lockType === "security_gate"
          ? "Security Gate"
          : (b.lockType || "Gate");

        const reqText = b.lockType === "pipe_valve"
          ? "Heavy animal (Elephant) or Wrench required"
          : b.lockType === "heavy_grate"
          ? "Heavy animal or Crowbar required"
          : b.lockType === "cage_lock"
          ? "Lockpick or Brass Key required"
          : "Key required";

        const icon = b.isLocked ? "🔒" : "🔓";
        if (b.isLocked) {
          this._updateIntel(icon, `<span style="color:#ef4444;font-weight:600">${lockNoun} (Locked)</span> • Route: ${dirText} • ${reqText} • Click to inspect`);
        } else {
          this._updateIntel(icon, `<span style="color:#22c55e;font-weight:600">${lockNoun} (Unlocked)</span> • Route: ${dirText} • Click to inspect`);
        }
      } else if (b.trait === "aquatic") {
        this._updateIntel("🌊", `<span style="color:#38bdf8;font-weight:600">Water Pipe</span> • Route: ${dirText} • Swimmer trait required • Click to inspect`);
      } else if (b.trait === "climber") {
        this._updateIntel("🪜", `<span style="color:#c084fc;font-weight:600">Climbing Vent</span> • Route: ${dirText} • Climber trait required • Click to inspect`);
      } else {
        this._updateIntel("🚪", `<span style="color:#cbd5e1;font-weight:600">Passageway (Open)</span> • Route: ${dirText} • Click to inspect`);
      }
    } else if (foundPassage) {
      const p = foundPassage;
      const srcName = p.sourceZone?.props?.name || "Sector";
      const tgtName = p.targetZone?.props?.name || "Sector";
      const isBidi = p.isBidirectional !== false && !p.trait && p.edge?.props?.oneWay !== true;
      const dirText = isBidi ? `${srcName} ⇄ ${tgtName} (Two-Way)` : `${srcName} ➔ ${tgtName} (One-Way)`;

      if (p.trait === "aquatic") {
        this._updateIntel("🌊", `<span style="color:#38bdf8;font-weight:600">Water Pipe</span> • Route: ${dirText} • Swimmer trait required • Click to inspect`);
      } else if (p.trait === "climber") {
        this._updateIntel("🪜", `<span style="color:#c084fc;font-weight:600">Climbing Vent</span> • Route: ${dirText} • Climber trait required • Click to inspect`);
      } else {
        this._updateIntel("🚪", `<span style="color:#cbd5e1;font-weight:600">Passageway (Open)</span> • Route: ${dirText} • Click to inspect`);
      }
    } else if (foundEntity) {
      const e = foundEntity;
      const isAnimal = Array.isArray(e.labels) ? e.labels.includes("Animal") : (e.labels === "Animal" || e.label === "Animal");
      const isItem = Array.isArray(e.labels) ? e.labels.includes("Item") : (e.labels === "Item" || e.label === "Item");
      const isContainer = Array.isArray(e.labels) ? e.labels.includes("Container") : (e.labels === "Container" || e.label === "Container");
      const isGuard = Array.isArray(e.labels) ? e.labels.includes("Guard") : (e.labels === "Guard" || e.label === "Guard");

      const emoji = e.props?.emoji || (isAnimal ? "🐾" : isItem ? "📦" : isContainer ? "🧰" : "👮");
      const name = e.props?.name || e.id;

      if (isAnimal) {
        const species = e.props?.species || "Animal";
        const trait = e.props?.trait ? `Trait: ${e.props.trait}` : "Standard";
        this._updateIntel(emoji, `<span style="color:#38bdf8;font-weight:600">${name} (${species})</span> • ${trait} • Click to select and view actions`);
      } else if (isItem) {
        this._updateIntel(emoji, `<span style="color:#fde047;font-weight:600">${name}</span> (Item) • Floor inventory`);
      } else if (isContainer) {
        const lock = e.props?.lockType ? `Lock: ${e.props.lockType}` : (e.props?.locked === false ? "Unlocked" : "Locked");
        this._updateIntel(emoji, `<span style="color:#fb923c;font-weight:600">${name}</span> (Container) • ${lock}`);
      } else if (isGuard) {
        this._updateIntel(emoji, `<span style="color:#f87171;font-weight:600">${name}</span> (Guard) • Security Patrol`);
      } else {
        this._updateIntel(emoji, `<span style="color:#cbd5e1;font-weight:600">${name}</span> (${e.labels?.[0] || "Entity"})`);
      }
    } else if (foundZoneId) {
      const z = this.zoneRects.get(foundZoneId);
      const isExit = z?.node?.props?.isExit;
      const emoji = z?.node?.props?.emoji || (isExit ? "🚪" : "🏛️");
      const name = z?.node?.props?.name || "Sector";
      if (isExit) {
        this._updateIntel(emoji, `<span style="color:#fb923c;font-weight:600">${name} (Extraction Point)</span> • Click to open Sector Dossier`);
      } else {
        this._updateIntel(emoji, `<span style="color:#38bdf8;font-weight:600">${name}</span> (Sector) • Click to open Sector Dossier`);
      }
    } else {
      this._resetIntelToDefault();
    }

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
    if (this.hoveredPassage) {
      this.hoveredPassage = null;
      needsRender = true;
    }
    if (this.hoveredEntity) {
      this.hoveredEntity = null;
      needsRender = true;
    }
    if (this.hoveredZoneId) {
      this.hoveredZoneId = null;
      needsRender = true;
    }
    this.canvas.style.cursor = "default";
    this._resetIntelToDefault();
    if (needsRender) {
      this._render();
    }
  }

  _handleClick(e) {
    const rect = this.canvas.getBoundingClientRect();
    const scaleX = (COLS * TILE_SIZE) / rect.width, scaleY = (ROWS * TILE_SIZE) / rect.height;
    const clickX = (e.clientX - rect.left) * scaleX, clickY = (e.clientY - rect.top) * scaleY;

    // 1. Dynamic Entity click priority (Animals, Items, Containers, Guards have top z-order)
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
      const isZone = Array.isArray(entry.node.labels) ? entry.node.labels.includes("Zone") : entry.node.label === "Zone";
      if (isZone) continue;
      const vPos = this.visualPositions.get(entry.node.id) || { x: (entry.gx + 0.5) * TILE_SIZE, y: (entry.gy + 0.5) * TILE_SIZE };
      if (Math.hypot(clickX - vPos.x, clickY - vPos.y) <= TILE_SIZE * 0.58) {
        clicked = entry.node;
        break;
      }
    }

    if (clicked) {
      this.selectedAnimalId = clicked.id;
      this.selectedZoneId = null;
      this.selectedBarrier = null;
      this.selectedPassage = null;
      const label = Array.isArray(clicked.labels) ? clicked.labels[0] : "Node";
      const name = clicked.props?.name || clicked.id;
      const isAnimal = Array.isArray(clicked.labels) ? clicked.labels.includes("Animal") : (clicked.labels === "Animal" || clicked.label === "Animal");
      const isItem = Array.isArray(clicked.labels) ? clicked.labels.includes("Item") : (clicked.labels === "Item" || clicked.label === "Item");
      const isContainer = Array.isArray(clicked.labels) ? clicked.labels.includes("Container") : (clicked.labels === "Container" || clicked.label === "Container");
      const emoji = clicked.props?.emoji || (isAnimal ? "🐾" : (isItem ? "📦" : (isContainer ? "🗄️" : "📍")));
      this._updateIntel(emoji, `Selected: <span style="color:#38bdf8;font-weight:600">${name} (${label})</span> <span style="color:#64748b;font-size:11px;">#${clicked.id}</span> • Actions active in Comms Panel`);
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

    // 2. Barrier click priority (Lock tiles or Portals)
    let clickedBarrier = null;
    for (const b of this.barriers) {
      if (Math.hypot(clickX - b.x, clickY - b.y) <= b.radius) {
        clickedBarrier = b;
        break;
      }
    }

    if (clickedBarrier) {
      this.selectedBarrier = clickedBarrier;
      this.selectedPassage = null;
      this.selectedAnimalId = null;
      this.selectedZoneId = null;

      const lockNoun = clickedBarrier.lockType === "pipe_valve"
        ? "Pipe Valve"
        : clickedBarrier.lockType === "heavy_grate"
        ? "Heavy Grate"
        : clickedBarrier.lockType === "cage_lock"
        ? "Cage Lock"
        : clickedBarrier.lockType === "security_gate"
        ? "Security Gate"
        : (clickedBarrier.lockType || "Barrier");
      const status = clickedBarrier.isLocked ? "Locked" : "Unlocked";
      const bId = clickedBarrier.edge?.id != null ? clickedBarrier.edge.id : clickedBarrier.id;
      const idTag = bId != null ? ` <span style="color:#64748b;font-size:11px;">#${bId}</span>` : "";
      this._updateIntel(clickedBarrier.icon || "🔒", `Selected Barrier: <span style="color:#fde047;font-weight:600">${lockNoun} (${status})</span>${idTag} • Lock dossier active in Comms Panel`);
      this.dispatchEvent(new CustomEvent("barrier-select", {
        bubbles: true,
        composed: true,
        detail: clickedBarrier
      }));
      this._render();
      return;
    }

    // 3. Route / Passage corridor click priority (clicking along the pipe or vent)
    let clickedPassage = null;
    if (this.passages) {
      for (const p of this.passages) {
        const tilesToCheck = p.corridorTiles && p.corridorTiles.length > 0 ? p.corridorTiles : p.path;
        for (const [c, r] of tilesToCheck) {
          const tx = (c + 0.5) * TILE_SIZE, ty = (r + 0.5) * TILE_SIZE;
          if (Math.abs(clickX - tx) <= TILE_SIZE * 0.48 && Math.abs(clickY - ty) <= TILE_SIZE * 0.48) {
            clickedPassage = p;
            break;
          }
        }
        if (clickedPassage) break;
      }
    }

    if (clickedPassage) {
      this.selectedPassage = clickedPassage;
      this.selectedBarrier = null;
      this.selectedAnimalId = null;
      this.selectedZoneId = null;
      const routeNoun = clickedPassage.trait === "aquatic"
        ? "Water Pipe"
        : clickedPassage.trait === "climber"
        ? "Climbing Vent"
        : "Passageway";
      const isBidi = clickedPassage.isBidirectional !== false && !clickedPassage.trait && clickedPassage.edge?.props?.oneWay !== true;
      const dirText = isBidi ? "⇄ Two-Way" : "➔ One-Way";
      const pId = clickedPassage.edge?.id != null ? clickedPassage.edge.id : null;
      const idTag = pId != null ? ` <span style="color:#64748b;font-size:11px;">#${pId}</span>` : "";
      this._updateIntel(clickedPassage.icon || "🚪", `Selected Route: <span style="color:#fde047;font-weight:600">${routeNoun} (${dirText})</span>${idTag} • Route dossier active in Comms Panel`);
      this.dispatchEvent(new CustomEvent("barrier-select", {
        bubbles: true,
        composed: true,
        detail: clickedPassage
      }));
      this._render();
      return;
    }

    this.selectedBarrier = null;
    this.selectedPassage = null;

    // 3. Chamber / Title bar click
    if (this.zoneRects) {
      for (const z of this.zoneRects.values()) {
        const rx = z.c0 * TILE_SIZE, ry = z.r0 * TILE_SIZE;
        const rw = z.w * TILE_SIZE, rh = z.h * TILE_SIZE;
        if (clickX >= rx && clickX <= rx + rw && clickY >= ry && clickY <= ry + rh) {
          this.selectedZoneId = z.node.id;
          this.selectedAnimalId = null;
          this.selectedBarrier = null;
          this.selectedPassage = null;
          const name = z.node.props?.name || z.node.id;
          const emoji = z.node.props?.emoji || "🏛️";
          this._updateIntel(emoji, `Selected Sector: <span style="color:#38bdf8;font-weight:600">${name} (Zone)</span> <span style="color:#64748b;font-size:11px;">#${z.node.id}</span> • Sector Dossier active in Comms Panel`);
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
    this.selectedPassage = null;
    this._resetIntelToDefault();
    this._render();
  }

  _startAnimLoop() {
    const step = () => {
      let needs = false;
      const posMap = this._computePositions();
      for (const [id, targetGrid] of posMap.entries()) {
        const targetPx = { x: (targetGrid.gx + 0.5) * TILE_SIZE, y: (targetGrid.gy + 0.5) * TILE_SIZE };
        if (!this.visualPositions.has(id)) {
          this.visualPositions.set(id, { ...targetPx, isMoving: false });
          needs = true;
          continue;
        }
        const curr = this.visualPositions.get(id);
        const queue = this.waypointQueues.get(id);
        const nextTarget = (queue && queue.length > 0) ? queue[0] : targetPx;
        const dx = nextTarget.x - curr.x, dy = nextTarget.y - curr.y;
        const dist = Math.hypot(dx, dy);
        const isEscaping = Boolean(targetGrid.node?.props?.escaped);

        if (dist > 1.5) {
          const mult = Math.max(0.2, this.animSpeedMultiplier || 1.0);
          const defaultSpeed = (queue && queue.length > 0) ? (4.5 * mult) : (5.5 * mult);
          const speed = isEscaping ? (7.2 * mult) : defaultSpeed;
          curr.x += (dx / dist) * Math.min(speed, dist);
          curr.y += (dy / dist) * Math.min(speed, dist);
          curr.travelMode = (queue && queue.length > 0) ? nextTarget.mode : null;
          curr.isMoving = true;
          needs = true;
        } else if (queue && queue.length > 0) {
          curr.x = nextTarget.x;
          curr.y = nextTarget.y;
          queue.shift();
          curr.isMoving = true;
          needs = true;
        } else {
          curr.x = targetPx.x;
          curr.y = targetPx.y;
          curr.isMoving = false;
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
    const collectedPassages = [];

    // Pre-calculate gate tile coordinates so pipe drawing can skip joint bolts and chevrons on lock tiles
    const gateTiles = new Set();
    for (const e of this.edges) {
      if (e.type !== "CONNECTS_TO") continue;
      if (!e.props?.locked && !e.props?.lockType) continue;
      const zA = this.zoneRects.get(e.source), zB = this.zoneRects.get(e.target);
      if (!zA || !zB) continue;
      const trait = e.props?.trait || null;
      const path = this._getCorridorPath(zA, zB, trait, e.id);
      const cTiles = path.filter(([c, r]) => this.terrainGrid[r]?.[c]?.biome === "ground");
      const dTile = zB.node.props?.isExit
        ? (cTiles[cTiles.length - 1] || path[path.length - 2] || path[1])
        : (cTiles[0] || path[1]);
      if (dTile) {
        gateTiles.add(`${dTile[0]},${dTile[1]}`);
      }
    }

    // 2. Passageways and barriers
    for (const e of this.edges) {
      if (e.type !== "CONNECTS_TO") continue;
      const zA = this.zoneRects.get(e.source), zB = this.zoneRects.get(e.target);
      if (!zA || !zB) continue;
      const pairKey = [e.source, e.target].sort().join("_");
      const trait = e.props?.trait || null, locked = e.props?.locked === true;

      const hasMatchingReverse = this.edges.some(other =>
        other.type === "CONNECTS_TO" &&
        other.source === e.target &&
        other.target === e.source &&
        (other.props?.trait || null) === trait
      );
      const isBidirectional = hasMatchingReverse || e.props?.bidirectional === true || (!trait && e.props?.oneWay !== true);

      const isPassageSelected = Boolean(
        this.selectedPassage && (
          this.selectedPassage.edge?.id === e.id ||
          (this.selectedPassage.edge?.source === e.source && this.selectedPassage.edge?.target === e.target) ||
          (isBidirectional && this.selectedPassage.edge?.source === e.target && this.selectedPassage.edge?.target === e.source)
        )
      );
      const isPassageHovered = Boolean(
        this.hoveredPassage && (
          this.hoveredPassage.edge?.id === e.id ||
          (this.hoveredPassage.edge?.source === e.source && this.hoveredPassage.edge?.target === e.target) ||
          (isBidirectional && this.hoveredPassage.edge?.source === e.target && this.hoveredPassage.edge?.target === e.source)
        )
      );

      if (trait === "aquatic") {
        const corridorKey = `${pairKey}_aquatic`;
        const path = this._getCorridorPath(zA, zB, "aquatic", e.id);
        const corridorTiles = path.filter(([c, r]) => this.terrainGrid[r]?.[c]?.biome === "ground");
        const entryTile = path[0], exitTile = path[path.length - 1];
        const passage = {
          edge: e,
          sourceZone: zA.node,
          targetZone: zB.node,
          trait: "aquatic",
          isGate: false,
          hasGate: Boolean(locked || e.props?.lockType),
          isLocked: locked,
          lockType: e.props?.lockType,
          isBidirectional,
          icon: "🌊",
          path,
          corridorTiles
        };
        collectedPassages.push(passage);

        if (!drawnPipes.has(corridorKey)) {
          drawnPipes.add(corridorKey);
          drawChunkyPipe(ctx, path, "#0ea5e9", "#bae6fd", false, TILE_SIZE, isPassageHovered, isPassageSelected, gateTiles);
          drawPassageDirection(ctx, path, isBidirectional, isPassageHovered, isPassageSelected, this.terrainGrid, TILE_SIZE, gateTiles);
          collectedBarriers.push(
            {
              gx: entryTile[0], gy: entryTile[1],
              x: (entryTile[0] + 0.5) * TILE_SIZE, y: (entryTile[1] + 0.5) * TILE_SIZE, radius: 18,
              icon: "🕳️", edge: e, sourceZone: zA.node, targetZone: zB.node, trait: "aquatic", isGate: false,
              passage
            },
            {
              gx: exitTile[0], gy: exitTile[1],
              x: (exitTile[0] + 0.5) * TILE_SIZE, y: (exitTile[1] + 0.5) * TILE_SIZE, radius: 18,
              icon: "⛲", edge: e, sourceZone: zA.node, targetZone: zB.node, trait: "aquatic", isGate: false,
              passage
            }
          );
        }

        if (locked || e.props?.lockType) {
          const doorTile = zB.node.props?.isExit
            ? (corridorTiles[corridorTiles.length - 1] || path[path.length - 2] || path[1])
            : (corridorTiles[0] || path[1]);
          if (doorTile) {
            passage.corridorTiles = corridorTiles.filter(([c, r]) => !(c === doorTile[0] && r === doorTile[1]));
            const gateIcon = locked ? "🔒" : "🔓";
            collectedBarriers.push({
              gx: doorTile[0], gy: doorTile[1],
              x: (doorTile[0] + 0.5) * TILE_SIZE, y: (doorTile[1] + 0.5) * TILE_SIZE, radius: 20,
              icon: gateIcon,
              isGate: true,
              isLocked: locked,
              lockType: e.props?.lockType,
              edge: e,
              sourceZone: zA.node,
              targetZone: zB.node,
              isBidirectional,
              passage
            });
          }
        }
      } else if (trait === "climber") {
        const corridorKey = `${pairKey}_climber`;
        const path = this._getCorridorPath(zA, zB, "climber", e.id);
        const corridorTiles = path.filter(([c, r]) => this.terrainGrid[r]?.[c]?.biome === "ground");
        const entryTile = path[0], exitTile = path[path.length - 1];
        const passage = {
          edge: e,
          sourceZone: zA.node,
          targetZone: zB.node,
          trait: "climber",
          isGate: false,
          hasGate: Boolean(locked || e.props?.lockType),
          isLocked: locked,
          lockType: e.props?.lockType,
          isBidirectional,
          icon: "🪜",
          path,
          corridorTiles
        };
        collectedPassages.push(passage);

        if (!drawnPipes.has(corridorKey)) {
          drawnPipes.add(corridorKey);
          drawChunkyPipe(ctx, path, "#9333ea", "#e9d5ff", true, TILE_SIZE, isPassageHovered, isPassageSelected, gateTiles);
          drawPassageDirection(ctx, path, isBidirectional, isPassageHovered, isPassageSelected, this.terrainGrid, TILE_SIZE, gateTiles);
          collectedBarriers.push(
            {
              gx: entryTile[0], gy: entryTile[1],
              x: (entryTile[0] + 0.5) * TILE_SIZE, y: (entryTile[1] + 0.5) * TILE_SIZE, radius: 18,
              icon: "🪜", edge: e, sourceZone: zA.node, targetZone: zB.node, trait: "climber", isGate: false,
              passage
            },
            {
              gx: exitTile[0], gy: exitTile[1],
              x: (exitTile[0] + 0.5) * TILE_SIZE, y: (exitTile[1] + 0.5) * TILE_SIZE, radius: 18,
              icon: "🪜", edge: e, sourceZone: zA.node, targetZone: zB.node, trait: "climber", isGate: false,
              passage
            }
          );
        }

        if (locked || e.props?.lockType) {
          const doorTile = zB.node.props?.isExit
            ? (corridorTiles[corridorTiles.length - 1] || path[path.length - 2] || path[1])
            : (corridorTiles[0] || path[1]);
          if (doorTile) {
            passage.corridorTiles = corridorTiles.filter(([c, r]) => !(c === doorTile[0] && r === doorTile[1]));
            const gateIcon = locked ? "🔒" : "🔓";
            collectedBarriers.push({
              gx: doorTile[0], gy: doorTile[1],
              x: (doorTile[0] + 0.5) * TILE_SIZE, y: (doorTile[1] + 0.5) * TILE_SIZE, radius: 20,
              icon: gateIcon,
              isGate: true,
              isLocked: locked,
              lockType: e.props?.lockType,
              edge: e,
              sourceZone: zA.node,
              targetZone: zB.node,
              isBidirectional,
              passage
            });
          }
        }
      } else {
        const corridorKey = `${pairKey}_standard`;
        const path = this._getCorridorPath(zA, zB, null, e.id);
        const corridorTiles = path.filter(([c, r]) => this.terrainGrid[r]?.[c]?.biome === "ground");
        const passage = {
          edge: e,
          sourceZone: zA.node,
          targetZone: zB.node,
          isGate: false,
          hasGate: Boolean(locked || e.props?.lockType),
          isLocked: locked,
          lockType: e.props?.lockType,
          isBidirectional,
          icon: "🚪",
          path,
          corridorTiles
        };
        collectedPassages.push(passage);

        if (!drawnPipes.has(corridorKey)) {
          drawnPipes.add(corridorKey);
          drawChunkyPipe(ctx, path, locked ? "#991b1b" : "#15803d", locked ? "#fca5a5" : "#86efac", false, TILE_SIZE, isPassageHovered, isPassageSelected, gateTiles);
          drawPassageDirection(ctx, path, isBidirectional, isPassageHovered, isPassageSelected, this.terrainGrid, TILE_SIZE, gateTiles);
        }

        if (locked || e.props?.lockType) {
          const doorTile = zB.node.props?.isExit
            ? (corridorTiles[corridorTiles.length - 1] || path[path.length - 2] || path[1])
            : (corridorTiles[0] || path[1]);
          if (doorTile) {
            passage.corridorTiles = corridorTiles.filter(([c, r]) => !(c === doorTile[0] && r === doorTile[1]));
            const gateIcon = locked ? "🔒" : "🔓";
            collectedBarriers.push({
              gx: doorTile[0], gy: doorTile[1],
              x: (doorTile[0] + 0.5) * TILE_SIZE, y: (doorTile[1] + 0.5) * TILE_SIZE, radius: 20,
              icon: gateIcon,
              isGate: true,
              isLocked: locked,
              lockType: e.props?.lockType,
              edge: e,
              sourceZone: zA.node,
              targetZone: zB.node,
              isBidirectional,
              passage
            });
          }
        }
      }
    }

    this.barriers = collectedBarriers;
    this.passages = collectedPassages;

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

    // Entities (with hover highlight)
    const posMap = this._computePositions();
    drawEntities(
      ctx,
      posMap,
      this.visualPositions,
      this.selectedAnimalId,
      (emoji, sz) => this._getEmojiStamp(emoji, sz),
      TILE_SIZE,
      this.hoveredEntity?.id || null
    );
  }
}

customElements.define("zoo-viewport", ZooViewport);
