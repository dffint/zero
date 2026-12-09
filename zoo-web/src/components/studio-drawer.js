import "./studio/inspector-tab.js";
import "./studio/palette-tab.js";
import "./studio/level-tab.js";
import "./cypher-repl.js";

const TABS = [
  { id: "inspector", label: "Inspector", icon: "🔍" },
  { id: "palette",   label: "Palette",   icon: "🎨" },
  { id: "cypher",    label: "Cypher",    icon: "💻" },
  { id: "level",     label: "Level",     icon: "💾" }
];

export class StudioDrawer extends HTMLElement {
  constructor() {
    super();
    this.attachShadow({ mode: "open" });
    this.activeTab = "inspector";
    this.isCollapsed = false;

    this.shadowRoot.innerHTML = `
      <style>
        :host {
          display: flex;
          height: 100%;
          position: relative;
          z-index: 30;
          font-family: system-ui, -apple-system, sans-serif;
          user-select: none;
        }

        /* The vertical navigation rail */
        .tab-rail {
          width: 44px;
          background: #0b1120;
          border-left: 1px solid #1e293b;
          border-right: 1px solid #1e293b;
          display: flex;
          flex-direction: column;
          align-items: center;
          padding: 8px 0;
          gap: 6px;
          flex-shrink: 0;
          z-index: 2;
        }

        .rail-btn {
          width: 34px;
          height: 34px;
          border-radius: 8px;
          background: transparent;
          border: 1px solid transparent;
          color: #94a3b8;
          display: flex;
          align-items: center;
          justify-content: center;
          font-size: 16px;
          cursor: pointer;
          transition: all 0.15s ease;
          position: relative;
        }

        .rail-btn:hover {
          background: #1e293b;
          color: #f8fafc;
          border-color: #334155;
        }

        .rail-btn.active {
          background: #0284c7;
          color: #ffffff;
          border-color: #38bdf8;
          box-shadow: 0 0 12px rgba(2, 132, 199, 0.4);
        }

        .rail-divider {
          width: 24px;
          height: 1px;
          background: #1e293b;
          margin: 4px 0;
        }

        .rail-collapse-btn {
          margin-top: auto;
          width: 34px;
          height: 34px;
          border-radius: 8px;
          background: #1e293b;
          border: 1px solid #334155;
          color: #cbd5e1;
          display: flex;
          align-items: center;
          justify-content: center;
          font-size: 14px;
          cursor: pointer;
          transition: all 0.15s ease;
        }

        .rail-collapse-btn:hover {
          background: #334155;
          color: #38bdf8;
          border-color: #38bdf8;
        }

        /* The expandable content drawer */
        .drawer-body {
          width: 320px;
          background: rgba(15, 23, 42, 0.95);
          backdrop-filter: blur(12px);
          -webkit-backdrop-filter: blur(12px);
          display: flex;
          flex-direction: column;
          transition: width 0.2s cubic-bezier(0.4, 0, 0.2, 1), opacity 0.15s ease;
          overflow: hidden;
          border-left: 1px solid #334155;
          box-shadow: -8px 0 24px rgba(0, 0, 0, 0.4);
        }

        :host([collapsed]) .drawer-body {
          width: 0;
          opacity: 0;
          border-left: none;
          box-shadow: none;
          pointer-events: none;
        }

        .drawer-header {
          padding: 10px 14px;
          background: #1e293b;
          border-bottom: 1px solid #334155;
          display: flex;
          align-items: center;
          justify-content: space-between;
          flex-shrink: 0;
        }

        .drawer-title {
          font-size: 13px;
          font-weight: 700;
          color: #38bdf8;
          display: flex;
          align-items: center;
          gap: 6px;
          letter-spacing: 0.02em;
        }

        .close-icon-btn {
          background: transparent;
          border: none;
          color: #94a3b8;
          cursor: pointer;
          font-size: 14px;
          padding: 2px 6px;
          border-radius: 4px;
          transition: color 0.1s ease;
        }

        .close-icon-btn:hover {
          color: #f8fafc;
          background: #334155;
        }

        .tab-content {
          flex: 1;
          min-height: 0;
          overflow-y: auto;
          padding: 12px;
          display: flex;
          flex-direction: column;
        }

        .tab-content::-webkit-scrollbar {
          width: 5px;
        }
        .tab-content::-webkit-scrollbar-thumb {
          background: #334155;
          border-radius: 3px;
        }

        .pane {
          display: none;
          height: 100%;
        }

        .pane.active {
          display: block;
        }

        #pane-cypher.active {
          display: flex;
          flex-direction: column;
          flex: 1;
          min-height: 0;
          margin: -12px;
          height: calc(100% + 24px);
          overflow: hidden;
          user-select: text;
          -webkit-user-select: text;
        }

        #pane-cypher cypher-repl {
          flex: 1;
          min-height: 0;
          height: 100%;
          border: none;
          background: transparent;
        }

        #pane-cypher button,
        #pane-cypher select {
          user-select: none;
          -webkit-user-select: none;
        }
      </style>

      <div class="tab-rail" id="tabRail">
        <!-- Rendered by _renderRail() -->
      </div>

      <div class="drawer-body" id="drawerBody">
        <div class="drawer-header">
          <div class="drawer-title" id="drawerTitle">🔍 Inspector</div>
          <button class="close-icon-btn" id="closeDrawerBtn" title="Collapse Drawer">✕</button>
        </div>
        <div class="tab-content">
          <div class="pane active" id="pane-inspector">
            <inspector-tab id="inspectorTab"></inspector-tab>
          </div>
          <div class="pane" id="pane-palette">
            <palette-tab id="paletteTab"></palette-tab>
          </div>
          <div class="pane" id="pane-cypher">
            <cypher-repl id="cypherRepl"></cypher-repl>
          </div>
          <div class="pane" id="pane-level">
            <level-tab id="levelTab"></level-tab>
          </div>
        </div>
      </div>
    `;

    this.tabRailEl = this.shadowRoot.querySelector("#tabRail");
    this.drawerTitleEl = this.shadowRoot.querySelector("#drawerTitle");
    this.inspectorTab = this.shadowRoot.querySelector("#inspectorTab");
    this.paletteTab = this.shadowRoot.querySelector("#paletteTab");
    this.cypherRepl = this.shadowRoot.querySelector("#cypherRepl");
    this.levelTab = this.shadowRoot.querySelector("#levelTab");

    this._renderRail();

    this.shadowRoot.querySelector("#closeDrawerBtn").addEventListener("click", () => {
      this.collapse();
    });

    this.inspectorTab.addEventListener("run-in-repl", (e) => {
      const { cypher } = e.detail;
      if (this.cypherRepl && cypher) {
        this.cypherRepl.textarea.value = cypher;
        this.switchTab("cypher");
        this.expand();
        this.dispatchEvent(
          new CustomEvent("run-cypher", {
            detail: { cypher },
            bubbles: true,
            composed: true
          })
        );
      }
    });
  }

