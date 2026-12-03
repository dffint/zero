import { TILE_SIZE, COLS, ROWS } from "./zoo-map-grid.js";

export function drawChunkyPipe(ctx, tileCoords, coreColor, highlightColor, isDashed = false, tileSize = TILE_SIZE, isHovered = false, isSelected = false, gateTiles = null) {
  ctx.save();
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  const pts = tileCoords.map(([c, r]) => ({
    x: (c + 0.5) * tileSize,
    y: (r + 0.5) * tileSize
  }));

  // Glow halo on selection / hover
  if (isSelected) {
    ctx.strokeStyle = "rgba(250, 204, 21, 0.4)";
    ctx.lineWidth = isDashed ? 18 : 24;
    ctx.beginPath();
    pts.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
    ctx.stroke();
  } else if (isHovered) {
    ctx.strokeStyle = "rgba(56, 189, 248, 0.35)";
    ctx.lineWidth = isDashed ? 16 : 22;
    ctx.beginPath();
    pts.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
    ctx.stroke();
  }

  if (isDashed) ctx.setLineDash([8, 6]);

  // Outer casing
  ctx.strokeStyle = isSelected ? "#eab308" : isHovered ? "#0284c7" : "#090d16";
  ctx.lineWidth = isDashed ? 12 : 18;
  ctx.beginPath();
  pts.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
  ctx.stroke();

  // Core pipe
  ctx.strokeStyle = coreColor;
  ctx.lineWidth = isDashed ? 7 : 12;
  ctx.beginPath();
  pts.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
  ctx.stroke();

  // Highlight line
  ctx.strokeStyle = isSelected ? "#fef08a" : isHovered ? "#e0f2fe" : highlightColor;
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  pts.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
  ctx.stroke();

  ctx.setLineDash([]);

  // Joint bolts (skip gate locations)
  for (let i = 0; i < tileCoords.length; i++) {
    const [c, r] = tileCoords[i];
    if (gateTiles && gateTiles.has(`${c},${r}`)) continue;
    const p = pts[i];
    ctx.fillStyle = isSelected ? "#422006" : isHovered ? "#0c4a6e" : "#1e293b";
    ctx.strokeStyle = isSelected ? "#facc15" : isHovered ? "#38bdf8" : "#94a3b8";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(p.x, p.y, isDashed ? 6 : 8.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }
  ctx.restore();
}

export function drawPassageDirection(ctx, path, isBidirectional, isHovered, isSelected, terrainGrid, tileSize = TILE_SIZE, gateTiles = null) {
  if (!path || path.length < 2) return;
  const corridorTiles = [];
  for (let i = 0; i < path.length; i++) {
    const [c, r] = path[i];
    if (gateTiles && gateTiles.has(`${c},${r}`)) continue;
    if (terrainGrid && terrainGrid[r]?.[c]?.biome === "ground") {
      corridorTiles.push({ c, r, idx: i });
    }
  }

  const targetTiles = corridorTiles.length > 0 ? corridorTiles : path.slice(1, -1).map((pt, i) => ({ c: pt[0], r: pt[1], idx: i + 1 })).filter(t => !gateTiles || !gateTiles.has(`${t.c},${t.r}`));
  if (targetTiles.length === 0) return;

  ctx.save();
  for (const { c, r, idx } of targetTiles) {
    const prev = path[Math.max(0, idx - 1)];
    const next = path[Math.min(path.length - 1, idx + 1)];
    const dx = next[0] - prev[0];
    const dy = next[1] - prev[1];
    if (dx === 0 && dy === 0) continue;

    const angle = Math.atan2(dy, dx);
    const cx = (c + 0.5) * tileSize;
    const cy = (r + 0.5) * tileSize;

    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(angle);

    ctx.strokeStyle = isSelected ? "#facc15" : isHovered ? "#38bdf8" : "rgba(255, 255, 255, 0.45)";
    ctx.lineWidth = 2;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";

    if (isBidirectional) {
      ctx.beginPath();
      // Forward chevron
      ctx.moveTo(1, -3.5);
      ctx.lineTo(5, 0);
      ctx.lineTo(1, 3.5);
      // Backward chevron
      ctx.moveTo(-1, -3.5);
      ctx.lineTo(-5, 0);
      ctx.lineTo(-1, 3.5);
      ctx.stroke();
    } else {
      ctx.beginPath();
      ctx.moveTo(-4, -4);
      ctx.lineTo(4, 0);
      ctx.lineTo(-4, 4);
      ctx.stroke();
    }

    ctx.restore();
  }
  ctx.restore();
}

export function drawGround(ctx, terrainGrid, tileSize = TILE_SIZE) {
  const rows = terrainGrid?.length || ROWS;
  const cols = terrainGrid?.[0]?.length || COLS;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const t = terrainGrid[r]?.[c];
      if (!t || t.biome !== "ground") continue;
      const x = c * tileSize, y = r * tileSize;
      ctx.fillStyle = t.color;
      ctx.fillRect(x, y, tileSize, tileSize);
      ctx.strokeStyle = "rgba(30,41,59,0.35)";
      ctx.lineWidth = 1;
      ctx.strokeRect(x, y, tileSize, tileSize);
    }
  }
}

