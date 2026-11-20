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

  const goRight = zA.cx <= zB.cx;
  const start = [goRight ? zA.c0 + zA.w - 1 : zA.c0, zA.cy];
  const [endCol, endRow] = [goRight ? zB.c0 : zB.c0 + zB.w - 1, zB.cy];
  const leftZone = zA.cx <= zB.cx ? zA : zB;
  const midCol = Math.min(cols - 2, Math.max(1, (leftZone.c0 + leftZone.w - 1) + 2));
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
