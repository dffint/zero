// test/unit/strata-projector.test.ts
import { describe, expect, it } from "bun:test";
import {
  getStrataLayer,
  computeStrataLayout,
  STRATA_Z_OFFSETS
} from "../../src/spatial/strata-projector.js";
import type { GraphSnapshot } from "../../src/core/domain/graph-types.js";

describe("Strata Projector Unit Tests", () => {
  it("determines correct strata layer for nodes", () => {
    expect(getStrataLayer({ id: 1, labels: ["Zone"], props: { name: "Plaza" } })).toBe(0);
    expect(getStrataLayer({ id: 2, labels: ["Animal"], props: { name: "Milo" } })).toBe(1);
    expect(getStrataLayer({ id: 3, labels: ["Guard"], props: { name: "Guard Bob" } })).toBe(1);
    expect(getStrataLayer({ id: 4, labels: ["Item"], props: { name: "Key" } })).toBe(2);
    expect(getStrataLayer({ id: 5, labels: ["Container"], props: { name: "Safe" } })).toBe(2);
    expect(getStrataLayer({ id: 6, labels: ["Trait"], props: { name: "Climber" } })).toBe(3);
  });

  it("computes 3D coordinates across layers for a complete level scenario", () => {
    const snapshot: GraphSnapshot = {
      nodes: [
        { id: 10, labels: ["Zone"], props: { name: "Plaza", emoji: "🦁", gx: 9, gy: 5 } },
        { id: 11, labels: ["Zone"], props: { name: "Exit", emoji: "🚪", isExit: true, gx: 18, gy: 5 } },
        { id: 20, labels: ["Animal"], props: { name: "Milo", emoji: "🐒", trait: "climber" } },
        { id: 30, labels: ["Item"], props: { name: "Keycard", emoji: "🔑", unlocks: "security_gate" } }
      ],
      edges: [
        { id: 100, source: 10, target: 11, type: "CONNECTS_TO", props: { locked: false } },
        { id: 101, source: 20, target: 10, type: "IN_ZONE", props: {} },
        { id: 102, source: 20, target: 30, type: "CARRIES", props: {} }
      ]
    };

    const layout = computeStrataLayout(snapshot);

    expect(layout.nodes.length).toBe(4);
    expect(layout.edges.length).toBe(3);

    // Verify Zone Z-coords are at layer 0 (Z = 0)
    const plazaPos = layout.nodePosMap.get(10)!;
    const exitPos = layout.nodePosMap.get(11)!;
    expect(plazaPos.coord.z).toBe(STRATA_Z_OFFSETS[0]);
    expect(exitPos.coord.z).toBe(STRATA_Z_OFFSETS[0]);

    // Verify Animal Z-coord is at layer 1 (Z = 80)
    const miloPos = layout.nodePosMap.get(20)!;
    expect(miloPos.coord.z).toBe(STRATA_Z_OFFSETS[1]);

    // Milo should be spatially correlated with Plaza (its host zone)
    expect(Math.abs(miloPos.coord.x - plazaPos.coord.x)).toBeLessThanOrEqual(30);
    expect(Math.abs(miloPos.coord.y - plazaPos.coord.y)).toBeLessThanOrEqual(30);

    // Verify Item Z-coord is at layer 2 (Z = 160)
    const keyPos = layout.nodePosMap.get(30)!;
    expect(keyPos.coord.z).toBe(STRATA_Z_OFFSETS[2]);

    // Verify edge specifications
    const connectsEdge = layout.edges.find((e) => e.edgeId === 100)!;
    expect(connectsEdge.isCrossLayer).toBe(false);
    expect(connectsEdge.edgeType).toBe("CONNECTS_TO");

    const inZoneEdge = layout.edges.find((e) => e.edgeId === 101)!;
    expect(inZoneEdge.isCrossLayer).toBe(true);
    expect(inZoneEdge.sourceCoord.z).toBe(80);
    expect(inZoneEdge.targetCoord.z).toBe(0);

    const carriesEdge = layout.edges.find((e) => e.edgeId === 102)!;
    expect(carriesEdge.isCrossLayer).toBe(true);
    expect(carriesEdge.sourceCoord.z).toBe(80);
    expect(carriesEdge.targetCoord.z).toBe(160);
  });

  it("handles empty snapshot gracefully", () => {
    const layout = computeStrataLayout({ nodes: [], edges: [] });
    expect(layout.nodes.length).toBe(0);
    expect(layout.edges.length).toBe(0);
    expect(layout.nodePosMap.size).toBe(0);
  });
});
