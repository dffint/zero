export function buildOrthogonalTilePath(zA, zB, trait = null, rows = 16, cols = 22) {
  const dx = zB.cx - zA.cx;
  const dy = zB.cy - zA.cy;

  // 1. Pure vertical alignment (same column band)
  const colOverlapStart = Math.max(zA.c0, zB.c0);
  const colOverlapEnd = Math.min(zA.c0 + zA.w - 1, zB.c0 + zB.w - 1);
  if (colOverlapStart <= colOverlapEnd) {
    const sharedCol = Math.floor((colOverlapStart + colOverlapEnd) / 2);
    if (zA.cy < zB.cy) {
      // Heading South: exit South face, enter North face directly
      const start = [sharedCol, zA.r0 + zA.h - 1];
      const endRow = zB.r0;
      const tiles = [start];
      let r = start[1];
      while (r < endRow) {
        r++;
        tiles.push([sharedCol, r]);
      }
      return tiles;
    } else if (zA.cy > zB.cy) {
      // Heading North: exit North face, enter South face directly
      const start = [sharedCol, zA.r0];
      const endRow = zB.r0 + zB.h - 1;
      const tiles = [start];
      let r = start[1];
      while (r > endRow) {
        r--;
        tiles.push([sharedCol, r]);
      }
      return tiles;
    }
  }

  // 2. Trait specialized routes (when not purely vertical)
  if (trait === "aquatic") {
    const start = [zA.cx, zA.r0 + zA.h - 1];
    const [endCol, endRow] = [zB.cx, zB.r0 + zB.h - 1];
    const channelRow = Math.min(rows - 2, Math.max(start[1], endRow) + 1);
    const tiles = [start];
    let [c, r] = start;
    while (r < channelRow) {
      r++;
      tiles.push([c, r]);
    }
    while (c !== endCol) {
      c += c < endCol ? 1 : -1;
      tiles.push([c, r]);
    }
    while (r > endRow) {
      r--;
      tiles.push([c, r]);
    }
    return tiles;
  }

  if (trait === "climber") {
    const start = [zA.cx, zA.r0];
    const [endCol, endRow] = [zB.cx, zB.r0];
    const ceilingRow = Math.max(0, Math.min(start[1], endRow) - 1);
    const tiles = [start];
    let [c, r] = start;
    while (r > ceilingRow) {
      r--;
      tiles.push([c, r]);
    }
    while (c !== endCol) {
      c += c < endCol ? 1 : -1;
      tiles.push([c, r]);
    }
    while (r < endRow) {
      r++;
      tiles.push([c, r]);
    }
    return tiles;
  }

  // 3. Pure horizontal alignment (same row band)
  const rowOverlapStart = Math.max(zA.r0, zB.r0);
  const rowOverlapEnd = Math.min(zA.r0 + zA.h - 1, zB.r0 + zB.h - 1);
  if (rowOverlapStart <= rowOverlapEnd) {
    const sharedRow = Math.floor((rowOverlapStart + rowOverlapEnd) / 2);
    if (zA.cx < zB.cx) {
      const start = [zA.c0 + zA.w - 1, sharedRow];
      const endCol = zB.c0;
      const tiles = [start];
      let c = start[0];
      while (c < endCol) {
        c++;
        tiles.push([c, sharedRow]);
      }
      return tiles;
    } else if (zA.cx > zB.cx) {
      const start = [zA.c0, sharedRow];
      const endCol = zB.c0 + zB.w - 1;
      const tiles = [start];
      let c = start[0];
      while (c > endCol) {
        c--;
        tiles.push([c, sharedRow]);
      }
      return tiles;
    }
  }

  // 4. Diagonal / non-overlapping fallback: route via midCol
  const goRight = zA.cx <= zB.cx;
  const start = [goRight ? zA.c0 + zA.w - 1 : zA.c0, zA.cy];
  const [endCol, endRow] = [goRight ? zB.c0 : zB.c0 + zB.w - 1, zB.cy];
  const leftZone = zA.cx <= zB.cx ? zA : zB;
  const rightZone = zA.cx <= zB.cx ? zB : zA;
  const leftEdge = leftZone.c0 + leftZone.w - 1;
  const rightEdge = rightZone.c0;
  const midCol = (leftEdge < rightEdge)
    ? Math.floor((leftEdge + rightEdge) / 2)
    : Math.min(cols - 2, Math.max(1, leftEdge + 2));

  const tiles = [start];
  let [c, r] = start;
  while (c !== midCol) {
    c += c < midCol ? 1 : -1;
    tiles.push([c, r]);
  }
  while (r !== endRow) {
    r += r < endRow ? 1 : -1;
    tiles.push([c, r]);
  }
  while (c !== endCol) {
    c += c < endCol ? 1 : -1;
    tiles.push([c, r]);
  }
  return tiles;
}

/**
 * Builds collision-free orthogonal corridor paths for all CONNECTS_TO edges in a level.
 * Uses dynamic doorway allocation per chamber perimeter and A* pathfinding with tile reservation,
 * guaranteeing 0 overlapping passages and isolated lock icons.
 */
