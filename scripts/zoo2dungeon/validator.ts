// scripts/zoo2dungeon/validator.ts
import type { PlacedZone } from "./layout";
import type { DungeonHero, DungeonEntity, DungeonConnection, DungeonWant } from "./mapper";

export interface ValidationResult {
  valid: boolean;
  errors: string[];
  warnings: string[];
}

export function validateDungeonLevel(
  zones: PlacedZone[],
  connections: DungeonConnection[],
  heroes: DungeonHero[],
  entities: DungeonEntity[],
  wants: DungeonWant[]
): ValidationResult {
  const errors: string[] = [];
  const warnings: string[] = [];

  // 1. Zone Checks
  if (zones.length < 2) {
    errors.push(`Level has only ${zones.length} zones; minimum 2 required.`);
  }

  const exitZones = zones.filter((z) => z.isExit);
  if (exitZones.length === 0) {
    errors.push("No exit zone (isExit: true) defined in the level.");
  }

  // Check for spatial collisions
  const seenPos = new Map<string, string>();
  for (const z of zones) {
    const key = `${z.x},${z.y}`;
    if (seenPos.has(key)) {
      errors.push(`Spatial overlap at coordinate (${key}) between ${seenPos.get(key)} and ${z.dungeonId} (${z.name})`);
    } else {
      seenPos.set(key, z.dungeonId);
    }
  }

  // 2. Hero Checks
  if (heroes.length === 0) {
    errors.push("Level has no heroes/agents.");
  }

  const zoneIds = new Set(zones.map((z) => z.dungeonId));
  for (const h of heroes) {
    if (!zoneIds.has(h.zoneId)) {
      errors.push(`Hero '${h.name}' (${h.id}) assigned to nonexistent zone '${h.zoneId}'.`);
    }
  }

  // 3. Exit Reachability Check (BFS on undirected connection graph)
  const adj = new Map<string, Set<string>>();
  for (const z of zones) {
    adj.set(z.dungeonId, new Set());
  }
  for (const c of connections) {
    adj.get(c.from)?.add(c.to);
    adj.get(c.to)?.add(c.from);
  }

  const exitIds = new Set(exitZones.map((z) => z.dungeonId));
  for (const h of heroes) {
    const visited = new Set<string>([h.zoneId]);
    const queue = [h.zoneId];
    let canReachExit = false;

    while (queue.length > 0) {
      const curr = queue.shift()!;
      if (exitIds.has(curr)) {
        canReachExit = true;
        break;
      }
      for (const nbr of adj.get(curr) || []) {
        if (!visited.has(nbr)) {
          visited.add(nbr);
          queue.push(nbr);
        }
      }
    }

    if (!canReachExit) {
      errors.push(`Hero '${h.name}' at zone '${h.zoneId}' has no topological path to any exit sanctum.`);
    }
  }

  // 4. Wants Validation
  const entityIds = new Set(entities.map((e) => e.id));
  const heroIds = new Set(heroes.map((h) => h.id));
  for (const w of wants) {
    if (!heroIds.has(w.heroId)) {
      warnings.push(`Wants reference to unknown heroId '${w.heroId}'.`);
    }
    if (!entityIds.has(w.itemId)) {
      warnings.push(`Wants reference to unknown itemId '${w.itemId}'.`);
    }
  }

  return {
    valid: errors.length === 0,
    errors,
    warnings,
  };
}
