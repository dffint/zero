import { describe, it, expect } from "bun:test";
import {
  inferBiome,
  buildProceduralMap,
  computePositions,
  COLS,
  ROWS
} from "../../src/components/viewport/zoo-map-grid.js";
import { buildOrthogonalTilePath, buildAllCorridorPaths } from "../../src/components/viewport/zoo-map-pathfinder.js";
import fs from "fs";
import { drawGround, drawChunkyPipe, drawZoneChambers } from "../../src/components/viewport/zoo-map-renderer.js";

describe("Zoo Map Grid & Biome Logic", () => {
  it("infers biomes correctly based on props and room name heuristics", () => {
    expect(inferBiome({ name: "Penguin Pool" })).toBe("water");
    expect(inferBiome({ name: "Central Plaza" })).toBe("plaza");
    expect(inferBiome({ name: "Desert Pavilion" })).toBe("sand");
    expect(inferBiome({ name: "Pump Station" })).toBe("metal");
    expect(inferBiome({ isExit: true })).toBe("exit");
    expect(inferBiome({ biome: "ice" })).toBe("ice");
    expect(inferBiome({ name: "Monkey Haven" })).toBe("grass");
  });

  it("buildProceduralMap lays out zone chambers and terrain grid", () => {
    const nodes = [
      { id: "z1", labels: ["Zone"], props: { name: "Habitat A" } },
      { id: "z2", labels: ["Zone"], props: { name: "Arctic Tank", biome: "ice" } },
      { id: "z_exit", labels: ["Zone"], props: { name: "Freedom Gate", isExit: true } }
    ];
    const { terrainGrid, zoneRects } = buildProceduralMap(nodes);

    expect(terrainGrid.length).toBe(ROWS);
    expect(terrainGrid[0].length).toBe(COLS);
    expect(zoneRects.size).toBe(3);

    const r1 = zoneRects.get("z1");
    expect(r1).toBeDefined();
    expect(r1.cx).toBeGreaterThan(0);
    expect(r1.cy).toBeGreaterThan(0);

    const rExit = zoneRects.get("z_exit");
    expect(rExit.biome).toBe("exit");
  });

  it("assigns distinct non-overlapping slots for levels with 9+ zones (e.g. Level 103)", () => {
    const nodes = [
      { id: "z_exit", labels: ["Zone"], props: { name: "Service Exit", isExit: true } },
      { id: "z1", labels: ["Zone"], props: { name: "Milo Enclosure", isExit: false } },
      { id: "z2", labels: ["Zone"], props: { name: "Service Exit_9", isExit: false } },
      { id: "z3", labels: ["Zone"], props: { name: "Food Court", isExit: false } },
      { id: "z4", labels: ["Zone"], props: { name: "Rooftop Terrace", isExit: false } },
      { id: "z5", labels: ["Zone"], props: { name: "Touch Tank_7", isExit: false } },
      { id: "z6", labels: ["Zone"], props: { name: "Touch Tank", isExit: false } },
      { id: "z7", labels: ["Zone"], props: { name: "Maintenance Shed", isExit: false } },
      { id: "z8", labels: ["Zone"], props: { name: "Main Plaza", isExit: false } }
    ];

    const { zoneRects } = buildProceduralMap(nodes);
    expect(zoneRects.size).toBe(9);

    // Verify all 9 zones have unique non-overlapping coordinate positions
    const seenSlots = new Set();
    for (const [id, rect] of zoneRects) {
      const key = `${rect.c0},${rect.r0}`;
      expect(seenSlots.has(key)).toBe(false);
      seenSlots.add(key);
    }

    // Explicitly verify Main Plaza is distinct from Service Exit
    const plazaRect = zoneRects.get("z8");
    const exitRect = zoneRects.get("z_exit");
    expect(plazaRect).toBeDefined();
    expect(exitRect).toBeDefined();
    expect(`${plazaRect.c0},${plazaRect.r0}`).not.toBe(`${exitRect.c0},${exitRect.r0}`);
  });

  it("computes entity positions respecting zone assignments and carried items", () => {
    const nodes = [
      { id: "z1", labels: ["Zone"], props: { name: "Aviary" } },
      { id: "a1", labels: ["Animal"], props: { name: "Milo" } },
      { id: "i1", labels: ["Item"], props: { name: "Banana" } },
      { id: "i2", labels: ["Item"], props: { name: "Keycard" } }
    ];
    const edges = [
      { id: "e1", type: "IN_ZONE", source: "a1", target: "z1" },
      { id: "e2", type: "CARRIES", source: "a1", target: "i1" },
      { id: "e3", type: "IN_ZONE", source: "i2", target: "z1" }
    ];

    const { terrainGrid, zoneRects } = buildProceduralMap(nodes);
    const posMap = computePositions(nodes, edges, zoneRects, terrainGrid, buildOrthogonalTilePath);

    // Zone itself has position
    expect(posMap.has("z1")).toBe(true);

    // Milo is in zone 1
    const miloEntry = posMap.get("a1");
    expect(miloEntry).toBeDefined();
    expect(miloEntry.carriedItems.length).toBe(1);
    expect(miloEntry.carriedItems[0].props.name).toBe("Banana");

    // Carried Banana does not get separate loose floor position
    expect(posMap.has("i1")).toBe(false);

    // Loose Keycard gets a floor position in zone 1
    const keyEntry = posMap.get("i2");
    expect(keyEntry).toBeDefined();
    expect(keyEntry.node.props.name).toBe("Keycard");
  });
});

