// src/components/zoo-cypher-console.js
import { parseCommand } from "../cli/macro-parser.js";
import { solveLevel } from "../core/solver.js";

/**
 * ZooCypherConsole: Standalone slide-out Cypher REPL and Live Telemetry Console.
 * Works seamlessly across both 2D Map and 3D Diorama, Graph X-Ray, and 3D Strata.
 * Provides 1-click solve trace extraction, natural animal macros, and direct Cypher queries.
 */
export class ZooCypherConsole extends HTMLElement {
  constructor() {
    super();
    this.attachShadow({ mode: "open" });

    this._history = [];
    this._historyIdx = -1;
    this._traceEntries = [];
    this._executeStatements = null;
    this._relate = null;
    this._refreshAll = null;
    this._waitForAnimations = null;
    this._setAnimSpeedMultiplier = null;
    this._getSnapshot = () => ({ nodes: [], edges: [] });
    this._heistSession = null;

    this._render();
  }

  _render() {
    this.shadowRoot.innerHTML = `
      <style>
        *, *::before, *::after {
          box-sizing: border-box;
        }

        :host {
          display: flex;
          flex-direction: column;
          width: 100%;
          flex-shrink: 0;
          position: relative;
          z-index: 95;
          user-select: none;
          transition: width 0.2s cubic-bezier(0.4, 0, 0.2, 1);
        }

        :host([compact]) {
          width: 44px;
          max-width: 44px;
        }

        .dock-bar {
          height: 38px;
          background: #020617;
          border-top: 1px solid #1e293b;
          border-left: 1px solid #1e293b;
          display: flex;
          align-items: center;
          justify-content: space-between;
          padding: 0 10px;
          font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
          font-size: 11px;
          flex-shrink: 0;
          overflow: hidden;
          transition: padding 0.2s ease;
        }

        :host([compact]) .dock-bar {
          padding: 0;
          justify-content: center;
          width: 44px;
          border-right: none;
        }

        :host([compact]) .dock-telemetry-group {
          display: none;
        }

        .dock-tag {
          color: #38bdf8;
          font-weight: 700;
          letter-spacing: 0.02em;
        }

        .dock-time {
          background: #0f172a;
          border: 1px solid #334155;
          color: #4ade80;
          border-radius: 4px;
          padding: 1px 6px;
          font-weight: 600;
        }

        .dock-repl-btn {
          background: #0369a1;
          border: 1px solid #0284c7;
          color: #ffffff;
          border-radius: 4px;
          padding: 3px 10px;
          font-size: 11px;
          font-weight: 700;
          cursor: pointer;
          display: inline-flex;
          align-items: center;
          gap: 5px;
          transition: all 0.15s ease;
          font-family: system-ui, -apple-system, sans-serif;
          line-height: 1.2;
        }

        :host([compact]) .dock-repl-btn {
          width: 34px;
          height: 30px;
          padding: 0;
          display: flex;
          align-items: center;
          justify-content: center;
          font-size: 14px;
          gap: 0;
          border-radius: 8px;
        }

        :host([compact]) .dock-repl-text {
          display: none;
        }

        .dock-repl-btn:hover {
          background: #0284c7;
          border-color: #38bdf8;
          box-shadow: 0 0 10px rgba(56, 189, 248, 0.4);
        }

        :host([open]) .dock-repl-btn,
        .dock-repl-btn.active {
          background: #0284c7;
          border-color: #38bdf8;
          box-shadow: 0 0 8px rgba(56, 189, 248, 0.5);
        }

        .console-drawer {
          position: fixed;
          right: 12px;
          bottom: 46px;
          width: 520px;
          height: 380px;
          min-width: 340px;
          min-height: 220px;
          max-width: calc(100vw - 24px);
          max-height: calc(100vh - 90px);
          background: #090e1a;
          border: 1px solid #1e293b;
          border-radius: 8px;
          box-shadow: 0 16px 45px rgba(0, 0, 0, 0.85), 0 0 0 1px rgba(56, 189, 248, 0.25);
          display: none;
          flex-direction: column;
          z-index: 999;
          font-family: system-ui, -apple-system, sans-serif;
          color: #f8fafc;
          overflow: hidden;
        }

        :host([open]) .console-drawer {
          display: flex;
          animation: console-pop 0.16s cubic-bezier(0.16, 1, 0.3, 1);
        }

        @keyframes console-pop {
          from {
            opacity: 0;
            transform: translateY(12px) scale(0.98);
          }
          to {
            opacity: 1;
            transform: translateY(0) scale(1);
          }
        }

        /* Resizer handles (anchored to bottom-right corner) */
        .resize-handle-left {
          position: absolute;
          left: 0;
          top: 0;
          bottom: 0;
          width: 6px;
          cursor: ew-resize;
          background: transparent;
          transition: background 0.15s ease;
          z-index: 10;
        }
        .resize-handle-top {
          position: absolute;
          left: 0;
          right: 0;
          top: 0;
          height: 6px;
          cursor: ns-resize;
          background: transparent;
          transition: background 0.15s ease;
          z-index: 10;
        }
        .resize-handle-corner {
          position: absolute;
          left: 0;
          top: 0;
          width: 14px;
          height: 14px;
          cursor: nwse-resize;
          background: transparent;
          transition: background 0.15s ease;
          z-index: 12;
        }
        .resize-handle-left:hover,
        .resize-handle-left.active,
        .resize-handle-top:hover,
        .resize-handle-top.active,
        .resize-handle-corner:hover,
        .resize-handle-corner.active {
          background: #38bdf8;
        }

        /* Header */
        .console-header {
          padding: 10px 14px;
          background: #0f172a;
          border-bottom: 1px solid #1e293b;
          display: flex;
          align-items: center;
          justify-content: space-between;
          flex-shrink: 0;
          gap: 8px;
        }

        .header-title-group {
          display: flex;
          align-items: center;
          gap: 8px;
          font-size: 13px;
          font-weight: 700;
          color: #f8fafc;
        }

        .status-pill {
          display: inline-flex;
          align-items: center;
          gap: 5px;
          font-size: 11px;
          font-weight: 600;
          color: #4ade80;
          background: rgba(34, 197, 94, 0.12);
          border: 1px solid rgba(34, 197, 94, 0.3);
          border-radius: 999px;
          padding: 2px 8px;
        }

        .status-dot {
          width: 6px;
          height: 6px;
          border-radius: 50%;
          background: #4ade80;
          box-shadow: 0 0 6px #4ade80;
        }

        .header-actions {
          display: flex;
          align-items: center;
          gap: 6px;
        }

        .btn-action {
          background: #1e293b;
          border: 1px solid #334155;
          color: #cbd5e1;
          border-radius: 5px;
          padding: 4px 8px;
          font-size: 11px;
          font-weight: 600;
          cursor: pointer;
          display: inline-flex;
          align-items: center;
          gap: 4px;
          transition: all 0.15s ease;
        }
        .btn-action:hover {
          background: #334155;
          color: #ffffff;
          border-color: #475569;
        }

        .btn-copy-trace {
          background: #0369a1;
          border-color: #0284c7;
          color: #ffffff;
        }
        .btn-copy-trace:hover {
          background: #0284c7;
          border-color: #38bdf8;
        }
        .btn-copy-trace.copied {
          background: #065f46;
          border-color: #059669;
          color: #34d399;
        }

        .btn-close {
          background: transparent;
          border: none;
          color: #94a3b8;
          font-size: 16px;
          font-weight: 700;
          padding: 2px 6px;
          cursor: pointer;
          border-radius: 4px;
        }
        .btn-close:hover {
          color: #ef4444;
          background: rgba(239, 68, 68, 0.15);
        }

        /* Preset Chips Bar */
        .preset-bar {
          padding: 6px 12px;
          background: #0b1120;
          border-bottom: 1px solid #1e293b;
          display: flex;
          align-items: center;
          gap: 6px;
          overflow-x: auto;
          flex-shrink: 0;
          scrollbar-width: thin;
        }
        .preset-label {
          font-size: 10px;
          font-weight: 700;
          text-transform: uppercase;
          color: #64748b;
          white-space: nowrap;
          margin-right: 2px;
        }
        .preset-chip {
          background: #1e293b;
          border: 1px solid #334155;
          color: #94a3b8;
          border-radius: 999px;
          padding: 2px 8px;
          font-size: 11px;
          font-family: ui-monospace, monospace;
          cursor: pointer;
          white-space: nowrap;
          transition: all 0.15s ease;
        }
        .preset-chip:hover {
          background: #334155;
          color: #38bdf8;
          border-color: #38bdf8;
        }
        .preset-chip.chip-gold:hover {
          color: #facc15;
          border-color: #facc15;
        }

        /* Console Log Output */
        .console-log {
          flex: 1;
          overflow-y: auto;
          padding: 12px;
          font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
          font-size: 11.5px;
          line-height: 1.45;
          display: flex;
          flex-direction: column;
          gap: 8px;
          scrollbar-width: thin;
        }

        .log-entry {
          margin: 0;
          white-space: pre-wrap;
          word-break: break-word;
          padding: 6px 10px;
          border-radius: 6px;
          border: 1px solid transparent;
        }

        .log-cmd {
          background: rgba(30, 41, 59, 0.7);
          border-color: #334155;
          color: #facc15;
          font-weight: 600;
        }

        .log-telemetry {
          background: rgba(15, 23, 42, 0.85);
          border-color: #1e293b;
          display: flex;
          flex-direction: column;
          gap: 4px;
        }

        .telemetry-meta {
          display: flex;
          align-items: center;
          justify-content: space-between;
          font-size: 10.5px;
          color: #94a3b8;
          border-bottom: 1px dashed rgba(51, 65, 85, 0.6);
          padding-bottom: 3px;
        }

        .badge-verb {
          font-weight: 700;
          padding: 1px 6px;
          border-radius: 4px;
          font-size: 10px;
          letter-spacing: 0.04em;
        }
        .verb-traverse { background: rgba(56, 189, 248, 0.18); color: #38bdf8; border: 1px solid rgba(56, 189, 248, 0.4); }
        .verb-take { background: rgba(167, 139, 250, 0.18); color: #a78bfa; border: 1px solid rgba(167, 139, 250, 0.4); }
        .verb-unlock { background: rgba(251, 191, 36, 0.18); color: #fbbf24; border: 1px solid rgba(251, 191, 36, 0.4); }
        .verb-trade { background: rgba(244, 114, 182, 0.18); color: #f472b6; border: 1px solid rgba(244, 114, 182, 0.4); }
        .verb-escape, .verb-getaway { background: rgba(74, 222, 128, 0.18); color: #4ade80; border: 1px solid rgba(74, 222, 128, 0.4); }
        .verb-default { background: rgba(148, 163, 184, 0.18); color: #94a3b8; border: 1px solid rgba(148, 163, 184, 0.4); }

        .telemetry-code {
          color: #a7f3d0;
          margin: 0;
          padding: 2px 0;
          white-space: pre-wrap;
          font-size: 11px;
          user-select: text;
        }

        .btn-copy-item {
          background: transparent;
          border: 1px solid #334155;
          color: #94a3b8;
          border-radius: 3px;
          padding: 1px 5px;
          font-size: 9.5px;
          cursor: pointer;
          font-family: inherit;
        }
        .btn-copy-item:hover {
          background: #334155;
          color: #f8fafc;
        }
        .btn-copy-item.copied {
          color: #34d399;
          border-color: #059669;
        }

        .log-result {
          background: #0d1527;
          border-color: #1e293b;
          color: #cbd5e1;
        }

        .log-error {
          background: rgba(239, 68, 68, 0.12);
          border-color: rgba(239, 68, 68, 0.4);
          color: #fca5a5;
        }

        .log-info {
          background: rgba(14, 165, 233, 0.08);
          border-color: rgba(14, 165, 233, 0.25);
          color: #7dd3fc;
        }

        /* Result Table */
        .result-table {
          width: 100%;
          border-collapse: collapse;
          font-size: 11px;
          margin-top: 4px;
        }
        .result-table th,
        .result-table td {
          border: 1px solid #334155;
          padding: 4px 6px;
          text-align: left;
        }
        .result-table th {
          background: #1e293b;
          color: #38bdf8;
          font-weight: 600;
        }
        .result-table td {
          color: #e2e8f0;
        }

        /* Input Form */
        .console-form {
          padding: 8px 12px;
          background: #0f172a;
          border-top: 1px solid #1e293b;
          display: flex;
          align-items: flex-end;
          gap: 8px;
          flex-shrink: 0;
        }

        .prompt-symbol {
          color: #38bdf8;
          font-family: ui-monospace, monospace;
          font-weight: 700;
          font-size: 13px;
          user-select: none;
          height: 32px;
          display: flex;
          align-items: center;
          justify-content: center;
          flex-shrink: 0;
          align-self: flex-start;
        }

        .console-input {
          flex: 1;
          box-sizing: border-box;
          field-sizing: content;
          background: #090e1a;
          border: 1px solid #334155;
          color: #f8fafc;
          border-radius: 6px;
          padding: 5px 10px;
          font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
          font-size: 12px;
          line-height: 20px;
          height: 32px;
          min-height: 32px;
          max-height: 130px;
          resize: none;
          outline: none;
          overflow-y: hidden;
          transition: border-color 0.15s ease, box-shadow 0.15s ease;
          scrollbar-width: thin;
        }
        .console-input:focus {
          border-color: #38bdf8;
          box-shadow: 0 0 0 2px rgba(56, 189, 248, 0.2);
        }

        .btn-run {
          background: #0284c7;
          border: 1px solid #38bdf8;
          color: #ffffff;
          border-radius: 6px;
          padding: 0 14px;
          height: 32px;
          font-size: 12px;
          font-weight: 600;
          cursor: pointer;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          transition: background 0.15s ease, transform 0.05s ease;
          flex-shrink: 0;
          align-self: flex-end;
        }
        .btn-run:hover {
          background: #0369a1;
        }
        .btn-run:active {
          transform: scale(0.98);
        }
      </style>

      <div class="dock-bar" id="dockBar">
        <div class="dock-telemetry-group">
          <span class="dock-tag">⚡ Relate WASM</span>
          <span class="dock-time" id="dockTime">0.00ms</span>
        </div>
        <button class="dock-repl-btn" id="btnDockRepl" title="Toggle Cypher REPL (~)">
          <span class="dock-repl-icon">⚡</span><span class="dock-repl-text"> REPL</span>
        </button>
      </div>

      <div class="console-drawer" id="drawer">
        <div class="resize-handle-left" id="resizeHandle" title="Drag to resize width"></div>
        <div class="resize-handle-top" id="resizeHandleTop" title="Drag to resize height"></div>
        <div class="resize-handle-corner" id="resizeHandleCorner" title="Drag to resize width and height"></div>

        <div class="console-header">
          <div class="header-title-group">
            <span>⚡ Cypher REPL</span>
            <div class="status-pill">
              <span class="status-dot"></span>
              <span>Relate WASM</span>
            </div>
          </div>
          <div class="header-actions">
            <button class="btn-action btn-copy-trace" id="btnCopyTrace" title="Copy all solve steps as clean replayable Cypher">📋 Copy Trace</button>
            <button class="btn-action" id="btnExportTrace" title="Download solve trace file">💾 Export</button>
            <button class="btn-action" id="btnClear" title="Clear console output">🗑️ Clear</button>
            <button class="btn-close" id="btnClose" title="Close console">✕</button>
          </div>
        </div>

        <div class="preset-bar">
          <span class="preset-label">Quick:</span>
          <button class="preset-chip" data-cmd=":squad">:squad</button>
          <button class="preset-chip" data-cmd=":gates">:gates</button>
          <button class="preset-chip" data-cmd=":items">:items</button>
          <button class="preset-chip chip-gold" data-cmd=":getaway">:getaway</button>
          <button class="preset-chip" data-cmd=":trace">:trace</button>
          <button class="preset-chip" data-cmd=":help">:help</button>
        </div>

        <div class="console-log" id="log"></div>

        <form class="console-form" id="form">
          <span class="prompt-symbol">zoo&gt;</span>
          <textarea
            class="console-input"
            id="input"
            rows="1"
            placeholder="Cypher (MATCH ...), macro ('milo move Savannah'), or :squad... (Shift+Enter for newline)"
            autocomplete="off"
            spellcheck="false"
          ></textarea>
          <button type="submit" class="btn-run" id="btnRun">Run</button>
        </form>
      </div>
    `;

    this._drawer = this.shadowRoot.querySelector("#drawer");
    this._logEl = this.shadowRoot.querySelector("#log");
    this._formEl = this.shadowRoot.querySelector("#form");
    this._inputEl = this.shadowRoot.querySelector("#input");
    this._btnCopyTrace = this.shadowRoot.querySelector("#btnCopyTrace");
    this._btnExportTrace = this.shadowRoot.querySelector("#btnExportTrace");
    this._btnClear = this.shadowRoot.querySelector("#btnClear");
    this._btnClose = this.shadowRoot.querySelector("#btnClose");
    this._resizeHandle = this.shadowRoot.querySelector("#resizeHandle");
    this._resizeHandleTop = this.shadowRoot.querySelector("#resizeHandleTop");
    this._resizeHandleCorner = this.shadowRoot.querySelector("#resizeHandleCorner");
    this._dockBarEl = this.shadowRoot.querySelector("#dockBar");
    this._dockTimeEl = this.shadowRoot.querySelector("#dockTime");
    this._btnDockRepl = this.shadowRoot.querySelector("#btnDockRepl");

    this._bindEvents();
    this._adjustInputHeight();
    this.appendLog(
      "⚡ RelateDB In-Browser REPL ready.\n• Available on Zoo Map (2D/3D) & Graph X-Ray (2D/3D).\n• Type ':help' for command reference, or ':trace' / 'Copy Trace' to extract your solve.",
      "info"
    );
  }

