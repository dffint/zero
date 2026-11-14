const TILE_SIZE = 46;
const COLS = 22;
const ROWS = 15;

const BIOME_PALETTES = {
  grass: { colors: ["#15803d", "#166534", "#14532d"], decor: "🌱" },
  water: { colors: ["#0284c7", "#0369a1", "#075985"], decor: "🫧" },
  sand:  { colors: ["#b45309", "#92400e", "#a16207"], decor: "🌵" },
  ice:   { colors: ["#38bdf8", "#7dd3fc", "#0ea5e9"], decor: "❄️" },
  plaza: { colors: ["#475569", "#334155", "#3f4c5e"], decor: null },
  metal: { colors: ["#374151", "#1f2937", "#4b5563"], decor: "⚙️" },
  exit:  { colors: ["#7c2d12", "#9a3412", "#78350f"], decor: null },
  ground:{ colors: ["#0b1120", "#0f172a"], decor: null }
};

const SECTOR_SLOTS = [
  { c0: 1,  r0: 1,  w: 3, h: 3 },
  { c0: 1,  r0: 10, w: 3, h: 3 },
  { c0: 7,  r0: 1,  w: 3, h: 3 },
  { c0: 7,  r0: 10, w: 3, h: 3 },
  { c0: 13, r0: 1,  w: 3, h: 3 },
  { c0: 13, r0: 10, w: 3, h: 3 },
  { c0: 18, r0: 1,  w: 3, h: 3 },
  { c0: 18, r0: 5,  w: 3, h: 4 }
];

export class ZooViewport extends HTMLElement {
  constructor() {
    super();
    this.attachShadow({ mode: "open" });

    this.nodes = [];
    this.edges = [];
    this.selectedAnimalId = null;
    this.hoveredZone = null;
    this.emojiCache = new Map();
    this.zoneRects = new Map();
    this.lastAnimalZones = new Map();
    this.terrainGrid = this._createBaseGroundGrid();

    this.visualPositions = new Map();
    this.waypointQueues = new Map();

    this.shadowRoot.innerHTML = `
      <style>
        :host {
          display: flex; align-items: center; justify-content: center;
          width: 100%; height: 100%; background: #020617;
          position: relative; overflow: hidden; user-select: none;
        }
        canvas {
          border-radius: 14px; box-shadow: 0 24px 60px rgba(0,0,0,0.75);
          border: 2px solid #1e293b; cursor: pointer; max-width: 97%; max-height: 92%;
        }
        .hint-pill {
          position: absolute; bottom: 12px; left: 14px;
          background: rgba(15,23,42,0.92); border: 1px solid #334155; color: #cbd5e1;
          font-family: system-ui, sans-serif; font-size: 12px; padding: 5px 12px;
          border-radius: 999px; pointer-events: none;
        }
      </style>
      <canvas></canvas>
      <div class="hint-pill" id="hint">Click an animal to see available graph actions</div>
    `;

    this.canvas = this.shadowRoot.querySelector("canvas");
    this.ctx = this.canvas.getContext("2d");
    this.hintEl = this.shadowRoot.querySelector("#hint");
  }

  connectedCallback() {
    const dpr = window.devicePixelRatio || 1;
    this.canvas.width = COLS * TILE_SIZE * dpr;
    this.canvas.height = ROWS * TILE_SIZE * dpr;
    this.ctx.setTransform(dpr,0,0,dpr,0,0);
    this.canvas.addEventListener("click", e => this._handleClick(e));
    this.canvas.addEventListener("mousemove", e => {
      const rect=this.canvas.getBoundingClientRect();
      const gx=Math.floor(((e.clientX-rect.left)*(COLS*TILE_SIZE)/rect.width)/TILE_SIZE);
      const gy=Math.floor(((e.clientY-rect.top)*(ROWS*TILE_SIZE)/rect.height)/TILE_SIZE);
      let found=null;
      for(const zRect of this.zoneRects.values()){
        if(gx>=zRect.c0 && gx<zRect.c0+zRect.w && gy>=zRect.r0 && gy<zRect.r0+zRect.h){found=zRect;break;}
      }
      if(found!==this.hoveredZone){this.hoveredZone=found;this._render();}
    });
    this.canvas.addEventListener("mouseleave",()=>{if(this.hoveredZone){this.hoveredZone=null;this._render();}});
    this._startAnimLoop();
  }

