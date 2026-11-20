export function buildOrthogonalTilePath(zA, zB, trait = null, rows = 15, cols = 22) {
  if (trait === "aquatic") {
    const start = [zA.cx, zA.r0 + zA.h - 1];
    const [endCol, endRow] = [zB.cx, zB.r0 + zB.h - 1];
    const channelRow = Math.min(rows - 1, Math.max(start[1], endRow) + 2);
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

  // Check if zones overlap horizontally (e.g. vertically stacked chambers)
  const colOverlapStart = Math.max(zA.c0, zB.c0);
  const colOverlapEnd = Math.min(zA.c0 + zA.w - 1, zB.c0 + zB.w - 1);
  if (colOverlapStart <= colOverlapEnd) {
    const sharedCol = Math.floor((colOverlapStart + colOverlapEnd) / 2);
    if (zA.cy < zB.cy) {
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

  // Check if zones overlap vertically (e.g. horizontally aligned chambers)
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

  // Diagonal / non-overlapping: route via midCol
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
