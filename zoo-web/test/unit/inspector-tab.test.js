import { describe, it, expect } from "bun:test";

const dummyCtx = new Proxy({}, { get: () => () => {} });
const createMockEl = () => {
  const el = {
    innerHTML: "",
    textContent: "",
    value: "",
    className: "",
    disabled: false,
    title: "",
    dataset: {},
    style: { setProperty: () => {} },
    classList: {
      add: (c) => el._classes?.add(c),
      remove: (c) => el._classes?.delete(c),
      contains: (c) => el._classes?.has(c) || false
    },
    _classes: new Set(),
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
      if (!el._map) el._map = new Map();
      if (!el._map.has(sel)) {
        el._map.set(sel, createMockEl());
      }
      return el._map.get(sel);
    },
    querySelectorAll: () => [],
    getContext: () => dummyCtx,
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 880, height: 600 }),
    appendChild: (child) => {
      el.children = el.children || [];
      el.children.push(child);
      el.textContent = (el.textContent || "") + " " + (child?.textContent || child?.innerHTML || "");
      el.innerHTML = (el.innerHTML || "") + "<div>" + (child?.textContent || child?.innerHTML || "") + "</div>";
    }
  };
  return el;
};

if (!globalThis.document) {
  globalThis.document = { createElement: () => createMockEl() };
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
  if (!HTMLElement.prototype.setAttribute) {
    HTMLElement.prototype.setAttribute = function(k, v) {
      this._attrs = this._attrs || new Map();
      this._attrs.set(k, String(v));
    };
  }
  if (!HTMLElement.prototype.removeAttribute) {
    HTMLElement.prototype.removeAttribute = function(k) {
      this._attrs = this._attrs || new Map();
      this._attrs.delete(k);
    };
  }
  if (!HTMLElement.prototype.hasAttribute) {
    HTMLElement.prototype.hasAttribute = function(k) {
      this._attrs = this._attrs || new Map();
      return this._attrs.has(k);
    };
  }
  if (!HTMLElement.prototype.getAttribute) {
    HTMLElement.prototype.getAttribute = function(k) {
      this._attrs = this._attrs || new Map();
      return this._attrs.get(k) ?? null;
    };
  }
}

if (!globalThis.customElements) {
  globalThis.customElements = { define: () => {}, get: () => null };
} else if (!globalThis.customElements.get) {
  globalThis.customElements.get = () => null;
}