  _bindEvents() {
    this._btnDockRepl?.addEventListener("click", () => this.toggle());
    this._btnClose?.addEventListener("click", () => this.close());
    this._btnClear?.addEventListener("click", () => this.clearLog());
    this._btnCopyTrace?.addEventListener("click", () => this.copyTrace());
    this._btnExportTrace?.addEventListener("click", () => this.exportTrace());

    // Preset chips
    this.shadowRoot.querySelectorAll(".preset-chip").forEach((chip) => {
      chip.addEventListener("click", () => {
        const cmd = chip.getAttribute("data-cmd");
        if (cmd) {
          this._inputEl.value = cmd;
          this._adjustInputHeight();
          this.executeInput(cmd);
        }
      });
    });

    // Form submit
    this._formEl?.addEventListener("submit", (e) => {
      e.preventDefault();
      const val = this._inputEl.value.trim();
      if (!val) return;
      this._inputEl.value = "";
      this._adjustInputHeight();
      this.executeInput(val);
    });

    // Auto-expanding textarea height
    this._inputEl?.addEventListener("input", () => {
      this._adjustInputHeight();
    });

    // Key handling (Enter to run, Shift+Enter for newline, Up/Down for history)
    this._inputEl?.addEventListener("keydown", (e) => {
      e.stopPropagation();

      if (e.key === "Enter" && !e.shiftKey) {
        e.preventDefault();
        const val = this._inputEl.value.trim();
        if (!val) return;
        this._inputEl.value = "";
        this._adjustInputHeight();
        this.executeInput(val);
        return;
      }

      if (e.key === "ArrowUp") {
        const text = this._inputEl.value;
        const selStart = this._inputEl.selectionStart ?? 0;
        const firstLineEnd = text.indexOf("\n");
        if (firstLineEnd === -1 || selStart <= firstLineEnd) {
          if (this._history.length === 0) return;
          e.preventDefault();
          this._historyIdx = Math.max(0, this._historyIdx - 1);
          this._inputEl.value = this._history[this._historyIdx] || "";
          this._adjustInputHeight();
        }
      } else if (e.key === "ArrowDown") {
        const text = this._inputEl.value;
        const selStart = this._inputEl.selectionStart ?? 0;
        const lastLineStart = text.lastIndexOf("\n");
        if (lastLineStart === -1 || selStart > lastLineStart) {
          if (this._history.length === 0) return;
          e.preventDefault();
          this._historyIdx = Math.min(this._history.length, this._historyIdx + 1);
          this._inputEl.value = this._history[this._historyIdx] || "";
          this._adjustInputHeight();
        }
      } else if (e.key === "Escape") {
        this.close();
      }
    });

    // Resizing
    this._initResizer();
  }

