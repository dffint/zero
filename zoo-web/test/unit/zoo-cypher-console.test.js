// test/unit/zoo-cypher-console.test.js
import { describe, it, expect, beforeEach } from "bun:test";

const createMockEl = () => {
  const el = {
    innerHTML: "",
    textContent: "",
    style: {},
    classList: {
      add: (c) => el._classes?.add(c),
      remove: (c) => el._classes?.delete(c),
      contains: (c) => el._classes?.has(c) || false
    },
    _classes: new Set(),
    children: [],
    attributes: new Map(),
    setAttribute: (k, v) => el.attributes.set(k, String(v)),
    removeAttribute: (k) => el.attributes.delete(k),
    hasAttribute: (k) => el.attributes.has(k),
    getAttribute: (k) => el.attributes.get(k) ?? null,
    addEventListener: (evt, cb) => {
      el._listeners = el._listeners || {};
      el._listeners[evt] = el._listeners[evt] || [];
      el._listeners[evt].push(cb);
    },
    dispatchEvent: (e) => {
      const cbs = el._listeners?.[e.type] || [];
      cbs.forEach((cb) => cb(e));
      return true;
    },
    querySelector: (sel) => {
      if (sel === "#drawer" || sel === "#log" || sel === "#form" || sel === "#input" ||
          sel === "#btnCopyTrace" || sel === "#btnExportTrace" || sel === "#btnClear" ||
          sel === "#btnClose" || sel === "#resizeHandle" || sel === "#btnRun") {
        return createMockEl();
      }
      return createMockEl();
    },
    querySelectorAll: () => [],
    appendChild: (child) => {
      el.children.push(child);
      el.textContent = (el.textContent || "") + " " + (child?.textContent || child?.innerHTML || "");
      el.innerHTML = (el.innerHTML || "") + "<div>" + (child?.textContent || child?.innerHTML || "") + "</div>";
    },
    focus: () => {},
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 440, height: 600 }),
    scrollTop: 0,
    scrollHeight: 30
  };
  return el;
};

if (!globalThis.document) {
  globalThis.document = {
    createElement: () => createMockEl(),
    body: createMockEl(),
    addEventListener: () => {},
    removeEventListener: () => {}
  };
}

if (!globalThis.HTMLElement) {
  globalThis.HTMLElement = class {
    constructor() {
      this._attrs = new Map();
    }
    attachShadow() {
      this.shadowRoot = createMockEl();
      return this.shadowRoot;
    }
    setAttribute(k, v) { (this._attrs = this._attrs || new Map()).set(k, String(v)); }
    removeAttribute(k) { (this._attrs = this._attrs || new Map()).delete(k); }
    hasAttribute(k) { return (this._attrs = this._attrs || new Map()).has(k); }
    getAttribute(k) { return (this._attrs = this._attrs || new Map()).get(k) ?? null; }
    dispatchEvent() { return true; }
  };
} else {
  // Ensure HTMLElement prototype has attribute helpers if defined by an earlier test file
  if (!HTMLElement.prototype.setAttribute) {
    HTMLElement.prototype.setAttribute = function(k, v) {
      (this._attrs = this._attrs || new Map()).set(k, String(v));
    };
  }
  if (!HTMLElement.prototype.removeAttribute) {
    HTMLElement.prototype.removeAttribute = function(k) {
      (this._attrs = this._attrs || new Map()).delete(k);
    };
  }
  if (!HTMLElement.prototype.hasAttribute) {
    HTMLElement.prototype.hasAttribute = function(k) {
      return (this._attrs = this._attrs || new Map()).has(k);
    };
  }
  if (!HTMLElement.prototype.getAttribute) {
    HTMLElement.prototype.getAttribute = function(k) {
      return (this._attrs = this._attrs || new Map()).get(k) ?? null;
    };
  }
}

if (!globalThis.customElements) {
  globalThis.customElements = {
    define: () => {},
    get: () => undefined
  };
}