  _renderRail() {
    this.tabRailEl.innerHTML = "";
    TABS.forEach((t) => {
      const btn = document.createElement("button");
      btn.className = "rail-btn" + (t.id === this.activeTab && !this.isCollapsed ? " active" : "");
      btn.dataset.tab = t.id;
      btn.title = `${t.label} (Click to toggle)`;
      btn.textContent = t.icon;
      btn.addEventListener("click", () => {
        if (this.activeTab === t.id && !this.isCollapsed) {
          this.collapse();
        } else {
          this.switchTab(t.id);
          this.expand();
        }
      });
      this.tabRailEl.appendChild(btn);
    });

    const divider = document.createElement("div");
    divider.className = "rail-divider";
    this.tabRailEl.appendChild(divider);

    const collapseBtn = document.createElement("button");
    collapseBtn.className = "rail-collapse-btn";
    collapseBtn.id = "railToggleCollapse";
    collapseBtn.title = this.isCollapsed ? "Expand Studio (E)" : "Collapse Studio (C)";
    collapseBtn.textContent = this.isCollapsed ? "◀" : "▶";
    collapseBtn.addEventListener("click", () => {
      this.toggleCollapse();
    });
    this.tabRailEl.appendChild(collapseBtn);
  }

  switchTab(tabId) {
    if (!TABS.some((t) => t.id === tabId)) return;
    this.activeTab = tabId;

    const tabConfig = TABS.find((t) => t.id === tabId);
    this.drawerTitleEl.textContent = `${tabConfig.icon} ${tabConfig.label}`;

    this.shadowRoot.querySelectorAll(".pane").forEach((p) => p.classList.remove("active"));
    const activePane = this.shadowRoot.querySelector(`#pane-${tabId}`);
    if (activePane) activePane.classList.add("active");

    this._renderRail();
  }

  expand() {
    this.isCollapsed = false;
    this.removeAttribute("collapsed");
    this._renderRail();
  }

  collapse() {
    this.isCollapsed = true;
    this.setAttribute("collapsed", "");
    this._renderRail();
  }

  toggleCollapse() {
    if (this.isCollapsed) {
      this.expand();
    } else {
      this.collapse();
    }
  }

  setSelection(selection) {
    this.inspectorTab.setSelection(selection);
    // Keep Cypher tab sticky: don't auto-switch away from Cypher
    if (this.activeTab !== "cypher") {
      this.switchTab("inspector");
    }
    this.expand();
  }

  clearSelection() {
    this.inspectorTab.clearSelection();
  }

  setLevelMeta(meta) {
    this.levelTab.setLevelMeta(meta);
  }

  get repl() {
    return this.cypherRepl;
  }
}

customElements.define("studio-drawer", StudioDrawer);
