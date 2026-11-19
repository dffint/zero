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
    this.headerEl=this.shadowRoot.querySelector("#headerRow");
    this.actionsEl=this.shadowRoot.querySelector("#actionsRow");
  }
  connectedCallback(){ if(!this._initialized){ this.classList.add("empty"); this._initialized=true; } }
  setSelection(selectedNode,{nodes=[],edges=[]}){
    if(!selectedNode || selectedNode.label!=="Animal"){ this.classList.add("empty"); return; }
    const animalId=selectedNode.id;
    const props=selectedNode.props||{};
    const name=props.name||"Animal";
    const emoji=props.emoji||"🐾";
    const atGateId=props.atGate??null;
    const nodeById=new Map(nodes.map(n=>[n.id,n]));
    const inZoneEdge=edges.find(e=>e.source===animalId && e.type==="IN_ZONE");
    const currentZone=inZoneEdge?nodeById.get(inZoneEdge.target):null;
    if(!currentZone){ this.classList.add("empty"); return; }
    const wantedItems=edges.filter(e=>e.source===animalId && e.type==="WANTS").map(e=>nodeById.get(e.target)).filter(Boolean);
    if(props.escaped){ this.headerEl.innerHTML=`<span class="actor">${emoji} ${name}</span>`; this.actionsEl.innerHTML=`<span style="color:#4ade80;font-size:12px;font-weight:600;">🎉 Safely Escaped!</span>`; this.actionsEl.style.display="flex"; this.classList.remove("empty"); return; }
    if(wantedItems.length>0){ const w=wantedItems[0]; this.headerEl.innerHTML=`<span class="actor">${emoji} ${name}</span><span class="want-badge">${emoji} 💭 ${w.props?.emoji||""} ${w.props?.name||""}</span>`; this.actionsEl.style.display="none"; this.actionsEl.innerHTML=""; this.classList.remove("empty"); return; }
    const carriedItems=edges.filter(e=>e.source===animalId && e.type==="CARRIES").map(e=>nodeById.get(e.target)).filter(Boolean);
    this.headerEl.innerHTML=`<span class="actor">${emoji} ${name}</span>`;
    if(carriedItems.length===0){ this.headerEl.innerHTML+=`<span style="font-size:11px;color:#64748b;">🎒 Empty</span>`; } else { carriedItems.forEach(item=>{ const chip=document.createElement("span"); chip.className="inv-chip"; chip.innerHTML=`🎒 ${item.props?.emoji||""} ${item.props?.name} `; const btn=document.createElement("button"); btn.textContent="⬇️ Drop"; btn.title=`Drop ${item.props?.name}`; btn.addEventListener("click",()=>{ this.dispatchEvent(new CustomEvent("execute-action",{detail:{verb:"DROP",cypher:`MATCH (a:Animal)-[c:CARRIES]->(i:Item),(z:Zone) WHERE id(a)=${animalId} AND id(i)=${item.id} AND id(z)=${currentZone.id} DELETE c CREATE (i)-[:IN_ZONE]->(z);`}}));}); chip.appendChild(btn); this.headerEl.appendChild(chip); }); }
    this.actionsEl.style.display="flex";
    this.actionsEl.innerHTML="";
    const actions=[];
    if(currentZone.props?.isExit){ actions.push({verb:"ESCAPE",cssClass:"verb-escape",label:"🚪 Escape to Freedom!",cypher:`MATCH (a:Animal) WHERE id(a)=${animalId} SET a.escaped=true, a.atGate=null;`}); }
    const visitedZones = new Set();
    const connectedEdges=edges.filter(e=>e.type==="CONNECTS_TO" && (e.source===currentZone.id||e.target===currentZone.id));
    for(const conn of connectedEdges){
      const isOutgoing=conn.source===currentZone.id;
      const targetZoneId=isOutgoing?conn.target:conn.source;
      const targetZone=nodeById.get(targetZoneId);
      if(!targetZone) continue;
      const cProps=conn.props||{};
      const isLocked=cProps.locked===true;
      const reqTrait=cProps.trait||null;
      const traitOk=!reqTrait||reqTrait===props.trait;
      if(!isOutgoing && reqTrait) continue;

      if(!isLocked && traitOk){
        if(!visitedZones.has(targetZone.id)){
          visitedZones.add(targetZone.id);
          const icon=cProps.icon||"➡️";
          actions.push({verb:"TRAVERSE",label:`${icon} Move to ${targetZone.props?.name}`,cypher:`MATCH (a:Animal)-[r:IN_ZONE]->(z) WHERE id(a)=${animalId} MATCH (dest:Zone) WHERE id(dest)=${targetZone.id} SET a.atGate=null DELETE r CREATE (a)-[:IN_ZONE]->(dest);`});
        }
      } else if(isLocked && isOutgoing){
        const matchingKey=carriedItems.find(it=>it.props?.unlocks===cProps.lockType);
        const lockNoun = cProps.lockType === "pipe_valve" ? "Pipe Valve" : (cProps.lockType === "cage_lock" ? "Cage Lock" : (cProps.lockType === "security_gate" ? "Security Gate" : "Lock"));
        const lockVerb = cProps.lockType === "pipe_valve" ? "Turn" : (cProps.lockType === "security_gate" ? "Swipe" : "Unlock with");
        if(atGateId!==conn.id){
          actions.push({verb:"APPROACH_LOCK",label:`🚶 Approach ${targetZone.props?.name} ${lockNoun}`,cypher:`MATCH (a:Animal) WHERE id(a)=${animalId} SET a.atGate=${conn.id};`});
        } else if (matchingKey) {
          actions.push({verb:"UNLOCK",cssClass:"verb-unlock",label:`🔓 ${lockVerb} ${matchingKey.props?.name} (${matchingKey.props?.emoji||"🔑"})`,cypher:`MATCH (z1)-[c:CONNECTS_TO]->(z2) WHERE id(c)=${conn.id} SET c.locked=false,z2.locked=false; MATCH (a:Animal) WHERE id(a)=${animalId} SET a.atGate=null;`});
        }
      }
    }
    const entitiesInRoom=edges.filter(e=>e.target===currentZone.id && e.type==="IN_ZONE" && e.source!==animalId).map(e=>nodeById.get(e.source)).filter(Boolean);
    for(const ent of entitiesInRoom){ const entLabel=Array.isArray(ent.labels)?ent.labels[0]:ent.labels; if(entLabel==="Item"){ actions.push({verb:"TAKE",label:`✋ Pick up ${ent.props?.emoji||""} ${ent.props?.name}`,cypher:`MATCH (a:Animal),(i:Item)-[r:IN_ZONE]->(z) WHERE id(a)=${animalId} AND id(i)=${ent.id} DELETE r CREATE (a)-[:CARRIES]->(i);`}); } else if(entLabel==="Guard"){ edges.filter(e=>e.source===ent.id && e.type==="CARRIES").forEach(carryEdge=>{ const item=nodeById.get(carryEdge.target); if(!item) return; actions.push({verb:"TAKE",label:`🥷 Steal ${item.props?.emoji||""} ${item.props?.name} from ${ent.props?.name}`,cypher:`MATCH (a:Animal),(g:Guard)-[c:CARRIES]->(i:Item) WHERE id(a)=${animalId} AND id(c)=${carryEdge.id} DELETE c CREATE (a)-[:CARRIES]->(i);`}); }); } else if(entLabel==="Animal"){ edges.filter(e=>e.source===ent.id && e.type==="WANTS").forEach(wEdge=>{ const wantedItem=carriedItems.find(ci=>ci.id===wEdge.target); if(!wantedItem) return; const partnerRewardEdge=edges.find(e=>e.source===ent.id && e.type==="CARRIES"); const rewardItem=partnerRewardEdge?nodeById.get(partnerRewardEdge.target):null; actions.push({verb:"TRADE",cssClass:"verb-trade",label:rewardItem?`🤝 Give ${wantedItem.props?.emoji} to ${ent.props?.name} (Get ${rewardItem.props?.emoji})`:`🤝 Give ${wantedItem.props?.emoji} to ${ent.props?.name}`,cypher:rewardItem?`MATCH (a:Animal)-[c1:CARRIES]->(want:Item),(p:Animal)-[w:WANTS]->(want),(p)-[c2:CARRIES]->(rew:Item) WHERE id(a)=${animalId} AND id(want)=${wantedItem.id} AND id(p)=${ent.id} AND id(rew)=${rewardItem.id} DELETE c1,c2,w CREATE (p)-[:CARRIES]->(want),(a)-[:CARRIES]->(rew),(a)-[:ALLIED_WITH]->(p);`:`MATCH (a:Animal)-[c1:CARRIES]->(want:Item),(p:Animal)-[w:WANTS]->(want) WHERE id(a)=${animalId} AND id(want)=${wantedItem.id} AND id(p)=${ent.id} DELETE c1,w CREATE (p)-[:CARRIES]->(want),(a)-[:ALLIED_WITH]->(p);`}); }); } }
    if(actions.length===0){ this.actionsEl.innerHTML=`<span style="color:#94a3b8;font-size:12px;">No moves available here</span>`; } else { actions.forEach(act=>{ const btn=document.createElement("button"); btn.className=`act-btn ${act.cssClass||""}`; btn.textContent=act.label; btn.addEventListener("click",()=>{ this.dispatchEvent(new CustomEvent("execute-action",{detail:act})); }); this.actionsEl.appendChild(btn); }); }
    this.classList.remove("empty");
  }
}
customElements.define("zoo-action-dock", ZooActionDock);