  _adjustInputHeight() {
    if (!this._inputEl) return;
    if (!this._inputEl.value) {
      this._inputEl.style.height = "32px";
      this._inputEl.style.overflowY = "hidden";
      return;
    }
    // Set to 32px temporarily to measure natural scrollHeight
    this._inputEl.style.height = "32px";
    const scrollH = this._inputEl.scrollHeight || 0;
    if (scrollH > 32) {
      const nextHeight = Math.min(130, scrollH + 2);
      this._inputEl.style.height = `${nextHeight}px`;
      this._inputEl.style.overflowY = nextHeight >= 130 ? "auto" : "hidden";
    } else {
      this._inputEl.style.height = "32px";
      this._inputEl.style.overflowY = "hidden";
    }
  }

  _initResizer() {
    if (!this._drawer) return;

    let isResizing = false;
    let resizeMode = null; // "left", "top", "corner"
    let startX = 0;
    let startY = 0;
    let startWidth = 480;
    let startHeight = 380;

    const onMouseMove = (e) => {
      if (!isResizing) return;
      if (resizeMode === "left" || resizeMode === "corner") {
        const dx = startX - e.clientX;
        const newWidth = Math.min(Math.max(startWidth + dx, 340), window.innerWidth - 30);
        this._drawer.style.width = `${newWidth}px`;
      }
      if (resizeMode === "top" || resizeMode === "corner") {
        const dy = startY - e.clientY;
        const newHeight = Math.min(Math.max(startHeight + dy, 220), window.innerHeight - 80);
        this._drawer.style.height = `${newHeight}px`;
      }
    };

    const onMouseUp = () => {
      if (!isResizing) return;
      isResizing = false;
      this._resizeHandle?.classList.remove("active");
      this._resizeHandleTop?.classList.remove("active");
      this._resizeHandleCorner?.classList.remove("active");
      document.removeEventListener("mousemove", onMouseMove);
      document.removeEventListener("mouseup", onMouseUp);
    };

    const bindHandle = (el, mode) => {
      el?.addEventListener("mousedown", (e) => {
        isResizing = true;
        resizeMode = mode;
        startX = e.clientX;
        startY = e.clientY;
        const rect = this._drawer.getBoundingClientRect();
        startWidth = rect.width;
        startHeight = rect.height;
        el.classList.add("active");
        document.addEventListener("mousemove", onMouseMove);
        document.addEventListener("mouseup", onMouseUp);
        e.preventDefault();
      });
    };

    bindHandle(this._resizeHandle, "left");
    bindHandle(this._resizeHandleTop, "top");
    bindHandle(this._resizeHandleCorner, "corner");
  }