if (!globalThis.CustomEvent) {
  globalThis.CustomEvent = class {
    constructor(type, opts = {}) {
      this.type = type;
      this.detail = opts.detail;
    }
  };
}

describe("ZooCypherConsole Unit Tests", () => {
  let ZooCypherConsole;

  beforeEach(async () => {
    const mod = await import("../../src/components/zoo-cypher-console.js");
    ZooCypherConsole = mod.ZooCypherConsole;
  });

  it("instantiates cleanly and toggles open/close state", () => {
    const consoleEl = new ZooCypherConsole();
    expect(consoleEl.isOpen()).toBe(false);
    expect(consoleEl._dockBarEl).not.toBeNull();
    expect(consoleEl._btnDockRepl).not.toBeNull();

    consoleEl.setCypherTelemetry("MATCH (n) RETURN n", 2.19);
    expect(consoleEl._dockTimeEl.textContent).toBe("2.19ms");

    consoleEl.open("MATCH (n) RETURN n");
    expect(consoleEl.isOpen()).toBe(true);

    consoleEl.close();
    expect(consoleEl.isOpen()).toBe(false);

    consoleEl.toggle();
    expect(consoleEl.isOpen()).toBe(true);
    consoleEl.toggle();
    expect(consoleEl.isOpen()).toBe(false);
  });

  it("logs gameplay telemetry and records trace entries", () => {
    const consoleEl = new ZooCypherConsole();
    expect(consoleEl.getTrace().length).toBe(0);

    consoleEl.logTelemetry({
      verb: "TRAVERSE",
      cypher: "MATCH (a:Animal {id: 'milo'}), (z:Zone {id: 'savannah'}) CREATE (a)-[:AT]->(z)",
      durationMs: 0.45,
      actor: "Milo"
    });

    const trace = consoleEl.getTrace();
    expect(trace.length).toBe(1);
    expect(trace[0].step).toBe(1);
    expect(trace[0].verb).toBe("TRAVERSE");
    expect(trace[0].durationMs).toBe(0.45);
    expect(trace[0].actor).toBe("Milo");
    expect(trace[0].cypher).toContain("CREATE (a)-[:AT]->(z)");
  });

  it("generates a clean, replayable Cypher solve trace script with getTraceScript()", () => {
    const consoleEl = new ZooCypherConsole();

    consoleEl.logTelemetry({
      verb: "TRAVERSE",
      cypher: "MATCH (a:Animal {id: 'milo'}), (z:Zone {id: 'savannah'}) CREATE (a)-[:AT]->(z)",
      durationMs: 0.32,
      actor: "Milo"
    });

    consoleEl.logTelemetry({
      verb: "TAKE",
      cypher: "MATCH (a:Animal {id: 'milo'}), (i:Item {id: 'peanuts'}) CREATE (a)-[:CARRIES]->(i)",
      durationMs: 0.28,
      actor: "Milo"
    });

    const script = consoleEl.getTraceScript();
    expect(script).toContain("// Zoo Breakout Solve Trace");
    expect(script).toContain("// Total Steps: 2");
    expect(script).toContain("// Step 1: [TRAVERSE] (0.32ms) - Milo");
    expect(script).toContain("// Step 2: [TAKE] (0.28ms) - Milo");
    expect(script).toContain("CREATE (a)-[:AT]->(z);");
    expect(script).toContain("CREATE (a)-[:CARRIES]->(i);");
  });

  it("handles colon shortcuts :help, :trace, :clear", async () => {
    const consoleEl = new ZooCypherConsole();
    consoleEl.logTelemetry({
      verb: "TRAVERSE",
      cypher: "MATCH (a) RETURN a",
      durationMs: 0.2
    });

    expect(consoleEl.getTrace().length).toBe(1);

    await consoleEl.executeInput(":help");
    await consoleEl.executeInput(":trace");

    consoleEl.clearLog();
    // Trace entries remain preserved even after log view is cleared
    expect(consoleEl.getTrace().length).toBe(1);

    consoleEl.resetTrace();
    expect(consoleEl.getTrace().length).toBe(0);
  });

  it("executes raw Cypher queries via executeStatements and calls refreshAll for mutations", async () => {
    let executedQuery = "";
    let refreshed = false;

    const mockExecute = async (query) => {
      executedQuery = query;
      return {
        data: [{ "a.name": "Milo", "a.escaped": false }],
        durationMs: 0.5
      };
    };

    const mockRefresh = async () => {
      refreshed = true;
    };

    const consoleEl = new ZooCypherConsole();
    consoleEl.init({
      executeStatements: mockExecute,
      refreshAll: mockRefresh,
      getSnapshot: () => ({ nodes: [], edges: [] })
    });

    // Inspection query (no mutation)
    await consoleEl.executeInput("MATCH (a:Animal) RETURN a.name, a.escaped");
    expect(executedQuery).toBe("MATCH (a:Animal) RETURN a.name, a.escaped");
    expect(refreshed).toBe(false);

    // Mutation query
    await consoleEl.executeInput("MATCH (a:Animal {id: 'milo'}) SET a.escaped = true");
    expect(executedQuery).toBe("MATCH (a:Animal {id: 'milo'}) SET a.escaped = true");
    expect(refreshed).toBe(true);
    expect(consoleEl.getTrace().length).toBe(1);
    expect(consoleEl.getTrace()[0].verb).toBe("CYPHER_MUTATION");
  });

  it("inspects squad, gates, and items via snapshot without throwing", async () => {
    const snapshot = {
      nodes: [
        { id: 1, labels: ["Animal"], props: { name: "Milo", emoji: "🐒", trait: "Agile", escaped: false } },
        { id: 2, labels: ["Zone"], props: { name: "Primate House" } },
        { id: 3, labels: ["Zone"], props: { name: "Main Plaza" } },
        { id: 4, labels: ["Item"], props: { name: "Peanuts", emoji: "🥜" } }
      ],
      edges: [
        { source: 1, target: 2, type: "AT" },
        { source: 2, target: 3, type: "CONNECTS_TO", props: { locked: true, lockType: "Keycard" } },
        { source: 1, target: 4, type: "CARRIES" }
      ]
    };

    const consoleEl = new ZooCypherConsole();
    consoleEl.init({
      getSnapshot: () => snapshot
    });

    await consoleEl.executeInput(":squad");
    await consoleEl.executeInput(":gates");
    await consoleEl.executeInput(":items");
  });

  it("inspects squad and items correctly with IN_ZONE and WANTS relationships", async () => {
    const snapshot = {
      nodes: [
        { id: "a1", labels: ["Animal"], props: { name: "Inky", emoji: "🐙", trait: "aquatic", escaped: false } },
        { id: "a2", labels: ["Animal"], props: { name: "Ellie", emoji: "🐘", trait: "heavy", escaped: false } },
        { id: "z1", labels: ["Zone"], props: { name: "Touch Tank", emoji: "💧" } },
        { id: "z2", labels: ["Zone"], props: { name: "Savannah", emoji: "🏜️" } },
        { id: "i1", labels: ["Item"], props: { name: "Fish", emoji: "🐟" } },
        { id: "i2", labels: ["Item"], props: { name: "Peanuts", emoji: "🥜" } }
      ],
      edges: [
        { source: "a1", target: "z1", type: "IN_ZONE" },
        { source: "a1", target: "i1", type: "WANTS" },
        { source: "a2", target: "z2", type: "IN_ZONE" },
        { source: "a2", target: "i2", type: "CARRIES" },
        { source: "i1", target: "z2", type: "IN_ZONE" }
      ]
    };

    const consoleEl = new ZooCypherConsole();
    consoleEl.init({
      getSnapshot: () => snapshot
    });

    await consoleEl.executeInput(":squad");
    const logText = consoleEl.shadowRoot.querySelector("#log").textContent;
    expect(logText).toContain("Touch Tank");
    expect(logText).toContain("🐟 Fish");
    expect(logText).toContain("Savannah");
    expect(logText).toContain("🥜 Peanuts");

    await consoleEl.executeInput(":items");
    const updatedLog = consoleEl.shadowRoot.querySelector("#log").textContent;
    expect(updatedLog).toContain("📍 Savannah");
    expect(updatedLog).toContain("🐘 Ellie");
  });

  it("stops keydown propagation from textarea so global shortcuts do not intercept typing", () => {
    const consoleEl = new ZooCypherConsole();
    const inputEl = consoleEl._inputEl;

    let stopped = false;
    const evt = {
      type: "keydown",
      key: "c",
      stopPropagation: () => {
        stopped = true;
      },
      preventDefault: () => {}
    };
    inputEl.dispatchEvent(evt);

    expect(stopped).toBe(true);
  });

  it("handles copyTrace gracefully when clipboard is available", () => {
    let copiedText = "";
    globalThis.navigator = {
      clipboard: {
        writeText: async (text) => {
          copiedText = text;
        }
      }
    };

    const consoleEl = new ZooCypherConsole();
    consoleEl.logTelemetry({
      verb: "ESCAPE",
      cypher: "MATCH (a:Animal) SET a.escaped = true",
      durationMs: 0.15
    });

    consoleEl.copyTrace();
    expect(copiedText).toContain("// Zoo Breakout Solve Trace");
    expect(copiedText).toContain("MATCH (a:Animal) SET a.escaped = true;");
  });

  it("maintains 1-line height (32px) by default and expands dynamically when multi-line content arrives", () => {
    const consoleEl = new ZooCypherConsole();
    expect(consoleEl._inputEl.style.height).toBe("32px");
    expect(consoleEl._inputEl.style.overflowY).toBe("hidden");

    // Single-line content remains 32px
    consoleEl._inputEl.value = "MATCH (n) RETURN n";
    consoleEl._adjustInputHeight();
    expect(consoleEl._inputEl.style.height).toBe("32px");
    expect(consoleEl._inputEl.style.overflowY).toBe("hidden");

    // Multi-line content expands smoothly
    consoleEl._inputEl.value = "MATCH (a:Animal)\nWHERE a.id = 'milo'\nRETURN a";
    consoleEl._inputEl.scrollHeight = 60;
    consoleEl._adjustInputHeight();
    expect(consoleEl._inputEl.style.height).toBe("62px");
    expect(consoleEl._inputEl.style.overflowY).toBe("hidden");

    // Very large multi-line content caps at max-height (130px) with scrollbar enabled
    consoleEl._inputEl.value = "MATCH (a)\n".repeat(15);
    consoleEl._inputEl.scrollHeight = 200;
    consoleEl._adjustInputHeight();
    expect(consoleEl._inputEl.style.height).toBe("130px");
    expect(consoleEl._inputEl.style.overflowY).toBe("auto");

    // Clearing input collapses back down to 32px
    consoleEl._inputEl.value = "";
    consoleEl._inputEl.scrollHeight = 30;
    consoleEl._adjustInputHeight();
    expect(consoleEl._inputEl.style.height).toBe("32px");
    expect(consoleEl._inputEl.style.overflowY).toBe("hidden");
  });

  it("evaluates :solve on current snapshot and prints optimal par moves", async () => {
    const consoleEl = new ZooCypherConsole();
    let logged = [];
    consoleEl.appendLog = (msg, type) => logged.push({ msg, type });

    // Solvable 2-room level
    consoleEl.init({
      getSnapshot: () => ({
        nodes: [
          { id: 1, labels: ["Animal"], props: { name: "Milo" } },
          { id: 2, labels: ["Zone"], props: { name: "Cell", isExit: false } },
          { id: 3, labels: ["Zone"], props: { name: "Freedom", isExit: true } }
        ],
        edges: [
          { id: 10, type: "IN_ZONE", source: 1, target: 2 },
          { id: 20, type: "CONNECTS_TO", source: 2, target: 3, props: { locked: false } }
        ]
      })
    });

    await consoleEl._handleColonCommand(":solve");
    const successLog = logged.find((l) => l.msg.includes("Level is SOLVABLE in 2 moves!"));
    expect(successLog).toBeTruthy();
  });

  it("plays back solution on map via :solve play, calling executeStatements, refreshAll, and waitForAnimations", async () => {
    const consoleEl = new ZooCypherConsole();
    const executedCyphers = [];
    let refreshCount = 0;
    let animWaitCount = 0;
    const speedMultipliers = [];

    consoleEl.init({
      executeStatements: async (c) => {
        executedCyphers.push(c);
        return { durationMs: 1 };
      },
      refreshAll: async () => {
        refreshCount++;
      },
      waitForAnimations: async () => {
        animWaitCount++;
      },
      setAnimSpeedMultiplier: (mult) => {
        speedMultipliers.push(mult);
      },
      getSnapshot: () => ({
        nodes: [
          { id: 1, labels: ["Animal"], props: { name: "Milo" } },
          { id: 2, labels: ["Zone"], props: { name: "Cell", isExit: false } },
          { id: 3, labels: ["Zone"], props: { name: "Freedom", isExit: true } }
        ],
        edges: [
          { id: 10, type: "IN_ZONE", source: 1, target: 2 },
          { id: 20, type: "CONNECTS_TO", source: 2, target: 3, props: { locked: false } }
        ]
      })
    });

    await consoleEl._handleColonCommand(":solve play 0");
    expect(executedCyphers.length).toBe(2);
    expect(executedCyphers[0]).toContain("CREATE (a)-[:IN_ZONE]->(dest)");
    expect(executedCyphers[1]).toContain("SET a.escaped=true");
    expect(refreshCount).toBe(2);
    expect(animWaitCount).toBe(2);
    expect(speedMultipliers).toContain(1.5);
    expect(speedMultipliers[speedMultipliers.length - 1]).toBe(1.0); // Reset on completion
  });

  it("handles :solve play fast and custom speeds correctly", async () => {
    const consoleEl = new ZooCypherConsole();
    const speedMultipliers = [];

    consoleEl.init({
      executeStatements: async () => ({ durationMs: 1 }),
      refreshAll: async () => {},
      setAnimSpeedMultiplier: (mult) => {
        speedMultipliers.push(mult);
      },
      getSnapshot: () => ({
        nodes: [
          { id: 1, labels: ["Animal"], props: { name: "Milo" } },
          { id: 2, labels: ["Zone"], props: { name: "Cell", isExit: false } },
          { id: 3, labels: ["Zone"], props: { name: "Freedom", isExit: true } }
        ],
        edges: [
          { id: 10, type: "IN_ZONE", source: 1, target: 2 },
          { id: 20, type: "CONNECTS_TO", source: 2, target: 3, props: { locked: false } }
        ]
      })
    });

    await consoleEl._handleColonCommand(":solve play fast 0");
    expect(speedMultipliers).toContain(2.2);
    expect(speedMultipliers[speedMultipliers.length - 1]).toBe(1.0);
  });

  it("supports compact attribute mode when docked alongside collapsed studio drawer", () => {
    const consoleEl = new ZooCypherConsole();
    expect(consoleEl.hasAttribute("compact")).toBe(false);
    consoleEl.setAttribute("compact", "");
    expect(consoleEl.hasAttribute("compact")).toBe(true);
    consoleEl.removeAttribute("compact");
    expect(consoleEl.hasAttribute("compact")).toBe(false);
  });
});
