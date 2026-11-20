import { describe, it, expect, beforeAll } from "bun:test";

describe("ZooViewport Waypoint & Animation Lifecycle Tests", () => {
  let ZooViewport;

  beforeAll(async () => {
    const dummyCtx = new Proxy({}, { get: () => () => {} });
    if (!globalThis.document) {
      globalThis.document = { createElement: () => ({ getContext: () => dummyCtx, width: 0, height: 0 }) };
    }
    const canvasMock = {
      getContext: () => dummyCtx,
      addEventListener() {},
      getBoundingClientRect: () => ({ left: 0, top: 0, width: 880, height: 600 }),
      style: {}
    };
    if (!globalThis.HTMLElement) {
      globalThis.HTMLElement = class {
        constructor() {
          this.shadowRoot = {
            innerHTML: "",
            querySelector: (sel) => sel === "canvas" ? canvasMock : { textContent: "" }
          };
        }
        attachShadow() { return this.shadowRoot; }
        dispatchEvent() {}
      };
    }
    if (!globalThis.customElements) {
      globalThis.customElements = { define() {} };
    }
    if (!globalThis.window) {
      globalThis.window = { devicePixelRatio: 1 };
    }
    if (!globalThis.requestAnimationFrame) {
      globalThis.requestAnimationFrame = () => {};
    }

    const mod = await import("../../src/components/zoo-viewport.js");
    ZooViewport = mod.ZooViewport;
  });

  it("handles initial setGraph and subsequent movement without throwing ReferenceError", () => {
    const vp = new ZooViewport();
    const initialGraph = {
      nodes: [
        { id: 1, labels: ["Animal"], props: { name: "Inky", species: "Octopus", trait: "aquatic" } },
        { id: 2, labels: ["Guard"], props: { name: "Bob" } },
        { id: 5, labels: ["Zone"], props: { name: "Touch Tank" } },
        { id: 6, labels: ["Zone"], props: { name: "Main Plaza" } }
      ],
      edges: [
        { id: 10, type: "IN_ZONE", source: 1, target: 5 },
        { id: 11, type: "IN_ZONE", source: 2, target: 6 },
        { id: 12, type: "CONNECTS_TO", source: 5, target: 6, props: { trait: "aquatic" } }
      ]
    };

    expect(() => vp.setGraph(initialGraph)).not.toThrow();

    // Move Inky to Main Plaza
    const movedGraph = {
      nodes: [
        { id: 1, labels: ["Animal"], props: { name: "Inky", species: "Octopus", trait: "aquatic" } },
        { id: 2, labels: ["Guard"], props: { name: "Bob" } },
        { id: 5, labels: ["Zone"], props: { name: "Touch Tank" } },
        { id: 6, labels: ["Zone"], props: { name: "Main Plaza" } }
      ],
      edges: [
        { id: 10, type: "IN_ZONE", source: 1, target: 6 },
        { id: 11, type: "IN_ZONE", source: 2, target: 6 },
        { id: 12, type: "CONNECTS_TO", source: 5, target: 6, props: { trait: "aquatic" } }
      ]
    };

    expect(() => vp.setGraph(movedGraph)).not.toThrow();
    const inkyWaypoints = vp.waypointQueues.get(1);
    expect(inkyWaypoints).toBeDefined();
    expect(inkyWaypoints.length).toBeGreaterThan(0);
    expect(inkyWaypoints[0].mode).toBe("aquatic");
  });

  it("queues gate approach waypoints when animal.props.atGate is updated via swipe", () => {
    const vp = new ZooViewport();
    const plazaGraph = {
      nodes: [
        { id: 1, labels: ["Animal"], props: { name: "Inky", species: "Octopus", trait: "aquatic", atGate: null } },
        { id: 6, labels: ["Zone"], props: { name: "Main Plaza" } },
        { id: 7, labels: ["Zone"], props: { name: "Service Exit", isExit: true } }
      ],
      edges: [
        { id: 10, type: "IN_ZONE", source: 1, target: 6 },
        { id: 12, type: "CONNECTS_TO", source: 6, target: 7, props: { locked: true, lockType: "security_gate" } }
      ]
    };

    vp.setGraph(plazaGraph);

    // Inky swipes lock on exit gate (edge 12)
    const swipedGraph = {
      nodes: [
        { id: 1, labels: ["Animal"], props: { name: "Inky", species: "Octopus", trait: "aquatic", atGate: 12 } },
        { id: 6, labels: ["Zone"], props: { name: "Main Plaza" } },
        { id: 7, labels: ["Zone"], props: { name: "Service Exit", isExit: true } }
      ],
      edges: [
        { id: 10, type: "IN_ZONE", source: 1, target: 6 },
        { id: 12, type: "CONNECTS_TO", source: 6, target: 7, props: { locked: false, lockType: "security_gate" } }
      ]
    };

    expect(() => vp.setGraph(swipedGraph)).not.toThrow();
    const gateWaypoints = vp.waypointQueues.get(1);
    expect(gateWaypoints).toBeDefined();
    expect(gateWaypoints.length).toBeGreaterThan(0);
  });
});