describe("Zoo Map Orthogonal Pathfinder", () => {
  const zA = { c0: 1, r0: 1, w: 3, h: 3, cx: 2, cy: 2 };
  const zB = { c0: 7, r0: 1, w: 3, h: 3, cx: 8, cy: 2 };

  it("builds standard ground corridor path between horizontal zones", () => {
    const path = buildOrthogonalTilePath(zA, zB, null);
    expect(path.length).toBeGreaterThan(1);
    expect(path[0]).toEqual([3, 2]); // starts at right boundary of zA
    expect(path[path.length - 1]).toEqual([7, 2]); // reaches left boundary of zB
  });

  it("builds straight vertical corridor path between vertically stacked zones (e.g. Machine Yard <-> East Hub)", () => {
    const machineYard = { c0: 13, r0: 1, w: 3, h: 3, cx: 14, cy: 2 };
    const eastHub = { c0: 13, r0: 10, w: 3, h: 3, cx: 14, cy: 11 };
    const path = buildOrthogonalTilePath(machineYard, eastHub, null);

    expect(path.length).toBeGreaterThan(1);
    expect(path[0]).toEqual([14, 3]); // bottom edge of Machine Yard
    expect(path[path.length - 1]).toEqual([14, 10]); // top edge of East Hub
    // All tiles should be in column 14 (straight vertical)
    for (const [c, _] of path) {
      expect(c).toBe(14);
    }
  });

  it("ensures vertical corridor (Machine Yard <-> East Hub) does not overlap diagonal corridor (East Hub <-> Grand Nexus)", () => {
    const machineYard = { c0: 13, r0: 1, w: 3, h: 3, cx: 14, cy: 2 };
    const eastHub = { c0: 13, r0: 10, w: 3, h: 3, cx: 14, cy: 11 };
    const grandNexus = { c0: 18, r0: 1, w: 3, h: 3, cx: 19, cy: 2 };

    const verticalPath = buildOrthogonalTilePath(machineYard, eastHub, null);
    const diagonalPath = buildOrthogonalTilePath(eastHub, grandNexus, null);

    const verticalSet = new Set(verticalPath.map(([c, r]) => `${c},${r}`));
    const overlapping = diagonalPath.filter(([c, r]) => verticalSet.has(`${c},${r}`));

    expect(overlapping.length).toBe(0);
  });

  it("routes aquatic channels via lower channel corridor", () => {
    const path = buildOrthogonalTilePath(zA, zB, "aquatic");
    expect(path.length).toBeGreaterThan(1);
    // starts at bottom of zA
    expect(path[0]).toEqual([zA.cx, zA.r0 + zA.h - 1]);
    // drops down lower than the start row
    const maxRow = Math.max(...path.map(([_, r]) => r));
    expect(maxRow).toBeGreaterThan(zA.r0 + zA.h - 1);
  });

  it("routes climber ladders via upper ceiling corridor", () => {
    const path = buildOrthogonalTilePath(zA, zB, "climber");
    expect(path.length).toBeGreaterThan(1);
    // starts at top of zA
    expect(path[0]).toEqual([zA.cx, zA.r0]);
    // ascends to ceiling row
    const minRow = Math.min(...path.map(([_, r]) => r));
    expect(minRow).toBeLessThan(zA.r0);
  });

  it("routes climber ladders directly down without looping to ceiling when target room is below", () => {
    const topZone = { c0: 1, r0: 1, w: 3, h: 3, cx: 2, cy: 2 };
    const bottomZone = { c0: 1, r0: 10, w: 3, h: 3, cx: 2, cy: 11 };
    const path = buildOrthogonalTilePath(topZone, bottomZone, "climber");

    // Starts at bottom of topZone and goes straight down column 2
    expect(path[0]).toEqual([2, 3]);
    expect(path[path.length - 1]).toEqual([2, 10]);
    // Does NOT loop up to row 0
    for (const [c, r] of path) {
      expect(c).toBe(2);
      expect(r).toBeGreaterThanOrEqual(3);
      expect(r).toBeLessThanOrEqual(10);
    }
  });

  it("routes aquatic channels directly down without overshooting when target room is below", () => {
    const topZone = { c0: 7, r0: 1, w: 3, h: 3, cx: 8, cy: 2 };
    const bottomZone = { c0: 7, r0: 10, w: 3, h: 3, cx: 8, cy: 11 };
    const path = buildOrthogonalTilePath(topZone, bottomZone, "aquatic");

    // Starts at bottom of topZone and connects directly to top of bottomZone
    expect(path[0]).toEqual([8, 3]);
    expect(path[path.length - 1]).toEqual([8, 10]);
    // Does NOT plunge to row 14 or backtrack
    for (const [c, r] of path) {
      expect(c).toBe(8);
      expect(r).toBeGreaterThanOrEqual(3);
      expect(r).toBeLessThanOrEqual(10);
    }
  });

  const resolveLevelPath = (lvl) => {
    const rel = `levels/level-0${lvl}.json`;
    return fs.existsSync(rel) ? rel : `zoo-web/${rel}`;
  };

  it("buildAllCorridorPaths guarantees zero corridor overlaps across all 7 campaign levels", () => {
    for (let lvl = 1; lvl <= 7; lvl++) {
      const levelData = JSON.parse(fs.readFileSync(resolveLevelPath(lvl)));
      const { zoneRects } = buildProceduralMap(levelData.nodes);
      const corridorPaths = buildAllCorridorPaths(levelData.edges, zoneRects);

      // Check unique corridors for collisions
      const connects = levelData.edges.filter(e => e.type === "CONNECTS_TO");
      const routedEdges = connects.map(e => ({
        edge: e,
        path: corridorPaths.get(String(e.id))
      }));

      for (let i = 0; i < routedEdges.length; i++) {
        for (let j = i + 1; j < routedEdges.length; j++) {
          const e1 = routedEdges[i], e2 = routedEdges[j];
          // Skip if they represent opposite directions of the same corridor
          const samePair = (e1.edge.source === e2.edge.source && e1.edge.target === e2.edge.target) ||
                           (e1.edge.source === e2.edge.target && e1.edge.target === e2.edge.source);
          if (samePair && (e1.edge.props?.trait || null) === (e2.edge.props?.trait || null)) continue;

          // Check intermediate corridor tiles (excluding chamber perimeter door contacts)
          const mid1 = e1.path.slice(1, -1);
          const mid2 = e2.path.slice(1, -1);
          const set1 = new Set(mid1.map(([c, r]) => `${c},${r}`));

          for (const [c, r] of mid2) {
            expect(set1.has(`${c},${r}`)).toBe(false);
          }
        }
      }
    }
  });

  it("guarantees Level 7 Central Plaza -> Gatehouse does not collide with locked Heavy Vault corridor", () => {
    const level7 = JSON.parse(fs.readFileSync(resolveLevelPath(7)));
    const { zoneRects } = buildProceduralMap(level7.nodes);
    const corridorPaths = buildAllCorridorPaths(level7.edges, zoneRects);

    const gatehousePath = corridorPaths.get("412"); // Central Plaza -> Gatehouse
    const heavyVaultPath = corridorPaths.get("410"); // Central Plaza -> Heavy Vault

    expect(gatehousePath).toBeDefined();
    expect(heavyVaultPath).toBeDefined();

    // Verify doorways are distinct
    expect(gatehousePath[0]).not.toEqual(heavyVaultPath[0]);

    // Verify neither path intersects the other
    const gatehouseSet = new Set(gatehousePath.map(([c, r]) => `${c},${r}`));
    for (const [c, r] of heavyVaultPath) {
      expect(gatehouseSet.has(`${c},${r}`)).toBe(false);
    }
  });

  it("guarantees 3x4 chambers keep title row r0 pristine with 0 corridor touches and 0 entity occlusions across all levels", () => {
    for (let lvl = 1; lvl <= 7; lvl++) {
      const levelData = JSON.parse(fs.readFileSync(resolveLevelPath(lvl)));
      const { zoneRects, terrainGrid } = buildProceduralMap(levelData.nodes);
      const corridorPaths = buildAllCorridorPaths(levelData.edges, zoneRects);
      const posMap = computePositions(levelData.nodes, levelData.edges, zoneRects, terrainGrid);

      // Verify every chamber is height 4 and has its title row on r0
      for (const [zid, z] of zoneRects) {
        expect(z.h).toBe(4);
        expect(z.w).toBe(3);

        // Verify no corridor path touches row r0 of this chamber
        for (const [key, path] of corridorPaths) {
          for (const [c, r] of path) {
            const inTitleRow = (r === z.r0 && c >= z.c0 && c < z.c0 + z.w);
            expect(inTitleRow).toBe(false);
          }
        }
      }

      // Verify no entity in any zone occupies row r0
      for (const [nodeId, pos] of posMap) {
        if (pos.node.labels.includes("Animal") || pos.node.labels.includes("Item") || pos.node.labels.includes("Container")) {
          for (const [zid, z] of zoneRects) {
            if (pos.gx >= z.c0 && pos.gx < z.c0 + z.w) {
              expect(pos.gy).not.toBe(z.r0);
            }
          }
        }
      }
    }
  });
});