export function drawZoneChambers(ctx, terrainGrid, zoneRects, tileSize = TILE_SIZE, selectedZoneId = null, hoveredZoneId = null) {
  for (const rect of zoneRects.values()) {
    // 1. Draw floor tiles ONLY in room interior (r0 + 1 to r0 + h - 1), leaving title row clean
    for (let r = rect.r0 + 1; r < rect.r0 + rect.h; r++) {
      for (let c = rect.c0; c < rect.c0 + rect.w; c++) {
        const t = terrainGrid[r]?.[c];
        if (!t) continue;
        const x = c * tileSize, y = r * tileSize;
        ctx.fillStyle = t.color;
        ctx.fillRect(x, y, tileSize, tileSize);
        ctx.strokeStyle = "rgba(15,23,42,0.3)";
        ctx.lineWidth = 1;
        ctx.strokeRect(x, y, tileSize, tileSize);
        if (t.decor) {
          ctx.font = "12px sans-serif";
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.globalAlpha = 0.45;
          ctx.fillText(t.decor, x + tileSize / 2, y + tileSize / 2);
          ctx.globalAlpha = 1;
        }
      }
    }

    const rx = rect.c0 * tileSize, ry = rect.r0 * tileSize;
    const rw = rect.w * tileSize, rh = rect.h * tileSize;
    const isSelected = selectedZoneId && selectedZoneId === rect.node.id;
    const isHovered = hoveredZoneId && hoveredZoneId === rect.node.id;

    // Chamber perimeter wall
    if (isSelected) {
      ctx.strokeStyle = "#38bdf8";
      ctx.lineWidth = 3;
    } else {
      ctx.strokeStyle = rect.biome === "exit" ? "#fb923c" : "rgba(255,255,255,0.25)";
      ctx.lineWidth = 2.5;
    }
    ctx.strokeRect(rx + 1, ry + 1, rw - 2, rh - 2);

    // Dedicated Title Bar row inside row r0 (full tileSize height)
    const titleH = tileSize;
    const titleX = rx + 2;
    const titleY = ry + 2;
    const titleW = rw - 4;
    const titleInnerH = titleH - 2;

    if (isSelected) {
      // Solid radiant sky gradient header with high contrast
      let fillStyle = "#0284c7";
      if (typeof ctx.createLinearGradient === "function") {
        const grad = ctx.createLinearGradient(titleX, titleY, titleX, titleY + titleInnerH);
        if (grad && typeof grad.addColorStop === "function") {
          grad.addColorStop(0, "#0284c7"); // vibrant sky-600
          grad.addColorStop(1, "#0369a1"); // deep sky-700
          fillStyle = grad;
        }
      }
      ctx.fillStyle = fillStyle;
      ctx.fillRect(titleX, titleY, titleW, titleInnerH);

      ctx.strokeStyle = "#7dd3fc"; // bright sky-300 highlight
      ctx.lineWidth = 1.5;
      ctx.strokeRect(titleX, titleY, titleW, titleInnerH);
    } else if (isHovered) {
      // Solid slate header with prominent cyan border
      ctx.fillStyle = "#1e293b"; // solid slate-800
      ctx.fillRect(titleX, titleY, titleW, titleInnerH);

      ctx.strokeStyle = "#38bdf8"; // bright sky-400
      ctx.lineWidth = 1.5;
      ctx.strokeRect(titleX, titleY, titleW, titleInnerH);
    } else {
      // Clean, completely solid background (no bleed-through)
      ctx.fillStyle = rect.biome === "exit" ? "#431407" : "#0f172a"; // solid amber-950 or solid slate-900
      ctx.fillRect(titleX, titleY, titleW, titleInnerH);

      ctx.strokeStyle = rect.biome === "exit" ? "rgba(251, 146, 60, 0.4)" : "rgba(255, 255, 255, 0.12)";
      ctx.lineWidth = 1;
      ctx.strokeRect(titleX, titleY, titleW, titleInnerH);
    }

    // Divider between title row and interior grid floor
    ctx.strokeStyle = isSelected
      ? "#38bdf8"
      : isHovered
      ? "rgba(56, 189, 248, 0.6)"
      : rect.biome === "exit" ? "rgba(251, 146, 60, 0.5)" : "rgba(255, 255, 255, 0.18)";
    ctx.lineWidth = isSelected ? 2 : 1;
    ctx.beginPath();
    ctx.moveTo(rx + 2, ry + titleH);
    ctx.lineTo(rx + rw - 2, ry + titleH);
    ctx.stroke();

    // Centered title & emoji in header row
    const title = `${rect.node.props?.emoji || ""} ${rect.node.props?.name || "Zone"}`.trim();
    ctx.font = isSelected ? "800 12px system-ui,sans-serif" : "700 11px system-ui,sans-serif";
    ctx.fillStyle = isSelected
      ? "#ffffff" // Pure crisp white for maximum legibility on sky blue gradient
      : isHovered
      ? "#38bdf8" // Bright cyan on hover
      : rect.biome === "exit"
      ? "#fed7aa" // Warm amber on exit
      : "#f8fafc"; // Crisp slate-50 on default
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(title, rx + rw / 2, ry + titleH / 2);
  }
}