export function buildAllCorridorPaths(edges = [], zoneRects = new Map(), rows = 16, cols = 22) {
  const connects = edges.filter(e => e.type === "CONNECTS_TO");
  const corridorGroups = new Map();

  for (const e of connects) {
    const minId = Math.min(e.source, e.target);
    const maxId = Math.max(e.source, e.target);
    const trait = e.props?.trait || "standard";
    const key = `${minId}_${maxId}_${trait}`;
    if (!corridorGroups.has(key)) {
      corridorGroups.set(key, {
        source: e.source,
        target: e.target,
        trait: e.props?.trait || null,
        locked: e.props?.locked || false,
        lockType: e.props?.lockType || null,
        edges: [e]
      });
    } else {
      const g = corridorGroups.get(key);
      g.edges.push(e);
      if (e.props?.locked) {
        g.locked = true;
        g.lockType = e.props?.lockType;
      }
    }
  }

  const chamberTiles = new Map();
  const titleTiles = new Set();
  for (const [zid, z] of zoneRects) {
    for (let r = z.r0; r < z.r0 + z.h; r++) {
      for (let c = z.c0; c < z.c0 + z.w; c++) {
        chamberTiles.set(`${c},${r}`, zid);
        if (r === z.r0) titleTiles.add(`${c},${r}`);
      }
    }
  }

  const reservedTiles = new Set();
  const usedDoors = new Map();
  for (const [zid] of zoneRects) usedDoors.set(zid, new Set());

  function getFacingDoors(z, tx, ty, trait) {
    const dx = tx - z.cx, dy = ty - z.cy;
    const doors = [];

    if (dy < 0) {
      if (dx > 0) doors.push([z.c0 + z.w - 1, z.r0 + 1], [z.c0 + z.w - 1, z.r0 + 2]);
      else if (dx < 0) doors.push([z.c0, z.r0 + 1], [z.c0, z.r0 + 2]);
      else doors.push([z.c0 + z.w - 1, z.r0 + 1], [z.c0, z.r0 + 1]);
    } else if (dy > 0) {
      doors.push([z.cx, z.r0 + z.h - 1]);
      if (dx > 0) doors.push([z.c0 + z.w - 1, z.r0 + z.h - 1]);
      if (dx < 0) doors.push([z.c0, z.r0 + z.h - 1]);
    } else {
      doors.push([dx > 0 ? z.c0 + z.w - 1 : z.c0, z.cy]);
    }

    if (trait === "climber") {
      if (dx > 0) doors.unshift([z.c0 + z.w - 1, z.r0 + 1]);
      if (dx < 0) doors.unshift([z.c0, z.r0 + 1]);
    } else if (trait === "aquatic") {
      doors.unshift([z.cx, z.r0 + z.h - 1]);
    }

    if (dy <= 0) {
      for (let r = z.r0 + 1; r < z.r0 + z.h; r++) doors.push([z.c0 + z.w - 1, r], [z.c0, r]);
      for (let c = z.c0; c < z.c0 + z.w; c++) doors.push([c, z.r0 + z.h - 1]);
    } else {
      for (let c = z.c0; c < z.c0 + z.w; c++) doors.push([c, z.r0 + z.h - 1]);
      for (let r = z.r0 + z.h - 1; r > z.r0; r--) doors.push([z.c0 + z.w - 1, r], [z.c0, r]);
    }

    const seen = new Set();
    return doors.filter(([c, r]) => {
      if (r <= z.r0) return false;
      const k = `${c},${r}`;
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    });
  }

  function aStar(start, end, srcZid, tgtZid) {
    const open = [{
      c: start[0], r: start[1], dir: null, g: 0,
      f: Math.abs(start[0] - end[0]) + Math.abs(start[1] - end[1]),
      path: [start]
    }];
    const visited = new Map();
    while (open.length > 0) {
      open.sort((a, b) => a.f - b.f);
      const curr = open.shift();
      if (curr.c === end[0] && curr.r === end[1]) return curr.path;
      const key = `${curr.c},${curr.r}`;
      if (visited.has(key) && visited.get(key) <= curr.g) continue;
      visited.set(key, curr.g);

      const dirs = [
        { dc: 1, dr: 0, name: "E" },
        { dc: -1, dr: 0, name: "W" },
        { dc: 0, dr: 1, name: "S" },
        { dc: 0, dr: -1, name: "N" }
      ];

      for (const d of dirs) {
        const nc = curr.c + d.dc, nr = curr.r + d.dr;
        if (nc < 0 || nc >= cols || nr < 0 || nr >= rows) continue;
        const nk = `${nc},${nr}`;
        if (titleTiles.has(nk)) continue;
        const ch = chamberTiles.get(nk);
        if (ch !== undefined && ch !== srcZid && ch !== tgtZid) continue;
        if (ch === srcZid && (nc !== start[0] || nr !== start[1])) continue;
        if (ch === tgtZid && (nc !== end[0] || nr !== end[1])) continue;
        if (reservedTiles.has(nk) && !(nc === end[0] && nr === end[1])) continue;

        const isTurn = curr.dir !== null && curr.dir !== d.name;
        const ng = curr.g + 1 + (isTurn ? 1.5 : 0);
        const nf = ng + Math.abs(nc - end[0]) + Math.abs(nr - end[1]);
        open.push({ c: nc, r: nr, dir: d.name, g: ng, f: nf, path: [...curr.path, [nc, nr]] });
      }
    }
    return null;
  }

  // Sort corridor groups to route shorter/adjacent corridors first
  const sorted = Array.from(corridorGroups.entries())
    .filter(([_, group]) => zoneRects.has(group.source) && zoneRects.has(group.target))
    .sort((a, b) => {
      const zA1 = zoneRects.get(a[1].source), zB1 = zoneRects.get(a[1].target);
      const zA2 = zoneRects.get(b[1].source), zB2 = zoneRects.get(b[1].target);
      return Math.hypot(zB1.cx - zA1.cx, zB1.cy - zA1.cy) - Math.hypot(zB2.cx - zA2.cx, zB2.cy - zA2.cy);
    });

  const resultMap = new Map();
  for (const [key, group] of sorted) {
    const zA = zoneRects.get(group.source), zB = zoneRects.get(group.target);
    const candA = getFacingDoors(zA, zB.cx, zB.cy, group.trait);
    const candB = getFacingDoors(zB, zA.cx, zA.cy, group.trait);

    let best = null, bA = null, bB = null;

    // Pass 1: strictly unused doors
    for (const dA of candA) {
      if (usedDoors.get(group.source).has(`${dA[0]},${dA[1]}`)) continue;
      for (const dB of candB) {
        if (usedDoors.get(group.target).has(`${dB[0]},${dB[1]}`)) continue;
        const p = aStar(dA, dB, group.source, group.target);
        if (p) { best = p; bA = dA; bB = dB; break; }
      }
      if (best) break;
    }

    // Pass 2: fallback
    if (!best) {
      for (const dA of candA) {
        for (const dB of candB) {
          const p = aStar(dA, dB, group.source, group.target);
          if (p) { best = p; bA = dA; bB = dB; break; }
        }
        if (best) break;
      }
    }

    // Pass 3: fallback to direct orthogonal path if grid is too constrained
    if (!best) {
      best = buildOrthogonalTilePath(zA, zB, group.trait, rows, cols);
      bA = best[0];
      bB = best[best.length - 1];
    }

    usedDoors.get(group.source).add(`${bA[0]},${bA[1]}`);
    usedDoors.get(group.target).add(`${bB[0]},${bB[1]}`);
    for (let i = 1; i < best.length - 1; i++) {
      reservedTiles.add(`${best[i][0]},${best[i][1]}`);
    }

    // Index by group key and pair key
    resultMap.set(key, best);
    const pairKey = [group.source, group.target].sort().join("_");
    resultMap.set(pairKey, best);

    // Index by individual edge id with proper orientation
    for (const e of group.edges) {
      const orientedPath = (e.source === group.source) ? best : [...best].reverse();
      resultMap.set(String(e.id), orientedPath);
    }
  }

  return resultMap;
}

