import { ActionResolver } from "../core/action-resolver.js";
import { CANNED_QUOTES, ITEM_INTEL } from "../config/game-data.js";

export class ZooCommsPanel extends HTMLElement {
  constructor() {
    super();
    this.attachShadow({ mode: "open" });
    this.shadowRoot.innerHTML = `
      <style>
        :host{display:flex;flex-direction:column;height:100%;background:#0b1120;border-left:1px solid #1e293b;color:#f8fafc;font-family:system-ui,-apple-system,sans-serif;overflow:hidden}
        .header{padding:14px 16px;background:#0f172a;border-bottom:1px solid #1e293b;display:flex;align-items:center;gap:12px;flex-shrink:0}
        .avatar{width:44px;height:44px;border-radius:50%;background:#1e293b;border:2px solid #38bdf8;display:flex;align-items:center;justify-content:center;font-size:24px;flex-shrink:0}
        .header-info{display:flex;flex-direction:column;gap:2px}
        .char-name{font-size:15px;font-weight:700;color:#f8fafc}
        .char-sub{font-size:11.5px;color:#94a3b8}
        .inv-section{padding:8px 16px;background:#0f172a;border-bottom:1px solid #1e293b;display:flex;flex-wrap:wrap;align-items:center;gap:6px;flex-shrink:0}
        .inv-label{font-size:11px;font-weight:700;text-transform:uppercase;color:#64748b;margin-right:4px}
        .inv-chip{display:inline-flex;align-items:center;gap:6px;background:#1e293b;border:1px solid #38bdf8;color:#e0f2fe;border-radius:999px;padding:3px 10px;font-size:12px;font-weight:600}
        .inv-chip button{background:#334155;border:none;color:#fca5a5;border-radius:999px;padding:1px 6px;font-size:10px;font-weight:700;cursor:pointer}
        .inv-chip button:hover{background:#ef4444;color:#ffffff}
        .chat-stream{flex:1;padding:16px;overflow-y:auto;display:flex;flex-direction:column;gap:12px}
        .bubble{background:#1e293b;border:1px solid #334155;border-radius:16px 16px 16px 4px;padding:12px 14px;font-size:13.5px;line-height:1.45;color:#e2e8f0;max-width:94%;white-space:pre-line;box-shadow:0 4px 12px rgba(0,0,0,0.25)}
        .bubble.blocked{background:rgba(88,28,135,0.28);border-color:#a855f7}
        .want-hero{display:inline-flex;align-items:center;gap:8px;background:rgba(15,23,42,0.85);border:1px solid #c084fc;border-radius:999px;padding:6px 14px;font-size:22px;margin-bottom:8px}
        .inline-replies{display:flex;flex-direction:column;gap:7px;margin-top:2px;padding-left:6px;max-width:94%}
        button.reply-pill{background:#0284c7;border:1px solid #38bdf8;color:#ffffff;border-radius:12px;padding:9px 14px;font-size:13px;font-weight:600;text-align:left;cursor:pointer;transition:transform 0.1s ease,background 0.15s ease}
        button.reply-pill:hover{background:#0369a1;transform:translateX(3px)}
        button.verb-trade{background:#7c3aed;border-color:#a78bfa}
        button.verb-unlock{background:#d97706;border-color:#fbbf24}
        button.verb-escape{background:#16a34a;border-color:#4ade80}
        button.verb-getaway{
          background: linear-gradient(135deg, #f59e0b, #d97706);
          border: 1.5px solid #fbbf24;
          color: #ffffff;
          font-weight: 700;
          font-size: 13.5px;
          letter-spacing: 0.3px;
          box-shadow: 0 0 14px rgba(245, 158, 11, 0.55);
          animation: pulse-glow 2s infinite ease-in-out;
        }
        button.verb-getaway:hover{
          background: linear-gradient(135deg, #fbbf24, #b45309);
          box-shadow: 0 0 20px rgba(245, 158, 11, 0.85);
          transform: translateY(-1px) scale(1.02);
        }
        @keyframes pulse-glow {
          0%, 100% { box-shadow: 0 0 10px rgba(245, 158, 11, 0.4); }
          50% { box-shadow: 0 0 18px rgba(245, 158, 11, 0.8); }
        }
        .telemetry-bar {
          padding: 6px 10px;
          background: #020617;
          border-top: 1px solid #1e293b;
          display: flex;
          align-items: center;
          gap: 8px;
          font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
          font-size: 11px;
          flex-shrink: 0;
          overflow: hidden;
          white-space: nowrap;
          position: relative;
        }
        .telemetry-pill-group {
          display: flex;
          align-items: center;
          gap: 6px;
          flex-shrink: 0;
        }
        .telemetry-tag {
          color: #38bdf8;
          font-weight: 700;
          letter-spacing: 0.02em;
        }
        .telemetry-time {
          background: #0f172a;
          border: 1px solid #334155;
          color: #4ade80;
          border-radius: 4px;
          padding: 1px 5px;
          font-weight: 600;
        }
        .telemetry-query {
          color: #94a3b8;
          overflow: hidden;
          text-overflow: ellipsis;
          white-space: nowrap;
          flex: 1;
          cursor: text;
          user-select: text;
          -webkit-user-select: text;
          padding: 2px 4px;
          border-radius: 4px;
          transition: background 0.15s ease, color 0.15s ease;
        }
        .telemetry-query:hover {
          background: rgba(30, 41, 59, 0.6);
          color: #e2e8f0;
        }
        .telemetry-actions {
          display: flex;
          align-items: center;
          gap: 4px;
          flex-shrink: 0;
        }
        .telemetry-btn {
          background: #1e293b;
          border: 1px solid #334155;
          color: #94a3b8;
          border-radius: 4px;
          padding: 2px 6px;
          font-size: 11px;
          cursor: pointer;
          display: inline-flex;
          align-items: center;
          gap: 4px;
          transition: all 0.15s ease;
          font-family: inherit;
          line-height: 1.2;
        }
        .telemetry-btn:hover {
          background: #334155;
          color: #f8fafc;
          border-color: #475569;
        }
        .telemetry-btn.copied {
          background: #065f46;
          color: #34d399;
          border-color: #059669;
        }
        .telemetry-btn-repl {
          background: #0369a1;
          border-color: #0284c7;
          color: #ffffff;
          font-weight: 600;
        }
        .telemetry-btn-repl:hover {
          background: #0284c7;
          border-color: #38bdf8;
          color: #ffffff;
        }
        .telemetry-tray {
          background: #020617;
          border-top: 1px solid #334155;
          padding: 8px 12px;
          display: flex;
          flex-direction: column;
          gap: 6px;
          max-height: 180px;
          overflow: hidden;
          transition: max-height 0.2s ease;
        }
        .tray-header {
          display: flex;
          align-items: center;
          justify-content: space-between;
          font-size: 11px;
        }
        .tray-title {
          font-weight: 700;
          color: #38bdf8;
          display: flex;
          align-items: center;
          gap: 6px;
        }
        .tray-actions {
          display: flex;
          align-items: center;
          gap: 6px;
        }
        .tray-code {
          margin: 0;
          padding: 8px 10px;
          background: #0b1120;
          border: 1px solid #1e293b;
          border-radius: 6px;
          color: #a7f3d0;
          font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
          font-size: 11px;
          line-height: 1.4;
          overflow-y: auto;
          max-height: 120px;
          white-space: pre-wrap;
          word-break: break-word;
          user-select: text;
          -webkit-user-select: text;
        }
      </style>
      <div class="header"><div class="avatar" id="avatar">📻</div><div class="header-info"><div class="char-name" id="charName">Heist Comms</div><div class="char-sub" id="charSub">Tap any animal, item, or container on the map</div></div></div>
      <div class="inv-section" id="invSection" style="display:none"></div>
      <div class="chat-stream" id="chatStream"><div class="bubble">👋 Welcome to the breakout! Click any animal (🐒, 🐙, 🐘, 🦝), item (🥜, 🐟, 🪙), or container (🗄️, 🧊, 🎰) on the map to inspect them.</div></div>
      <div class="telemetry-tray" id="telemetryTray" style="display:none;">
        <div class="tray-header">
          <span class="tray-title">⚡ Live Cypher Telemetry</span>
          <div class="tray-actions">
            <button class="telemetry-btn" id="btnTrayCopy" title="Copy Cypher query">📋 Copy</button>
            <button class="telemetry-btn telemetry-btn-repl" id="btnTrayRepl" title="Open in Cypher REPL">💻 REPL ↗</button>
            <button class="telemetry-btn" id="btnTrayClose" title="Close telemetry tray">✕</button>
          </div>
        </div>
        <pre class="tray-code" id="trayCode">// Ready</pre>
      </div>
      <div class="telemetry-bar">
        <div class="telemetry-pill-group">
          <span class="telemetry-tag" title="In-Browser Relate Graph Database">⚡ Relate WASM</span>
          <span class="telemetry-time" id="telemetryTime">0.00ms</span>
        </div>
        <span class="telemetry-query" id="telemetryQuery" title="Click to view full Cypher telemetry">READY</span>
        <div class="telemetry-actions">
          <button class="telemetry-btn" id="btnToggleQueryTray" title="View full Cypher telemetry">🔍 View</button>
        </div>
      </div>
    `;
    this.avatarEl = this.shadowRoot.querySelector("#avatar");
    this.nameEl = this.shadowRoot.querySelector("#charName");
    this.subEl = this.shadowRoot.querySelector("#charSub");
    this.invEl = this.shadowRoot.querySelector("#invSection");
    this.streamEl = this.shadowRoot.querySelector("#chatStream");
    this.telemetryTimeEl = this.shadowRoot.querySelector("#telemetryTime");
    this.telemetryQueryEl = this.shadowRoot.querySelector("#telemetryQuery");
    this.telemetryTrayEl = this.shadowRoot.querySelector("#telemetryTray");
    this.trayCodeEl = this.shadowRoot.querySelector("#trayCode");

    this._lastCypher = "";
    this._initTelemetryEvents();
  }