  setGraph({ nodes = [], edges = [] }) {
    const prevZones = new Map(this.lastAnimalZones);
    this.nodes = nodes;
    this.edges = edges;
    this._rebuildProceduralMap();

    const currentAnimalZones = new Map();
    for (const e of this.edges) {
      if (e.type === "IN_ZONE") currentAnimalZones.set(e.source, e.target);
    }
    for (const [aid, newZoneId] of currentAnimalZones.entries()) {
      const oldZoneId = prevZones.get(aid);
      if (oldZoneId && oldZoneId !== newZoneId) {
        this._queueCellByCellPath(aid, oldZoneId, newZoneId);
      }
    }
    this.lastAnimalZones = currentAnimalZones;
    this._render();
  }

  _createBaseGroundGrid() {
    const grid=[];
    for (let r=0;r<ROWS;r++){
      const row=[];
      for(let c=0;c<COLS;c++){
        const shade=(r*7+c*13)%2;
        row.push({biome:"ground",color:BIOME_PALETTES.ground.colors[shade],decor:null});
      }
      grid.push(row);
    }
    return grid;
  }

  _inferBiome(props={}) {
    if(props.biome && BIOME_PALETTES[props.biome]) return props.biome;
    if(props.isExit) return "exit";
    const n=(props.name||"").toLowerCase();
    if(/tank|aquarium|pool/.test(n)) return "water";
    if(/plaza|court/.test(n)) return "plaza";
    if(/savannah|desert/.test(n)) return "sand";
    if(/arctic|ice/.test(n)) return "ice";
    if(/pump|maint/.test(n)) return "metal";
    return "grass";
  }

  _rebuildProceduralMap() {
    this.terrainGrid = this._createBaseGroundGrid();
    this.zoneRects.clear();
    const zones = this.nodes.filter(n => {
      const lbl = Array.isArray(n.labels)?n.labels[0]:n.labels;
      return lbl==="Zone";
    });
    const regular = zones.filter(z=>!z.props?.isExit);
    const exits = zones.filter(z=>z.props?.isExit);
    const assignments=[];
    regular.forEach((z,i)=>{ if(i<SECTOR_SLOTS.length) assignments.push({zone:z,slot:SECTOR_SLOTS[i]}); });
    exits.forEach((z,i)=>{ const idx=Math.max(0,SECTOR_SLOTS.length-1-i); assignments.push({zone:z,slot:SECTOR_SLOTS[idx]}); });
    for(const {zone,slot} of assignments){
      const biome=this._inferBiome(zone.props);
      const pal=BIOME_PALETTES[biome]||BIOME_PALETTES.grass;
      for(let r=slot.r0;r<slot.r0+slot.h;r++){
        for(let c=slot.c0;c<slot.c0+slot.w;c++){
          const shadeIdx=(r*7+c*13)%pal.colors.length;
          const dec = pal.decor && (r*31+c*17)%11===0 ? pal.decor : null;
          this.terrainGrid[r][c]={biome,color:pal.colors[shadeIdx],decor:dec};
        }
      }
      this.zoneRects.set(zone.id,{...slot,cx:slot.c0+Math.floor(slot.w/2),cy:slot.r0+Math.floor(slot.h/2),biome,node:zone});
    }
  }

