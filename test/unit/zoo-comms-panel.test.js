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
                appendChild: (child) => { el.children = el.children || []; el.children.push(child); },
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
        createElement: (tag) => ({
          tagName: tag.toUpperCase(),
          className: "",
          textContent: "",
          innerHTML: "",
          style: {},
          appendChild: function(c) { this.children = this.children || []; this.children.push(c); },
          addEventListener: () => {}
        })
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
});