  _initTelemetryEvents() {
    const btnToggle = this.shadowRoot.querySelector("#btnToggleQueryTray");
    const btnTrayCopy = this.shadowRoot.querySelector("#btnTrayCopy");
    const btnTrayRepl = this.shadowRoot.querySelector("#btnTrayRepl");
    const btnTrayClose = this.shadowRoot.querySelector("#btnTrayClose");

    btnTrayCopy?.addEventListener("click", () => this.copyCypher(btnTrayCopy));
    btnToggle?.addEventListener("click", () => this.toggleQueryTray());
    this.telemetryQueryEl?.addEventListener("click", () => this.toggleQueryTray());
    btnTrayClose?.addEventListener("click", () => this.toggleQueryTray(false));
    btnTrayRepl?.addEventListener("click", () => this.openRepl());
  }

  toggleQueryTray(forceState) {
    if (!this.telemetryTrayEl) return;
    const shouldOpen = forceState !== undefined ? forceState : (this.telemetryTrayEl.style.display === "none");
    this.telemetryTrayEl.style.display = shouldOpen ? "flex" : "none";
  }

  copyCypher(btn) {
    const text = this._lastCypher || this.telemetryQueryEl?.textContent || "";
    if (!text || text === "READY") return;
    if (navigator?.clipboard?.writeText) {
      navigator.clipboard.writeText(text).catch(() => {});
    }
    if (btn) {
      const orig = btn.textContent;
      btn.textContent = "✓ Copied!";
      btn.classList.add("copied");
      setTimeout(() => {
        btn.textContent = orig;
        btn.classList.remove("copied");
      }, 1200);
    }
  }

