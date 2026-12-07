// test/unit/conduit-pathfinder-3d.test.ts

import { describe, it, expect } from "bun:test";
import {
  projectTilePathTo3D,
  resolveElevationProfile,
  buildConduitSplineSpec,
  buildAllConduits,
  AQUATIC_CONDUIT_DEPTH,
  CLIMBER_CATWALK_HEIGHT
} from "../../src/spatial/conduit-pathfinder-3d.js";
import {
  computeTrajectory,
  evaluateTrajectory,
  evaluateParabolicPoint
} from "../../src/spatial/trajectory-interpolator.js";
import level01 from "../../levels/level-01.json";
import { projectDiorama } from "../../src/spatial/diorama-projector.js";

describe("3D Conduit Pathfinder & Trajectory Interpolation", () => {
  describe("Conduit Profile Resolution", () => {
    it("resolves aquatic profile for aquatic trait", () => {
      expect(resolveElevationProfile("aquatic")).toBe("aquatic_subterranean");
    });

    it("resolves climber profile for climber trait", () => {
      expect(resolveElevationProfile("climber")).toBe("climber_catwalk");
    });

    it("resolves walkway profile for null trait", () => {
      expect(resolveElevationProfile(null)).toBe("ground_walkway");
    });
  });

  describe("Tile Path 3D Projection", () => {
    const dummySrc = {
      zoneId: "src",
      name: "Source",
      biome: "grass",
      isExit: false,
      center: { x: 0, y: 0, z: 0 },
      dimensions: { width: 36, depth: 48, height: 4 },
      elevation: 0,
      bevelSize: 0.4,
      ports: {
        north: { x: 0, y: 0, z: -24 },
        south: { x: 0, y: 0, z: 24 },
        east: { x: 18, y: 0, z: 0 },
        west: { x: -18, y: 0, z: 0 }
      }
    };

    const dummyTgt = {
      ...dummySrc,
      zoneId: "tgt",
      name: "Target",
      center: { x: 50, y: 0, z: 50 },
      elevation: 0
    };

    it("aquatic conduits dip down to subterranean depth in the middle", () => {
      const tilePath = [[2, 2], [3, 2], [4, 2], [5, 2], [6, 2]] as const;
      const points = projectTilePathTo3D(tilePath, dummySrc as any, dummyTgt as any, "aquatic_subterranean");

      expect(points.length).toBe(tilePath.length);
      expect(points[0].y).toBeCloseTo(dummySrc.elevation);
      expect(points[points.length - 1].y).toBeCloseTo(dummyTgt.elevation);

      const midIdx = Math.floor(points.length / 2);
      expect(points[midIdx].y).toBeLessThanOrEqual(AQUATIC_CONDUIT_DEPTH);
    });

    it("climber conduits arch up to catwalk elevation in the middle", () => {
      const tilePath = [[2, 2], [3, 2], [4, 2], [5, 2], [6, 2]] as const;
      const points = projectTilePathTo3D(tilePath, dummySrc as any, dummyTgt as any, "climber_catwalk");

      expect(points.length).toBe(tilePath.length);
      const midIdx = Math.floor(points.length / 2);
      expect(points[midIdx].y).toBeGreaterThanOrEqual(10.0);
    });
  });

  describe("Campaign Level 1 Conduit Generation", () => {
    it("generates conduits for Level 1 CONNECTS_TO edges with barriers", () => {
      const layout = projectDiorama(level01.nodes as any, level01.edges as any);
      const conduits = buildAllConduits(level01.edges as any, layout.pedestalMap);

      expect(conduits.length).toBeGreaterThan(0);

      // Level 1 has a locked security gate
      const lockedConduit = conduits.find(c => c.isLocked);
      expect(lockedConduit).toBeDefined();
      expect(lockedConduit?.barrierPosition).toBeDefined();
      expect(lockedConduit?.lockType).toBe("security_gate");
    });
  });

  describe("Trajectory Interpolator (Parabolic Math)", () => {
    const p0 = { x: 0, y: 0, z: 0 };
    const p1 = { x: 100, y: 0, z: 100 };

    it("evaluates start and end coordinates exactly at t=0 and t=1", () => {
      const start = evaluateParabolicPoint(p0, p1, 10, 0);
      expect(start.x).toBe(p0.x);
      expect(start.y).toBe(p0.y);
      expect(start.z).toBe(p0.z);

      const end = evaluateParabolicPoint(p0, p1, 10, 1);
      expect(end.x).toBe(p1.x);
      expect(end.y).toBe(p1.y);
      expect(end.z).toBe(p1.z);
    });

    it("peaks at the midpoint t=0.5 with the exact peakHeight offset", () => {
      const peakHeight = 8.5;
      const mid = evaluateParabolicPoint(p0, p1, peakHeight, 0.5);

      expect(mid.x).toBe(50);
      expect(mid.z).toBe(50);
      expect(mid.y).toBeCloseTo(peakHeight, 5);
    });

    it("builds TrajectoryCurveSpec with keyframes", () => {
      const spec = computeTrajectory(p0, p1, { peakHeight: 6, steps: 10, durationMs: 400 });

      expect(spec.keyframes.length).toBe(11);
      expect(spec.keyframes[0].x).toBe(0);
      expect(spec.keyframes[10].x).toBe(100);
      expect(spec.durationMs).toBe(400);

      const evalMid = evaluateTrajectory(spec, 0.5);
      expect(evalMid.y).toBeCloseTo(6.0, 5);
    });
  });
});
