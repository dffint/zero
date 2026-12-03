import { ActionResolver } from "../core/action-resolver.js";

export class ZooActionDock extends HTMLElement {
  constructor() {
    super();
    this.attachShadow({ mode: "open" });
    this.shadowRoot.innerHTML = `
      <style>
        :host { position: absolute; bottom: 46px; left: 50%; transform: translateX(-50%); z-index: 15; display: flex; flex-direction: column; gap: 8px; background: rgba(15,23,42,0.96); border: 1px solid #38bdf8; border-radius: 16px; padding: 10px 14px; box-shadow: 0 14px 36px rgba(0,0,0,0.7); font-family: system-ui, sans-serif; max-width: 92%; }
        :host(.empty){ display:none; }
        .header-row{ display:flex; align-items:center; gap:10px; padding-bottom:6px; border-bottom:1px solid #1e293b; flex-wrap:wrap; }
        .actor{ font-size:16px; font-weight:700; color:#f8fafc; white-space:nowrap; }
        .inv-chip{ display:inline-flex; align-items:center; gap:6px; background:#1e293b; border:1px solid #38bdf8; color:#e0f2fe; border-radius:999px; padding:4px 12px; font-size:14px; font-weight:600; }
        .inv-chip button{ background:#334155; border:none; color:#fca5a5; border-radius:999px; padding:2px 8px; font-size:12px; font-weight:700; cursor:pointer; }
        .inv-chip button:hover{ background:#ef4444; color:#ffffff; }
        .want-badge{ display:inline-flex; align-items:center; gap:8px; background:rgba(126,34,206,0.35); border:1.5px solid #c084fc; color:#ffffff; border-radius:999px; padding:6px 16px; font-size:22px; line-height:1.1; letter-spacing:2px; box-shadow:0 4px 14px rgba(168,85,247,0.3); }
        .actions-row{ display:flex; align-items:center; gap:8px; flex-wrap:wrap; }
        button.act-btn{ background:#0284c7; border:1px solid #38bdf8; color:#ffffff; border-radius:10px; padding:9px 14px; font-size:14px; font-weight:600; cursor:pointer; transition:transform 0.1s ease, background 0.15s ease; white-space:nowrap; }
        button.act-btn:hover{ background:#0369a1; transform:translateY(-1px); }
        button.verb-trade{ background:#7c3aed; border-color:#a78bfa; }
        button.verb-unlock{ background:#d97706; border-color:#fbbf24; }
        button.verb-escape{ background:#16a34a; border-color:#4ade80; }
      </style>
      <div class="header-row" id="headerRow"></div>
      <div class="actions-row" id="actionsRow"></div>
    `;
    this.headerEl = this.shadowRoot.querySelector("#headerRow");
    this.actionsEl = this.shadowRoot.querySelector("#actionsRow");
  }

  connectedCallback() {
    if (!this._initialized) {
      this.classList.add("empty");
      this._initialized = true;
    }
  }

  setSelection(selectedNode, { nodes = [], edges = [] }) {
    if (!selectedNode || selectedNode.label !== "Animal") {
      this.classList.add("empty");
      return;
    }

    const resolution = ActionResolver.resolve(selectedNode, { nodes, edges });
    const props = selectedNode.props || {};
    const name = props.name || "Animal";
    const emoji = props.emoji || "🐾";

    if (!resolution.currentZone) {
      this.classList.add("empty");
      return;
    }

    if (resolution.isEscaped) {
      this.headerEl.innerHTML = `<span class="actor">${emoji} ${name}</span>`;
      this.actionsEl.innerHTML = `<span style="color:#4ade80;font-size:12px;font-weight:600;">🎉 Safely Escaped!</span>`;
      this.actionsEl.style.display = "flex";
      this.classList.remove("empty");
      return;
    }

    if (resolution.isBlocked) {
      const w = resolution.wantedItems[0];
      this.headerEl.innerHTML = `<span class="actor">${emoji} ${name}</span><span class="want-badge">${emoji} 💭 ${w.props?.emoji || ""} ${w.props?.name || ""}</span>`;
      this.actionsEl.style.display = "none";
      this.actionsEl.innerHTML = "";
      this.classList.remove("empty");
      return;
    }

    this.headerEl.innerHTML = `<span class="actor">${emoji} ${name}</span>`;
    if (resolution.carriedItems.length === 0) {
      this.headerEl.innerHTML += `<span style="font-size:11px;color:#64748b;">🎒 Empty</span>`;
    } else {
      resolution.dropActions.forEach((dropAct) => {
        const chip = document.createElement("span");
        chip.className = "inv-chip";
        chip.innerHTML = `🎒 ${dropAct.itemEmoji} ${dropAct.itemName} `;
        if (dropAct.cypher) {
          const btn = document.createElement("button");
          btn.textContent = "⬇️ Drop";
          btn.title = `Drop ${dropAct.itemName}`;
          btn.addEventListener("click", () => {
            this.dispatchEvent(new CustomEvent("execute-action", { detail: dropAct }));
          });
          chip.appendChild(btn);
        }
        this.headerEl.appendChild(chip);
      });
    }

    this.actionsEl.style.display = "flex";
    this.actionsEl.innerHTML = "";
    if (resolution.actions.length === 0) {
      this.actionsEl.innerHTML = `<span style="color:#94a3b8;font-size:12px;">No moves available here</span>`;
    } else {
      resolution.actions.forEach(act => {
        const btn = document.createElement("button");
        btn.className = `act-btn ${act.cssClass || ""}`;
        btn.textContent = act.label;
        btn.addEventListener("click", () => {
          this.dispatchEvent(new CustomEvent("execute-action", { detail: act }));
        });
        this.actionsEl.appendChild(btn);
      });
    }
    this.classList.remove("empty");
  }
}

customElements.define("zoo-action-dock", ZooActionDock);
