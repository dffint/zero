// test/unit/three-strata-adapter.test.ts
import { describe, expect, it } from "bun:test";
import { ThreeStrataAdapter } from "../../src/rendering/three/three-strata-adapter.js";
import type { GraphSnapshot } from "../../src/core/domain/graph-types.js";

describe("ThreeStrataAdapter Unit Tests", () => {
  it("initializes ThreeStrataAdapter without mounting to DOM", () => {
    const adapter = new ThreeStrataAdapter(640, 480);
    expect(adapter.cameraRig).toBeDefined();
    expect(adapter.cameraRig.mode).toBe("free_orbit");
    adapter.dispose();
  });

  it("sets graph snapshot and generates stratified meshes", () => {
    const adapter = new ThreeStrataAdapter(640, 480);
    const snapshot: GraphSnapshot = {
      nodes: [
        { id: 1, labels: ["Zone"], props: { name: "Plaza", emoji: "🦁" } },
        { id: 2, labels: ["Animal"], props: { name: "Milo", emoji: "🐒" } }
      ],
      edges: [
        { id: 10, source: 2, target: 1, type: "IN_ZONE", props: {} }
      ]
    };

    adapter.setGraph(snapshot);
    adapter.setSelectedNode(2);
    adapter.setSelectedEdge(10);

    // Verify clean disposal
    adapter.dispose();
  });

  it("handles camera rotation and mode switching", () => {
    const adapter = new ThreeStrataAdapter(640, 480);
    adapter.cameraRig.rotateQuadrant("clockwise");
    adapter.cameraRig.setMode("tactical_isometric");
    expect(adapter.cameraRig.mode).toBe("tactical_isometric");

    adapter.cameraRig.focusOn({ x: 10, y: 20, z: 80 });
    expect(adapter.cameraRig.target.x).toBe(10);
    expect(adapter.cameraRig.target.y).toBe(20);
    expect(adapter.cameraRig.target.z).toBe(80);

    adapter.dispose();
  });
});
