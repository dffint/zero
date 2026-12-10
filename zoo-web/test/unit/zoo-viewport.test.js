import { describe, it, expect, beforeAll } from "bun:test";
import { ROWS } from "../../src/components/viewport/zoo-map-grid.js";
import { drawEntities } from "../../src/components/viewport/zoo-map-renderer.js";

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

  it("selects zone sector and dispatches node-select when chamber title/floor is clicked", () => {
    const vp = new ZooViewport();
    let emittedEvent = null;
    vp.dispatchEvent = (ev) => { emittedEvent = ev; };

    const graph = {
      nodes: [
        { id: 5, labels: ["Zone"], props: { name: "Touch Tank", emoji: "🐙" } },
        { id: 6, labels: ["Zone"], props: { name: "Main Plaza", emoji: "🏛️" } }
      ],
      edges: [
        { id: 10, type: "CONNECTS_TO", source: 5, target: 6 }
      ]
    };

    vp.setGraph(graph);

    const z5 = vp.zoneRects.get(5);
    expect(z5).toBeDefined();

    // Click inside Zone 5's dedicated title bar (row r0)
    const titleClickX = (z5.c0 + 0.5) * 40;
    const titleClickY = (z5.r0 + 0.5) * 40;

    vp._handleClick({ clientX: titleClickX, clientY: titleClickY });

    expect(vp.selectedZoneId).toBe(5);
    expect(vp.selectedAnimalId).toBeNull();
    expect(vp.selectedBarrier).toBeNull();
    expect(emittedEvent).toBeDefined();
    expect(emittedEvent.type).toBe("node-select");
    expect(emittedEvent.detail.id).toBe(5);
    expect(emittedEvent.detail.label).toBe("Zone");
    expect(emittedEvent.detail.props.name).toBe("Touch Tank");

    // Hover over Zone 6
    const z6 = vp.zoneRects.get(6);
    const z6X = (z6.c0 + 0.5) * 40;
    const z6Y = (z6.r0 + 0.5) * 40;

    vp._handleMouseMove({ clientX: z6X, clientY: z6Y });
    expect(vp.hoveredZoneId).toBe(6);
    expect(vp.canvas.style.cursor).toBe("pointer");

    // Mouse leave resets hover
    vp._handleMouseLeave();
    expect(vp.hoveredZoneId).toBeNull();
    expect(vp.canvas.style.cursor).toBe("default");
  });

  it("updates Tactical Intel Bar when hovering animals or barriers and renders with non-overlapping footer", () => {
    const vp = new ZooViewport();
    const graph = {
      nodes: [
        { id: 1, labels: ["Animal"], props: { name: "Inky", species: "Octopus", trait: "aquatic", emoji: "🐙" } },
        { id: 5, labels: ["Zone"], props: { name: "Touch Tank" } },
        { id: 6, labels: ["Zone"], props: { name: "Main Plaza" } }
      ],
      edges: [
        { id: 10, type: "IN_ZONE", source: 1, target: 5 },
        { id: 12, type: "CONNECTS_TO", source: 5, target: 6, props: { trait: "aquatic" } }
      ]
    };

    vp.setGraph(graph);

    // Verify animal hover
    const inkyEntry = vp._computePositions().get(1);
    expect(inkyEntry).toBeDefined();
    const inkyX = (inkyEntry.gx + 0.5) * 40;
    const inkyY = (inkyEntry.gy + 0.5) * 40;

    vp._handleMouseMove({ clientX: inkyX, clientY: inkyY });
    expect(vp.hoveredEntity).toBeDefined();
    expect(vp.hoveredEntity.id).toBe(1);
    expect(vp.canvas.style.cursor).toBe("pointer");
    expect(vp.intelIcon.textContent).toBe("🐙");
    expect(vp.hintEl.innerHTML || vp.hintEl.textContent).toContain("Inky (Octopus)");
    expect(vp.hintEl.innerHTML || vp.hintEl.textContent).toContain("aquatic");

    // Verify barrier hover (water pipe)
    expect(vp.barriers.length).toBeGreaterThan(0);
    const pipeBarrier = vp.barriers[0];
    const rect = vp.canvas.getBoundingClientRect();
    const scaleX = (22 * 46) / rect.width;
    const scaleY = (ROWS * 46) / rect.height;
    vp._handleMouseMove({ clientX: pipeBarrier.x / scaleX, clientY: pipeBarrier.y / scaleY });
    expect(vp.hoveredBarrier).toBe(pipeBarrier);
    expect(vp.canvas.style.cursor).toBe("pointer");
    expect(vp.intelIcon.textContent).toBe("🌊");
    expect(vp.hintEl.innerHTML || vp.hintEl.textContent).toContain("Water Pipe");

    // Mouse leave restores default idle intel
    vp._handleMouseLeave();
    expect(vp.hoveredEntity).toBeNull();
    expect(vp.hoveredBarrier).toBeNull();
    expect(vp.canvas.style.cursor).toBe("default");
    expect(vp.intelIcon.textContent).toBe("💡");
    expect(vp.hintEl.innerHTML || vp.hintEl.textContent).toContain("Hover over squad, passages, or sectors");
  });

  it("detects corridor tile hover, displays directionality in intel bar, and dispatches barrier-select on click", () => {
    const vp = new ZooViewport();
    let emittedEvent = null;
    vp.dispatchEvent = (ev) => { emittedEvent = ev; };

    const graph = {
      nodes: [
        { id: 5, labels: ["Zone"], props: { name: "Touch Tank", emoji: "🐙" } },
        { id: 6, labels: ["Zone"], props: { name: "Main Plaza", emoji: "🏛️" } }
      ],
      edges: [
        { id: 10, type: "CONNECTS_TO", source: 5, target: 6 }
      ]
    };

    vp.setGraph(graph);

    expect(vp.passages.length).toBeGreaterThan(0);
    const passage = vp.passages[0];
    expect(passage.isBidirectional).toBe(true);

    // Pick a tile along the corridor
    const targetTile = passage.corridorTiles?.[0] || passage.path[1];
    expect(targetTile).toBeDefined();

    const rect = vp.canvas.getBoundingClientRect();
    const scaleX = (22 * 46) / rect.width;
    const scaleY = (ROWS * 46) / rect.height;
    const tilePxX = (targetTile[0] + 0.5) * 46;
    const tilePxY = (targetTile[1] + 0.5) * 46;

    // Hover over corridor tile
    vp._handleMouseMove({ clientX: tilePxX / scaleX, clientY: tilePxY / scaleY });
    expect(vp.hoveredPassage).toBeDefined();
    expect(vp.canvas.style.cursor).toBe("pointer");
    expect(vp.intelIcon.textContent).toBe("🚪");
    expect(vp.hintEl.innerHTML || vp.hintEl.textContent).toContain("Passageway (Open)");
    expect(vp.hintEl.innerHTML || vp.hintEl.textContent).toContain("(Two-Way)");

    // Click corridor tile
    vp._handleClick({ clientX: tilePxX / scaleX, clientY: tilePxY / scaleY });
    expect(vp.selectedPassage).toBeDefined();
    expect(emittedEvent).toBeDefined();
    expect(emittedEvent.type).toBe("barrier-select");
    expect(emittedEvent.detail.edge.id).toBe(10);
    expect(emittedEvent.detail.isBidirectional).toBe(true);
  });

  it("properly routes aquatic animal (Inky) along aquatic pipe without looping or cutting off passage", async () => {
    const level05 = (await import("../../levels/level-05.json")).default;
    const vp = new ZooViewport();
    vp.setGraph(level05);

    // Initial state: Inky (101) is in Zone 303 (Water Reservoir)
    const inkyAt303 = JSON.parse(JSON.stringify(level05));
    const inkyEdge = inkyAt303.edges.find(e => e.source === 101 && e.type === "IN_ZONE");
    inkyEdge.target = 303;
    vp.setGraph(inkyAt303);

    // Move Inky from 303 -> 302 (Maintenance Plaza)
    const inkyAt302 = JSON.parse(JSON.stringify(inkyAt303));
    const inkyEdge2 = inkyAt302.edges.find(e => e.source === 101 && e.type === "IN_ZONE");
    inkyEdge2.target = 302;
    vp.setGraph(inkyAt302);

    const queue = vp.waypointQueues.get(101);
    expect(queue).toBeDefined();
    expect(queue.length).toBeGreaterThan(0);

    // First waypoint should start in/near Water Reservoir (row >= 8), not in Maintenance Plaza (row <= 7)
    const firstWp = queue[0];
    const lastWp = queue[queue.length - 1];
    const z303 = vp.zoneRects.get(303);
    const z302 = vp.zoneRects.get(302);

    // First waypoint must be closer to starting zone 303 than destination 302
    const dStartTo303 = Math.hypot(firstWp.x - (z303.cx + 0.5) * 46, firstWp.y - (z303.cy + 0.5) * 46);
    const dStartTo302 = Math.hypot(firstWp.x - (z302.cx + 0.5) * 46, firstWp.y - (z302.cy + 0.5) * 46);
    expect(dStartTo303).toBeLessThan(dStartTo302);

    // Last waypoint must be closer to destination zone 302 than starting zone 303
    const dEndTo302 = Math.hypot(lastWp.x - (z302.cx + 0.5) * 46, lastWp.y - (z302.cy + 0.5) * 46);
    const dEndTo303 = Math.hypot(lastWp.x - (z303.cx + 0.5) * 46, lastWp.y - (z303.cy + 0.5) * 46);
    expect(dEndTo302).toBeLessThan(dEndTo303);

    // Mode should be aquatic
    expect(firstWp.mode).toBe("aquatic");
  });

  it("prioritizes entity selection over barrier selection when animal is standing at a gate", () => {
    const vp = new ZooViewport();
    let emittedEvent = null;
    vp.dispatchEvent = (ev) => { emittedEvent = ev; };

    const graph = {
      nodes: [
        { id: 102, labels: ["Animal"], props: { name: "Ellie", species: "Elephant", trait: "heavy", emoji: "🐘", atGate: 406 } },
        { id: 302, labels: ["Zone"], props: { name: "Maintenance Plaza", emoji: "⚙️" } },
        { id: 303, labels: ["Zone"], props: { name: "Water Reservoir", emoji: "🌊" } }
      ],
      edges: [
        { id: 10, type: "IN_ZONE", source: 102, target: 302 },
        { id: 406, type: "CONNECTS_TO", source: 302, target: 303, props: { lockType: "pipe_valve", locked: true, trait: "aquatic" } }
      ]
    };

    vp.setGraph(graph);

    // Ellie on aquatic route should stand by the exit of Maintenance Plaza (inside zone 302)
    const ellieEntry = vp._computePositions().get(102);
    expect(ellieEntry).toBeDefined();
    const z302 = vp.zoneRects.get(302);
    expect(ellieEntry.gx).toBeGreaterThanOrEqual(z302.c0);
    expect(ellieEntry.gx).toBeLessThan(z302.c0 + z302.w);
    expect(ellieEntry.gy).toBeGreaterThanOrEqual(z302.r0);
    expect(ellieEntry.gy).toBeLessThan(z302.r0 + z302.h);

    const rect = vp.canvas.getBoundingClientRect();
    const scaleX = (22 * 46) / rect.width;
    const scaleY = (ROWS * 46) / rect.height;
    const elliePxX = (ellieEntry.gx + 0.5) * 46;
    const elliePxY = (ellieEntry.gy + 0.5) * 46;

    // Hover over animal position
    vp._handleMouseMove({ clientX: elliePxX / scaleX, clientY: elliePxY / scaleY });
    expect(vp.hoveredEntity).toBeDefined();
    expect(vp.hoveredEntity.id).toBe(102);

    // Click on animal position
    vp._handleClick({ clientX: elliePxX / scaleX, clientY: elliePxY / scaleY });
    expect(emittedEvent).toBeDefined();
    expect(emittedEvent.type).toBe("node-select");
    expect(emittedEvent.detail.id).toBe(102);
  });

  it("renders a pipe_valve barrier icon (🔒) on locked water pipes and updates intel bar", () => {
    const vp = new ZooViewport();
    let emittedEvent = null;
    vp.dispatchEvent = (ev) => { emittedEvent = ev; };

    const graph = {
      nodes: [
        { id: 302, labels: ["Zone"], props: { name: "Maintenance Plaza", emoji: "⚙️" } },
        { id: 303, labels: ["Zone"], props: { name: "Water Reservoir", emoji: "🌊" } }
      ],
      edges: [
        { id: 406, type: "CONNECTS_TO", source: 302, target: 303, props: { lockType: "pipe_valve", locked: true, trait: "aquatic" } }
      ]
    };

    vp.setGraph(graph);

    // Verify pipe_valve barrier is collected
    const valveBarrier = vp.barriers.find(b => b.edge.id === 406 && b.isGate);
    expect(valveBarrier).toBeDefined();
    expect(valveBarrier.icon).toBe("🔒");
    expect(valveBarrier.lockType).toBe("pipe_valve");
    expect(valveBarrier.isLocked).toBe(true);

    const rect = vp.canvas.getBoundingClientRect();
    const scaleX = (22 * 46) / rect.width;
    const scaleY = (ROWS * 46) / rect.height;

    // Hover over valve barrier
    vp._handleMouseMove({ clientX: valveBarrier.x / scaleX, clientY: valveBarrier.y / scaleY });
    expect(vp.hoveredBarrier).toBe(valveBarrier);
    expect(vp.intelIcon.textContent).toBe("🔒");
    expect(vp.hintEl.innerHTML || vp.hintEl.textContent).toContain("Pipe Valve (Locked)");
    expect(vp.hintEl.innerHTML || vp.hintEl.textContent).toContain("Heavy animal (Elephant) or Wrench required");

    // Click valve barrier
    vp._handleClick({ clientX: valveBarrier.x / scaleX, clientY: valveBarrier.y / scaleY });
    expect(emittedEvent).toBeDefined();
    expect(emittedEvent.type).toBe("barrier-select");
    expect(emittedEvent.detail.edge.id).toBe(406);
    expect(emittedEvent.detail.edge.props.lockType).toBe("pipe_valve");
    expect(emittedEvent.detail.isGate).toBe(true);
    expect(vp.selectedBarrier).toBeDefined();
    expect(vp.selectedBarrier.edge.id).toBe(406);
    expect(vp.selectedBarrier.isGate).toBe(true);
    expect(vp.selectedPassage).toBeNull();
  });

  it("cleanly separates Lock barrier entity and Route corridor entity upon selection and intel display", () => {
    const vp = new ZooViewport();
    let emittedEvent = null;
    vp.dispatchEvent = (ev) => { emittedEvent = ev; };

    const graph = {
      nodes: [
        { id: 302, labels: ["Zone"], props: { name: "Maintenance Plaza", emoji: "⚙️" } },
        { id: 303, labels: ["Zone"], props: { name: "Water Reservoir", emoji: "🌊" } }
      ],
      edges: [
        { id: 406, type: "CONNECTS_TO", source: 302, target: 303, props: { lockType: "pipe_valve", locked: true, trait: "aquatic" } }
      ]
    };

    vp.setGraph(graph);

    const valveBarrier = vp.barriers.find(b => b.edge.id === 406 && b.isGate);
    const pipePassage = vp.passages.find(p => p.edge.id === 406);
    expect(valveBarrier).toBeDefined();
    expect(pipePassage).toBeDefined();

    const rect = vp.canvas.getBoundingClientRect();
    const scaleX = (22 * 46) / rect.width;
    const scaleY = (ROWS * 46) / rect.height;

    // 1. Click Lock Barrier
    vp._handleClick({ clientX: valveBarrier.x / scaleX, clientY: valveBarrier.y / scaleY });
    expect(vp.selectedBarrier).toBeDefined();
    expect(vp.selectedBarrier.isGate).toBe(true);
    expect(vp.selectedBarrier.lockType).toBe("pipe_valve");
    expect(vp.selectedPassage).toBeNull();
    expect(emittedEvent).toBeDefined();
    expect(emittedEvent.type).toBe("barrier-select");
    expect(emittedEvent.detail.isGate).toBe(true);
    expect(emittedEvent.detail.lockType).toBe("pipe_valve");
    expect(vp.hintEl.innerHTML || vp.hintEl.textContent).toContain("Selected Barrier");
    expect(vp.hintEl.innerHTML || vp.hintEl.textContent).toContain("Pipe Valve (Locked)");

    // 2. Click Route Corridor (one of the corridor tiles distinct from the lock tile)
    const corridorTile = pipePassage.corridorTiles[0];
    expect(corridorTile).toBeDefined();
    const tilePxX = (corridorTile[0] + 0.5) * 46;
    const tilePxY = (corridorTile[1] + 0.5) * 46;

    vp._handleClick({ clientX: tilePxX / scaleX, clientY: tilePxY / scaleY });
    expect(vp.selectedPassage).toBeDefined();
    expect(vp.selectedPassage.edge.id).toBe(406);
    expect(vp.selectedPassage.isGate).toBe(false);
    expect(vp.selectedBarrier).toBeNull();
    expect(emittedEvent.detail.isGate).toBe(false);
    expect(emittedEvent.detail.trait).toBe("aquatic");
    expect(vp.hintEl.innerHTML || vp.hintEl.textContent).toContain("Selected Route");
    expect(vp.hintEl.innerHTML || vp.hintEl.textContent).toContain("Water Pipe");
  });

  it("hasActiveAnimations returns true while waypoints or coordinate deltas > 2px exist, and false when fully arrived", () => {
    const vp = new ZooViewport();
    const graph = {
      nodes: [
        { id: 1, labels: ["Animal"], props: { name: "Milo", emoji: "🐒" } },
        { id: 10, labels: ["Zone"], props: { name: "Service Exit", isExit: true } }
      ],
      edges: [
        { id: 20, type: "IN_ZONE", source: 1, target: 10 }
      ]
    };
    vp.setGraph(graph);

    // Initial state: animal is placed at target, no waypoints
    expect(vp.hasActiveAnimations()).toBe(false);

    // Case 1: Waypoint queue is active
    vp.waypointQueues.set(1, [{ x: 500, y: 300, mode: null }]);
    expect(vp.hasActiveAnimations()).toBe(true);
    vp.waypointQueues.clear();
    expect(vp.hasActiveAnimations()).toBe(false);

    // Case 2: Visual position is still gliding toward targetPx (> 2px delta)
    const posMap = vp._computePositions();
    const entry = posMap.get(1);
    const targetX = (entry.gx + 0.5) * 46;
    const targetY = (entry.gy + 0.5) * 46;

    vp.visualPositions.set(1, { x: targetX - 15, y: targetY });
    expect(vp.hasActiveAnimations()).toBe(true);

    // Sub-2px delta snaps/counts as arrived
    vp.visualPositions.set(1, { x: targetX - 0.5, y: targetY + 0.5 });
    expect(vp.hasActiveAnimations()).toBe(false);
  });

  it("drawEntities retains animal emoji while moving and transitions to 🎉 celebration only after movement stops", () => {
    const requestedEmojis = [];
    const dummyStamp = { width: 30, height: 30 };
    const getEmojiStamp = (emoji, size) => {
      requestedEmojis.push(emoji);
      return dummyStamp;
    };

    const ctx = new Proxy({}, { get: () => () => {} });
    const posMap = new Map([
      [
        1,
        {
          gx: 10,
          gy: 5,
          node: { id: 1, labels: ["Animal"], props: { name: "Milo", emoji: "🐒", escaped: true } },
          wantedItems: []
        }
      ]
    ]);

    // 1. Moving state: animal is sprinting to exit (isMoving = true)
    const visualPositionsMoving = new Map([
      [1, { x: 400, y: 250, isMoving: true, travelMode: null }]
    ]);
    requestedEmojis.length = 0;
    drawEntities(ctx, posMap, visualPositionsMoving, null, getEmojiStamp);
    expect(requestedEmojis).toContain("🐒");
    expect(requestedEmojis).not.toContain("🎉");

    // 2. Resting state: animal reached exit chamber and stopped (isMoving = false)
    const visualPositionsResting = new Map([
      [1, { x: 483, y: 253, isMoving: false, travelMode: null }]
    ]);
    requestedEmojis.length = 0;
    drawEntities(ctx, posMap, visualPositionsResting, null, getEmojiStamp);
    expect(requestedEmojis).toContain("🎉");
    expect(requestedEmojis).not.toContain("🐒");
  });

  it("re-traces corridor and routes across chamber when unlocking sequential gates in the same room", () => {
    const vp = new ZooViewport();
    const nodes = [
      { id: 1, labels: ["Zone"], props: { name: "Main Plaza", emoji: "⛲", isExit: false } },
      { id: 2, labels: ["Zone"], props: { name: "Service Exit", emoji: "🚪", isExit: true } },
      { id: 3, labels: ["Zone"], props: { name: "Touch Tank", emoji: "💧", isExit: false } },
      { id: 100, labels: ["Animal"], props: { name: "Milo", emoji: "🐒", trait: "climber" } }
    ];
    const edges = [
      { id: 10, source: 100, target: 1, type: "IN_ZONE" },
      { id: 20, source: 1, target: 2, type: "CONNECTS_TO", props: { locked: true, lockType: "exit_gate" } },
      { id: 30, source: 1, target: 3, type: "CONNECTS_TO", props: { locked: true, lockType: "barter_gate" } }
    ];

    // 1. Initial graph: Milo in Main Plaza
    vp.setGraph({ nodes, edges });
    const z1 = vp.zoneRects.get(1);
    expect(z1).toBeDefined();

    // 2. Milo unlocks Service Exit (Gate 20)
    const nodesGate1 = JSON.parse(JSON.stringify(nodes));
    nodesGate1.find(n => n.id === 100).props.atGate = 20;
    vp.setGraph({ nodes: nodesGate1, edges });

    const queue1 = vp.waypointQueues.get(100);
    expect(queue1).toBeDefined();
    expect(queue1.length).toBeGreaterThan(0);

    // Simulate Milo arriving at Gate 1
    const finalGate1Wp = queue1[queue1.length - 1];
    vp.visualPositions.set(100, { x: finalGate1Wp.x, y: finalGate1Wp.y, isMoving: false });
    vp.waypointQueues.delete(100);

    // 3. Milo unlocks Touch Tank (Gate 30) while still in Main Plaza (IN_ZONE -> 1)
    const nodesGate2 = JSON.parse(JSON.stringify(nodesGate1));
    nodesGate2.find(n => n.id === 100).props.atGate = 30;
    vp.setGraph({ nodes: nodesGate2, edges });

    const queue2 = vp.waypointQueues.get(100);
    expect(queue2).toBeDefined();
    expect(queue2.length).toBeGreaterThan(0);

    // Verify every single waypoint:
    // It must either be inside Main Plaza walkable chamber floor or on a ground corridor tile
    for (const wp of queue2) {
      const c = Math.floor(wp.x / 46);
      const r = Math.floor(wp.y / 46);
      const isInsideMainPlazaFloor = (
        c >= z1.c0 && c < z1.c0 + z1.w &&
        r >= z1.r0 + 1 && r < z1.r0 + z1.h
      );
      const isGroundCorridor = vp.terrainGrid[r]?.[c]?.biome === "ground";
      expect(isInsideMainPlazaFloor || isGroundCorridor).toBe(true);
    }

    // Verify that the path first retraces back towards Main Plaza before heading to Touch Tank
    const firstWp = queue2[0];
    const distFromGate1ToPlazaCenter = Math.hypot(finalGate1Wp.x - (z1.cx + 0.5) * 46, finalGate1Wp.y - (z1.cy + 0.5) * 46);
    const distFromFirstWpToPlazaCenter = Math.hypot(firstWp.x - (z1.cx + 0.5) * 46, firstWp.y - (z1.cy + 0.5) * 46);
    expect(distFromFirstWpToPlazaCenter).toBeLessThanOrEqual(distFromGate1ToPlazaCenter);

    // 4. Test moving to another room while at a gate:
    // Milo moves from Main Plaza (Zone 1) to Touch Tank (Zone 3) while still standing at Gate 2 (Touch Tank gate)
    const finalGate2Wp = queue2[queue2.length - 1];
    vp.visualPositions.set(100, { x: finalGate2Wp.x, y: finalGate2Wp.y, isMoving: false });
    vp.waypointQueues.delete(100);

    const edgesMove = JSON.parse(JSON.stringify(edges));
    edgesMove.find(e => e.id === 10).target = 3; // IN_ZONE -> 3
    const nodesMove = JSON.parse(JSON.stringify(nodesGate2));
    nodesMove.find(n => n.id === 100).props.atGate = null;
    vp.setGraph({ nodes: nodesMove, edges: edgesMove });

    const queue3 = vp.waypointQueues.get(100);
    expect(queue3).toBeDefined();
    expect(queue3.length).toBeGreaterThan(0);

    const z3 = vp.zoneRects.get(3);
    for (const wp of queue3) {
      const c = Math.floor(wp.x / 46);
      const r = Math.floor(wp.y / 46);
      const isInsideZ1 = c >= z1.c0 && c < z1.c0 + z1.w && r >= z1.r0 + 1 && r < z1.r0 + z1.h;
      const isInsideZ3 = c >= z3.c0 && c < z3.c0 + z3.w && r >= z3.r0 + 1 && r < z3.r0 + z3.h;
      const isGroundCorridor = vp.terrainGrid[r]?.[c]?.biome === "ground";
      expect(isInsideZ1 || isInsideZ3 || isGroundCorridor).toBe(true);
    }
  });

  it("supports configurable animation speed multiplier", () => {
    const vp = new ZooViewport();
    expect(vp.animSpeedMultiplier).toBe(1.0);

    vp.setAnimSpeedMultiplier(2.5);
    expect(vp.animSpeedMultiplier).toBe(2.5);

    vp.setAnimSpeedMultiplier(0); // Invalid <= 0 should fall back to 1.0
    expect(vp.animSpeedMultiplier).toBe(1.0);

    vp.setAnimSpeedMultiplier(-5);
    expect(vp.animSpeedMultiplier).toBe(1.0);
  });

  it("does not backtrack into origin room when advancing through the gate animal is already standing at", () => {
    const vp = new ZooViewport();
    const nodes = [
      { id: 1, labels: ["Zone"], props: { name: "Main Plaza", emoji: "⛲", isExit: false } },
      { id: 2, labels: ["Zone"], props: { name: "Service Exit", emoji: "🚪", isExit: true } },
      { id: 100, labels: ["Animal"], props: { name: "Milo", emoji: "🐒", trait: "climber" } }
    ];
    const edges = [
      { id: 10, source: 100, target: 1, type: "IN_ZONE" },
      { id: 20, source: 1, target: 2, type: "CONNECTS_TO", props: { locked: true, lockType: "exit_gate" } }
    ];

    // 1. Initial graph: Milo in Main Plaza
    vp.setGraph({ nodes, edges });
    const z1 = vp.zoneRects.get(1);
    const z2 = vp.zoneRects.get(2);

    // 2. Milo unlocks exit gate (Gate 20) and is positioned at Gate 20
    const nodesAtGate = JSON.parse(JSON.stringify(nodes));
    nodesAtGate.find(n => n.id === 100).props.atGate = 20;
    vp.setGraph({ nodes: nodesAtGate, edges });

    const queue1 = vp.waypointQueues.get(100);
    expect(queue1.length).toBeGreaterThan(0);
    const finalGateWp = queue1[queue1.length - 1];
    vp.visualPositions.set(100, { x: finalGateWp.x, y: finalGateWp.y, isMoving: false });
    vp.waypointQueues.delete(100);

    // 3. Milo advances through Gate 20 into Service Exit (Zone 2)
    const edgesTraverse = JSON.parse(JSON.stringify(edges));
    edgesTraverse.find(e => e.id === 10).target = 2; // IN_ZONE -> 2
    const nodesTraverse = JSON.parse(JSON.stringify(nodesAtGate));
    nodesTraverse.find(n => n.id === 100).props.atGate = null;
    vp.setGraph({ nodes: nodesTraverse, edges: edgesTraverse });

    const queue2 = vp.waypointQueues.get(100);
    expect(queue2).toBeDefined();
    expect(queue2.length).toBeGreaterThan(0);

    // Verify none of the waypoints re-enter Zone 1's interior floor
    for (const wp of queue2) {
      const c = Math.floor(wp.x / 46);
      const r = Math.floor(wp.y / 46);
      const isInsideZ1Floor = (
        c >= z1.c0 && c < z1.c0 + z1.w &&
        r >= z1.r0 + 1 && r < z1.r0 + z1.h
      );
      expect(isInsideZ1Floor).toBe(false);

      const isInsideZ2Floor = (
        c >= z2.c0 && c < z2.c0 + z2.w &&
        r >= z2.r0 + 1 && r < z2.r0 + z2.h
      );
      const isGroundCorridor = vp.terrainGrid[r]?.[c]?.biome === "ground";
      expect(isInsideZ2Floor || isGroundCorridor).toBe(true);
    }

    // Verify first waypoint moves directly forward toward destination, not backwards
    const firstWp = queue2[0];
    const distToExitCenter = Math.hypot(firstWp.x - (z2.cx + 0.5) * 46, firstWp.y - (z2.cy + 0.5) * 46);
    const initialDistToExitCenter = Math.hypot(finalGateWp.x - (z2.cx + 0.5) * 46, finalGateWp.y - (z2.cy + 0.5) * 46);
    expect(distToExitCenter).toBeLessThanOrEqual(initialDistToExitCenter);
  });
});