  init(options = {}) {
    this._executeStatements = options.executeStatements;
    this._relate = options.relate;
    this._refreshAll = options.refreshAll;
    this._waitForAnimations = options.waitForAnimations;
    this._setAnimSpeedMultiplier = options.setAnimSpeedMultiplier;
    this._getSnapshot = options.getSnapshot || this._getSnapshot;
    this._heistSession = options.heistSession || null;
  }

  open(prefillQuery) {
    this.setAttribute("open", "");
    this._btnDockRepl?.classList.add("active");
    if (prefillQuery && this._inputEl) {
      this._inputEl.value = prefillQuery;
      this._adjustInputHeight();
    }
    setTimeout(() => {
      try {
        this._inputEl?.focus?.();
      } catch {}
    }, 50);
    this.dispatchEvent(new CustomEvent("console-open", { bubbles: true, composed: true }));
  }

  close() {
    this.removeAttribute("open");
    this._btnDockRepl?.classList.remove("active");
    this.dispatchEvent(new CustomEvent("console-close", { bubbles: true, composed: true }));
  }

  setCypherTelemetry(cypher, durationMs = 0) {
    if (this._dockTimeEl) {
      this._dockTimeEl.textContent = `${Number(durationMs).toFixed(2)}ms`;
    }
  }

