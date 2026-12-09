// test/unit/zoo-comms-panel.test.js
import { describe, it, expect, beforeAll } from "bun:test";

describe("ZooCommsPanel Unit Tests", () => {
  let ZooCommsPanel;

  beforeAll(async () => {
    if (!globalThis.HTMLElement) {
      globalThis.HTMLElement = class {
        constructor() {
          this.shadowRoot = {
            innerHTML: "",
            querySelector: (sel) => {
              const el = {
                textContent: "",
                style: {},
                innerHTML: "",
                appendChild: (child) => {
                  el.children = el.children || [];
                  el.children.push(child);
                  el.textContent = (el.textContent || "") + " " + (child.textContent || child.innerHTML || "");
                  el.innerHTML = (el.innerHTML || "") + "<div>" + (child.textContent || child.innerHTML || "") + "</div>";
                },
                scrollTop: 0,
                scrollHeight: 100,
                addEventListener: () => {}
              };
              return el;
            }
          };
        }
        attachShadow() { return this.shadowRoot; }
        dispatchEvent() {}
      };
    }
    if (!globalThis.customElements) {
      globalThis.customElements = { define() {} };
    }
    if (!globalThis.document) {
      globalThis.document = {
        createElement: (tag) => {
          const elem = {
            tagName: tag.toUpperCase(),
            className: "",
            textContent: "",
            innerHTML: "",
            style: {},
            children: [],
            appendChild: function(c) {
              this.children.push(c);
              this.textContent = (this.textContent || "") + " " + (c.textContent || c.innerHTML || "");
              this.innerHTML = (this.innerHTML || "") + "<div>" + (c.textContent || c.innerHTML || "") + "</div>";
            },
            addEventListener: () => {}
          };
          return elem;
        }
      };
    }

    const mod = await import("../../src/components/zoo-comms-panel.js");
    ZooCommsPanel = mod.ZooCommsPanel;
  });

  it("renders Zone sector dossier when a Zone node is selected", () => {
    const panel = new ZooCommsPanel();
    const zoneNode = {
      id: 5,
      labels: ["Zone"],
      props: { name: "Primate Enclosure", emoji: "🌿", isExit: false }
    };
    const mockGraph = {
      nodes: [
        zoneNode,
        { id: 1, labels: ["Animal"], props: { name: "Milo", emoji: "🐒", trait: "climber" } },
        { id: 2, labels: ["Item"], props: { name: "Banana", emoji: "🍌" } },
        { id: 6, labels: ["Zone"], props: { name: "Main Plaza", emoji: "⛲" } }
      ],
      edges: [
        { id: 10, type: "IN_ZONE", source: 1, target: 5 },
        { id: 11, type: "IN_ZONE", source: 2, target: 5 },
        { id: 12, type: "CONNECTS_TO", source: 5, target: 6, props: { locked: true, lockType: "security_gate" } }
      ]
    };

    panel.setSelection(zoneNode, mockGraph);

    expect(panel.nameEl.textContent).toBe("Primate Enclosure");
    expect(panel.avatarEl.textContent).toBe("🌿");
    expect(panel.subEl.textContent).toContain("Chamber");
    expect(panel.invEl.innerHTML).toContain("Banana");
  });

  it("renders Exit Zone extraction briefing when Exit Zone is selected", () => {
    const panel = new ZooCommsPanel();
    const exitNode = {
      id: 7,
      labels: ["Zone"],
      props: { name: "Service Exit", emoji: "🚪", isExit: true }
    };
    const mockGraph = {
      nodes: [
        exitNode,
        { id: 6, labels: ["Zone"], props: { name: "Main Plaza", emoji: "⛲" } }
      ],
      edges: [
        { id: 15, type: "CONNECTS_TO", source: 6, target: 7, props: { locked: true, lockType: "security_gate" } }
      ]
    };

    panel.setSelection(exitNode, mockGraph);

    expect(panel.nameEl.textContent).toBe("Service Exit");
    expect(panel.subEl.textContent).toContain("Extraction Point");
  });

  it("renders bidirectional Corridor Passageway dossier with directionality and squad terminals", () => {
    const panel = new ZooCommsPanel();
    const zoneA = { id: 5, labels: ["Zone"], props: { name: "Touch Tank", emoji: "🐙" } };
    const zoneB = { id: 6, labels: ["Zone"], props: { name: "Main Plaza", emoji: "⛲" } };
    const inky = { id: 1, labels: ["Animal"], props: { name: "Inky", emoji: "🐙" } };
    const milo = { id: 2, labels: ["Animal"], props: { name: "Milo", emoji: "🐒" } };

    const mockGraph = {
      nodes: [zoneA, zoneB, inky, milo],
      edges: [
        { id: 10, type: "IN_ZONE", source: 1, target: 5 },
        { id: 11, type: "IN_ZONE", source: 2, target: 6 },
        { id: 12, type: "CONNECTS_TO", source: 5, target: 6 }
      ]
    };

    const passageInfo = {
      edge: mockGraph.edges[2],
      sourceZone: zoneA,
      targetZone: zoneB,
      isGate: false,
      isBidirectional: true,
      icon: "🚪"
    };

    panel.setBarrierSelection(passageInfo, mockGraph);

    expect(panel.nameEl.textContent).toBe("Corridor Passageway");
    expect(panel.avatarEl.textContent).toBe("🚪");
    expect(panel.subEl.textContent).toContain("⇄ Two-Way Transit");
    expect(panel.subEl.textContent).toContain("Touch Tank ⇄ Main Plaza");

    // Check dialogue entries
    const streamText = panel.streamEl.innerHTML || panel.streamEl.textContent;
    expect(streamText).toContain("Bidirectional Route");
    expect(streamText).toContain("Passageway Unlocked");
    expect(streamText).toContain("Squad at Terminals");
    expect(streamText).toContain("Inky");
    expect(streamText).toContain("Milo");
  });

  it("renders one-way Climbing Vent Route dossier with trait requirement and directionality", () => {
    const panel = new ZooCommsPanel();
    const zoneA = { id: 5, labels: ["Zone"], props: { name: "Primate Enclosure", emoji: "🌿" } };
    const zoneB = { id: 6, labels: ["Zone"], props: { name: "Service Exit", emoji: "🚪" } };

    const mockGraph = {
      nodes: [zoneA, zoneB],
      edges: [
        { id: 15, type: "CONNECTS_TO", source: 5, target: 6, props: { trait: "climber" } }
      ]
    };

    const ventInfo = {
      edge: mockGraph.edges[0],
      sourceZone: zoneA,
      targetZone: zoneB,
      trait: "climber",
      isGate: false,
      isBidirectional: false,
      icon: "🪜"
    };

    panel.setBarrierSelection(ventInfo, mockGraph);

    expect(panel.nameEl.textContent).toBe("Climbing Vent Route");
    expect(panel.avatarEl.textContent).toBe("🪜");
    expect(panel.subEl.textContent).toContain("➔ One-Way Route");
    expect(panel.subEl.textContent).toContain("Primate Enclosure ➔ Service Exit");

    const streamText = panel.streamEl.innerHTML || panel.streamEl.textContent;
    expect(streamText).toContain("One-Way Traversal");
    expect(streamText).toContain("Trait Required: 'climber'");
  });

  it("renders Security Gate dossier with keyholder intel", () => {
    const panel = new ZooCommsPanel();
    const zoneA = { id: 6, labels: ["Zone"], props: { name: "Main Plaza", emoji: "⛲" } };
    const zoneB = { id: 7, labels: ["Zone"], props: { name: "Service Exit", emoji: "🚪" } };
    const key = { id: 20, labels: ["Item"], props: { name: "Yellow Keycard", emoji: "💳", unlocks: "security_gate" } };
    const guard = { id: 30, labels: ["Guard"], props: { name: "Guard Bob", emoji: "👮" } };

    const mockGraph = {
      nodes: [zoneA, zoneB, key, guard],
      edges: [
        { id: 50, type: "CARRIES", source: 30, target: 20 },
        { id: 51, type: "CONNECTS_TO", source: 6, target: 7, props: { locked: true, lockType: "security_gate" } }
      ]
    };

    const gateInfo = {
      edge: mockGraph.edges[1],
      sourceZone: zoneA,
      targetZone: zoneB,
      isGate: true,
      isLocked: true,
      lockType: "security_gate",
      icon: "🔒"
    };

    panel.setBarrierSelection(gateInfo, mockGraph);

    expect(panel.nameEl.textContent).toBe("Security Gate");
    expect(panel.avatarEl.textContent).toBe("🔒");

    const streamText = panel.streamEl.innerHTML || panel.streamEl.textContent;
    expect(streamText).toContain("Security Barrier: Locked (security_gate)");
    expect(streamText).toContain("Keyholder Intel");
    expect(streamText).toContain("Guard Bob");
  });

  it("renders Hero Action button with verb-getaway styling when squad breakout is available", () => {
    const panel = new ZooCommsPanel();
    const milo = { id: 101, labels: ["Animal"], props: { name: "Milo", emoji: "🐒", species: "Monkey" } };
    const inky = { id: 102, labels: ["Animal"], props: { name: "Inky", emoji: "🐙", species: "Octopus" } };
    const exitZone = { id: 300, labels: ["Zone"], props: { name: "Service Exit", isExit: true } };

    const mockGraph = {
      nodes: [milo, inky, exitZone],
      edges: [
        { id: 1, source: 101, target: 300, type: "IN_ZONE" },
        { id: 2, source: 102, target: 300, type: "IN_ZONE" }
      ]
    };

    panel.setSelection(milo, mockGraph);

    const streamText = panel.streamEl.innerHTML || panel.streamEl.textContent;
    expect(streamText).toContain("SIGNAL THE GETAWAY! (All Squad Escape)");
  });

  it("updates telemetry bar, expands query tray, and dispatches open-cypher-repl", () => {
    const panel = new ZooCommsPanel();
    let dispatchedEvent = null;
    panel.dispatchEvent = (evt) => { dispatchedEvent = evt; };

    panel.setCypherTelemetry("MATCH (a:Animal) RETURN a;", 3.456);

    expect(panel.telemetryTimeEl.textContent).toBe("3.46ms");
    expect(panel.telemetryQueryEl.textContent).toContain("MATCH (a:Animal) RETURN a;");
    expect(panel.trayCodeEl.textContent).toBe("MATCH (a:Animal) RETURN a;");

    // Toggle query tray
    panel.toggleQueryTray(true);
    expect(panel.telemetryTrayEl.style.display).toBe("flex");

    panel.toggleQueryTray(false);
    expect(panel.telemetryTrayEl.style.display).toBe("none");

    // Open REPL dispatch
    panel.openRepl();
    expect(dispatchedEvent).not.toBeNull();
    expect(dispatchedEvent.type).toBe("open-cypher-repl");
    expect(dispatchedEvent.detail.cypher).toBe("MATCH (a:Animal) RETURN a;");
  });
});
