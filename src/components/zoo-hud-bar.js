export class ZooHudBar extends HTMLElement {
  constructor() {
    super();
    this.attachShadow({ mode: "open" });
    this.shadowRoot.innerHTML = `
      <style>
        :host {
          position: absolute;
          top: 14px;
          right: 14px;
          z-index: 10;
          display: flex;
          align-items: center;
          gap: 12px;
          background: rgba(15, 23, 42, 0.92);
          border: 1px solid #334155;
          border-radius: 999px;
          padding: 6px 14px;
          color: #f8fafc;
          font-family: system-ui, sans-serif;
          font-size: 12px;
          box-shadow: 0 8px 24px rgba(0, 0, 0, 0.4);
        }
        .pill {
          display: flex;
          align-items: center;
          gap: 5px;
          font-weight: 600;
        }
        .divider {
          width: 1px;
          height: 14px;
          background: #334155;
        }
        button {
          background: #1e293b;
          border: 1px solid #475569;
          color: #e2e8f0;
          border-radius: 999px;
          padding: 3px 10px;
          font-size: 11px;
          font-weight: 600;
          cursor: pointer;
        }
        button:hover {
          background: #334155;
        }
      </style>
      <div class="pill" id="escaped">🐾 Escaped: 0 / 2</div>
      <div class="divider"></div>
      <div class="pill" id="alert">🟢 Undetected</div>
      <div class="divider"></div>
      <div class="pill" id="turns">⏱ Turn 1</div>
      <button id="resetBtn">↻ Reset</button>
    `;

    this.escapedEl = this.shadowRoot.querySelector("#escaped");
    this.alertEl = this.shadowRoot.querySelector("#alert");
    this.turnsEl = this.shadowRoot.querySelector("#turns");

    this.shadowRoot.querySelector("#resetBtn").addEventListener("click", () => {
      this.dispatchEvent(new CustomEvent("reset-game"));
    });
  }

  updateState({ escaped = 0, total = 2, turns = 1, alert = false, levelTitle = '', parMoves = 0 }) {
    this.escapedEl.textContent = `🐾 Escaped: ${escaped} / ${total}`;
    if (levelTitle && parMoves) {
      this.escapedEl.textContent += ` · ${levelTitle} (Par ${parMoves})`;
    }
    this.turnsEl.textContent = `⏱ Turn ${turns}`;
    this.alertEl.textContent = alert ? "🚨 Alert!" : "🟢 Undetected";
    this.alertEl.style.color = alert ? "#f87171" : "#4ade80";
  }
}

customElements.define("zoo-hud-bar", ZooHudBar);