  openRepl() {
    const cypher = this._lastCypher || this.telemetryQueryEl?.textContent || "";
    this.dispatchEvent(new CustomEvent("open-cypher-repl", {
      bubbles: true,
      composed: true,
      detail: { cypher: (cypher === "READY" ? "" : cypher) }
    }));
  }

  setCypherTelemetry(cypher, durationMs = 0) {
    this._lastCypher = cypher || "";
    if (this.telemetryTimeEl) {
      this.telemetryTimeEl.textContent = `${Number(durationMs).toFixed(2)}ms`;
    }
    if (this.telemetryQueryEl) {
      const clean = (cypher || "").replace(/\s+/g, " ").trim();
      this.telemetryQueryEl.textContent = clean || "READY";
      this.telemetryQueryEl.title = cypher || "Click to view full Cypher";
    }
    if (this.trayCodeEl) {
      this.trayCodeEl.textContent = cypher || "// Ready";
    }
  }

  appendDialogue(text, isBlocked = false) {
    const div = document.createElement("div");
    div.className = `bubble ${isBlocked ? "blocked" : ""}`;
    div.textContent = text;
    this.streamEl.appendChild(div);
    this.streamEl.scrollTop = this.streamEl.scrollHeight;
  }

  reset(levelTitle = "Heist Comms") {
    this.avatarEl.textContent = "📻";
    this.nameEl.textContent = levelTitle;
    this.subEl.textContent = "Tap any animal, item, or container on the map";
    this.invEl.style.display = "none";
    this.invEl.innerHTML = "";
    this.streamEl.innerHTML = `<div class="bubble">👋 Channel ready! Click any animal, item, or container on the map to inspect them or plan your next move.</div>`;
  }