  toggle() {
    if (this.isOpen()) {
      this.close();
    } else {
      this.open();
    }
  }

  isOpen() {
    return this.hasAttribute("open");
  }

  clearLog() {
    if (this._logEl) {
      this._logEl.innerHTML = "";
    }
    this.appendLog("Console output cleared. Telemetry and REPL ready.", "info");
  }

  resetTrace() {
    this._traceEntries = [];
  }

  getTrace() {
    return [...this._traceEntries];
  }

  logTelemetry({ verb, cypher, durationMs = 0, actor = "", target = "" }) {
    this.setCypherTelemetry(cypher, durationMs);
    if (!cypher) return;

    const trimmed = cypher.trim();
    const entry = {
      step: this._traceEntries.length + 1,
      time: new Date().toLocaleTimeString(),
      verb: verb || "MUTATION",
      cypher: trimmed,
      durationMs: +(Number(durationMs) || 0).toFixed(2),
      actor,
      target
    };

    this._traceEntries.push(entry);

    // Render telemetry line
    if (!this._logEl) return;

    const div = document.createElement("div");
    div.className = "log-entry log-telemetry";

    const verbLower = (entry.verb || "").toLowerCase();
    let badgeClass = "verb-default";
    if (verbLower.includes("traverse") || verbLower.includes("move")) badgeClass = "verb-traverse";
    else if (verbLower.includes("take") || verbLower.includes("grab")) badgeClass = "verb-take";
    else if (verbLower.includes("unlock") || verbLower.includes("crack")) badgeClass = "verb-unlock";
    else if (verbLower.includes("trade")) badgeClass = "verb-trade";
    else if (verbLower.includes("escape") || verbLower.includes("getaway")) badgeClass = "verb-getaway";

    div.innerHTML = `
      <div class="telemetry-meta">
        <div style="display:flex;align-items:center;gap:6px">
          <span>${entry.time}</span>
          <span class="badge-verb ${badgeClass}">[${entry.verb}]</span>
          <span>⚡ ${entry.durationMs}ms</span>
        </div>
        <button class="btn-copy-item" title="Copy this Cypher query">Copy</button>
      </div>
      <pre class="telemetry-code">${this._escapeHtml(trimmed)}</pre>
    `;

    const copyBtn = div.querySelector(".btn-copy-item");
    copyBtn?.addEventListener("click", () => {
      this._copyToClipboard(trimmed);
      copyBtn.textContent = "✓ Copied";
      copyBtn.classList.add("copied");
      setTimeout(() => {
        copyBtn.textContent = "Copy";
        copyBtn.classList.remove("copied");
      }, 1200);
    });

    this._logEl.appendChild(div);
    this._scrollToBottom();
  }

  appendLog(text, kind = "info") {
    if (!this._logEl) return;
    const div = document.createElement("div");
    div.className = `log-entry log-${kind}`;
    div.textContent = text;
    this._logEl.appendChild(div);
    this._scrollToBottom();
  }

  async executeInput(raw) {
    const input = (raw || "").trim();
    if (!input) return;

    // Track command history
    this._history.push(input);
    this._historyIdx = this._history.length;

    // Log the user's typed command
    this.appendLog(`zoo> ${input}`, "cmd");

    // 1. Colon commands
    if (input.startsWith(":")) {
      await this._handleColonCommand(input);
      return;
    }

    // 2. Parse command via macro-parser against current snapshot
    const snapshot = this._getSnapshot() || { nodes: [], edges: [] };
    const parsed = parseCommand(input, snapshot);

    if (parsed.type === "meta") {
      await this._handleMetaCommand(parsed.action, parsed.args);
      return;
    }

    if (parsed.type === "error") {
      this.appendLog(`⚠️ ${parsed.message}`, "error");
      return;
    }

    if (parsed.type === "macro") {
      await this._runMacroAction(parsed);
      return;
    }

    if (parsed.type === "cypher") {
      await this._runCypherQuery(parsed.cypher, parsed.isInspection);
      return;
    }

    this.appendLog(`Unrecognized command: '${input}'. Type ':help' for assistance.`, "error");
  }

  async _handleColonCommand(cmd) {
    const norm = cmd.toLowerCase().trim();

    if (norm === ":help" || norm === ":h") {
      this.appendLog(
        `📚 Cypher REPL Reference:\n` +
        `• :solve [play|fast|slow|<ms>|stop] - Prove solvability, calculate par & auto-play on map\n` +
        `• :squad / :roster  - Inspect animals, locations, inventory & status\n` +
        `• :gates            - Inspect zone connections & lock requirements\n` +
        `• :items            - List all items and current carriers\n` +
        `• :getaway          - Trigger coordinated squad breakout!\n` +
        `• :trace            - Display full solve trace summary\n` +
        `• :copy             - Copy solve trace as clean runnable Cypher\n` +
        `• :export           - Download solve trace file\n` +
        `• :clear            - Clear console log\n\n` +
        `💡 Natural Macros:\n` +
        `• milo move Savannah\n` +
        `• milo take Peanuts\n` +
        `• brutus trade Fish\n` +
        `• ellie unlock Gate\n\n` +
        `⚡ Raw Cypher:\n` +
        `• MATCH (a:Animal) RETURN a.name, a.escaped\n` +
        `• MATCH (z:Zone) RETURN z.name, z.biome`,
        "info"
      );
      return;
    }

    if (norm === ":clear") {
      this.clearLog();
      return;
    }

    if (norm === ":trace") {
      this._printTraceSummary();
      return;
    }

    if (norm === ":copy") {
      this.copyTrace();
      return;
    }

    if (norm === ":export") {
      this.exportTrace();
      return;
    }

    if (norm === ":squad" || norm === ":roster") {
      await this._inspectSquad();
      return;
    }

    if (norm === ":gates") {
      await this._inspectGates();
      return;
    }

    if (norm === ":items") {
      await this._inspectItems();
      return;
    }

    if (norm === ":getaway") {
      await this._triggerGetaway();
      return;
    }

    if (norm === ":solve" || norm.startsWith(":solve ")) {
      const args = norm.replace(/^:solve\s*/, "").trim();
      await this._handleSolveCommand(args);
      return;
    }

    this.appendLog(`Unknown shortcut: '${cmd}'. Type ':help' for valid options.`, "error");
  }

