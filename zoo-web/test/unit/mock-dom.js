// zoo-web/test/unit/mock-dom.js
// Shared, headless DOM mocks for Bun test runners across macOS & Linux

const dummyCtx = new Proxy({}, { get: () => () => {} });

export const createMockEl = () => {
  const el = {
    innerHTML: "",
    textContent: "",
    value: "",
    className: "",
    disabled: false,
    title: "",
    dataset: {},
    width: 880,
    height: 600,
    scrollTop: 0,
    scrollHeight: 30,
    focus: () => {},
    style: { cursor: "default", setProperty: () => {} },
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
    removeEventListener: (evt, cb) => {
      if (el._listeners?.[evt]) {
        el._listeners[evt] = el._listeners[evt].filter((fn) => fn !== cb);
      }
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
      this.shadowRoot = createMockEl();
    }
    attachShadow() {
      if (!this.shadowRoot) {
        this.shadowRoot = createMockEl();
      }
      return this.shadowRoot;
    }
    setAttribute(k, v) { (this._attrs = this._attrs || new Map()).set(k, String(v)); }
    removeAttribute(k) { (this._attrs = this._attrs || new Map()).delete(k); }
    hasAttribute(k) { return (this._attrs = this._attrs || new Map()).has(k); }
    getAttribute(k) { return (this._attrs = this._attrs || new Map()).get(k) ?? null; }
    dispatchEvent() { return true; }
  };
} else {
  if (!HTMLElement.prototype.attachShadow) {
    HTMLElement.prototype.attachShadow = function() {
      if (!this.shadowRoot) {
        this.shadowRoot = createMockEl();
      }
      return this.shadowRoot;
    };
  }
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
  if (!HTMLElement.prototype.dispatchEvent) {
    HTMLElement.prototype.dispatchEvent = function() { return true; };
  }
}

if (!globalThis.customElements) {
  globalThis.customElements = {
    define: () => {},
    get: () => null
  };
}

if (!globalThis.window) {
  globalThis.window = {
    devicePixelRatio: 1,
    addEventListener: () => {},
    removeEventListener: () => {}
  };
}

if (!globalThis.CustomEvent) {
  globalThis.CustomEvent = class {
    constructor(type, opts = {}) {
      this.type = type;
      this.detail = opts.detail;
      this.bubbles = opts.bubbles ?? false;
      this.composed = opts.composed ?? false;
    }
  };
}