  setSelection(selectedNode, { nodes = [], edges = [] }) {
    if (!selectedNode) return;
    const entityId = selectedNode.id;
    const props = selectedNode.props || {};
    const name = props.name || selectedNode.label;
    const emoji = props.emoji || "🐾";
    const species = props.species || selectedNode.label;
    const trait = props.trait || null;
    const nodeById = new Map(nodes.map(n => [n.id, n]));
    const inZoneEdge = edges.find(e => e.source === entityId && e.type === "IN_ZONE");
    const currentZone = inZoneEdge ? nodeById.get(inZoneEdge.target) : null;
    const zoneName = currentZone?.props?.name || "In Inventory";

    this.avatarEl.textContent = emoji;
    this.nameEl.textContent = name;
    this.subEl.textContent = `${species}${trait ? ` · ${trait}` : ""} · 📍 ${zoneName}`;

    const carriedItems = edges.filter(e => e.source === entityId && e.type === "CARRIES").map(e => nodeById.get(e.target)).filter(Boolean);
    const nodeLabel = Array.isArray(selectedNode.labels) ? selectedNode.labels[0] : (selectedNode.label || selectedNode.labels);

    if (nodeLabel === "Zone") {
      const isExit = Boolean(props.isExit);
      const zoneEmoji = props.emoji || (isExit ? "🚪" : "📍");
      this.avatarEl.textContent = zoneEmoji;
      this.nameEl.textContent = name;
      this.subEl.textContent = isExit ? "🎯 Extraction Point · Exit Zone" : "Facility Sector · Chamber";

      // Items & Containers on floor of this zone
      const floorEntities = edges
        .filter((e) => e.target === entityId && e.type === "IN_ZONE")
        .map((e) => nodeById.get(e.source))
        .filter(Boolean);

      const floorItems = floorEntities.filter((n) => {
        const l = Array.isArray(n.labels) ? n.labels[0] : n.label;
        return l === "Item";
      });

      const floorContainers = floorEntities.filter((n) => {
        const l = Array.isArray(n.labels) ? n.labels[0] : n.label;
        return l === "Container";
      });

      if (floorItems.length > 0 || floorContainers.length > 0) {
        this.invEl.style.display = "flex";
        const itemChips = floorItems.map((item) =>
          `<span class="inv-chip">${item.props?.emoji || "📦"} ${item.props?.name || "Item"}</span>`
        );
        const containerChips = floorContainers.map((cont) => {
          const isLocked = cont.props?.locked !== false;
          return `<span class="inv-chip">${cont.props?.emoji || "🗄️"} ${cont.props?.name || "Container"} ${isLocked ? "🔒" : "🔓"}</span>`;
        });
        this.invEl.innerHTML = `<span class="inv-label">Floor:</span>` + [...itemChips, ...containerChips].join("");
      } else {
        this.invEl.style.display = "none";
        this.invEl.innerHTML = "";
      }

      this.streamEl.innerHTML = "";

      // 1. Overview
      if (isExit) {
        this.appendDialogue(`🚪 Facility Extraction Point\nAll squad members must navigate here through unlocked passageways to trigger ESCAPE to freedom!`, true);
      } else {
        this.appendDialogue(`📍 Sector Overview: ${zoneEmoji} ${name}\nFacility chamber scan active. Local occupants and connecting passageways detailed below.`);
      }

      // 2. Animals in this zone
      const animalsInZone = floorEntities.filter((n) => {
        const l = Array.isArray(n.labels) ? n.labels[0] : n.label;
        return l === "Animal";
      });

      if (animalsInZone.length > 0) {
        const animalLines = animalsInZone.map((a) => {
          const carried = edges
            .filter((e) => e.source === a.id && e.type === "CARRIES")
            .map((e) => nodeById.get(e.target))
            .filter(Boolean);
          const carriedStr = carried.length > 0 ? ` (carrying ${carried.map((i) => `${i.props?.emoji || ""} ${i.props?.name}`).join(", ")})` : "";
          const wanted = edges
            .filter((e) => e.source === a.id && e.type === "WANTS")
            .map((e) => nodeById.get(e.target))
            .filter(Boolean);
          const wantsStr = wanted.length > 0 ? ` ⚠️ Wants: ${wanted.map((w) => `${w.props?.emoji || ""} ${w.props?.name}`).join(", ")}` : "";
          return `${a.props?.emoji || "🐾"} ${a.props?.name} [${a.props?.trait || "squad"}]${carriedStr}${wantsStr}`;
        });
        this.appendDialogue(`🐾 Squad in Sector:\n• ${animalLines.join("\n• ")}`);
      } else {
        this.appendDialogue(`🐾 Squad in Sector:\n• (No animals currently in this sector)`);
      }

      // 3. Connecting Pathways
      const conns = edges.filter(
        (e) => e.type === "CONNECTS_TO" && (e.source === entityId || e.target === entityId)
      );

      if (conns.length > 0) {
        const routeLines = conns.map((conn) => {
          const otherId = conn.source === entityId ? conn.target : conn.source;
          const other = nodeById.get(otherId);
          const otherName = other?.props?.name || "Zone";
          const cp = conn.props || {};
          const isLocked = cp.locked === true;
          const icon = cp.icon || "➡️";

          let statusDesc = isLocked ? `🔒 Locked (${cp.lockType || "Gate"})` : "🔓 Open";
          if (isLocked && cp.lockType) {
            const keyItem = nodes.find((n) => n.props?.unlocks === cp.lockType);
            if (keyItem) {
              const carrierEdge = edges.find((e) => e.target === keyItem.id && e.type === "CARRIES");
              const carrierNode = carrierEdge ? nodeById.get(carrierEdge.source) : null;
              if (carrierNode) {
                statusDesc += ` — Key with ${carrierNode.props?.emoji || ""} ${carrierNode.props?.name}`;
              } else {
                const zoneEdge = edges.find((e) => e.target === keyItem.id && e.type === "IN_ZONE");
                const zoneNode = zoneEdge ? nodeById.get(zoneEdge.target) : null;
                if (zoneNode) {
                  statusDesc += ` — Key in ${zoneNode.props?.name}`;
                }
              }
            }
          }
          if (cp.trait) {
            statusDesc += ` (${cp.trait} only)`;
          }

          return `• ${icon} To ${otherName}: ${statusDesc}`;
        });
        this.appendDialogue(`🚪 Connecting Passageways:\n${routeLines.join("\n")}`);
      }

      // 4. Quick-select animal pills
      if (animalsInZone.length > 0) {
        const repliesContainer = document.createElement("div");
        repliesContainer.className = "inline-replies";
        animalsInZone.forEach((animal) => {
          const btn = document.createElement("button");
          btn.className = "reply-pill";
          btn.textContent = `👉 Select ${animal.props?.emoji || ""} ${animal.props?.name} (${animal.props?.trait || "squad"})`;
          btn.addEventListener("click", () => {
            this.setSelection(animal, { nodes, edges });
            this.dispatchEvent(new CustomEvent("entity-select", {
              bubbles: true,
              composed: true,
              detail: animal
            }));
          });
          repliesContainer.appendChild(btn);
        });
        this.streamEl.appendChild(repliesContainer);
      }

      return;
    }

    if (nodeLabel === "Item") {
      const intel = ITEM_INTEL[name] || ITEM_INTEL.Default;
      this.invEl.style.display = "none";
      this.streamEl.innerHTML = "";
      const wanters = edges.filter(e => e.type === "WANTS" && e.target === entityId).map(e => nodeById.get(e.source)).filter(Boolean);
      this.appendDialogue(`📦 Item Scan: ${emoji} ${name}\n• Calories: ${props.calories || intel.calories}\n• Weight: ${props.weight || intel.weight}\n• Notes: ${props.note || intel.note}`);
      if (wanters.length > 0) {
        const names = wanters.map(w => `${w.props?.emoji || "🐾"} ${w.props?.name}`).join(", ");
        this.appendDialogue(`💡 Hint: ${names} is craving this item!`, true);
      } else if (props.unlocks) {
        this.appendDialogue(`🔓 Security Clearance: Opens '${props.unlocks}' locks.`);
      }
      return;
    }

    if (nodeLabel === "Container") {
      this.invEl.style.display = carriedItems.length > 0 ? "flex" : "none";
      this.invEl.innerHTML = `<span class="inv-label">Holds:</span>` + carriedItems.map(i => `<span class="inv-chip">${i.props?.emoji || "🔑"} ${i.props?.name}</span>`).join("");
      this.streamEl.innerHTML = "";
      const lockType = props.lockType || "padlock";
      const locked = props.locked !== false;
      this.appendDialogue(`🗄️ Container Scan: ${emoji} ${name}\n• Status: ${locked ? "🔒 Locked" : "🔓 Open"}\n• Mechanism: '${lockType}'`);
      if (locked) {
        if (lockType === "safe_dial") {
          this.appendDialogue("💡 Safecracking dial: Bandit can pick this with his lockpick trait, or locate a dial combination.", true);
        } else if (lockType === "coin_slot") {
          this.appendDialogue("💡 Coin slot mechanism: Requires inserting a 🪙 Token.", true);
        } else if (lockType === "padlock" || lockType === "cage_lock") {
          this.appendDialogue("💡 Standard lock: Bandit can pick it, or unlock it with a matching key.", true);
        } else if (lockType === "heavy_grate" || lockType === "pipe_valve") {
          this.appendDialogue("💡 Heavy reinforced lock: Ellie can force it open with her heavy trait.", true);
        }
      } else {
        this.appendDialogue("✅ Container is unlocked! Any items inside have dropped into the room.");
      }
      return;
    }

    if (nodeLabel !== "Animal" && nodeLabel !== "Guard") return;

    if (nodeLabel === "Guard") {
      this.invEl.style.display = carriedItems.length > 0 ? "flex" : "none";
      this.invEl.innerHTML = `<span class="inv-label">Belt:</span>` + carriedItems.map(i => `<span class="inv-chip">${i.props?.emoji || "🔑"} ${i.props?.name}</span>`).join("");
      this.streamEl.innerHTML = "";
      this.appendDialogue(props.dialogue || CANNED_QUOTES.Guard.patrol);
      return;
    }

    // Selected node is Animal: resolve actions and status via pure ActionResolver
    const resolution = ActionResolver.resolve(selectedNode, { nodes, edges });

    this.invEl.style.display = "flex";
    this.invEl.innerHTML = `<span class="inv-label">Bag:</span>`;
    if (resolution.carriedItems.length === 0) {
      this.invEl.innerHTML += `<span style="font-size:12px;color:#64748b;">Empty</span>`;
    } else {
      resolution.dropActions.forEach((dropAct) => {
        const chip = document.createElement("span");
        chip.className = "inv-chip";
        chip.innerHTML = `${dropAct.itemEmoji} ${dropAct.itemName} `;
        if (resolution.currentZone && !resolution.isEscaped && dropAct.cypher) {
          const btn = document.createElement("button");
          btn.textContent = "⬇️ Drop";
          btn.addEventListener("click", () => {
            this.dispatchEvent(new CustomEvent("execute-action", { detail: dropAct }));
          });
          chip.appendChild(btn);
        }
        this.invEl.appendChild(chip);
      });
    }

    this.streamEl.innerHTML = "";
    if (resolution.isEscaped) {
      this.appendDialogue("🎉 Made it outside the zoo walls! Freedom!");
      return;
    }

    const quoteSet = CANNED_QUOTES[species] || CANNED_QUOTES.Default;
    if (resolution.isBlocked) {
      const w = resolution.wantedItems[0];
      const wEmoji = w.props?.emoji || "❓";
      const wName = w.props?.name || "item";
      const bubble = document.createElement("div");
      bubble.className = "bubble blocked";
      bubble.innerHTML = `<div class="want-hero">${emoji} 💭 ${wEmoji}</div><div>${props.wantDialogue || quoteSet.blocked(`${wEmoji} ${wName}`)}</div>`;
      this.streamEl.appendChild(bubble);
      return;
    }

    this.appendDialogue(props.dialogue || quoteSet.ready);

    if (resolution.actions.length > 0) {
      const repliesContainer = document.createElement("div");
      repliesContainer.className = "inline-replies";
      resolution.actions.forEach(act => {
        const btn = document.createElement("button");
        btn.className = `reply-pill ${act.cssClass || ""}`;
        btn.textContent = act.label;
        btn.addEventListener("click", () => {
          this.dispatchEvent(new CustomEvent("execute-action", { detail: act }));
        });
        repliesContainer.appendChild(btn);
      });
      this.streamEl.appendChild(repliesContainer);
    }
  }

