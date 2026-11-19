const CANNED_QUOTES = {
  Monkey: { ready: "I'm agile enough for any air vent. Where to next?", blocked: want=>`No climbing on an empty stomach! Bring me ${want} first.` },
  Octopus: { ready: "Eight arms ready. Point me at a pipe or a keycard!", blocked: want=>`Blub... I'm not budging until someone brings me ${want}.` },
  Elephant: { ready: "Heavyweight reporting in. Need something traded or moved?", blocked: want=>`I could really go for ${want} right now...` },
  Guard: { patrol: "All quiet on my watch. Nothing gets past security!" },
  Default: { ready: "Standing by for orders.", blocked: want=>`I need ${want} before I can help!` }
};
const ITEM_INTEL = {
  Peanuts: { calories: "567 kcal", weight: "0.2 kg", note: "Roasted and salted. Irresistible to pachyderms." },
  "Fresh Fish": { calories: "206 kcal", weight: "0.8 kg", note: "Freshly caught. A favorite snack for clever cephalopods." },
  Banana: { calories: "105 kcal", weight: "0.15 kg", note: "High-potassium fuel for agile vent climbers." },
  Keycard: { calories: "0 kcal", weight: "0.02 kg", note: "RFID Level-2 pass. Swipes open magnetic security gates." },
  Wrench: { calories: "0 kcal", weight: "1.4 kg", note: "Heavy steel tool built for manual pipe valves." },
  Default: { calories: "—", weight: "0.5 kg", note: "Useful item found on the zoo grounds." }
};

