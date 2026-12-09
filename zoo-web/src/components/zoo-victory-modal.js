export class ZooVictoryModal extends HTMLElement {
  constructor() {
    super();
    this.attachShadow({ mode: "open" });
    this.shadowRoot.innerHTML = `
      <style>
        :host {
          position: absolute;
          inset: 0;
          z-index: 30;
          display: flex;
          align-items: center;
          justify-content: center;
          background: rgba(2, 6, 23, 0.78);
          backdrop-filter: blur(4px);
          font-family: system-ui, sans-serif;
        }
        :host(.hidden) {
          display: none;
        }
        .card {
          position: relative;
          background: #0f172a;
          border: 2px solid #38bdf8;
          border-radius: 20px;
          padding: 28px 32px;
          text-align: center;
          color: #f8fafc;
          max-width: 380px;
          width: 90%;
          box-shadow: 0 25px 60px rgba(0, 0, 0, 0.75);
        }
        .close-btn {
          position: absolute;
          top: 12px;
          right: 14px;
          background: transparent;
          border: none;
          color: #64748b;
          font-size: 16px;
          padding: 4px 8px;
          cursor: pointer;
          border-radius: 6px;
          transition: all 0.15s ease;
        }
        .close-btn:hover {
          color: #f8fafc;
          background: #1e293b;
        }
        .stars {
          font-size: 40px;
          letter-spacing: 6px;
          margin-bottom: 8px;
        }
        h2 {
          margin: 0 0 6px;
          font-size: 20px;
          color: #38bdf8;
        }
        p {
          margin: 0 0 20px;
          font-size: 13px;
          color: #94a3b8;
        }
        .actions {
          display: flex;
          gap: 10px;
          justify-content: center;
        }
        button {
          padding: 10px 16px;
          border-radius: 10px;
          font-size: 13px;
          font-weight: 700;
          cursor: pointer;
          border: 1px solid #334155;
          background: #1e293b;
          color: #e2e8f0;
        }
        button.primary {
          background: #16a34a;
          border-color: #4ade80;
          color: #ffffff;
        }
        button:hover {
          filter: brightness(1.1);
        }
      </style>
      <div class="card">
        <button class="close-btn" id="closeBtn" title="Inspect Board (Esc)">✕</button>
        <div class="stars" id="stars">⭐⭐⭐</div>
        <h2 id="title">Zoo Breakout Complete!</h2>
        <p id="summary">Escaped in 7 moves (Par: 7)</p>
        <div class="actions">
          <button id="replayBtn">↻ Replay Level</button>
          <button class="primary" id="nextBtn">Next Level ▶</button>
        </div>
      </div>
    `;

    this.starsEl = this.shadowRoot.querySelector("#stars");
    this.titleEl = this.shadowRoot.querySelector("#title");
    this.summaryEl = this.shadowRoot.querySelector("#summary");
    this.nextBtn = this.shadowRoot.querySelector("#nextBtn");

    const dismissModal = () => {
      this.classList.add("hidden");
      this.dispatchEvent(new CustomEvent("inspect-board"));
    };

    this.shadowRoot.querySelector("#closeBtn")?.addEventListener("click", dismissModal);

    this.shadowRoot.querySelector("#replayBtn")?.addEventListener("click", () => {
      this.classList.add("hidden");
      this.dispatchEvent(new CustomEvent("replay-level"));
    });

    this.nextBtn.addEventListener("click", () => {
      this.classList.add("hidden");
      this.dispatchEvent(new CustomEvent("next-level"));
    });
  }

  connectedCallback() {
    if (!this._initialized) {
      this.classList.add("hidden");
      this._initialized = true;
    }
  }

  show({ levelTitle, movesUsed, parMoves, stars, hasNextLevel }) {
    const filled = "⭐".repeat(stars);
    const empty = "☆".repeat(3 - stars);
    this.starsEl.textContent = filled + empty;
    this.titleEl.textContent = `${levelTitle} Cleared!`;
    this.summaryEl.textContent = `Completed in ${movesUsed} moves (3-Star Par: ≤ ${parMoves})`;
    this.nextBtn.style.display = hasNextLevel ? "inline-block" : "none";
    this.classList.remove("hidden");
  }
}

customElements.define("zoo-victory-modal", ZooVictoryModal);