  async _handleMetaCommand(action, args = "") {
    if (action === "help") {
      await this._handleColonCommand(":help");
    } else if (action === "solve") {
      await this._handleSolveCommand(args);
    } else if (action === "status" || action === "map") {
      await this._inspectSquad();
    } else {
      this.appendLog(`Command '${action}' recognized.`, "info");
    }
  }

  async _handleSolveCommand(args = "") {
    const tokens = (args || "").trim().split(/\s+/).filter(Boolean);
    const subCmd = tokens[0]?.toLowerCase() || "";

    if (subCmd === "stop") {
      this._isSolvingPlayback = false;
      if (this._setAnimSpeedMultiplier) {
        this._setAnimSpeedMultiplier(1.0);
      }
      this.appendLog("⏹ Solution playback stopped.", "info");
      return;
    }

    const isPlayback = subCmd === "run" || subCmd === "play";
    let speedMultiplier = 1.5;
    let delayMs = 250;

    if (isPlayback) {
      for (const t of tokens.slice(1)) {
        const low = t.toLowerCase();
        if (low === "fast") {
          speedMultiplier = 2.2;
          delayMs = 120;
        } else if (low === "slow") {
          speedMultiplier = 1.0;
          delayMs = 600;
        } else if (low === "normal") {
          speedMultiplier = 1.5;
          delayMs = 250;
        } else if (/^\d+$/.test(low)) {
          delayMs = Math.max(0, parseInt(low, 10));
        } else if (/^(\d+(\.\d+)?)x$/.test(low)) {
          speedMultiplier = Math.max(0.2, parseFloat(low));
        }
      }
    }

    this.appendLog("🔍 Running in-browser BFS solver across 5 game verbs...", "info");

    const snapshot = this._getSnapshot() || { nodes: [], edges: [] };
    const t0 = performance.now();
    const result = solveLevel(snapshot);
    const duration = (performance.now() - t0).toFixed(2);

    if (!result.solvable) {
      this.appendLog(
        `❌ Level is UNSOLVABLE (${duration}ms):\n` +
        `   ${result.reason}\n` +
        `   (Explored ${result.statesExplored} graph states)`,
        "error"
      );
      return;
    }

    const stepsText = result.solutionSteps
      .map((s, idx) => `  ${idx + 1}. ${s.description}`)
      .join("\n");

    this.appendLog(
      `✅ Level is SOLVABLE in ${result.parMoves} moves! (${duration}ms, ${result.statesExplored} states explored)\n\n` +
      `Optimal Solution Steps:\n${stepsText}`,
      "info"
    );

    if (isPlayback) {
      await this._playbackSolution(result.solutionSteps, { delayMs, speedMultiplier });
    } else {
      this.appendLog("💡 Type ':solve play' (or ':solve play fast' / ':solve play <delayMs>') to watch this solution execute live on the map!", "info");
    }
  }

  async _playbackSolution(steps = [], { delayMs = 250, speedMultiplier = 1.5 } = {}) {
    if (!this._executeStatements) {
      this.appendLog("Execution engine not connected.", "error");
      return;
    }

    if (steps.length === 0) {
      this.appendLog("No steps to play back.", "warn");
      return;
    }

    this._isSolvingPlayback = true;
    if (this._setAnimSpeedMultiplier) {
      this._setAnimSpeedMultiplier(speedMultiplier);
    }
    this.appendLog(`▶ Executing ${steps.length} optimal steps live on map (speed: ${speedMultiplier}x, pause: ${delayMs}ms)...`, "info");

    let completedAll = true;
    try {
      for (let i = 0; i < steps.length; i++) {
        if (!this._isSolvingPlayback) {
          this.appendLog("⏹ Playback stopped.", "warn");
          completedAll = false;
          break;
        }

        const step = steps[i];
        if (this._heistSession) {
          this._heistSession.recordMove();
        }

        const res = await this._executeStatements(step.cypher);
        this.logTelemetry({
          verb: step.verb,
          cypher: step.cypher,
          durationMs: res?.durationMs || 1,
          actor: step.actor
        });

        this.appendLog(`[${i + 1}/${steps.length}] ${step.description}`, "info");

        if (this._refreshAll) {
          await this._refreshAll();
        }

        // Await active movement animations so heroes never cut corners or leave corridor paths
        if (this._waitForAnimations) {
          await this._waitForAnimations();
        }

        // Cadence pause between moves for visual clarity
        if (i < steps.length - 1 && delayMs > 0) {
          await new Promise((r) => setTimeout(r, delayMs));
        }
      }
    } catch (err) {
      completedAll = false;
      this.appendLog(`❌ Playback step failed: ${err.message}`, "error");
    } finally {
      if (this._setAnimSpeedMultiplier) {
        this._setAnimSpeedMultiplier(1.0);
      }
      this._isSolvingPlayback = false;
    }

    if (completedAll) {
      this.appendLog(`🎉 Solution playback complete!`, "info");
    }
  }

