// test/unit/studio-drawer.test.js
import { describe, it, expect, beforeEach } from "bun:test";
import { createMockEl } from "./mock-dom.js";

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