export function drawTerrain(ctx, terrainGrid, zoneRects, tileSize = TILE_SIZE) {
  drawGround(ctx, terrainGrid, tileSize);
  drawZoneChambers(ctx, terrainGrid, zoneRects, tileSize);
}

export function drawBarriers(ctx, barriers, selectedBarrier, hoveredBarrier, getEmojiStamp, tileSize = TILE_SIZE) {
  for (const b of barriers) {
    const mx = b.x || (b.gx + 0.5) * tileSize;
    const my = b.y || (b.gy + 0.5) * tileSize;

    const isSelected = selectedBarrier && (
      selectedBarrier === b ||
      (selectedBarrier.gx === b.gx && selectedBarrier.gy === b.gy && selectedBarrier.edge?.id === b.edge?.id)
    );
    const isHovered = hoveredBarrier && (
      hoveredBarrier === b ||
      (hoveredBarrier.gx === b.gx && hoveredBarrier.gy === b.gy && hoveredBarrier.edge?.id === b.edge?.id)
    );

    if (b.isGate) {
      // Solid Lock Tile: completely replaces the corridor passage tile underneath to eliminate overdrawing
      ctx.save();
      const pad = 3;
      const tileDim = tileSize - pad * 2; // 40px on 46px grid
      const tx = mx - tileDim / 2;
      const ty = my - tileDim / 2;
      const r = 8;

      // 1. 100% Opaque base casing plate
      ctx.fillStyle = "#090d16";
      ctx.beginPath();
      ctx.roundRect(tx, ty, tileDim, tileDim, r);
      ctx.fill();

      // 2. Inner status chamber plate
      ctx.fillStyle = b.isLocked ? "#260d11" : "#0d2618";
      ctx.beginPath();
      ctx.roundRect(tx + 2, ty + 2, tileDim - 4, tileDim - 4, r - 2);
      ctx.fill();

      // 3. Status border
      ctx.strokeStyle = b.isLocked ? "#ef4444" : "#22c55e";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(tx, ty, tileDim, tileDim, r);
      ctx.stroke();

      // 4. Selection or hover halo
      if (isSelected) {
        ctx.strokeStyle = "#facc15";
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.roundRect(tx - 2, ty - 2, tileDim + 4, tileDim + 4, r + 2);
        ctx.stroke();
      } else if (isHovered) {
        ctx.strokeStyle = "#38bdf8";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.roundRect(tx - 1.5, ty - 1.5, tileDim + 3, tileDim + 3, r + 1.5);
        ctx.stroke();
      }
      ctx.restore();

      // Main lock stamp (always 🔒 when locked, 🔓 when unlocked)
      const lockIcon = b.isLocked ? "🔒" : "🔓";
      const stamp = getEmojiStamp(lockIcon, 22);
      ctx.drawImage(stamp, mx - stamp.width / 2, my - stamp.height / 2);
    } else {
      // Non-gate barrier (e.g. entry/exit holes 🕳️, ⛲, 🪜)
      if (isSelected) {
        ctx.save();
        ctx.strokeStyle = "#facc15";
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(mx, my, 19, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      } else if (isHovered) {
        ctx.save();
        ctx.strokeStyle = "#38bdf8";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(mx, my, 18, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      const stamp = getEmojiStamp(b.icon, 20);
      ctx.drawImage(stamp, mx - stamp.width / 2, my - stamp.height / 2);
    }
  }
}

export function drawBarrierTooltip(ctx, barrier, cols = COLS, rows = ROWS, tileSize = TILE_SIZE) {
  if (!barrier) return;
  const mx = barrier.x || (barrier.gx + 0.5) * tileSize;
  const my = barrier.y || (barrier.gy + 0.5) * tileSize;

  let text = "";
  let accentColor = "#38bdf8";

  if (barrier.isGate) {
    const lockNoun = barrier.lockType === "pipe_valve"
      ? "Pipe Valve"
      : barrier.lockType === "heavy_grate"
      ? "Heavy Grate"
      : barrier.lockType === "cage_lock"
      ? "Cage Lock"
      : barrier.lockType === "security_gate"
      ? "Security Gate"
      : (barrier.lockType || "Gate");

    const icon = barrier.isLocked ? "🔒" : "🔓";
    if (barrier.isLocked) {
      text = `${icon} ${lockNoun} (Locked)`;
      accentColor = "#ef4444";
    } else {
      text = `🔓 ${lockNoun} (Unlocked)`;
      accentColor = "#22c55e";
    }
  } else if (barrier.trait === "climber") {
    text = "🪜 Climbing Vent (Climber)";
    accentColor = "#c084fc";
  } else if (barrier.trait === "aquatic") {
    text = "🌊 Water Pipe (Swimmer)";
    accentColor = "#38bdf8";
  } else {
    text = "🚪 Passageway";
    accentColor = "#94a3b8";
  }

  ctx.save();
  ctx.font = "600 11px system-ui,sans-serif";
  const textWidth = ctx.measureText(text).width;
  const pillW = Math.max(120, textWidth + 18);
  const pillH = 22;
  const bx = Math.max(6, Math.min(cols * tileSize - pillW - 6, mx - pillW / 2));
  const by = Math.max(6, my - 28);

  ctx.fillStyle = "rgba(15,23,42,0.96)";
  ctx.strokeStyle = accentColor;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.roundRect(bx, by, pillW, pillH, 6);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = "#f8fafc";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(text, bx + pillW / 2, by + pillH / 2);
  ctx.restore();
}

export function drawDreamBubble(ctx, bx, by, wantedEmoji, getEmojiStamp) {
  const floatY = by + Math.sin(performance.now() * 0.004) * 2.5;
  ctx.save();
  ctx.fillStyle = "rgba(248,250,252,0.92)";
  ctx.beginPath();
  ctx.arc(bx + 8, floatY + 12, 2, 0, Math.PI * 2);
  ctx.arc(bx + 5, floatY + 8, 3, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = "rgba(248,250,252,0.96)";
  ctx.strokeStyle = "#c084fc";
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.arc(bx, floatY, 11, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  const miniStamp = getEmojiStamp(wantedEmoji, 14);
  ctx.drawImage(miniStamp, bx - miniStamp.width / 2, floatY - miniStamp.height / 2);
  ctx.restore();
}

export function drawEntities(ctx, posMap, visualPositions, selectedAnimalId, getEmojiStamp, tileSize = TILE_SIZE, hoveredEntityId = null) {
  for (const [id, entry] of posMap.entries()) {
    const { gx, gy, node, wantedItems = [] } = entry;
    const label = Array.isArray(node.labels) ? node.labels[0] : node.labels;
    if (label === "Zone") continue;

    const vPos = visualPositions.get(id) || { x: (gx + 0.5) * tileSize, y: (gy + 0.5) * tileSize };
    const isMoving = Boolean(vPos.isMoving);
    const isTraveling = Boolean(vPos.travelMode) || isMoving;
    const bobOffset = isTraveling ? Math.sin(performance.now() * 0.02) * 3.5 : 0;
    const cx = vPos.x, cy = vPos.y + bobOffset;
    const props = node.props || {};
    const isAnimal = label === "Animal";
    const isItem = label === "Item";
    const isContainer = label === "Container";
    const defaultEmoji = isAnimal ? "🐾" : (isItem ? "📦" : (isContainer ? "🗄️" : "🐾"));
    const emoji = (props.escaped && !isMoving) ? "🎉" : (props.emoji || defaultEmoji);
    const isHeavy = props.trait === "heavy";
    const emojiSize = isHeavy ? 38 : (isAnimal ? 33 : 26);
    const ringRadius = isHeavy ? 23 : (isAnimal ? 21 : 18);
    const shadowRx = isHeavy ? 16 : (isAnimal ? 14 : 11);

    if (isTraveling) {
      ctx.beginPath();
      ctx.arc(cx, cy, ringRadius, 0, Math.PI * 2);
      ctx.fillStyle = vPos.travelMode === "aquatic" ? "rgba(56,189,248,0.35)" : "rgba(192,132,252,0.35)";
      ctx.fill();
    }

    if (id === selectedAnimalId) {
      ctx.beginPath();
      ctx.arc(cx, cy, ringRadius + 1, 0, Math.PI * 2);
      ctx.strokeStyle = "#facc15";
      ctx.lineWidth = 3;
      ctx.stroke();
    } else if (id === hoveredEntityId) {
      ctx.beginPath();
      ctx.arc(cx, cy, ringRadius, 0, Math.PI * 2);
      ctx.strokeStyle = "#38bdf8";
      ctx.lineWidth = 2;
      ctx.stroke();
    }

    ctx.beginPath();
    ctx.ellipse(cx, vPos.y + 14, shadowRx, 4.5, 0, 0, Math.PI * 2);
    ctx.fillStyle = "rgba(0,0,0,0.38)";
    ctx.fill();

    const stamp = getEmojiStamp(emoji, emojiSize);
    ctx.drawImage(stamp, cx - stamp.width / 2, cy - stamp.height / 2);

    if (props.name) {
      ctx.font = "600 9.5px system-ui,sans-serif";
      ctx.textAlign = "center";
      const nameW = Math.max(46, props.name.length * 6.5 + 8);
      ctx.fillStyle = "rgba(15,23,42,0.88)";
      ctx.fillRect(cx - nameW / 2, vPos.y + 16, nameW, 11);
      ctx.fillStyle = "#f8fafc";
      ctx.fillText(props.name, cx, vPos.y + 23.5);
    }

    if (wantedItems.length > 0) {
      const wantedEmoji = wantedItems[0].props?.emoji || "⭐";
      drawDreamBubble(ctx, cx + 14, cy - 14, wantedEmoji, getEmojiStamp);
    }
  }
}
