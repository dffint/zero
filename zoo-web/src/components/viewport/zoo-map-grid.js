export const TILE_SIZE = 46;
export const COLS = 22;
export const ROWS = 16;

export const BIOME_PALETTES = {
  grass: { colors: ["#15803d", "#166534", "#14532d"], decor: "🌱" },
  water: { colors: ["#0284c7", "#0369a1", "#075985"], decor: "🫧" },
  sand:  { colors: ["#b45309", "#92400e", "#a16207"], decor: "🌵" },
  ice:   { colors: ["#38bdf8", "#7dd3fc", "#0ea5e9"], decor: "❄️" },
  plaza: { colors: ["#475569", "#334155", "#3f4c5e"], decor: null },
  metal: { colors: ["#374151", "#1f2937", "#4b5563"], decor: "⚙️" },
  exit:  { colors: ["#7c2d12", "#9a3412", "#78350f"], decor: null },
  ground:{ colors: ["#0b1120", "#0f172a"], decor: null }
};

export const SECTOR_SLOTS = [
  { c0: 1,  r0: 1,  w: 3, h: 4 },  // 0: Left Top
  { c0: 1,  r0: 11, w: 3, h: 4 },  // 1: Left Bottom
  { c0: 7,  r0: 1,  w: 3, h: 4 },  // 2: Mid-Left Top
  { c0: 7,  r0: 11, w: 3, h: 4 },  // 3: Mid-Left Bottom
  { c0: 13, r0: 1,  w: 3, h: 4 },  // 4: Mid-Right Top
  { c0: 13, r0: 11, w: 3, h: 4 },  // 5: Mid-Right Bottom
  { c0: 1,  r0: 6,  w: 3, h: 4 },  // 6: Left Middle
  { c0: 7,  r0: 6,  w: 3, h: 4 },  // 7: Mid-Left Middle
  { c0: 13, r0: 6,  w: 3, h: 4 },  // 8: Mid-Right Middle
  { c0: 18, r0: 1,  w: 3, h: 4 },  // 9: Right Top
  { c0: 18, r0: 11, w: 3, h: 4 },  // 10: Right Bottom
  { c0: 18, r0: 6,  w: 3, h: 4 }   // 11: Right Middle (Primary Exit)
];

export function createBaseGroundGrid(rows = ROWS, cols = COLS) {
  const grid = [];
  for (let r = 0; r < rows; r++) {
    const row = [];
    for (let c = 0; c < cols; c++) {
      const shade = (r * 7 + c * 13) % 2;
      row.push({ biome: "ground", color: BIOME_PALETTES.ground.colors[shade], decor: null });
    }
    grid.push(row);
  }
  return grid;
}

export function inferBiome(props = {}) {
  if (props.biome && BIOME_PALETTES[props.biome]) return props.biome;
  if (props.isExit) return "exit";
  const n = (props.name || "").toLowerCase();
  if (/tank|aquarium|pool/.test(n)) return "water";
  if (/plaza|court/.test(n)) return "plaza";
  if (/savannah|desert/.test(n)) return "sand";
  if (/arctic|ice/.test(n)) return "ice";
  if (/pump|maint/.test(n)) return "metal";
  return "grass";
}

export function buildProceduralMap(nodes = []) {
  const terrainGrid = createBaseGroundGrid();
  const zoneRects = new Map();

  const zones = nodes.filter(n => {
    const lbl = Array.isArray(n.labels) ? n.labels[0] : n.labels;
    return lbl === "Zone";
  });

  const regular = zones.filter(z => !z.props?.isExit);
  const exits = zones.filter(z => z.props?.isExit);
  const assignments = [];

  // Exits take slots from the end of SECTOR_SLOTS (11, 10, ...)
  const exitIndices = new Set();
  const exitSlots = [];
  for (let i = 0; i < exits.length; i++) {
    const idx = Math.max(0, SECTOR_SLOTS.length - 1 - i);
    exitIndices.add(idx);
    exitSlots.push({ zone: exits[i], slot: SECTOR_SLOTS[idx] });
  }

  // Regular zones take available slots from the beginning, never colliding with exit slots
  let regularSlotIdx = 0;
  for (const z of regular) {
    while (exitIndices.has(regularSlotIdx) && regularSlotIdx < SECTOR_SLOTS.length) {
      regularSlotIdx++;
    }
    if (regularSlotIdx < SECTOR_SLOTS.length) {
      assignments.push({ zone: z, slot: SECTOR_SLOTS[regularSlotIdx] });
      regularSlotIdx++;
    }
  }

  assignments.push(...exitSlots);

  for (const { zone, slot } of assignments) {
    const biome = inferBiome(zone.props);
    const pal = BIOME_PALETTES[biome] || BIOME_PALETTES.grass;
    // Dedicated title bar row (r0): solid header metadata, no room floor pattern
    for (let c = slot.c0; c < slot.c0 + slot.w; c++) {
      terrainGrid[slot.r0][c] = { biome: "title", color: "#0f172a", decor: null };
    }
    // Room interior floor grid (r0 + 1 to r0 + h - 1)
    for (let r = slot.r0 + 1; r < slot.r0 + slot.h; r++) {
      for (let c = slot.c0; c < slot.c0 + slot.w; c++) {
        const shadeIdx = (r * 7 + c * 13) % pal.colors.length;
        const dec = pal.decor && (r * 31 + c * 17) % 11 === 0 ? pal.decor : null;
        terrainGrid[r][c] = { biome, color: pal.colors[shadeIdx], decor: dec };
      }
    }
    zoneRects.set(zone.id, {
      ...slot,
      cx: slot.c0 + Math.floor(slot.w / 2),
      cy: slot.r0 + 1 + Math.floor((slot.h - 1) / 2),
      biome,
      node: zone
    });
  }

  return { terrainGrid, zoneRects };
}