  setBarrierSelection(barrierInfo, { nodes = [], edges = [] } = {}) {
    if (!barrierInfo) return;
    const intel = ActionResolver.inspectBarrier(barrierInfo, { nodes, edges });
    if (!intel) return;

    this.invEl.style.display = "none";
    this.streamEl.innerHTML = "";

    const sName = intel.sourceZone?.props?.name || intel.sourceZone?.name || "Zone";
    const tName = intel.targetZone?.props?.name || intel.targetZone?.name || "Zone";
    const isBidi = barrierInfo.isBidirectional !== false && !intel.trait && barrierInfo.edge?.props?.oneWay !== true;

    // Check if the selected entity is specifically a Gate / Lock Barrier
    const isLockBarrier = Boolean(barrierInfo.isGate);

    if (isLockBarrier) {
      // --- LOCK DOSSIER ---
      const icon = barrierInfo.icon || (intel.isLocked ? "🔒" : "🔓");
      this.avatarEl.textContent = icon;

      let lockTitle = "Passageway Gate";
      if (intel.lockType === "security_gate") lockTitle = "Security Gate";
      else if (intel.lockType === "pipe_valve") lockTitle = "Pipe Valve";
      else if (intel.lockType === "heavy_grate") lockTitle = "Heavy Grate";
      else if (intel.lockType === "cage_lock") lockTitle = "Cage Lock";
      else if (intel.isLocked) lockTitle = "Locked Gate";
      this.nameEl.textContent = lockTitle;

      this.subEl.textContent = intel.isLocked
        ? `🔒 Gate Barrier (Locked) · ${sName} ➔ ${tName}`
        : `🔓 Gate Barrier (Unlocked) · ${sName} ➔ ${tName}`;

      // 1. Mechanism & Requirement
      if (intel.isLocked) {
        if (intel.lockType === "pipe_valve") {
          this.appendDialogue(`🚰 Pipe Valve: Locked\nThis pipeline is sealed by a high-pressure valve. Turn with a Wrench or force open with a Heavy animal (Elephant, Gorilla).`, true);
        } else if (intel.lockType === "heavy_grate") {
          this.appendDialogue(`💥 Heavy Grate: Locked\nThis reinforced barrier blocks transit. Smash open with a Heavy animal or pry with a Crowbar.`, true);
        } else if (intel.lockType === "cage_lock") {
          this.appendDialogue(`🗝️ Cage Lock: Locked\nSecured with a tumbler lock. Pick with a Lockpick trait (Raccoon) or unlock with a matching Key.`, true);
        } else {
          const lockName = intel.lockType || "security_gate";
          this.appendDialogue(`🔒 Security Barrier: Locked (${lockName})\nThis passageway is currently sealed shut.`, true);
        }

        // 2. Keyholder Intel
        if (intel.keyItem) {
          const kEmoji = intel.keyItem.props?.emoji || "🔑";
          const kName = intel.keyItem.props?.name || "Key";
          if (intel.carrierNode) {
            const cEmoji = intel.carrierNode.props?.emoji || "🐾";
            const cName = intel.carrierNode.props?.name || "Teammate";
            this.appendDialogue(`💡 Keyholder Intel: ${kEmoji} ${kName} is carried by ${cEmoji} ${cName}. Move ${cName} here to open!`);
          } else if (intel.keyZoneNode) {
            const zName = intel.keyZoneNode.props?.name || "the zoo";
            this.appendDialogue(`📍 Key Location: ${kEmoji} ${kName} is sitting on the ground in ${zName}.`);
          }
        } else if (intel.lockType === "pipe_valve" || intel.lockType === "heavy_grate") {
          this.appendDialogue(`💡 Brute Force Intel: No key required. Position Ellie (Heavy) at this gate to smash or turn it open!`);
        } else {
          this.appendDialogue(`⚠️ Intel: No matching key found on zoo grounds.`);
        }
      } else {
        this.appendDialogue(`🔓 Passageway Unlocked: Free transit between ${sName} and ${tName}.`);
      }

      // 3. Passage Link Context
      this.appendDialogue(`🚪 Barrier Placement:\nInstalled along the route connecting ${sName} and ${tName}.`);
      return;
    }

    // --- ROUTE DOSSIER ---
    const icon = intel.trait === "aquatic" ? "🌊" : intel.trait === "climber" ? "🪜" : "🚪";
    this.avatarEl.textContent = icon;

    let routeTitle = "Corridor Passageway";
    if (intel.trait === "aquatic") routeTitle = "Water Pipe Passage";
    else if (intel.trait === "climber") routeTitle = "Climbing Vent Route";
    this.nameEl.textContent = routeTitle;

    if (isBidi) {
      this.subEl.textContent = `⇄ Two-Way Transit · ${sName} ⇄ ${tName}`;
    } else {
      this.subEl.textContent = `➔ One-Way Route · ${sName} ➔ ${tName}`;
    }

    // 1. Directionality & Route Overview
    if (isBidi) {
      this.appendDialogue(`⇄ Bidirectional Route\nSquad members can freely navigate between ${sName} and ${tName} in both directions.`);
    } else {
      this.appendDialogue(`➔ One-Way Traversal\nTransit through this route flows strictly from ${sName} to ${tName}.`);
    }

    // 2. Trait & Lock Status on this route
    if (intel.trait) {
      const traitName = intel.trait;
      const specialist = traitName === "aquatic" ? "Inky 🐙" : traitName === "climber" ? "Milo 🐒" : "specialist";
      this.appendDialogue(`🪜 Trait Required: '${traitName}'\nOnly animals with the ${traitName} trait (e.g. ${specialist}) can traverse this route.`);
    } else {
      this.appendDialogue(`🔓 Passageway Unlocked: Free transit between ${sName} and ${tName}.`);
    }

    if (intel.isLocked) {
      const lockNoun = intel.lockType === "pipe_valve" ? "Pipe Valve" : intel.lockType === "heavy_grate" ? "Heavy Grate" : intel.lockType === "cage_lock" ? "Cage Lock" : "Security Gate";
      this.appendDialogue(`🔒 Barrier Gate Active: This route has a locked ${lockNoun}. Click the Lock Tile directly to inspect the barrier mechanism.`);
    }

    // 3. Squad at Route Terminals
    const nodeById = new Map(nodes.map(n => [n.id, n]));
    const sourceAnimals = edges
      .filter(e => e.type === "IN_ZONE" && e.target === intel.sourceZone?.id)
      .map(e => nodeById.get(e.source))
      .filter(n => (Array.isArray(n?.labels) ? n.labels.includes("Animal") : n?.label === "Animal"));
    const targetAnimals = edges
      .filter(e => e.type === "IN_ZONE" && e.target === intel.targetZone?.id)
      .map(e => nodeById.get(e.source))
      .filter(n => (Array.isArray(n?.labels) ? n.labels.includes("Animal") : n?.label === "Animal"));

    if (sourceAnimals.length > 0 || targetAnimals.length > 0) {
      const sStr = sourceAnimals.length > 0 ? sourceAnimals.map(a => `${a.props?.emoji || "🐾"} ${a.props?.name}`).join(", ") : "(none)";
      const tStr = targetAnimals.length > 0 ? targetAnimals.map(a => `${a.props?.emoji || "🐾"} ${a.props?.name}`).join(", ") : "(none)";
      this.appendDialogue(`🐾 Squad at Terminals:\n• ${sName}: ${sStr}\n• ${tName}: ${tStr}`);
    }
  }
}

customElements.define("zoo-comms-panel", ZooCommsPanel);
