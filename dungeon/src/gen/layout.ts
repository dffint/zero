export interface Zone {
  id: string;
  name: string;
  x: number;
  y: number;
  width: number;
  depth: number;
  biome: string;
  isExit: boolean;
}

export interface Connection {
  from: string;
  to: string;
  type: "archway" | "wooden_door";
  locked: boolean;
}

export interface Entity {
  id: string;
  name: string;
  kind: "npc" | "prop" | "item";
  glb: string;
  zoneId: string;
  slot: "center" | "north_east" | "south_west" | "north_west" | "south_east";
  state: string;
}

export interface Hero {
  id: string;
  name: string;
  role: string;
  glb: string;
  zoneId: string;
  slot: "center" | "north_east" | "south_west" | "north_west" | "south_east";
  hp: number;
  maxHp: number;
}

export interface HeroTemplate {
  id: string;
  name: string;
  role: string;
  glb: string;
  hp: number;
  maxHp: number;
}

export interface DungeonLayout {
  seed: string;
  activeHeroId: string;
  heroes: Hero[];
  zones: Zone[];
  connections: Connection[];
  entities: Entity[];
  wants: Array<{ heroId: string; itemId: string }>;
}

// Fast deterministic PRNG (Mulberry32)
function createRng(seedStr: string) {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < seedStr.length; i++) {
    h ^= seedStr.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return () => {
    h += 0x6d2b79f5;
    let t = Math.imul(h ^ (h >>> 15), 1 | h);
    t ^= t + Math.imul(t ^ (t >>> 7), 61 | t);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const DIRS = [
  { dx: 0, dy: -1 }, // N
  { dx: 1, dy: 0 },  // E
  { dx: 0, dy: 1 },  // S
  { dx: -1, dy: 0 }, // W
];

function biomeForCoords(x: number, y: number): string {
  const dist = Math.abs(x) + Math.abs(y);
  if (dist <= 1) return "crypt";
  if (dist <= 3) return "mossy_ruins";
  return "obsidian_sanctum";
}

const DEFAULT_PARTY: HeroTemplate[] = [
  { id: "h0", name: "Aric", role: "fighter", glb: "skeleton.glb", hp: 20, maxHp: 20 },
  { id: "h1", name: "Lyra", role: "rogue", glb: "skeleton.glb", hp: 14, maxHp: 14 },
];

export function generateDungeon(seed: string, roomCount = 8, party = DEFAULT_PARTY): DungeonLayout {
  const rng = createRng(seed);
  const zones: Zone[] = [];
  const connections: Connection[] = [];
  const grid = new Map<string, Zone>();
  const edgeKeys = new Set<string>();

  const addZone = (x: number, y: number): Zone => {
    const id = `z${zones.length}`;
    const zone: Zone = {
      id,
      name: id === "z0" ? "Entry Chamber" : `Crypt Room ${zones.length}`,
      x,
      y,
      width: 8 + Math.floor(rng() * 3) * 2, // 8, 10, or 12
      depth: 8 + Math.floor(rng() * 3) * 2,
      biome: biomeForCoords(x, y),
      isExit: false,
    };
    zones.push(zone);
    grid.set(`${x},${y}`, zone);
    return zone;
  };

  let current = addZone(0, 0);

  while (zones.length < roomCount) {
    const dir = DIRS[Math.floor(rng() * DIRS.length)]!;
    const nx = current.x + dir.dx;
    const ny = current.y + dir.dy;
    const key = `${nx},${ny}`;

    let next = grid.get(key);
    if (!next) {
      next = addZone(nx, ny);
    }

    if (next.id !== current.id) {
      const pairKey = [current.id, next.id].sort().join("--");
      if (!edgeKeys.has(pairKey)) {
        edgeKeys.add(pairKey);
        connections.push({
          from: current.id,
          to: next.id,
          type: rng() > 0.5 ? "wooden_door" : "archway",
          locked: false,
        });
      }
      current = next;
    }
  }

  // Seed a couple of starter entities for MVP interaction
  const entities: Entity[] = [];
  // Spawn a starter key in z0
  entities.push({
    id: "k0",
    name: "Rusty Key",
    kind: "item",
    glb: "key.glb",
    zoneId: "z0",
    slot: "south_west",
    state: "floor",
  });
  if (zones.length > 1) {
    entities.push({
      id: "n0",
      name: "Skeleton Guard",
      kind: "npc",
      glb: "skeleton.glb",
      zoneId: zones[1]!.id,
      slot: "center",
      state: "idle",
    });
  }
  if (zones.length > 2) {
    entities.push({
      id: "p0",
      name: "Ancient Chest",
      kind: "prop",
      glb: "chest.glb",
      zoneId: zones[zones.length - 1]!.id,
      slot: "north_east",
      state: "closed",
    });
  }

  const slots: Array<Hero["slot"]> = ["center", "north_east", "south_west"];
  const heroes: Hero[] = party.map((tpl, idx) => {
    const zoneIdx = Math.min(idx * 2, zones.length - 1);
    return {
      ...tpl,
      zoneId: zones[zoneIdx]!.id,
      slot: slots[idx % slots.length]!,
    };
  });

  // Lock the deepest doorway
  if (connections.length > 0) {
    connections[connections.length - 1]!.locked = true;
  }

  // Mark the deepest zone as the level exit
  const exitZone = zones[zones.length - 1]!;
  exitZone.isExit = true;
  exitZone.name = "Exit Sanctum";

  const wants: Array<{ heroId: string; itemId: string }> = [];
  if (zones.length > 2) {
    entities.push({
      id: "item_potion",
      name: "Healing Potion",
      kind: "item",
      glb: "potion.glb",
      zoneId: zones[2]!.id,
      slot: "south_west",
      state: "floor",
    });
    wants.push({ heroId: "h0", itemId: "item_potion" });
  }

  return {
    seed,
    activeHeroId: heroes[0]!.id,
    heroes,
    zones,
    connections,
    entities,
    wants,
  };
}
