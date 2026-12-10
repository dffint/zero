import { describe, it, expect } from "bun:test";
import { stepPhysicsSimulation, DEFAULT_PHYSICS_CONFIG } from "../../src/components/graph/graph-physics.js";
import { segmentsIntersect } from "../../src/components/graph/edge-geometry.js";

describe("Graph Physics & Spatial Untangling", () => {
  it("imparts repellent force on intersecting edges to untangle crossings", () => {
    // Edge 1: (100, 100) to (300, 300)
    // Edge 2: (100, 300) to (300, 100)
    // Cross point at (200, 200)
    const a = { id: "a", x: 100, y: 100, vx: 0, vy: 0, radius: 24 };
    const b = { id: "b", x: 300, y: 300, vx: 0, vy: 0, radius: 24 };
    const c = { id: "c", x: 100, y: 300, vx: 0, vy: 0, radius: 24 };
    const d = { id: "d", x: 300, y: 100, vx: 0, vy: 0, radius: 24 };

    const nodes = [a, b, c, d];
    const edges = [
      { source: "a", target: "b", type: "CONNECTS_TO" },
      { source: "c", target: "d", type: "CONNECTS_TO" }
    ];
    const nodeMap = new Map(nodes.map(n => [n.id, n]));

    expect(segmentsIntersect(a, b, c, d)).toBe(true);

    stepPhysicsSimulation({
      nodes,
      edges,
      nodeMap,
      width: 600,
      height: 600,
      alpha: 1.0
    });

    // Both edges should have received repulsive forces
    const totalVel = Math.hypot(a.vx, a.vy) + Math.hypot(c.vx, c.vy);
    expect(totalVel).toBeGreaterThan(0.5);
  });

  it("pushes a floating node away from an arrow segment to prevent occlusion", () => {
    // Edge between (100, 200) and (400, 200)
    const a = { id: "a", x: 100, y: 200, vx: 0, vy: 0, radius: 24 };
    const b = { id: "b", x: 400, y: 200, vx: 0, vy: 0, radius: 24 };
    // Node c is directly on or adjacent to the corridor (y = 210, within 75px threshold)
    const c = { id: "c", x: 250, y: 210, vx: 0, vy: 0, radius: 24 };

    const nodes = [a, b, c];
    const edges = [{ source: "a", target: "b", type: "CONNECTS_TO" }];
    const nodeMap = new Map(nodes.map(n => [n.id, n]));

    stepPhysicsSimulation({
      nodes,
      edges,
      nodeMap,
      width: 600,
      height: 600,
      alpha: 1.0
    });

    // Node c should be pushed downward away from the edge (positive vy)
    expect(c.vy).toBeGreaterThan(0);
  });

  it("uses semantic hierarchy to keep IN_ZONE and CARRIES edges closer than CONNECTS_TO", () => {
    expect(DEFAULT_PHYSICS_CONFIG.springLengthInZone).toBeLessThan(DEFAULT_PHYSICS_CONFIG.springLengthDefault);
    expect(DEFAULT_PHYSICS_CONFIG.springLengthCarries).toBeLessThan(DEFAULT_PHYSICS_CONFIG.springLengthDefault);
  });

  it("repels nodes from the bottom-left stats badge and bottom-right mini-legend cushions", () => {
    const width = 800;
    const height = 600;

    // Node in bottom-left stats badge zone (badge is ~190px wide, ~64px high)
    const badgeNode = { id: "badge", x: 100, y: height - 40, vx: 0, vy: 0, radius: 24 };
    // Node in bottom-right mini-legend zone (legend is ~350px wide, ~64px high)
    const legendNode = { id: "legend", x: width - 100, y: height - 40, vx: 0, vy: 0, radius: 24 };

    const nodes = [badgeNode, legendNode];
    const nodeMap = new Map([["badge", badgeNode], ["legend", legendNode]]);

    stepPhysicsSimulation({
      nodes,
      edges: [],
      nodeMap,
      width,
      height,
      alpha: 1.0
    });

    // Badge node should receive upward (vy < 0) and rightward (vx > 0) impulse
    expect(badgeNode.vy).toBeLessThan(0);
    expect(badgeNode.vx).toBeGreaterThan(0);

    // Legend node should receive upward (vy < 0) and leftward (vx < 0) impulse
    expect(legendNode.vy).toBeLessThan(0);
    expect(legendNode.vx).toBeLessThan(0);
  });

  it("decays alpha temperature towards resting state", () => {
    const a = { id: "a", x: 200, y: 200, vx: 0, vy: 0, radius: 24 };
    const nextAlpha = stepPhysicsSimulation({
      nodes: [a],
      edges: [],
      nodeMap: new Map([["a", a]]),
      width: 400,
      height: 400,
      alpha: 1.0
    });

    expect(nextAlpha).toBeLessThan(1.0);
  });
});
