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
          max-width: 92%;
          flex-wrap: wrap;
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
        button.verb-trade { background: #7c3aed; border-color: #a78bfa; }
        button.verb-unlock { background: #d97706; border-color: #fbbf24; }
        button.verb-escape { background: #16a34a; border-color: #4ade80; }
      </style>
      <div class="actor" id="actorLabel"></div>
      <div id="buttons" style="display:flex; gap:8px; flex-wrap:wrap;"></div>
    `;

    this.actorEl = this.shadowRoot.querySelector("#actorLabel");
    this.buttonsEl = this.shadowRoot.querySelector("#buttons");
  }

  connectedCallback() {
    if (!this._initialized) {
      this.classList.add("empty");
      this._initialized = true;
    }
  }

  /**
   * Pure data-driven verb discovery from the Relate graph snapshot.
   * Zero hardcoded animal names or room checks.
   */
  setSelection(selectedNode, { nodes = [], edges = [] }) {
    if (!selectedNode || (Array.isArray(selectedNode.label) ? selectedNode.label[0] : selectedNode.label) !== "Animal") {
      this.classList.add("empty");
      return;
    }

    const animalId = selectedNode.id;
    const props = selectedNode.props || {};
    const name = props.name || "Animal";
    const emoji = props.emoji || "🐾";
    const trait = props.trait || null;

    if (props.escaped) {
      this.actorEl.textContent = `${emoji} ${name}`;
      this.buttonsEl.innerHTML = `<span style="color:#4ade80;font-size:12px;font-weight:600;">🎉 Safely Escaped!</span>`;
      this.classList.remove("empty");
      return;
    }

    const nodeById = new Map(nodes.map((n) => [n.id, n]));
    const inZoneEdge = edges.find((e) => e.source === animalId && e.type === "IN_ZONE");
    const currentZone = inZoneEdge ? nodeById.get(inZoneEdge.target) : null;

    if (!currentZone) {
      this.classList.add("empty");
      return;
    }

    const carriedItems = edges
      .filter((e) => e.source === animalId && e.type === "CARRIES")
      .map((e) => nodeById.get(e.target))
      .filter(Boolean);

    const actions = [];

    const atGateId = props.atGate ?? null;

    // ESCAPE
    if (currentZone.props?.isExit) {
      actions.push({
        verb: "ESCAPE",
        cssClass: "verb-escape",
        label: `🚪 Escape to Freedom!`,
        cypher: `
          MATCH (a:Animal) WHERE id(a) = ${animalId}
          SET a.escaped = true;
        `
      });
    }

    const connectedEdges = edges.filter(
      (e) => e.type === "CONNECTS_TO" && (e.source === currentZone.id || e.target === currentZone.id)
    );

    for (const conn of connectedEdges) {
      const isOutgoing = conn.source === currentZone.id;
      const targetZoneId = isOutgoing ? conn.target : conn.source;
      const targetZone = nodeById.get(targetZoneId);
      if (!targetZone) continue;

      const cProps = conn.props || {};
      const isLocked = cProps.locked === true;
      const reqTrait = cProps.trait || null;
      const traitOk = !reqTrait || reqTrait === trait;

      if (!isOutgoing && reqTrait) continue;

      if (!isLocked && traitOk) {
        const icon = cProps.icon || "➡️";
        actions.push({
          verb: "TRAVERSE",
          label: `${icon} Move to ${targetZone.props?.name}`,
          cypher: `
            MATCH (a:Animal)-[r:IN_ZONE]->(z) WHERE id(a) = ${animalId}
            MATCH (dest:Zone) WHERE id(dest) = ${targetZone.id}
            SET a.atGate = null
            DELETE r
            CREATE (a)-[:IN_ZONE]->(dest);
          `
        });
      } else if (isLocked) {
        if (atGateId !== conn.id) {
          actions.push({
            verb: "APPROACH_LOCK",
            label: `🚶 Walk to ${targetZone.props?.name} Lock`,
            cypher: `
              MATCH (a:Animal) WHERE id(a) = ${animalId}
              SET a.atGate = ${conn.id};
            `
          });
        } else {
          const matchingKey = carriedItems.find(
            (item) => item.props?.unlocks === cProps.lockType
          );
          if (matchingKey) {
            actions.push({
              verb: "UNLOCK",
              cssClass: "verb-unlock",
              label: `🔓 Swipe ${matchingKey.props?.name} (${matchingKey.props?.emoji || "🔑"})`,
              cypher: `
                MATCH (z1)-[c:CONNECTS_TO]->(z2) WHERE id(c) = ${conn.id}
                SET c.locked = false, z2.locked = false;
                MATCH (a:Animal) WHERE id(a) = ${animalId}
                SET a.atGate = null;
              `
            });
          }
        }
      }
    }

    // 3. VERB: TAKE (Loose items in room OR items carried by a Guard in same room)
    const entitiesInRoom = edges
      .filter((e) => e.target === currentZone.id && e.type === "IN_ZONE" && e.source !== animalId)
      .map((e) => nodeById.get(e.source))
      .filter(Boolean);

    for (const ent of entitiesInRoom) {
      const entLabel = Array.isArray(ent.labels) ? ent.labels[0] : ent.labels;

      if (entLabel === "Item") {
        actions.push({
          verb: "TAKE",
          label: `✋ Pick up ${ent.props?.emoji || ""} ${ent.props?.name}`,
          cypher: `
            MATCH (a:Animal), (i:Item)-[r:IN_ZONE]->(z)
            WHERE id(a) = ${animalId} AND id(i) = ${ent.id}
            DELETE r
            CREATE (a)-[:CARRIES]->(i);
          `
        });
      } else if (entLabel === "Guard") {
        const guardCarries = edges.filter((e) => e.source === ent.id && e.type === "CARRIES");
        for (const carryEdge of guardCarries) {
          const item = nodeById.get(carryEdge.target);
          if (!item) continue;
          actions.push({
            verb: "TAKE",
            label: `🥷 Steal ${item.props?.emoji || ""} ${item.props?.name} from ${ent.props?.name}`,
            cypher: `
              MATCH (a:Animal), (g:Guard)-[c:CARRIES]->(i:Item)
              WHERE id(a) = ${animalId} AND id(c) = ${carryEdge.id}
              DELETE c
              CREATE (a)-[:CARRIES]->(i);
            `
          });
        }
      } else if (entLabel === "Animal") {
        // 4. VERB: TRADE (Partner animal [:WANTS] an item we carry and [:CARRIES] a reward)
        const wantsEdges = edges.filter((e) => e.source === ent.id && e.type === "WANTS");
        for (const wEdge of wantsEdges) {
          const wantedItem = carriedItems.find((ci) => ci.id === wEdge.target);
          if (!wantedItem) continue;

          const partnerRewardEdge = edges.find(
            (e) => e.source === ent.id && e.type === "CARRIES"
          );
          const rewardItem = partnerRewardEdge ? nodeById.get(partnerRewardEdge.target) : null;

          actions.push({
            verb: "TRADE",
            cssClass: "verb-trade",
            label: rewardItem
              ? `🤝 Trade ${wantedItem.props?.emoji} for ${ent.props?.name}'s ${rewardItem.props?.emoji}`
              : `🤝 Give ${wantedItem.props?.emoji} to ${ent.props?.name}`,
            cypher: rewardItem
              ? `
                MATCH (a:Animal)-[c1:CARRIES]->(want:Item),
                      (p:Animal)-[c2:CARRIES]->(rew:Item)
                WHERE id(a) = ${animalId} AND id(want) = ${wantedItem.id}
                  AND id(p) = ${ent.id} AND id(rew) = ${rewardItem.id}
                DELETE c1, c2
                CREATE (p)-[:CARRIES]->(want),
                       (a)-[:CARRIES]->(rew),
                       (a)-[:ALLIED_WITH]->(p);
              `
              : `
                MATCH (a:Animal)-[c1:CARRIES]->(want:Item), (p:Animal)
                WHERE id(a) = ${animalId} AND id(want) = ${wantedItem.id} AND id(p) = ${ent.id}
                DELETE c1
                CREATE (p)-[:CARRIES]->(want), (a)-[:ALLIED_WITH]->(p);
              `
          });
        }
      }
    }

    this.actorEl.textContent = `${emoji} ${name}`;
    this.buttonsEl.innerHTML = "";

    if (actions.length === 0) {
      this.buttonsEl.innerHTML = `<span style="color:#94a3b8;font-size:12px;">No moves available here</span>`;
    } else {
      actions.forEach((act) => {
        const btn = document.createElement("button");
        if (act.cssClass) btn.classList.add(act.cssClass);
        btn.textContent = act.label;
        btn.addEventListener("click", () => {
          this.dispatchEvent(new CustomEvent("execute-action", { detail: act }));
        });
        this.buttonsEl.appendChild(btn);
      });
    }

    this.classList.remove("empty");
  }
}

customElements.define("zoo-action-dock", ZooActionDock);
