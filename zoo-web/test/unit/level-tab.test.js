// test/unit/level-tab.test.js
import { describe, it, expect, beforeEach } from "bun:test";
import { createMockEl } from "./mock-dom.js";

describe("LevelTab Component with Live Solvability", () => {
  let LevelTab;
  let levelTab;

  beforeEach(async () => {
    const mod = await import("../../src/components/studio/level-tab.js");
    LevelTab = mod.LevelTab;
    levelTab = new LevelTab();
  });

  it("initializes with title input and without manual par input", () => {
    expect(levelTab.titleInput).toBeTruthy();
    expect(levelTab.parInput).toBeUndefined();
    expect(levelTab.autoParBtn).toBeUndefined();
  });

  it("updates solvability badge and hides detail when given a solvable graph", () => {
    const solvableGraph = {
      nodes: [
        { id: 1, labels: ["Animal"], props: { name: "Milo" } },
        { id: 2, labels: ["Zone"], props: { name: "Pen", isExit: false } },
        { id: 3, labels: ["Zone"], props: { name: "Exit", isExit: true } }
      ],
      edges: [
        { id: 10, type: "IN_ZONE", source: 1, target: 2 },
        { id: 20, type: "CONNECTS_TO", source: 2, target: 3, props: { locked: false } }
      ]
    };

    levelTab.updateGraph(solvableGraph);

    const badge = levelTab.shadowRoot.querySelector("#solvabilityBadge");
    expect(badge.className).toContain("solvable");
    expect(badge.textContent).toContain("Solvable · 2 moves");

    const detail = levelTab.shadowRoot.querySelector("#solvabilityDetail");
    expect(detail.style.display).toBe("none");

    // Saving dispatches event with auto-calculated parMoves from solver
    let dispatchedEvent = null;
    levelTab.dispatchEvent = (e) => {
      dispatchedEvent = e;
      return true;
    };

    const saveBtn = levelTab.shadowRoot.querySelector("#saveBtn");
    saveBtn.dispatchEvent({ type: "click" });

    expect(dispatchedEvent).toBeTruthy();
    expect(dispatchedEvent.type).toBe("level-save-server");
    expect(dispatchedEvent.detail.parMoves).toBe(2);
  });

  it("updates solvability badge to Unsolvable and reveals detail when level has no exit zone", () => {
    const brokenGraph = {
      nodes: [
        { id: 1, labels: ["Animal"], props: { name: "Milo" } },
        { id: 2, labels: ["Zone"], props: { name: "Pen", isExit: false } }
      ],
      edges: [{ id: 10, type: "IN_ZONE", source: 1, target: 2 }]
    };

    levelTab.updateGraph(brokenGraph);

    const badge = levelTab.shadowRoot.querySelector("#solvabilityBadge");
    expect(badge.className).toContain("unsolvable");
    expect(badge.textContent).toContain("Unsolvable");

    const detail = levelTab.shadowRoot.querySelector("#solvabilityDetail");
    expect(detail.style.display).toBe("block");
    expect(detail.textContent).toContain("no Zone with isExit=true");
  });

  it("prompts confirmation when saving an unsolvable level", () => {
    const brokenGraph = {
      nodes: [
        { id: 1, labels: ["Animal"], props: { name: "Milo" } },
        { id: 2, labels: ["Zone"], props: { name: "Pen", isExit: false } }
      ],
      edges: [{ id: 10, type: "IN_ZONE", source: 1, target: 2 }]
    };

    levelTab.updateGraph(brokenGraph);

    let confirmPrompted = false;
    let confirmAnswer = false;
    globalThis.window = globalThis.window || {};
    globalThis.window.confirm = (msg) => {
      confirmPrompted = true;
      return confirmAnswer;
    };

    let dispatchedEvent = null;
    levelTab.dispatchEvent = (e) => {
      dispatchedEvent = e;
      return true;
    };

    // User cancels confirm dialog -> save should NOT proceed
    confirmAnswer = false;
    const saveBtn = levelTab.shadowRoot.querySelector("#saveBtn");
    saveBtn.dispatchEvent({ type: "click" });

    expect(confirmPrompted).toBe(true);
    expect(dispatchedEvent).toBeNull();

    // User accepts confirm dialog -> save proceeds as draft
    confirmAnswer = true;
    saveBtn.dispatchEvent({ type: "click" });

    expect(dispatchedEvent).toBeTruthy();
    expect(dispatchedEvent.type).toBe("level-save-server");
  });
});