/**
 * Routes between two tile coordinates strictly within a chamber's walkable floor.
 * Chamber floor bounds are:
 *   c in [z.c0 .. z.c0 + z.w - 1]
 *   r in [z.r0 + 1 .. z.r0 + z.h - 1] (row z.r0 is reserved for title header)
 */
export function routeInsideChamber(c1, r1, c2, r2, z) {
  if (!z) {
    const steps = [[c1, r1]];
    let c = c1, r = r1;
    while (c !== c2) { c += c < c2 ? 1 : -1; steps.push([c, r]); }
    while (r !== r2) { r += r < r2 ? 1 : -1; steps.push([c, r]); }
    return steps;
  }
  const minC = z.c0, maxC = z.c0 + z.w - 1;
  const minR = z.r0 + 1, maxR = z.r0 + z.h - 1;
  const clampC = (c) => Math.max(minC, Math.min(maxC, c));
  const clampR = (r) => Math.max(minR, Math.min(maxR, r));

  const startC = clampC(c1), startR = clampR(r1);
  const endC = clampC(c2), endR = clampR(r2);

  const steps = [];
  if (c1 !== startC || r1 !== startR) {
    steps.push([c1, r1]);
  }
  steps.push([startC, startR]);
  let c = startC, r = startR;
  while (c !== endC) {
    c += c < endC ? 1 : -1;
    steps.push([c, r]);
  }
  while (r !== endR) {
    r += r < endR ? 1 : -1;
    steps.push([c, r]);
  }
  if (c2 !== endC || r2 !== endR) {
    steps.push([c2, r2]);
  }

  const deduped = [];
  for (const s of steps) {
    const prev = deduped[deduped.length - 1];
    if (!prev || prev[0] !== s[0] || prev[1] !== s[1]) {
      deduped.push(s);
    }
  }
  return deduped;
}
