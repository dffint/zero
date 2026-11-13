export class ZooActionDock extends HTMLElement {
  constructor() {
    super();
    this.attachShadow({ mode: "open" });
    this.shadowRoot.innerHTML = `
      <style>
        :host {
          position: absolute;
          bottom: 48px;
          left: 50%;
          transform: translateX(-50%);
          z-index: 10;
          display: flex;
          align-items: center;
          gap: 8px;
          background: rgba(15, 23, 42, 0.95);
          border: 1px solid #38bdf8;
          border-radius: 14px;
          padding: 8px 12px;
          box-shadow: 0 12px 32px rgba(0, 0, 0, 0.6);
          font-family: system-ui, sans-serif;
        }
        :host(.empty) {
          display: none;
        }
        .actor {
          font-size: 13px;
          font-weight: 700;
          color: #f8fafc;
          padding-right: 8px;
          border-right: 1px solid #334155;
          white-space: nowrap;
        }
        button {
          background: #0284c7;
          border: 1px solid #38bdf8;
          color: #ffffff;
          border-radius: 8px;
          padding: 7px 12px;
          font-size: 12px;
          font-weight: 600;
          cursor: pointer;
          transition: transform 0.1s ease, background 0.15s ease;
          white-space: nowrap;
        }
        button:hover {
          background: #0369a1;
          transform: translateY(-1px);
        }
      </style>
      <div class="actor" id="actorLabel"></div>
      <div id="buttons" style="display:flex; gap:8px;"></div>
    `;

    this.actorEl = this.shadowRoot.querySelector("#actorLabel");
    this.buttonsEl = this.shadowRoot.querySelector("#buttons");
    this.classList.add("empty");
  }

  /**
   * Computes legal Cypher actions for the selected animal based on live graph edges.
   */
  setSelection(selectedNode, { nodes = [], edges = [] }) {
    if (!selectedNode || (Array.isArray(selectedNode.label) ? selectedNode.label[0] : selectedNode.label) !== "Animal") {
      this.classList.add("empty");
      return;
    }

    const animalId = selectedNode.id;
    const name = selectedNode.props?.name || "Animal";
    const emoji = selectedNode.props?.emoji || "🐾";

    // Find current zone
    const inZoneEdge = edges.find((e) => e.source === animalId && e.type === "IN_ZONE");
    const currentZone = nodes.find((n) => n.id === inZoneEdge?.target);
    const zoneName = currentZone?.props?.name || "";

    // Check if carrying keycard
    const carriesKey = edges.some((e) => e.source === animalId && e.type === "CARRIES");

    // Check gate states
    const northGate = edges.find((e) => e.type === "GATE_TO" && e.props?.gateId === "north_gate");
    const exitGate = edges.find((e) => e.type === "GATE_TO" && e.props?.gateId === "exit_gate");

    const actions = [];

    // 1. Octopus pipe infiltration from Touch Tank -> Main Plaza Fountain
    if (name === "Inky" && zoneName === "Touch Tank") {
      actions.push({
        label: "🕳️ Swim Pipe to Plaza Fountain",
        animRoute: "tank_to_plaza",
        cypher: `
          MATCH (a:Animal {name: 'Inky'})-[r:IN_ZONE]->(oldZone), (plaza:Zone {name: 'Main Plaza'})
          DELETE r
          CREATE (a)-[:IN_ZONE]->(plaza);
        `
      });
    }

    // 2. Steal Keycard when in Main Plaza next to Bob
    if (zoneName === "Main Plaza" && !carriesKey) {
      const bobHasKey = edges.some((e) => e.type === "CARRIES" && e.source !== animalId);
      if (bobHasKey) {
        actions.push({
          label: "🪪 Snatch Keycard from Bob",
          cypher: `
            MATCH (a:Animal {name: '${name}'}), (g:Guard)-[c:CARRIES]->(k:Item)
            DELETE c
            CREATE (a)-[:CARRIES]->(k);
          `
        });
      }
    }

    // 3. Unlock Gates using Keycard (via pipe valves or plaza)
    if (carriesKey && (northGate?.props?.locked !== false || exitGate?.props?.locked !== false)) {
      actions.push({
        label: "🔓 Unlock All Zoo Gates",
        animRoute: "unlock_valves",
        cypher: `
          MATCH ()-[g:GATE_TO]->(z)
          SET g.locked = false, z.locked = false
          WITH z
          MATCH (inky:Animal {name: 'Inky'}), (milo:Animal {name: 'Milo'})
          MERGE (inky)-[:ALLIED_WITH]->(milo);
        `
      });
    }

    // 4. Milo moves from unlocked Primate Enclosure -> Main Plaza
    if (zoneName === "Primate Enclosure" && northGate?.props?.locked === false) {
      actions.push({
        label: "🏃 Sneak into Main Plaza",
        animRoute: "cage_to_plaza",
        cypher: `
          MATCH (a:Animal {name: '${name}'})-[r:IN_ZONE]->(oldZone), (plaza:Zone {name: 'Main Plaza'})
          DELETE r
          CREATE (a)-[:IN_ZONE]->(plaza);
        `
      });
    }

    // 5. Dash from Main Plaza -> Service Exit when unlocked!
    if (zoneName === "Main Plaza" && exitGate?.props?.locked === false) {
      actions.push({
        label: "🚪 Dash to Service Exit!",
        animRoute: "plaza_to_exit",
        cypher: `
          MATCH (a:Animal {name: '${name}'})-[r:IN_ZONE]->(oldZone), (exit:Zone {name: 'Service Exit'})
          DELETE r
          CREATE (a)-[:IN_ZONE]->(exit);
        `
      });
    }

    if (actions.length === 0) {
      this.actorEl.textContent = `${emoji} ${name} (${zoneName || "Escaped!"})`;
      this.buttonsEl.innerHTML = `<span style="color:#94a3b8;font-size:12px;">No moves right now</span>`;
      this.classList.remove("empty");
      return;
    }

    this.actorEl.textContent = `${emoji} ${name}`;
    this.buttonsEl.innerHTML = "";
    actions.forEach((act) => {
      const btn = document.createElement("button");
      btn.textContent = act.label;
      btn.addEventListener("click", () => {
        this.dispatchEvent(new CustomEvent("execute-action", { detail: act }));
      });
      this.buttonsEl.appendChild(btn);
    });

    this.classList.remove("empty");
  }
}

customElements.define("zoo-action-dock", ZooActionDock);
