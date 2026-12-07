// test/unit/diorama-projector.test.ts

import { describe, it, expect } from "bun:test";
import {
  gridTileToWorld,
  worldToGridTile,
  getBiomeElevation,
  projectZonePedestal,
  projectDiorama,
  METRIC_TILE_SIZE,
  GRID_COLS,
  GRID_ROWS
} from "../../src/spatial/diorama-projector.js";
import level01 from "../../levels/level-01.json";
import level02 from "../../levels/level-02.json";
import level03 from "../../levels/level-03.json";
import level04 from "../../levels/level-04.json";
import level05 from "../../levels/level-05.json";
import level06 from "../../levels/level-06.json";
import level07 from "../../levels/level-07.json";

describe("Spatial Diorama Projector (Pure Domain Math)", () => {
  describe("Grid to World Coordinate Transformations", () => {
    it("centers the grid around world origin (0, 0, 0)", () => {
      // Tile at center (10.5, 7.5 in 0-indexed)
      const centerWorld = gridTileToWorld(10.5, 7.5, 0);
      expect(centerWorld.x).toBeCloseTo(0, 5);
      expect(centerWorld.z).toBeCloseTo(0, 5);
    });

    it("round-trips grid tile -> world -> grid tile accurately", () => {
      for (let c = 0; c < GRID_COLS; c++) {
        for (let r = 0; r < GRID_ROWS; r++) {
          const world = gridTileToWorld(c, r, 5.0);
          const gridBack = worldToGridTile(world);
          expect(gridBack.col).toBe(c);
          expect(gridBack.row).toBe(r);
        }
      }
    });

    it("correctly scales metric distances based on METRIC_TILE_SIZE", () => {
      const tileA = gridTileToWorld(0, 0);
      const tileB = gridTileToWorld(1, 0);
      expect(tileB.x - tileA.x).toBe(METRIC_TILE_SIZE);
      expect(tileB.z - tileA.z).toBe(0);
    });
  });

  describe("Biome Elevation Rules", () => {
    it("maps aquatic/water to subterranean elevation", () => {
      expect(getBiomeElevation("water")).toBe(-2.0);
      expect(getBiomeElevation("aquatic")).toBe(-2.0);
    });

    it("maps exit to high elevation staging tier", () => {
      expect(getBiomeElevation("exit")).toBe(4.0);
    });

    it("maps plaza to raised cobblestone tier", () => {
      expect(getBiomeElevation("plaza")).toBe(1.5);
    });

    it("defaults unknown or baseline biomes correctly", () => {
      expect(getBiomeElevation("grass")).toBe(0.0);
      expect(getBiomeElevation("sand")).toBe(0.0);
      expect(getBiomeElevation("unknown_biome")).toBe(0.0);
    });
  });

  describe("Zone Pedestal Projection", () => {
    it("computes correct bounding box and connection ports", () => {
      const mockZone = {
        id: "z1",
        labels: ["Zone"],
        props: { name: "Penguin Pool", biome: "water" }
      };
      const slot = { c0: 2, r0: 3, w: 4, h: 5 };

      const pedestal = projectZonePedestal(mockZone as any, slot);

      expect(pedestal.zoneId).toBe("z1");
      expect(pedestal.biome).toBe("water");
      expect(pedestal.elevation).toBe(-2.0);
      expect(pedestal.dimensions.width).toBe(4 * METRIC_TILE_SIZE);
      expect(pedestal.dimensions.depth).toBe(5 * METRIC_TILE_SIZE);

      // Check port orientations
      const { ports, center, dimensions } = pedestal;
      expect(ports.north.z).toBeCloseTo(center.z - dimensions.depth / 2);
      expect(ports.south.z).toBeCloseTo(center.z + dimensions.depth / 2);
      expect(ports.west.x).toBeCloseTo(center.x - dimensions.width / 2);
      expect(ports.east.x).toBeCloseTo(center.x + dimensions.width / 2);
    });

    it("assigns exit elevation when zone has isExit: true", () => {
      const exitZone = {
        id: "exit_zone",
        labels: ["Zone"],
        props: { name: "Cargo Loading Dock", isExit: true }
      };
      const slot = { c0: 18, r0: 6, w: 3, h: 4 };
      const pedestal = projectZonePedestal(exitZone as any, slot);

      expect(pedestal.isExit).toBe(true);
      expect(pedestal.elevation).toBe(4.0);
    });
  });

  describe("Collision Invariant Verification across Campaign Levels", () => {
    const levels = [
      { name: "Level 1", data: level01 },
      { name: "Level 2", data: level02 },
      { name: "Level 3", data: level03 },
      { name: "Level 4", data: level04 },
      { name: "Level 5", data: level05 },
      { name: "Level 6", data: level06 },
      { name: "Level 7", data: level07 }
    ];

    for (const lvl of levels) {
      it(`${lvl.name}: zero zone bounding box overlaps in world space`, () => {
        const layout = projectDiorama(lvl.data.nodes as any, lvl.data.edges as any);
        expect(layout.pedestals.length).toBeGreaterThan(0);

        // Check for 2D XZ AABB overlaps between all pairs of pedestals
        for (let i = 0; i < layout.pedestals.length; i++) {
          const pA = layout.pedestals[i];
          const halfWA = pA.dimensions.width / 2;
          const halfDA = pA.dimensions.depth / 2;
          const minXA = pA.center.x - halfWA;
          const maxXA = pA.center.x + halfWA;
          const minZA = pA.center.z - halfDA;
          const maxZA = pA.center.z + halfDA;

          for (let j = i + 1; j < layout.pedestals.length; j++) {
            const pB = layout.pedestals[j];
            const halfWB = pB.dimensions.width / 2;
            const halfDB = pB.dimensions.depth / 2;
            const minXB = pB.center.x - halfWB;
            const maxXB = pB.center.x + halfWB;
            const minZB = pB.center.z - halfDB;
            const maxZB = pB.center.z + halfDB;

            // Pedestals should not overlap (they may touch borders or have spacing, but interior area must not intersect)
            const overlapX = minXA < maxXB && maxXA > minXB;
            const overlapZ = minZA < maxZB && maxZA > minZB;

            expect(overlapX && overlapZ).toBe(false);
          }
        }
      });

      it(`${lvl.name}: all entities are placed within valid world boundaries`, () => {
        const layout = projectDiorama(lvl.data.nodes as any, lvl.data.edges as any);
        const { minX, maxX, minZ, maxZ } = layout.mapBounds;

        for (const entity of layout.entities) {
          expect(entity.coord.x).toBeGreaterThanOrEqual(minX);
          expect(entity.coord.x).toBeLessThanOrEqual(maxX);
          expect(entity.coord.z).toBeGreaterThanOrEqual(minZ);
          expect(entity.coord.z).toBeLessThanOrEqual(maxZ);
          expect(entity.emoji).toBeTruthy();
        }
      });
    }
  });
});
