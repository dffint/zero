// scripts/zoo2dungeon/mapper.ts

export interface ZooAnimal {
  id: number | string;
  name: string;
  species?: string;
  trait?: string;
  emoji?: string;
  escaped?: boolean;
}

export interface ZooItem {
  id: number | string;
  name: string;
  emoji?: string;
  unlocks?: string;
}

export interface ZooContainer {
  id: number | string;
  name: string;
  emoji?: string;
  locked?: boolean;
  lockType?: string;
}

export interface DungeonHero {
  id: string;
  name: string;
  role: string;
  trait?: string;
  glb: string;
  hp: number;
  maxHp: number;
  zoneId: string;
  slot: "center" | "north_east" | "south_west" | "north_west" | "south_east";
}

export interface DungeonEntity {
  id: string;
  name: string;
  kind: "item" | "prop" | "npc";
  glb: string;
  state: string;
  zoneId?: string;
  unlocks?: string;
  slot: "center" | "north_east" | "south_west" | "north_west" | "south_east";
  carriedBy?: string;
}

export interface DungeonConnection {
  from: string;
  to: string;
  type: "wooden_door" | "archway";
  locked: boolean;
  lockType?: string;
  trait?: string;
}

export interface DungeonWant {
  heroId: string;
  itemId: string;
}

export interface DungeonCarry {
  heroId: string;
  itemId: string;
}

/**
 * Resolves 3D model asset name based on name, species, trait or kind.
 */
export function resolveHeroGlb(name: string, species?: string, trait?: string): { glb: string; role: string } {
  const n = name.toLowerCase();
  const s = (species || "").toLowerCase();
  const t = (trait || "").toLowerCase();

  if (n.includes("inky") || s.includes("octopus") || t.includes("aquatic") && n.includes("inky")) {
    return { glb: "inky.glb", role: "octopus" };
  }
  if (n.includes("ellie") || s.includes("elephant") || t.includes("heavy")) {
    return { glb: "ellie.glb", role: "elephant" };
  }
  if (n.includes("waddles")) {
    return { glb: "waddles.glb", role: "aquatic" };
  }
  if (s.includes("monkey") || t.includes("climber")) {
    return { glb: "milo.glb", role: "climber" };
  }
  if (t.includes("lockpick") || s.includes("raccoon")) {
    return { glb: "bandit.glb", role: "rogue" };
  }
  return { glb: "skeleton.glb", role: trait || species || "adventurer" };
}

/**
 * Resolves item entity model and kind.
 */
export function resolveItemGlb(name: string, unlocks?: string): { glb: string; idPrefix: string } {
  const n = name.toLowerCase();
  if (unlocks || n.includes("key") || n.includes("card") || n.includes("pass")) {
    return { glb: "key.glb", idPrefix: "k" };
  }
  if (n.includes("peanuts")) {
    return { glb: "peanuts.glb", idPrefix: "item" };
  }
  if (n.includes("fish")) {
    return { glb: "fish.glb", idPrefix: "item" };
  }
  return { glb: "potion.glb", idPrefix: "item" };
}

export function sanitizeId(raw: string): string {
  return raw.toLowerCase().replace(/[^a-z0-9_]+/g, "_").replace(/^_+|_+$/g, "");
}
