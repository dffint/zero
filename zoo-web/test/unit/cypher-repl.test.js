// test/unit/cypher-repl.test.js
import { describe, it, expect, beforeAll } from "bun:test";

describe("CypherRepl Unit Tests", () => {
  let CypherRepl;

  beforeAll(async () => {
    if (!globalThis.document) {
      const createEl = () => {
        const el = {
          value: "",
          textContent: "",
          innerHTML: "",
          style: {},
          classList: {
            add: (c) => { el.classes = el.classes || new Set(); el.classes.add(c); },
            remove: (c) => { el.classes = el.classes || new Set(); el.classes.delete(c); },
            contains: (c) => Boolean(el.classes && el.classes.has(c))
          },
          appendChild: (c) => {
            el.children = el.children || [];
            el.children.push(c);
          },
          addEventListener: () => {},
          focus: () => {},
          setSelectionRange: () => {}
        };
        return el;
      };

      globalThis.document = {
        createElement: () => createEl()
      };
    }

    if (!globalThis.HTMLElement) {
      globalThis.HTMLElement = class {
        constructor() {
          const makeMockEl = () => ({
            value: "",
            textContent: "",
            innerHTML: "",
            style: {},
            classList: {
              add: () => {},
              remove: () => {},
              contains: () => false
            },
            appendChild: () => {},
            addEventListener: () => {},
            focus: () => {},
            setSelectionRange: () => {}
          });

          this.shadowRoot = {
            innerHTML: "",
            querySelector: () => makeMockEl(),
            querySelectorAll: () => []
          };
        }
        attachShadow() { return this.shadowRoot; }
        dispatchEvent() {}
      };
    }

    if (!globalThis.customElements) {
      globalThis.customElements = { define() {} };
    }

    const mod = await import("../../src/components/cypher-repl.js");
    CypherRepl = mod.CypherRepl;
  });

  it("initializes with empty history and default status", () => {
    const repl = new CypherRepl();
    expect(repl.history).toEqual([]);
    expect(repl.historyIndex).toBe(-1);
  });

  it("sets query in textarea via setQuery", () => {
    const repl = new CypherRepl();
    repl.setQuery("MATCH (n) RETURN count(n);");
    expect(repl.textarea.value).toBe("MATCH (n) RETURN count(n);");
  });

  it("tracks query history and avoids consecutive duplicate entries", () => {
    const repl = new CypherRepl();
    repl.addToHistory("MATCH (a:Animal) RETURN a.name;");
    repl.addToHistory("MATCH (a:Animal) RETURN a.name;"); // duplicate
    repl.addToHistory("MATCH (z:Zone) RETURN z.name;");

    expect(repl.history.length).toBe(2);
    expect(repl.history[0]).toBe("MATCH (a:Animal) RETURN a.name;");
    expect(repl.history[1]).toBe("MATCH (z:Zone) RETURN z.name;");
  });

  it("dispatches run-cypher event and records query in history", () => {
    const repl = new CypherRepl();
    let dispatched = null;
    repl.dispatchEvent = (evt) => { dispatched = evt; };

    repl.textarea.value = "MATCH (i:Item) RETURN i;";
    repl._emitRun();

    expect(dispatched).not.toBeNull();
    expect(dispatched.type).toBe("run-cypher");
    expect(dispatched.detail.cypher).toBe("MATCH (i:Item) RETURN i;");
    expect(repl.history).toContain("MATCH (i:Item) RETURN i;");
  });

  it("updates output on showResult and inspectNode", () => {
    const repl = new CypherRepl();

    repl.showResult({ data: [{ count: 42 }], durationMs: 1.25 });
    expect(repl.metaEl.textContent).toContain("Executed in 1.25 ms");
    expect(repl.outputEl.textContent).toContain("42");

    repl.inspectNode({ id: 10, label: "Animal", props: { name: "Milo", trait: "climber" } });
    expect(repl.metaEl.textContent).toContain("Selected Node #10 (Animal)");
    expect(repl.outputEl.textContent).toContain("Milo");
    expect(repl.outputEl.textContent).toContain("climber");
  });

  it("formats error correctly on showError", () => {
    const repl = new CypherRepl();
    repl.showError("Syntax error at column 5");

    expect(repl.metaEl.textContent).toBe("Query Error");
    expect(repl.outputEl.textContent).toBe("Syntax error at column 5");
  });
});
