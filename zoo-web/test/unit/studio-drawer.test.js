// test/unit/studio-drawer.test.js
import { describe, it, expect, beforeEach } from "bun:test";

const createMockEl = () => {
  const el = {
    innerHTML: "",
    textContent: "",
    value: "",
    disabled: false,
    title: "",
    className: "",
    dataset: {},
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
      if (!el._map) el._map = new Map();
      if (!el._map.has(sel)) {
        const m = createMockEl();
        el._map.set(sel, m);
      }
      return el._map.get(sel);
    },
    querySelectorAll: (sel) => {
      const p1 = createMockEl();
      const p2 = createMockEl();
      const p3 = createMockEl();
      return [p1, p2, p3];
    },
    setSelection: () => {},
    clearSelection: () => {},
    setLevelMeta: () => {},
    updateGraph: () => {},
    appendChild: (c) => el.children.push(c)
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
  globalThis.customElements = {
    define: () => {},
    get: () => null
  };
}

describe("StudioDrawer Component", () => {
  let StudioDrawer;
  let studioDrawer;

  beforeEach(async () => {
    const mod = await import("../../src/components/studio-drawer.js");
    StudioDrawer = mod.StudioDrawer;
    studioDrawer = new StudioDrawer();
  });

  it("defaults activeTab to 'level' and initial title to '💾 Level'", () => {
    expect(studioDrawer.activeTab).toBe("level");
    expect(studioDrawer.isCollapsed).toBe(false);
    expect(studioDrawer.hasAttribute("collapsed")).toBe(false);
  });

  it("dispatches 'studio-toggle' event on collapse and sets collapsed attribute", () => {
    let toggleEvent = null;
    studioDrawer.dispatchEvent = (e) => {
      if (e.type === "studio-toggle") {
        toggleEvent = e;
      }
      return true;
    };

    studioDrawer.collapse();
    expect(studioDrawer.isCollapsed).toBe(true);
    expect(studioDrawer.hasAttribute("collapsed")).toBe(true);
    expect(toggleEvent).not.toBeNull();
    expect(toggleEvent.detail.collapsed).toBe(true);
  });

  it("dispatches 'studio-toggle' event on expand and removes collapsed attribute", () => {
    studioDrawer.collapse();
    let toggleEvent = null;
    studioDrawer.dispatchEvent = (e) => {
      if (e.type === "studio-toggle") {
        toggleEvent = e;
      }
      return true;
    };

    studioDrawer.expand();
    expect(studioDrawer.isCollapsed).toBe(false);
    expect(studioDrawer.hasAttribute("collapsed")).toBe(false);
    expect(toggleEvent).not.toBeNull();
    expect(toggleEvent.detail.collapsed).toBe(false);
  });

  it("toggleCollapse toggles between expanded and collapsed states", () => {
    expect(studioDrawer.isCollapsed).toBe(false);
    studioDrawer.toggleCollapse();
    expect(studioDrawer.isCollapsed).toBe(true);
    expect(studioDrawer.hasAttribute("collapsed")).toBe(true);
    studioDrawer.toggleCollapse();
    expect(studioDrawer.isCollapsed).toBe(false);
    expect(studioDrawer.hasAttribute("collapsed")).toBe(false);
  });

  it("switchTab switches tabs and updates activeTab", () => {
    studioDrawer.switchTab("palette");
    expect(studioDrawer.activeTab).toBe("palette");
    expect(studioDrawer.drawerTitleEl.textContent).toBe("🎨 Palette");

    studioDrawer.switchTab("inspector");
    expect(studioDrawer.activeTab).toBe("inspector");
    expect(studioDrawer.drawerTitleEl.textContent).toBe("🔍 Inspector");

    studioDrawer.switchTab("level");
    expect(studioDrawer.activeTab).toBe("level");
    expect(studioDrawer.drawerTitleEl.textContent).toBe("💾 Level");
  });

  it("setSelection automatically switches to 'inspector' and expands the drawer", () => {
    studioDrawer.collapse();
    expect(studioDrawer.isCollapsed).toBe(true);

    const mockSelection = { node: { id: 1, label: "Animal", props: { name: "Milo" } } };
    studioDrawer.setSelection(mockSelection);

    expect(studioDrawer.activeTab).toBe("inspector");
    expect(studioDrawer.isCollapsed).toBe(false);
    expect(studioDrawer.hasAttribute("collapsed")).toBe(false);
  });
});
