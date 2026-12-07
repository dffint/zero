import { describe, expect, test } from "bun:test";
import { generateDungeon } from "../src/gen/layout";

describe("Phase 1: Procedural Dungeon Layout", () => {
  test("generates a deterministic, connected, non-overlapping grid of zones", () => {
    const seed = "tucson-crypt-01";
    const dungeonA = generateDungeon(seed, 8);
    const dungeonB = generateDungeon(seed, 8);

    // 1. Determinism
    expect(dungeonA).toEqual(dungeonB);
    expect(dungeonA.zones).toHaveLength(8);

    // 2. No overlapping coordinates
    const coordSet = new Set(dungeonA.zones.map((z) => `${z.x},${z.y}`));
    expect(coordSet.size).toBe(8);

    // 3. All connections link orthogonally adjacent zones
    const zoneMap = new Map(dungeonA.zones.map((z) => [z.id, z]));
    for (const conn of dungeonA.connections) {
      const a = zoneMap.get(conn.from)!;
      const b = zoneMap.get(conn.to)!;
      expect(a).toBeDefined();
      expect(b).toBeDefined();

      const manhattan = Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
      expect(manhattan).toBe(1);
    }

    // 4. Every zone is reachable from z0 (BFS check)
    const visited = new Set<string>(["z0"]);
    const queue = ["z0"];
    while (queue.length > 0) {
      const curr = queue.shift()!;
      for (const conn of dungeonA.connections) {
        const neighbor =
          conn.from === curr ? conn.to : conn.to === curr ? conn.from : null;
        if (neighbor && !visited.has(neighbor)) {
          visited.add(neighbor);
          queue.push(neighbor);
        }
      }
    }
    expect(visited.size).toBe(8);
  });

  test("places the player in z0 and spawns starter NPCs/props", () => {
    const dungeon = generateDungeon("seed-abc", 5);
    expect(dungeon.activeHeroId).toBe("h0");
    expect(dungeon.heroes.length).toBeGreaterThanOrEqual(1);
    expect(dungeon.entities.length).toBeGreaterThan(0);
  });
});
