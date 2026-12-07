// test/unit/three-diorama-adapter.test.ts

import { describe, it, expect } from "bun:test";
import { ThreeDioramaAdapter } from "../../src/rendering/three/three-diorama-adapter.js";
import level01 from "../../levels/level-01.json";

describe("ThreeDioramaAdapter (Headless Three.js Diorama)", () => {
  it("initializes scene, camera rig, and ground plane", () => {
    const adapter = new ThreeDioramaAdapter(800, 600);
    expect(adapter.scene).toBeDefined();
    expect(adapter.cameraRig).toBeDefined();
    expect(adapter.cameraRig.mode).toBe("tactical_isometric");
  });

  it("populates diorama scene graph with pedestals, conduits, and entities", () => {
    const adapter = new ThreeDioramaAdapter(800, 600);
    adapter.setGraph(level01 as any);

    // Verify scene has children added
    expect(adapter.scene.children.length).toBeGreaterThan(5);

    // Find pedestals, conduits, barriers, entities
    const pedestals = adapter.scene.children.find(c => c.name === "" && c.type === "Group" && c.children.some(ch => ch.name.startsWith("pedestal_")));
    expect(pedestals).toBeDefined();

    // Verify selection ring can be placed
    const animalNode = level01.nodes.find(n => (n.labels as any).includes("Animal"));
    expect(animalNode).toBeDefined();

    adapter.setSelectedNode(animalNode!.id as any);
  });

  it("rotates camera quadrants cleanly", () => {
    const adapter = new ThreeDioramaAdapter(800, 600);
    adapter.cameraRig.rotateQuadrant("clockwise");
    adapter.update(16, 16);
    expect(adapter.cameraRig.camera.position).toBeDefined();
  });

  it("handles traversal animation trigger cleanly", () => {
    const adapter = new ThreeDioramaAdapter(800, 600);
    adapter.setGraph(level01 as any);

    let completed = false;
    adapter.animateTraversal("101", { x: 0, y: 0, z: 0 }, { x: 50, y: 0, z: 50 }, 50, () => {
      completed = true;
    });

    // Step forward 20ms (not yet finished)
    adapter.update(20, 20);
    expect(completed).toBe(false);

    // Step forward another 40ms (total 60ms >= 50ms duration)
    adapter.update(40, 60);
    expect(completed).toBe(true);
  });
});