  async _runMacroAction(parsed) {
    const { cypher, verb, animal } = parsed;
    const actorName = animal?.props?.name || "Animal";

    if (!this._executeStatements) {
      this.appendLog("Execution engine not connected.", "error");
      return;
    }

    try {
      if (this._heistSession) {
        this._heistSession.recordMove();
      }

      const res = await this._executeStatements(cypher);
      this.logTelemetry({
        verb,
        cypher,
        durationMs: res.durationMs,
        actor: actorName
      });

      this.appendLog(`✓ ${actorName} [${verb}] succeeded (${res.durationMs}ms)`, "info");

      if (this._refreshAll) {
        await this._refreshAll();
      }
    } catch (err) {
      this.appendLog(`❌ Macro failed: ${err.message}`, "error");
    }
  }

  async _runCypherQuery(cypher, isInspection) {
    if (!this._executeStatements) {
      this.appendLog("Execution engine not connected.", "error");
      return;
    }

    try {
      const res = await this._executeStatements(cypher);
      const isMutation = !isInspection && /\b(CREATE|SET|DELETE|MERGE|DETACH)\b/i.test(cypher);

      if (isMutation) {
        this.logTelemetry({
          verb: "CYPHER_MUTATION",
          cypher,
          durationMs: res.durationMs
        });
        if (this._refreshAll) {
          await this._refreshAll();
        }
      }

      if (Array.isArray(res.data) && res.data.length > 0) {
        this._renderTableResult(res.data, res.durationMs);
      } else {
        this.appendLog(`✓ Query executed in ${res.durationMs || 0}ms. (0 rows returned)`, "info");
      }
    } catch (err) {
      this.appendLog(`❌ Cypher error: ${err.message}`, "error");
    }
  }

  _renderTableResult(rows, durationMs) {
    if (!this._logEl) return;

    const div = document.createElement("div");
    div.className = "log-entry log-result";

    const keys = Object.keys(rows[0] || {});
    let tableHtml = `<div style="margin-bottom:4px;color:#38bdf8;font-size:10.5px">Query Result (${rows.length} rows, ${durationMs || 0}ms):</div>`;
    tableHtml += `<table class="result-table"><thead><tr>`;
    for (const k of keys) {
      tableHtml += `<th>${this._escapeHtml(k)}</th>`;
    }
    tableHtml += `</tr></thead><tbody>`;

    for (const r of rows) {
      tableHtml += `<tr>`;
      for (const k of keys) {
        const val = r[k];
        const disp = typeof val === "object" && val !== null ? JSON.stringify(val) : String(val ?? "");
        tableHtml += `<td>${this._escapeHtml(disp)}</td>`;
      }
      tableHtml += `</tr>`;
    }
    tableHtml += `</tbody></table>`;

    div.innerHTML = tableHtml;
    this._logEl.appendChild(div);
    this._scrollToBottom();
  }

  async _inspectSquad() {
    const snapshot = this._getSnapshot() || { nodes: [], edges: [] };
    const nodes = snapshot.nodes || [];
    const edges = snapshot.edges || [];

    const animals = nodes.filter((n) => {
      const lbls = Array.isArray(n.labels) ? n.labels : [n.label || n.labels];
      return lbls.includes("Animal");
    });

    if (animals.length === 0) {
      this.appendLog("No animals found in the current graph.", "info");
      return;
    }

    const nodeById = new Map(nodes.map((n) => [n.id, n]));

    const summary = animals.map((a) => {
      // Find zone (IN_ZONE in game graphs, AT in mock data)
      const atEdge = edges.find((e) => (e.type === "IN_ZONE" || e.type === "AT") && (e.source === a.id || e.target === a.id));
      let zoneName = "Unknown";
      if (atEdge) {
        const zoneId = atEdge.source === a.id ? atEdge.target : atEdge.source;
        zoneName = nodeById.get(zoneId)?.props?.name || `Zone #${zoneId}`;
      }

      // Find items carried
      const carryEdges = edges.filter((e) => (e.type === "CARRIES" || e.type === "HOLDS") && (e.source === a.id || e.target === a.id));
      const carriedNames = carryEdges
        .map((e) => {
          const itemId = e.source === a.id ? e.target : e.source;
          const itemNode = nodeById.get(itemId);
          if (!itemNode) return null;
          return `${itemNode.props?.emoji ? itemNode.props.emoji + " " : ""}${itemNode.props?.name || itemId}`;
        })
        .filter(Boolean);

      // Find wants / cravings
      const wantsEdges = edges.filter((e) => (e.type === "WANTS" || e.type === "CRAVES") && (e.source === a.id || e.target === a.id));
      const wantsNames = wantsEdges
        .map((e) => {
          const targetId = e.source === a.id ? e.target : e.source;
          const targetNode = nodeById.get(targetId);
          if (!targetNode) return null;
          return `${targetNode.props?.emoji ? targetNode.props.emoji + " " : ""}${targetNode.props?.name || targetId}`;
        })
        .filter(Boolean);
      const wantsDisplay = wantsNames.length > 0 ? wantsNames.join(", ") : (a.props?.craves || a.props?.wants || "None");

      return {
        Name: `${a.props?.emoji || "🐾"} ${a.props?.name}`,
        Trait: a.props?.trait || "None",
        Zone: zoneName,
        Carrying: carriedNames.length ? carriedNames.join(", ") : "(Empty)",
        Wants: wantsDisplay,
        Escaped: a.props?.escaped ? "🎉 YES" : "⏳ Active"
      };
    });

    this._renderTableResult(summary, 0);
  }