  _buildOrthogonalTilePath(zA,zB,trait=null){
    if(trait==="aquatic"){
      const start=[zA.cx, zA.r0+zA.h-1];
      const [endCol, endRow]=[zB.cx, zB.r0+zB.h-1];
      const channelRow=Math.min(ROWS-1, Math.max(start[1], endRow)+2);
      const tiles=[start];
      let [c,r]=start;
      while(r<channelRow){r++; tiles.push([c,r]);}
      while(c!==endCol){c+=c<endCol?1:-1; tiles.push([c,r]);}
      while(r>endRow){r--; tiles.push([c,r]);}
      return tiles;
    }
    if(trait==="climber"){
      const start=[zA.cx, zA.r0];
      const [endCol, endRow]=[zB.cx, zB.r0];
      const ceilingRow=Math.max(0, Math.min(start[1], endRow)-1);
      const tiles=[start];
      let [c,r]=start;
      while(r>ceilingRow){r--; tiles.push([c,r]);}
      while(c!==endCol){c+=c<endCol?1:-1; tiles.push([c,r]);}
      while(r<endRow){r++; tiles.push([c,r]);}
      return tiles;
    }
    const goRight=zA.cx<=zB.cx;
    const start=[goRight?zA.c0+zA.w-1:zA.c0, zA.cy];
    const [endCol, endRow]=[goRight?zB.c0:zB.c0+zB.w-1, zB.cy];
    const midCol=goRight?Math.min(COLS-2,start[0]+2):Math.max(1,start[0]-2);
    const tiles=[start];
    let [c,r]=start;
    while(c!==midCol){c+=c<midCol?1:-1; tiles.push([c,r]);}
    while(r!==endRow){r+=r<endRow?1:-1; tiles.push([c,r]);}
    while(c!==endCol){c+=c<endCol?1:-1; tiles.push([c,r]);}
    return tiles;
  }

  _queueCellByCellPath(aid,fromZoneId,toZoneId){
    const zA=this.zoneRects.get(fromZoneId), zB=this.zoneRects.get(toZoneId);
    if(!zA||!zB) return;
    const conn=this.edges.find(e=>e.type==="CONNECTS_TO"&&e.source===fromZoneId&&e.target===toZoneId);
    const trait=conn?.props?.trait||null;
    const tileCoords=this._buildOrthogonalTilePath(zA,zB,trait);
    const wps=tileCoords.map(([c,r])=>({x:(c+0.5)*TILE_SIZE,y:(r+0.5)*TILE_SIZE,mode:trait}));
    this.waypointQueues.set(aid,wps);
  }

  queueRouteAnimation(name){
    const animal=this.nodes.find(n=>n.props?.name===name);
    if(!animal) return;
    const curr=this.visualPositions.get(animal.id);
    if(curr && !this.waypointQueues.get(animal.id)?.length){
      this.waypointQueues.set(animal.id,[{x:curr.x,y:curr.y-10,mode:"hop"}]);
    }
  }

  _getEmojiStamp(emoji,size=30){
    const key=`${emoji}_${size}`;
    if(this.emojiCache.has(key)) return this.emojiCache.get(key);
    const off=document.createElement("canvas");
    const pad=10; off.width=size+pad*2; off.height=size+pad*2;
    const octx=off.getContext("2d");
    octx.font=`${size}px sans-serif`; octx.textAlign="center"; octx.textBaseline="middle";
    octx.fillText(emoji,off.width/2,off.height/2+2);
    this.emojiCache.set(key,off); return off;
  }

  _drawDreamBubble(bx,by,wantedEmoji){
    const ctx=this.ctx;
    const floatY=by+Math.sin(performance.now()*0.004)*2.5;
    ctx.save();
    ctx.fillStyle="rgba(248,250,252,0.92)";
    ctx.beginPath(); ctx.arc(bx+8,floatY+12,2,0,Math.PI*2); ctx.arc(bx+5,floatY+8,3,0,Math.PI*2); ctx.fill();
    ctx.fillStyle="rgba(248,250,252,0.96)";
    ctx.strokeStyle="#c084fc"; ctx.lineWidth=1.6;
    ctx.beginPath(); ctx.arc(bx,floatY,11,0,Math.PI*2); ctx.fill(); ctx.stroke();
    const miniStamp=this._getEmojiStamp(wantedEmoji,14);
    ctx.drawImage(miniStamp,bx-miniStamp.width/2,floatY-miniStamp.height/2);
    ctx.restore();
  }