describe("Zoo Map Rendering Pipelines", () => {
  it("renders ground tiles, pipes, and chambers in layered succession without throwing", () => {
    const drawCalls = [];
    const mockCtx = {
      save: () => drawCalls.push("save"),
      restore: () => drawCalls.push("restore"),
      beginPath: () => drawCalls.push("beginPath"),
      moveTo: () => drawCalls.push("moveTo"),
      lineTo: () => drawCalls.push("lineTo"),
      stroke: () => drawCalls.push("stroke"),
      fill: () => drawCalls.push("fill"),
      fillRect: () => drawCalls.push("fillRect"),
      strokeRect: () => drawCalls.push("strokeRect"),
      arc: () => drawCalls.push("arc"),
      fillText: () => drawCalls.push("fillText"),
      setLineDash: () => {},
      measureText: () => ({ width: 80 }),
      set strokeStyle(v) {},
      set fillStyle(v) {},
      set lineWidth(v) {},
      set lineCap(v) {},
      set lineJoin(v) {},
      set font(v) {},
      set textAlign(v) {},
      set textBaseline(v) {},
      set globalAlpha(v) {}
    };

    const { terrainGrid, zoneRects } = buildProceduralMap([
      { id: "z1", labels: ["Zone"], props: { name: "Room 1" } },
      { id: "z2", labels: ["Zone"], props: { name: "Room 2" } }
    ]);

    // 1. Ground tiles
    drawGround(mockCtx, terrainGrid);
    expect(drawCalls.filter(c => c === "fillRect").length).toBeGreaterThan(0);

    // 2. Chunky pipe
    const path = [[1, 1], [2, 1], [3, 1]];
    drawChunkyPipe(mockCtx, path, "#15803d", "#86efac", false);
    expect(drawCalls.filter(c => c === "stroke").length).toBeGreaterThan(0);

    // 3. Zone chambers
    drawZoneChambers(mockCtx, terrainGrid, zoneRects);
    expect(drawCalls.filter(c => c === "strokeRect").length).toBeGreaterThan(0);
  });
});
