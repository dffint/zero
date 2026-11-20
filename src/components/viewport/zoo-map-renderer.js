import { TILE_SIZE, COLS, ROWS } from "./zoo-map-grid.js";

export function drawChunkyPipe(ctx, tileCoords, coreColor, highlightColor, isDashed = false, tileSize = TILE_SIZE) {
  ctx.save();
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  const pts = tileCoords.map(([c, r]) => ({
    x: (c + 0.5) * tileSize,
    y: (r + 0.5) * tileSize
  }));

  if (isDashed) ctx.setLineDash([8, 6]);

  // Outer casing
  ctx.strokeStyle = "#090d16";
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
  ctx.strokeStyle = highlightColor;
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  pts.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
  ctx.stroke();

  ctx.setLineDash([]);

  // Joint bolts
  for (const p of pts) {
    ctx.fillStyle = "#1e293b";
    ctx.strokeStyle = "#94a3b8";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(p.x, p.y, isDashed ? 6 : 8.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }
  ctx.restore();
}

export function drawGround(ctx, terrainGrid, tileSize = TILE_SIZE) {
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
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
    for (let r = rect.r0; r < rect.r0 + rect.h; r++) {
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
    if (isSelected) {
      ctx.fillStyle = "rgba(56, 189, 248, 0.35)";
      ctx.fillRect(rx + 2, ry + 2, rw - 4, titleH - 2);
      ctx.strokeStyle = "#38bdf8";
      ctx.lineWidth = 1.5;
      ctx.strokeRect(rx + 2, ry + 2, rw - 4, titleH - 2);
    } else if (isHovered) {
      ctx.fillStyle = "rgba(56, 189, 248, 0.2)";
      ctx.fillRect(rx + 2, ry + 2, rw - 4, titleH - 2);
      ctx.strokeStyle = "rgba(56, 189, 248, 0.5)";
      ctx.lineWidth = 1;
      ctx.strokeRect(rx + 2, ry + 2, rw - 4, titleH - 2);
    } else {
      ctx.fillStyle = rect.biome === "exit" ? "rgba(124, 45, 18, 0.9)" : "rgba(15, 23, 42, 0.88)";
      ctx.fillRect(rx + 2, ry + 2, rw - 4, titleH - 2);
    }

    // Subtle divider between title row and interior grid floor
    ctx.strokeStyle = isSelected
      ? "rgba(56, 189, 248, 0.6)"
      : rect.biome === "exit" ? "rgba(251, 146, 60, 0.4)" : "rgba(255, 255, 255, 0.15)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(rx + 2, ry + titleH);
    ctx.lineTo(rx + rw - 2, ry + titleH);
    ctx.stroke();

    // Centered title & emoji in header row
    const title = `${rect.node.props?.emoji || ""} ${rect.node.props?.name || "Zone"}`.trim();
    ctx.font = "700 11px system-ui,sans-serif";
    ctx.fillStyle = isSelected ? "#38bdf8" : rect.biome === "exit" ? "#fed7aa" : "#f8fafc";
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

    // Under-glow for gates
    if (b.isGate) {
      ctx.fillStyle = b.isLocked ? "rgba(239,68,68,0.35)" : "rgba(34,197,94,0.3)";
      ctx.beginPath();
      ctx.arc(mx, my, 17, 0, Math.PI * 2);
      ctx.fill();
    }

    // Selection ring
    const isSelected = selectedBarrier && (
      selectedBarrier === b ||
      (selectedBarrier.gx === b.gx && selectedBarrier.gy === b.gy && selectedBarrier.edge?.id === b.edge?.id)
    );
    if (isSelected) {
      ctx.save();
      ctx.strokeStyle = "#facc15";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(mx, my, 19, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // Hover halo
    const isHovered = hoveredBarrier && (
      hoveredBarrier === b ||
      (hoveredBarrier.gx === b.gx && hoveredBarrier.gy === b.gy && hoveredBarrier.edge?.id === b.edge?.id)
    );
    if (isHovered && !isSelected) {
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

export function drawBarrierTooltip(ctx, barrier, cols = COLS, rows = ROWS, tileSize = TILE_SIZE) {
  if (!barrier) return;
  const mx = barrier.x || (barrier.gx + 0.5) * tileSize;
  const my = barrier.y || (barrier.gy + 0.5) * tileSize;

  let text = "";
  let accentColor = "#38bdf8";

  if (barrier.isGate) {
    if (barrier.isLocked) {
      text = `🔒 ${barrier.lockType || "Gate"} (Locked)`;
      accentColor = "#ef4444";
    } else {
      text = `🔓 ${barrier.lockType || "Gate"} (Unlocked)`;
      accentColor = "#22c55e";
    }
  } else if (barrier.trait === "climber") {
    text = "🪜 Climbing Ladder (Climber)";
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

export function drawEntities(ctx, posMap, visualPositions, selectedAnimalId, getEmojiStamp, tileSize = TILE_SIZE) {
  for (const [id, entry] of posMap.entries()) {
    const { gx, gy, node, wantedItems = [] } = entry;
    const label = Array.isArray(node.labels) ? node.labels[0] : node.labels;
    if (label === "Zone") continue;

    const vPos = visualPositions.get(id) || { x: (gx + 0.5) * tileSize, y: (gy + 0.5) * tileSize };
    const isTraveling = Boolean(vPos.travelMode);
    const bobOffset = isTraveling ? Math.sin(performance.now() * 0.02) * 3.5 : 0;
    const cx = vPos.x, cy = vPos.y + bobOffset;
    const props = node.props || {};
    const emoji = props.escaped ? "🎉" : (props.emoji || "🐾");

    if (isTraveling) {
      ctx.beginPath();
      ctx.arc(cx, cy, 20, 0, Math.PI * 2);
      ctx.fillStyle = vPos.travelMode === "aquatic" ? "rgba(56,189,248,0.35)" : "rgba(192,132,252,0.35)";
      ctx.fill();
    }

    if (id === selectedAnimalId) {
      ctx.beginPath();
      ctx.arc(cx, cy, 21, 0, Math.PI * 2);
      ctx.strokeStyle = "#facc15";
      ctx.lineWidth = 3;
      ctx.stroke();
    }

    ctx.beginPath();
    ctx.ellipse(cx, vPos.y + 14, 13, 4.5, 0, 0, Math.PI * 2);
    ctx.fillStyle = "rgba(0,0,0,0.38)";
    ctx.fill();

    const stamp = getEmojiStamp(emoji, 28);
    ctx.drawImage(stamp, cx - stamp.width / 2, cy - stamp.height / 2);

    if (props.name) {
      ctx.font = "600 9.5px system-ui,sans-serif";
      ctx.textAlign = "center";
      ctx.fillStyle = "rgba(15,23,42,0.88)";
      ctx.fillRect(cx - 23, vPos.y + 16, 46, 11);
      ctx.fillStyle = "#f8fafc";
      ctx.fillText(props.name, cx, vPos.y + 23.5);
    }

    if (wantedItems.length > 0) {
      const wantedEmoji = wantedItems[0].props?.emoji || "⭐";
      drawDreamBubble(ctx, cx + 14, cy - 14, wantedEmoji, getEmojiStamp);
    }
  }
}