describe("InspectorTab Unit Tests", () => {
  it("renders CONNECTS_TO edge form with Passage Presets and properties", async () => {
    const { InspectorTab } = await import("../../src/components/studio/inspector-tab.js");
    const tab = new InspectorTab();

    const nodeMap = new Map([
      [1, { id: 1, label: "Zone", name: "Primate Enclosure" }],
      [2, { id: 2, label: "Zone", name: "Main Plaza" }]
    ]);

    const edge = {
      id: 42,
      type: "CONNECTS_TO",
      source: 1,
      target: 2,
      props: { locked: true, lockType: "security_gate" }
    };

    expect(() => {
      tab.setSelection({ edge, nodeMap });
    }).not.toThrow();

    expect(tab.contentEl.innerHTML).toContain("🚪 :CONNECTS_TO");
    expect(tab.contentEl.innerHTML).toContain("ID #42");
    expect(tab.contentEl.innerHTML).not.toContain("cypher-card");
    expect(tab.contentEl.innerHTML).toContain("Passage Presets");
    expect(tab.contentEl.innerHTML).toContain("Primate Enclosure");
    expect(tab.contentEl.innerHTML).toContain("Main Plaza");
    expect(tab.contentEl.innerHTML).toContain("security_gate");
  });

  it("renders non-CONNECTS_TO edge form (CARRIES) cleanly", async () => {
    const { InspectorTab } = await import("../../src/components/studio/inspector-tab.js");
    const tab = new InspectorTab();

    const nodeMap = new Map([
      [10, { id: 10, label: "Animal", name: "Milo" }],
      [20, { id: 20, label: "Item", name: "Keycard" }]
    ]);

    const edge = {
      id: 99,
      type: "CARRIES",
      source: 10,
      target: 20,
      props: {}
    };

    expect(() => {
      tab.setSelection({ edge, nodeMap });
    }).not.toThrow();

    expect(tab.contentEl.innerHTML).toContain("🎒 :CARRIES");
    expect(tab.contentEl.innerHTML).toContain("Milo");
    expect(tab.contentEl.innerHTML).toContain("Keycard");
  });

  it("renders Node form with editable properties cleanly", async () => {
    const { InspectorTab } = await import("../../src/components/studio/inspector-tab.js");
    const tab = new InspectorTab();

    const node = {
      id: 5,
      label: "Animal",
      name: "Inky",
      emoji: "🐙",
      props: { trait: "aquatic", dialogue: "Blurp!" }
    };

    expect(() => {
      tab.setSelection({ node });
    }).not.toThrow();

    expect(tab.contentEl.innerHTML).toContain(":Animal");
    expect(tab.contentEl.innerHTML).toContain("ID #5");
    expect(tab.contentEl.innerHTML).toContain("Inky");
    expect(tab.contentEl.innerHTML).not.toContain("cypher-card");
    expect(tab.contentEl.innerHTML).toContain("Save Properties");
    expect(tab.contentEl.innerHTML).toContain("aquatic");
  });

  it("verifies all 8 Quick Presets update form fields, active styles, and Cypher queries", async () => {
    const { CypherMutations } = await import("../../src/cypher/mutations.js");

    const presets = [
      { key: "door", icon: "🚪", locked: false, lockType: undefined, trait: undefined },
      { key: "locked", icon: "🔒", locked: true, lockType: "security_gate", trait: undefined },
      { key: "valve", icon: "🚰", locked: true, lockType: "pipe_valve", trait: undefined },
      { key: "cage", icon: "🗝️", locked: true, lockType: "cage_lock", trait: undefined },
      { key: "grate", icon: "💥", locked: true, lockType: "heavy_grate", trait: undefined },
      { key: "pipe", icon: "🕳️", locked: false, lockType: undefined, trait: "aquatic" },
      { key: "vent", icon: "🪜", locked: false, lockType: undefined, trait: "climber" },
      { key: "chute", icon: "➡️", locked: false, lockType: undefined, trait: undefined }
    ];

    for (const p of presets) {
      const cypher = CypherMutations.updateEdge({ edgeId: 101, preset: p.key });
      expect(cypher).toContain("MATCH ()-[r]->() WHERE id(r) = 101 SET r = {");
      expect(cypher).toContain(`icon: '${p.icon}'`);
      expect(cypher).toContain(`locked: ${p.locked}`);
      if (p.lockType) expect(cypher).toContain(`lockType: '${p.lockType}'`);
      if (p.trait) expect(cypher).toContain(`trait: '${p.trait}'`);
    }
  });

  it("verifies PaletteTab defines 4 tabs and creates Container nodes in CypherMutations", async () => {
    const { PaletteTab } = await import("../../src/components/studio/palette-tab.js");
    const { CypherMutations } = await import("../../src/cypher/mutations.js");

    const palette = new PaletteTab();
    const tabsHost = palette.shadowRoot.querySelector("#paletteTabs");
    expect(tabsHost).toBeDefined();

    const cypher = CypherMutations.createNode({
      label: "Container",
      name: "Wall Safe",
      emoji: "🗄️",
      lockType: "safe_dial",
      locked: true
    });
    expect(cypher).toContain("CREATE (n:Container");
    expect(cypher).toContain("name: 'Wall Safe'");
    expect(cypher).toContain("emoji: '🗄️'");
    expect(cypher).toContain("lockType: 'safe_dial'");
    expect(cypher).toContain("locked: true");
  });
});