export class ZooCommsPanel extends HTMLElement {
  constructor(){ super(); this.attachShadow({mode:"open"});
    this.shadowRoot.innerHTML=`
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
      </style>
      <div class="header"><div class="avatar" id="avatar">📻</div><div class="header-info"><div class="char-name" id="charName">Heist Comms</div><div class="char-sub" id="charSub">Tap any animal, item, or guard on the map</div></div></div>
      <div class="inv-section" id="invSection" style="display:none"></div>
      <div class="chat-stream" id="chatStream"><div class="bubble">👋 Welcome to the breakout! Click any animal (🐒, 🐙, 🐘), item (🥜, 🐟), or guard (👮) on the map to inspect them.</div></div>
    `;
    this.avatarEl=this.shadowRoot.querySelector("#avatar"); this.nameEl=this.shadowRoot.querySelector("#charName"); this.subEl=this.shadowRoot.querySelector("#charSub"); this.invEl=this.shadowRoot.querySelector("#invSection"); this.streamEl=this.shadowRoot.querySelector("#chatStream");
  }
  appendDialogue(text,isBlocked=false){ const div=document.createElement("div"); div.className=`bubble ${isBlocked?"blocked":""}`; div.textContent=text; this.streamEl.appendChild(div); this.streamEl.scrollTop=this.streamEl.scrollHeight; }
  reset(levelTitle="Heist Comms"){ this.avatarEl.textContent="📻"; this.nameEl.textContent=levelTitle; this.subEl.textContent="Tap any animal, item, or guard on the map"; this.invEl.style.display="none"; this.invEl.innerHTML=""; this.streamEl.innerHTML=`<div class="bubble">👋 Channel ready! Click any animal, item, or guard on the map to inspect them or plan your next move.</div>`; }
  setSelection(selectedNode,{nodes=[],edges=[]}){
    if(!selectedNode) return;
    const entityId=selectedNode.id; const props=selectedNode.props||{}; const name=props.name||selectedNode.label; const emoji=props.emoji||"🐾"; const species=props.species||selectedNode.label; const trait=props.trait||null; const atGateId=props.atGate??null;
    const nodeById=new Map(nodes.map(n=>[n.id,n]));
    const inZoneEdge=edges.find(e=>e.source===entityId && e.type==="IN_ZONE"); const currentZone=inZoneEdge?nodeById.get(inZoneEdge.target):null; const zoneName=currentZone?.props?.name||"In Inventory";
    this.avatarEl.textContent=emoji; this.nameEl.textContent=name; this.subEl.textContent=`${species}${trait?` · ${trait}`:""} · 📍 ${zoneName}`;
    const carriedItems=edges.filter(e=>e.source===entityId && e.type==="CARRIES").map(e=>nodeById.get(e.target)).filter(Boolean);
    const wantedItems=edges.filter(e=>e.source===entityId && e.type==="WANTS").map(e=>nodeById.get(e.target)).filter(Boolean);
    if(selectedNode.label==="Item"){
      const intel=ITEM_INTEL[name]||ITEM_INTEL.Default; this.invEl.style.display="none"; this.streamEl.innerHTML="";
      const wanters=edges.filter(e=>e.type==="WANTS" && e.target===entityId).map(e=>nodeById.get(e.source)).filter(Boolean);
      this.appendDialogue(`📦 Item Scan: ${emoji} ${name}\n• Calories: ${props.calories||intel.calories}\n• Weight: ${props.weight||intel.weight}\n• Notes: ${props.note||intel.note}`);
      if(wanters.length>0){ const names=wanters.map(w=>`${w.props?.emoji||"🐾"} ${w.props?.name}`).join(", "); this.appendDialogue(`💡 Hint: ${names} is craving this item!`,true); }
      else if(props.unlocks){ this.appendDialogue(`🔓 Security Clearance: Opens '${props.unlocks}' locks.`); }
      return;
    }
    if(selectedNode.label!=="Animal" && selectedNode.label!=="Guard") return;
    if(selectedNode.label==="Guard"){
      this.invEl.style.display=carriedItems.length>0?"flex":"none";
      this.invEl.innerHTML=`<span class="inv-label">Belt:</span>`+carriedItems.map(i=>`<span class="inv-chip">${i.props?.emoji||"🔑"} ${i.props?.name}</span>`).join("");
      this.streamEl.innerHTML=""; this.appendDialogue(props.dialogue||CANNED_QUOTES.Guard.patrol); return;
    }
    this.invEl.style.display="flex"; this.invEl.innerHTML=`<span class="inv-label">Bag:</span>`;
    if(carriedItems.length===0){ this.invEl.innerHTML+=`<span style="font-size:12px;color:#64748b;">Empty</span>`; } else { carriedItems.forEach(item=>{ const chip=document.createElement("span"); chip.className="inv-chip"; chip.innerHTML=`${item.props?.emoji||""} ${item.props?.name} `; if(currentZone && !props.escaped){ const btn=document.createElement("button"); btn.textContent="⬇️ Drop"; btn.addEventListener("click",()=>{ this.dispatchEvent(new CustomEvent("execute-action",{detail:{verb:"DROP",cypher:`MATCH (a:Animal)-[c:CARRIES]->(i:Item),(z:Zone) WHERE id(a)=${entityId} AND id(i)=${item.id} AND id(z)=${currentZone.id} DELETE c CREATE (i)-[:IN_ZONE]->(z);`}}));}); chip.appendChild(btn);} this.invEl.appendChild(chip);});}
    this.streamEl.innerHTML="";
    if(props.escaped){ this.appendDialogue("🎉 Made it outside the zoo walls! Freedom!"); return; }
    const quoteSet=CANNED_QUOTES[species]||CANNED_QUOTES.Default;
    if(wantedItems.length>0){
      const w=wantedItems[0]; const wEmoji=w.props?.emoji||"❓"; const wName=w.props?.name||"item";
      const bubble=document.createElement("div"); bubble.className="bubble blocked"; bubble.innerHTML=`<div class="want-hero">${emoji} 💭 ${wEmoji}</div><div>${props.wantDialogue||quoteSet.blocked(`${wEmoji} ${wName}`)}</div>`; this.streamEl.appendChild(bubble); return;
    }
    this.appendDialogue(props.dialogue||quoteSet.ready);
    const actions=[];
    const exitHasLockedGate = edges.some(e=> e.type === "CONNECTS_TO" && e.props?.locked === true && (e.source === currentZone?.id || e.target === currentZone?.id));
    if(currentZone?.props?.isExit && currentZone.props?.locked !== true && !exitHasLockedGate){ actions.push({verb:"ESCAPE",cssClass:"verb-escape",label:"🚪 Escape to Freedom!",cypher:`MATCH (a:Animal) WHERE id(a)=${entityId} SET a.escaped=true, a.atGate=null;`}); }
    if(currentZone){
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
        const traitOk=!reqTrait||reqTrait===trait;
        if(!isOutgoing && reqTrait) continue;

        if(!isLocked && traitOk){
          if (!visitedZones.has(targetZone.id)) {
            visitedZones.add(targetZone.id);
            actions.push({verb:"TRAVERSE",label:`${cProps.icon||"➡️"} Move to ${targetZone.props?.name}`,cypher:`MATCH (a:Animal)-[r:IN_ZONE]->(z) WHERE id(a)=${entityId} MATCH (dest:Zone) WHERE id(dest)=${targetZone.id} SET a.atGate=null DELETE r CREATE (a)-[:IN_ZONE]->(dest);`});
          }
        } else if(isLocked && isOutgoing){
          const matchingKey=carriedItems.find(it=>it.props?.unlocks===cProps.lockType);
          const lockNoun = cProps.lockType === "pipe_valve" ? "Pipe Valve" : (cProps.lockType === "cage_lock" ? "Cage Lock" : (cProps.lockType === "security_gate" ? "Security Gate" : "Lock"));
          const lockVerb = cProps.lockType === "pipe_valve" ? "Turn" : (cProps.lockType === "security_gate" ? "Swipe" : "Unlock with");
          if(atGateId!==conn.id){
            actions.push({verb:"APPROACH_LOCK",label:`🚶 Approach ${targetZone.props?.name} ${lockNoun}`,cypher:`MATCH (a:Animal) WHERE id(a)=${entityId} SET a.atGate=${conn.id};`});
          } else if(matchingKey) {
            actions.push({verb:"UNLOCK",cssClass:"verb-unlock",label:`🔓 ${lockVerb} ${matchingKey.props?.name} (${matchingKey.props?.emoji||"🔑"})`,cypher:`MATCH (z1)-[c:CONNECTS_TO]->(z2) WHERE id(c)=${conn.id} SET c.locked=false,z2.locked=false; MATCH (a:Animal) WHERE id(a)=${entityId} SET a.atGate=null;`});
          }
        }
      }
      const entitiesInRoom=edges.filter(e=>e.target===currentZone.id && e.type==="IN_ZONE" && e.source!==entityId).map(e=>nodeById.get(e.source)).filter(Boolean);
      for(const ent of entitiesInRoom){ const entLabel=Array.isArray(ent.labels)?ent.labels[0]:ent.labels; if(entLabel==="Item"){ actions.push({verb:"TAKE",label:`✋ Pick up ${ent.props?.emoji||""} ${ent.props?.name}`,cypher:`MATCH (a:Animal),(i:Item)-[r:IN_ZONE]->(z) WHERE id(a)=${entityId} AND id(i)=${ent.id} DELETE r CREATE (a)-[:CARRIES]->(i);`}); } else if(entLabel==="Guard"){ edges.filter(e=>e.source===ent.id && e.type==="CARRIES").forEach(carryEdge=>{ const item=nodeById.get(carryEdge.target); if(!item) return; actions.push({verb:"TAKE",label:`🥷 Steal ${item.props?.emoji||""} ${item.props?.name} from ${ent.props?.name}`,cypher:`MATCH (a:Animal),(g:Guard)-[c:CARRIES]->(i:Item) WHERE id(a)=${entityId} AND id(c)=${carryEdge.id} DELETE c CREATE (a)-[:CARRIES]->(i);`}); }); } else if(entLabel==="Animal"){ edges.filter(e=>e.source===ent.id && e.type==="WANTS").forEach(wEdge=>{ const wantedItem=carriedItems.find(ci=>ci.id===wEdge.target); if(!wantedItem) return; const partnerRewardEdge=edges.find(e=>e.source===ent.id && e.type==="CARRIES"); const rewardItem=partnerRewardEdge?nodeById.get(partnerRewardEdge.target):null; actions.push({verb:"TRADE",cssClass:"verb-trade",label:rewardItem?`🤝 Give ${wantedItem.props?.emoji} to ${ent.props?.name} (Get ${rewardItem.props?.emoji})`:`🤝 Give ${wantedItem.props?.emoji} to ${ent.props?.name}`,cypher:rewardItem?`MATCH (a:Animal)-[c1:CARRIES]->(want:Item),(p:Animal)-[w:WANTS]->(want),(p)-[c2:CARRIES]->(rew:Item) WHERE id(a)=${entityId} AND id(want)=${wantedItem.id} AND id(p)=${ent.id} AND id(rew)=${rewardItem.id} DELETE c1,c2,w CREATE (p)-[:CARRIES]->(want),(a)-[:CARRIES]->(rew),(a)-[:ALLIED_WITH]->(p);`:`MATCH (a:Animal)-[c1:CARRIES]->(want:Item),(p:Animal)-[w:WANTS]->(want) WHERE id(a)=${entityId} AND id(want)=${wantedItem.id} AND id(p)=${ent.id} DELETE c1,w CREATE (p)-[:CARRIES]->(want),(a)-[:ALLIED_WITH]->(p);`}); }); } }
    }
    if(actions.length>0){ const repliesContainer=document.createElement("div"); repliesContainer.className="inline-replies"; actions.forEach(act=>{ const btn=document.createElement("button"); btn.className=`reply-pill ${act.cssClass||""}`; btn.textContent=act.label; btn.addEventListener("click",()=>{ this.dispatchEvent(new CustomEvent("execute-action",{detail:act})); }); repliesContainer.appendChild(btn); }); this.streamEl.appendChild(repliesContainer); }
  }
}
customElements.define("zoo-comms-panel", ZooCommsPanel);