  _computePositions(){
    const posMap=new Map(), zoneOccupants=new Map();
    const carriedByEntity=new Map();
    const wantedByEntity=new Map();

    for(const [zId,rect] of this.zoneRects.entries()){
      posMap.set(zId,{gx:rect.cx,gy:rect.cy,node:rect.node});
    }

    for(const edge of this.edges){
      if(edge.type==="CARRIES"){
        const itemNode=this.nodes.find(n=>n.id===edge.target);
        if(itemNode){
          if(!carriedByEntity.has(edge.source)) carriedByEntity.set(edge.source,[]);
          carriedByEntity.get(edge.source).push(itemNode);
        }
      } else if(edge.type==="WANTS"){
        const itemNode=this.nodes.find(n=>n.id===edge.target);
        if(itemNode){
          if(!wantedByEntity.has(edge.source)) wantedByEntity.set(edge.source,[]);
          wantedByEntity.get(edge.source).push(itemNode);
        }
      }
    }

    for(const n of this.nodes){
      if(posMap.has(n.id)) continue;
      const isCarried=this.edges.some(e=>e.target===n.id && e.type==="CARRIES");
      if(isCarried) continue;

      if(n.props?.atGate != null){
        const gateEdge=this.edges.find(e=>e.id===n.props.atGate);
        if(gateEdge){
          const zA=this.zoneRects.get(gateEdge.source);
          const zB=this.zoneRects.get(gateEdge.target);
          if(zA && zB){
            const pathTiles=this._buildOrthogonalTilePath(zA,zB,null);
            const corridorTiles=pathTiles.filter(([c,r])=>this.terrainGrid[r]?.[c]?.biome==="ground");
            if(corridorTiles.length>0){
              const lockTile = zB.node.props?.isExit ? corridorTiles[Math.max(0, corridorTiles.length-2)] : corridorTiles[Math.min(corridorTiles.length-1,1)];
              posMap.set(n.id,{gx:lockTile[0],gy:lockTile[1],node:n,carriedItems:carriedByEntity.get(n.id)||[],wantedItems:wantedByEntity.get(n.id)||[]});
              continue;
            }
          }
        }
      }

      let zoneId=null;
      const inZone=this.edges.find(e=>e.source===n.id && e.type==="IN_ZONE");
      if(inZone) zoneId=inZone.target;
      else {
        const carrier=this.edges.find(e=>e.target===n.id && e.type==="CARRIES");
        if(carrier){
          const cz=this.edges.find(e=>e.source===carrier.source && e.type==="IN_ZONE");
          if(cz) zoneId=cz.target;
        }
      }
      const rect=this.zoneRects.get(zoneId)||{c0:1,r0:1,w:3,h:3,cx:2,cy:2};
      const count=zoneOccupants.get(zoneId)||0; zoneOccupants.set(zoneId,count+1);
      const localOffsets=[[-1,0],[1,0],[0,1],[-1,1],[1,1],[0,0],[-1,-1],[1,-1]];
      const [ox,oy]=localOffsets[count%localOffsets.length];
      const gx=Math.max(rect.c0,Math.min(rect.c0+rect.w-1,rect.cx+ox));
      const gy=Math.max(rect.r0,Math.min(rect.r0+rect.h-1,rect.cy+oy));
      posMap.set(n.id,{gx,gy,node:n,carriedItems:carriedByEntity.get(n.id)||[],wantedItems:wantedByEntity.get(n.id)||[]});
    }
    return posMap;
  }

  _handleClick(e){
    const rect=this.canvas.getBoundingClientRect();
    const scaleX=(COLS*TILE_SIZE)/rect.width, scaleY=(ROWS*TILE_SIZE)/rect.height;
    const clickX=(e.clientX-rect.left)*scaleX, clickY=(e.clientY-rect.top)*scaleY;
    const posMap=this._computePositions();
    const candidates=Array.from(posMap.values()).sort((a,b)=>{
      const la=Array.isArray(a.node.labels)?a.node.labels[0]:a.node.labels;
      const lb=Array.isArray(b.node.labels)?b.node.labels[0]:b.node.labels;
      if(la==="Zone"&&lb!=="Zone") return 1;
      if(la!=="Zone"&&lb==="Zone") return -1;
      return 0;
    });
    let clicked=null;
    for(const entry of candidates){
      const vPos=this.visualPositions.get(entry.node.id)||{x:(entry.gx+0.5)*TILE_SIZE,y:(entry.gy+0.5)*TILE_SIZE};
      if(Math.hypot(clickX-vPos.x,clickY-vPos.y)<=TILE_SIZE*0.58){clicked=entry.node;break;}
    }
    if(clicked){
      this.selectedAnimalId=clicked.id;
      const label=Array.isArray(clicked.labels)?clicked.labels[0]:"Node";
      const name=clicked.props?.name||clicked.id;
      const emoji=clicked.props?.emoji||"🐾";
      this.hintEl.textContent=`Selected: ${emoji} ${name} (${label})`;
      this.dispatchEvent(new CustomEvent("node-select",{detail:{id:clicked.id,label,props:clicked.props||{}}}));
      this._render();
    }
  }