  async _inspectGates() {
    const snapshot = this._getSnapshot() || { nodes: [], edges: [] };
    const nodes = snapshot.nodes || [];
    const edges = snapshot.edges || [];
    const nodeById = new Map(nodes.map((n) => [n.id, n]));

    const connects = edges.filter((e) => e.type === "CONNECTS_TO");
    if (connects.length === 0) {
      this.appendLog("No pathways found in current graph.", "info");
      return;
    }

    const rows = connects.map((e) => {
      const srcName = nodeById.get(e.source)?.props?.name || `Zone #${e.source}`;
      const tgtName = nodeById.get(e.target)?.props?.name || `Zone #${e.target}`;
      return {
        From: srcName,
        To: tgtName,
        Locked: e.props?.locked ? `🔒 ${e.props?.lockType || "Key"}` : "🔓 Open",
        TraitReq: e.props?.trait || "None"
      };
    });

    this._renderTableResult(rows, 0);
  }

  async _inspectItems() {
    const snapshot = this._getSnapshot() || { nodes: [], edges: [] };
    const nodes = snapshot.nodes || [];
    const edges = snapshot.edges || [];
    const nodeById = new Map(nodes.map((n) => [n.id, n]));

    const items = nodes.filter((n) => {
      const lbls = Array.isArray(n.labels) ? n.labels : [n.label || n.labels];
      return lbls.includes("Item") || lbls.includes("Container");
    });

    if (items.length === 0) {
      this.appendLog("No items or containers on map.", "info");
      return;
    }

    const rows = items.map((item) => {
      const isContainer = (item.labels || []).includes("Container");
      let holder = "Floor";

      const carryEdge = edges.find((e) => (e.type === "CARRIES" || e.type === "HOLDS") && (e.source === item.id || e.target === item.id));
      if (carryEdge) {
        const holderId = carryEdge.source === item.id ? carryEdge.target : carryEdge.source;
        const holderNode = nodeById.get(holderId);
        holder = `${holderNode?.props?.emoji ? holderNode.props.emoji + " " : "🐾 "}${holderNode?.props?.name || holderId}`;
      } else {
        const atEdge = edges.find((e) => (e.type === "IN_ZONE" || e.type === "AT") && (e.source === item.id || e.target === item.id));
        if (atEdge) {
          const locId = atEdge.source === item.id ? atEdge.target : atEdge.source;
          const locNode = nodeById.get(locId);
          holder = `📍 ${locNode?.props?.name || locId}`;
        }
      }

      return {
        Item: `${item.props?.emoji || "📦"} ${item.props?.name}`,
        Type: isContainer ? "Container" : "Item",
        Status: isContainer ? (item.props?.locked ? "🔒 Locked" : "🔓 Opened") : "Free",
        Location: holder
      };
    });

    this._renderTableResult(rows, 0);
  }

  async _triggerGetaway() {
    const snapshot = this._getSnapshot() || { nodes: [], edges: [] };
    const nodes = snapshot.nodes || [];
    const animals = nodes.filter((n) => {
      const lbls = Array.isArray(n.labels) ? n.labels : [n.label || n.labels];
      return lbls.includes("Animal");
    });

    const activeAnimals = animals.filter((a) => !a.props?.escaped);
    if (activeAnimals.length === 0) {
      this.appendLog("All animals have already escaped! 🎉", "info");
      return;
    }

    const cypher = `MATCH (a:Animal) SET a.escaped = true RETURN count(a) AS escapedCount;`;
    await this._runCypherQuery(cypher, false);
    this.appendLog("🚨 ALL CLEAR! THE SQUAD BREAKS OUT TOGETHER! RUSH THE EXIT! 🏁", "info");
  }

  _printTraceSummary() {
    if (this._traceEntries.length === 0) {
      this.appendLog("No solve moves recorded yet in this session.", "info");
      return;
    }

    let summary = `📋 Solve Trace (${this._traceEntries.length} steps):\n`;
    this._traceEntries.forEach((t) => {
      summary += `  ${t.step}. [${t.verb}] (${t.durationMs}ms) ${t.actor ? `${t.actor}: ` : ""}${t.cypher.replace(/\s+/g, " ").slice(0, 70)}...\n`;
    });
    summary += `\nClick '📋 Copy Trace' in the header to copy the full replay script!`;
    this.appendLog(summary, "info");
  }

  getTraceScript() {
    const lines = [
      `// ==========================================`,
      `// Zoo Breakout Solve Trace`,
      `// Total Steps: ${this._traceEntries.length}`,
      `// Exported: ${new Date().toISOString()}`,
      `// ==========================================\n`
    ];

    this._traceEntries.forEach((t) => {
      lines.push(`// Step ${t.step}: [${t.verb}] (${t.durationMs}ms)${t.actor ? ` - ${t.actor}` : ""}`);
      let stmt = t.cypher.trim();
      if (!stmt.endsWith(";")) stmt += ";";
      lines.push(`${stmt}\n`);
    });

    return lines.join("\n");
  }

  copyTrace() {
    const script = this.getTraceScript();
    if (!this._traceEntries.length) {
      this.appendLog("No solve moves recorded yet.", "info");
      return;
    }

    this._copyToClipboard(script);
    if (this._btnCopyTrace) {
      const orig = this._btnCopyTrace.textContent;
      this._btnCopyTrace.textContent = "✓ Copied!";
      this._btnCopyTrace.classList.add("copied");
      setTimeout(() => {
        this._btnCopyTrace.textContent = orig;
        this._btnCopyTrace.classList.remove("copied");
      }, 1500);
    }
    this.appendLog(`✓ Copied ${this._traceEntries.length} solve steps to clipboard as replayable Cypher!`, "info");
  }

  exportTrace() {
    const script = this.getTraceScript();
    const blob = new Blob([script], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `zoo-solve-trace-${Date.now()}.cypher`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    this.appendLog(`💾 Exported solve trace file with ${this._traceEntries.length} steps.`, "info");
  }

  _copyToClipboard(text) {
    if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(text).catch(() => {});
    }
  }

  _escapeHtml(str) {
    return String(str ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#039;");
  }

  _scrollToBottom() {
    if (this._logEl) {
      this._logEl.scrollTop = this._logEl.scrollHeight;
    }
  }
}

if (typeof customElements !== "undefined" && !customElements.get?.("zoo-cypher-console")) {
  customElements.define("zoo-cypher-console", ZooCypherConsole);
}