export function computePositions(nodes = [], edges = [], zoneRects = new Map(), terrainGrid = [], pathFinderFn = null) {
  const posMap = new Map();
  const zoneOccupants = new Map();
  const carriedByEntity = new Map();
  const wantedByEntity = new Map();

  for (const [zId, rect] of zoneRects.entries()) {
    posMap.set(zId, { gx: rect.cx, gy: rect.cy, node: rect.node });
  }

  for (const edge of edges) {
    if (edge.type === "CARRIES") {
      const itemNode = nodes.find(n => n.id === edge.target);
      if (itemNode) {
        if (!carriedByEntity.has(edge.source)) carriedByEntity.set(edge.source, []);
        carriedByEntity.get(edge.source).push(itemNode);
      }
    } else if (edge.type === "WANTS") {
      const itemNode = nodes.find(n => n.id === edge.target);
      if (itemNode) {
        if (!wantedByEntity.has(edge.source)) wantedByEntity.set(edge.source, []);
        wantedByEntity.get(edge.source).push(itemNode);
      }
    }
  }

  for (const n of nodes) {
    if (posMap.has(n.id)) continue;
    const lbl = Array.isArray(n.labels) ? n.labels[0] : (n.labels || n.label);
    if (lbl === "Level") continue;
    const isCarried = edges.some(e => e.target === n.id && e.type === "CARRIES");
    if (isCarried) continue;

    if (n.props?.atGate != null && pathFinderFn) {
      const gateEdge = edges.find(e => e.id === n.props.atGate);
      if (gateEdge) {
        const inZoneEdge = edges.find(e => e.source === n.id && e.type === "IN_ZONE");
        const currentZoneId = inZoneEdge ? inZoneEdge.target : gateEdge.source;
        const destZoneId = gateEdge.source === currentZoneId ? gateEdge.target : gateEdge.source;
        const zA = zoneRects.get(currentZoneId);
        const zB = zoneRects.get(destZoneId);
        if (zA && zB) {
          const pathTiles = pathFinderFn(zA, zB, gateEdge.props?.trait || null, gateEdge.id);
          const isAquaticRoute = gateEdge.props?.trait === "aquatic";
          const isAnimalAquatic = (n.props?.trait === "aquatic");

          if (isAquaticRoute && !isAnimalAquatic) {
            // Animal cannot enter aquatic route; stand by the zone exit
            const isInsideZA = ([c, r]) => (
              c >= zA.c0 && c < zA.c0 + zA.w &&
              r >= zA.r0 && r < zA.r0 + zA.h
            );
            const insideTiles = pathTiles.filter(isInsideZA);
            const exitTile = insideTiles.length > 0 ? insideTiles[insideTiles.length - 1] : pathTiles[0];
            posMap.set(n.id, {
              gx: exitTile[0],
              gy: exitTile[1],
              node: n,
              carriedItems: carriedByEntity.get(n.id) || [],
              wantedItems: wantedByEntity.get(n.id) || []
            });
            continue;
          }

          const corridorTiles = pathTiles.filter(([c, r]) => terrainGrid[r]?.[c]?.biome === "ground");
          if (corridorTiles.length > 0) {
            const lockTile = zB.node.props?.isExit
              ? corridorTiles[Math.max(0, corridorTiles.length - 2)]
              : corridorTiles[Math.min(corridorTiles.length - 1, 1)];
            posMap.set(n.id, {
              gx: lockTile[0],
              gy: lockTile[1],
              node: n,
              carriedItems: carriedByEntity.get(n.id) || [],
              wantedItems: wantedByEntity.get(n.id) || []
            });
            continue;
          }
        }
      }
    }

    let zoneId = null;
    const inZone = edges.find(e => e.source === n.id && e.type === "IN_ZONE");
    if (inZone) {
      zoneId = inZone.target;
    } else {
      const carrier = edges.find(e => e.target === n.id && e.type === "CARRIES");
      if (carrier) {
        const cz = edges.find(e => e.source === carrier.source && e.type === "IN_ZONE");
        if (cz) zoneId = cz.target;
      }
    }

    // Skip items that have been consumed or orphaned without an active zone or carrier
    if (zoneId == null && (lbl === "Item" || lbl === "Container")) {
      continue;
    }

    const rect = zoneRects.get(zoneId) || { c0: 1, r0: 1, w: 3, h: 4, cx: 2, cy: 3 };
    const count = zoneOccupants.get(zoneId) || 0;
    zoneOccupants.set(zoneId, count + 1);

    const localOffsets = [
      [0, 0],   [-1, 0],  [1, 0],
      [0, 1],   [-1, 1],  [1, 1],
      [0, -1],  [-1, -1], [1, -1]
    ];
    const [ox, oy] = localOffsets[count % localOffsets.length];
    const gx = Math.max(rect.c0, Math.min(rect.c0 + rect.w - 1, rect.cx + ox));
    const gy = Math.max(rect.r0 + 1, Math.min(rect.r0 + rect.h - 1, rect.cy + oy));

    posMap.set(n.id, {
      gx,
      gy,
      node: n,
      carriedItems: carriedByEntity.get(n.id) || [],
      wantedItems: wantedByEntity.get(n.id) || []
    });
  }

  return posMap;
}