  _startAnimLoop(){
    const step=()=>{
      let needs=false;
      const posMap=this._computePositions();
      for(const [id,targetGrid] of posMap.entries()){
        const targetPx={x:(targetGrid.gx+0.5)*TILE_SIZE,y:(targetGrid.gy+0.5)*TILE_SIZE};
        if(!this.visualPositions.has(id)){this.visualPositions.set(id,{...targetPx}); needs=true; continue;}
        const curr=this.visualPositions.get(id);
        const queue=this.waypointQueues.get(id);
        const nextTarget=(queue&&queue.length>0)?queue[0]:targetPx;
        const dx=nextTarget.x-curr.x, dy=nextTarget.y-curr.y;
        const dist=Math.hypot(dx,dy);
        if(dist>1.5){
          const speed=(queue&&queue.length>0)?4.2:5.5;
          curr.x+=(dx/dist)*Math.min(speed,dist);
          curr.y+=(dy/dist)*Math.min(speed,dist);
          curr.travelMode=(queue&&queue.length>0)?nextTarget.mode:null;
          needs=true;
        }else if(queue&&queue.length>0){
          curr.x=nextTarget.x; curr.y=nextTarget.y;
          queue.shift(); needs=true;
        }else{curr.travelMode=null;}
      }
      if(needs) this._render();
      requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }

  _drawChunkyPipe(tileCoords,coreColor,highlightColor,isDashed=false){
    const ctx=this.ctx; ctx.save(); ctx.lineCap="round"; ctx.lineJoin="round";
    const pts=tileCoords.map(([c,r])=>({x:(c+0.5)*TILE_SIZE,y:(r+0.5)*TILE_SIZE}));
    if(isDashed) ctx.setLineDash([8,6]);
    ctx.strokeStyle="#090d16"; ctx.lineWidth=isDashed?12:18; ctx.beginPath();
    pts.forEach((p,i)=>i===0?ctx.moveTo(p.x,p.y):ctx.lineTo(p.x,p.y)); ctx.stroke();
    ctx.strokeStyle=coreColor; ctx.lineWidth=isDashed?7:12; ctx.beginPath();
    pts.forEach((p,i)=>i===0?ctx.moveTo(p.x,p.y):ctx.lineTo(p.x,p.y)); ctx.stroke();
    ctx.strokeStyle=highlightColor; ctx.lineWidth=2.5; ctx.beginPath();
    pts.forEach((p,i)=>i===0?ctx.moveTo(p.x,p.y):ctx.lineTo(p.x,p.y)); ctx.stroke();
    ctx.setLineDash([]);
    for(const p of pts){
      ctx.fillStyle="#1e293b"; ctx.strokeStyle="#94a3b8"; ctx.lineWidth=1.5;
      ctx.beginPath(); ctx.arc(p.x,p.y,isDashed?6:8.5,0,Math.PI*2); ctx.fill(); ctx.stroke();
    }
    ctx.restore();
  }

  _render(){
    const ctx=this.ctx, dpr=window.devicePixelRatio||1;
    ctx.setTransform(dpr,0,0,dpr,0,0);
    ctx.clearRect(0,0,COLS*TILE_SIZE,ROWS*TILE_SIZE);
    for(let r=0;r<ROWS;r++){
      for(let c=0;c<COLS;c++){
        const t=this.terrainGrid[r][c];
        if(t.biome!=="ground") continue;
        const x=c*TILE_SIZE,y=r*TILE_SIZE;
        ctx.fillStyle=t.color; ctx.fillRect(x,y,TILE_SIZE,TILE_SIZE);
        ctx.strokeStyle="rgba(30,41,59,0.35)"; ctx.lineWidth=1; ctx.strokeRect(x,y,TILE_SIZE,TILE_SIZE);
      }
    }
    const drawn=new Set(), grate=[];
    for(const e of this.edges){
      if(e.type!=="CONNECTS_TO") continue;
      const zA=this.zoneRects.get(e.source), zB=this.zoneRects.get(e.target);
      if(!zA||!zB) continue;
      const pairKey=[e.source,e.target].sort().join("_");
      const trait=e.props?.trait||null, locked=e.props?.locked===true;
      if(trait==="aquatic"){
        const path=this._buildOrthogonalTilePath(zA,zB,"aquatic");
        this._drawChunkyPipe(path,"#0ea5e9","#bae6fd",false);
        const entryTile=path[0];
        const exitTile=path[path.length-1];
        grate.push({gx:entryTile[0],gy:entryTile[1],icon:"🕳️"},{gx:exitTile[0],gy:exitTile[1],icon:"⛲"});
      }else if(trait==="climber"){
        const path=this._buildOrthogonalTilePath(zA,zB,"climber");
        this._drawChunkyPipe(path,"#9333ea","#e9d5ff",true);
        const entryTile=path[0];
        const exitTile=path[path.length-1];
        grate.push({gx:entryTile[0],gy:entryTile[1],icon:"🪜"},{gx:exitTile[0],gy:exitTile[1],icon:"🪜"});
      }else if(!drawn.has(pairKey)){
        drawn.add(pairKey);
        const path=this._buildOrthogonalTilePath(zA,zB,null);
        this._drawChunkyPipe(path,locked?"#991b1b":"#15803d",locked?"#fca5a5":"#86efac",false);
        const corridorTiles = path.filter(([c,r]) => this.terrainGrid[r]?.[c]?.biome === "ground");
        if(locked || e.props?.lockType){
          const doorTile = zB.node.props?.isExit
            ? corridorTiles[corridorTiles.length-1] || path[1]
            : corridorTiles[0] || path[1];
          if(doorTile){
            grate.push({gx:doorTile[0],gy:doorTile[1],icon:locked?"🔒":"🔓",isGate:true,isLocked:locked});
          }
        }
      }
    }
    for(const rect of this.zoneRects.values()){
      for(let r=rect.r0;r<rect.r0+rect.h;r++){
        for(let c=rect.c0;c<rect.c0+rect.w;c++){
          const t=this.terrainGrid[r][c];
          const x=c*TILE_SIZE,y=r*TILE_SIZE;
          ctx.fillStyle=t.color; ctx.fillRect(x,y,TILE_SIZE,TILE_SIZE);
          ctx.strokeStyle="rgba(15,23,42,0.3)"; ctx.lineWidth=1; ctx.strokeRect(x,y,TILE_SIZE,TILE_SIZE);
          if(t.decor){ctx.font="12px sans-serif";ctx.textAlign="center";ctx.textBaseline="middle";ctx.globalAlpha=0.45;ctx.fillText(t.decor,x+TILE_SIZE/2,y+TILE_SIZE/2);ctx.globalAlpha=1;}
        }
      }
      const rx=rect.c0*TILE_SIZE, ry=rect.r0*TILE_SIZE, rw=rect.w*TILE_SIZE, rh=rect.h*TILE_SIZE;
      ctx.strokeStyle=rect.biome==="exit"?"#fb923c":"rgba(255,255,255,0.25)"; ctx.lineWidth=2.5;
      ctx.strokeRect(rx+1,ry+1,rw-2,rh-2);
      ctx.fillStyle="rgba(15,23,42,0.85)"; ctx.fillRect(rx+3,ry+3,rw-6,16);
      ctx.font="700 9.5px system-ui,sans-serif"; ctx.fillStyle="#f8fafc"; ctx.textAlign="center"; ctx.textBaseline="middle";
      const title=`${rect.node.props?.emoji||""} ${rect.node.props?.name||"Zone"}`;
      ctx.fillText(title,rx+rw/2,ry+11);
    }
    for(const m of grate){
      const mx=(m.gx+0.5)*TILE_SIZE, my=(m.gy+0.5)*TILE_SIZE;
      if(m.isGate){
        ctx.fillStyle=m.isLocked?"rgba(239,68,68,0.35)":"rgba(34,197,94,0.3)";
        ctx.beginPath(); ctx.arc(mx,my,17,0,Math.PI*2); ctx.fill();
      }
      const stamp=this._getEmojiStamp(m.icon,20);
      ctx.drawImage(stamp,mx-stamp.width/2,my-stamp.height/2);
    }
    const posMap=this._computePositions();
    for(const [id, entry] of posMap.entries()){
      const { gx, gy, node } = entry;
      const label=Array.isArray(node.labels)?node.labels[0]:node.labels;
      if(label==="Zone") continue;
      const vPos=this.visualPositions.get(id)||{x:(gx+0.5)*TILE_SIZE,y:(gy+0.5)*TILE_SIZE};
      const isTraveling=Boolean(vPos.travelMode);
      const bobOffset=isTraveling?Math.sin(performance.now()*0.02)*3.5:0;
      const cx=vPos.x, cy=vPos.y+bobOffset;
      const props=node.props||{}, emoji=props.escaped?"🎉":(props.emoji||"🐾");
      if(isTraveling){
        ctx.beginPath(); ctx.arc(cx,cy,20,0,Math.PI*2);
        ctx.fillStyle=vPos.travelMode==="aquatic"?"rgba(56,189,248,0.35)":"rgba(192,132,252,0.35)";
        ctx.fill();
      }
      if(id===this.selectedAnimalId){ctx.beginPath();ctx.arc(cx,cy,21,0,Math.PI*2);ctx.strokeStyle="#facc15";ctx.lineWidth=3;ctx.stroke();}
      ctx.beginPath();ctx.ellipse(cx,vPos.y+14,13,4.5,0,0,Math.PI*2);ctx.fillStyle="rgba(0,0,0,0.38)";ctx.fill();
      const stamp=this._getEmojiStamp(emoji,28);
      ctx.drawImage(stamp,cx-stamp.width/2,cy-stamp.height/2);

      if(props.name){
        ctx.font="600 9.5px system-ui,sans-serif"; ctx.textAlign="center";
        ctx.fillStyle="rgba(15,23,42,0.88)"; ctx.fillRect(cx-23,vPos.y+16,46,11);
        ctx.fillStyle="#f8fafc"; ctx.fillText(props.name,cx,vPos.y+23.5);
      }
    }
    if(this.hoveredZone){
      const zRect=this.hoveredZone;
      const outgoing=this.edges.filter(e=>e.type==="CONNECTS_TO"&&(e.source===zRect.node.id||e.target===zRect.node.id));
      const lockedEdge=outgoing.find(e=>e.props?.locked===true);
      const statusText=lockedEdge?`🔒 Exit Locked (Needs ${lockedEdge.props?.lockType||"key"})`:outgoing.length>0?"🔓 Exit Unlocked":"⚠️ No Exit Route";
      const badgeW=195,badgeH=24;
      const bx=Math.max(8,Math.min(COLS*TILE_SIZE-badgeW-8,(zRect.cx+0.5)*TILE_SIZE-badgeW/2));
      const by=Math.max(6,zRect.r0*TILE_SIZE-badgeH-6);
      ctx.save();
      ctx.fillStyle="rgba(15,23,42,0.95)"; ctx.strokeStyle=lockedEdge?"#ef4444":"#38bdf8"; ctx.lineWidth=1.5;
      ctx.beginPath(); ctx.roundRect(bx,by,badgeW,badgeH,8); ctx.fill(); ctx.stroke();
      ctx.font="600 11px system-ui,sans-serif"; ctx.fillStyle="#f8fafc"; ctx.textAlign="center"; ctx.textBaseline="middle";
      ctx.fillText(statusText,bx+badgeW/2,by+badgeH/2);
      ctx.restore();
    }
  }
}
customElements.define("zoo-viewport",ZooViewport);
