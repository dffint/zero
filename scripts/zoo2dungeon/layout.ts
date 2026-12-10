// scripts/zoo2dungeon/layout.ts

export interface ZooZone {
  id: number | string;
  alias: string;
  name: string;
  gx?: number;
  gy?: number;
  isExit: boolean;
  emoji?: string;
}

export interface ZooConnection {
  from: number | string;
  to: number | string;
  locked: boolean;
  lockType?: string;
  trait?: string;
}

export interface PlacedZone extends ZooZone {
  dungeonId: string;
  x: number;
  y: number;
  width: number;
  depth: number;
  biome: string;
}

const CARDINAL_DIRS = [
  { dx: 1, dy: 0, name: "E" },
  { dx: 0, dy: 1, name: "S" },
  { dx: 0, dy: -1, name: "N" },
  { dx: -1, dy: 0, name: "W" },
];

/**
 * Embeds a topological zone graph into an integer grid Z^2
 * such that connected rooms are placed at cardinal distance 1 (dx, dy in {(+-1,0), (0,+-1)}).
 */
export function embedZonesInCardinalGrid(
  zones: ZooZone[],
  connections: ZooConnection[]
): Map<number | string, PlacedZone> {
  const zoneById = new Map<number | string, ZooZone>();
  for (const z of zones) {
    zoneById.set(z.id, z);
  }

  // Build undirected adjacency
  const adj = new Map<number | string, Set<number | string>>();
  for (const z of zones) {
    adj.set(z.id, new Set());
  }
  for (const c of connections) {
    adj.get(c.from)?.add(c.to);
    adj.get(c.to)?.add(c.from);
  }

  const occupied = new Map<string, number | string>();
  const placed = new Map<number | string, PlacedZone>();

  // Pick starting zone: prefer an entry zone (non-exit with min id or highest degree)
  let startId: number | string = zones[0]?.id ?? 0;
  for (const z of zones) {
    if (!z.isExit) {
      startId = z.id;
      break;
    }
  }

  // BFS Queue
  const queue: Array<number | string> = [startId];
  const visited = new Set<number | string>([startId]);

  // Place start room at (0, 0)
  occupied.set("0,0", startId);
  const startZone = zoneById.get(startId)!;
  placed.set(startId, {
    ...startZone,
    dungeonId: "z0",
    x: 0,
    y: 0,
    width: 10,
    depth: 10,
    biome: startZone.isExit ? "obsidian_sanctum" : "crypt",
  });

  let zoneIdx = 1;

  while (queue.length > 0) {
    const currId = queue.shift()!;
    const currPlaced = placed.get(currId)!;
    const neighbors = Array.from(adj.get(currId) || []);

    for (const nbrId of neighbors) {
      if (visited.has(nbrId)) continue;

      const nbrZone = zoneById.get(nbrId);
      if (!nbrZone) continue;

      // Determine preferred cardinal direction based on Zoo's original gx, gy if available
      let preferredDirs = [...CARDINAL_DIRS];
      if (
        currPlaced.gx !== undefined &&
        currPlaced.gy !== undefined &&
        nbrZone.gx !== undefined &&
        nbrZone.gy !== undefined
      ) {
        const dGx = nbrZone.gx - currPlaced.gx;
        const dGy = nbrZone.gy - currPlaced.gy;

        preferredDirs.sort((a, b) => {
          // Dot product similarity with the original delta vector
          const dotA = a.dx * dGx + a.dy * dGy;
          const dotB = b.dx * dGx + b.dy * dGy;
          return dotB - dotA;
        });
      }

      // Find first free cardinal slot
      let placedPos: { x: number; y: number } | null = null;
      for (const dir of preferredDirs) {
        const nx = currPlaced.x + dir.dx;
        const ny = currPlaced.y + dir.dy;
        const key = `${nx},${ny}`;
        if (!occupied.has(key)) {
          placedPos = { x: nx, y: ny };
          break;
        }
      }

      // Fallback: spiral search if all 4 immediate cardinal slots were occupied
      if (!placedPos) {
        for (let r = 1; r <= 5; r++) {
          for (const dir of CARDINAL_DIRS) {
            const nx = currPlaced.x + dir.dx * r;
            const ny = currPlaced.y + dir.dy * r;
            const key = `${nx},${ny}`;
            if (!occupied.has(key)) {
              placedPos = { x: nx, y: ny };
              break;
            }
          }
          if (placedPos) break;
        }
      }

      const finalPos = placedPos ?? { x: currPlaced.x + 1, y: currPlaced.y + 1 };
      occupied.set(`${finalPos.x},${finalPos.y}`, nbrId);

      // Biome calculation based on distance and exit status
      const dist = Math.abs(finalPos.x) + Math.abs(finalPos.y);
      let biome = "crypt";
      if (nbrZone.isExit) {
        biome = "obsidian_sanctum";
      } else if (dist >= 2) {
        biome = "mossy_ruins";
      }

      placed.set(nbrId, {
        ...nbrZone,
        dungeonId: `z${zoneIdx++}`,
        x: finalPos.x,
        y: finalPos.y,
        width: 10,
        depth: 10,
        biome,
      });

      visited.add(nbrId);
      queue.push(nbrId);
    }
  }

  // Handle any disconnected components
  for (const z of zones) {
    if (!placed.has(z.id)) {
      let nx = 0;
      let ny = zoneIdx;
      while (occupied.has(`${nx},${ny}`)) {
        ny++;
      }
      occupied.set(`${nx},${ny}`, z.id);
      placed.set(z.id, {
        ...z,
        dungeonId: `z${zoneIdx++}`,
        x: nx,
        y: ny,
        width: 10,
        depth: 10,
        biome: z.isExit ? "obsidian_sanctum" : "crypt",
      });
    }
  }

  return placed;
}
