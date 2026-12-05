import { describe, expect, test } from "bun:test";
import { generateDungeon } from "../src/gen/layout";
import { dungeonToCypher } from "../src/gen/to-cypher";
import { DungeonRepository, type GraphDriver } from "../src/db/queries";
import { DungeonBus } from "../src/bus";

describe("Co-Op Escape Goal & Hero [:WANTS] Requirements", () => {
  test("generator marks the deepest zone with isExit: true and creates a [:WANTS] dependency", () => {
    const dungeon = generateDungeon("coop-escape-01", 6);

    const exitZones = dungeon.zones.filter((z) => z.isExit);
    expect(exitZones).toHaveLength(1);
    expect(exitZones[0]!.id).not.toBe("z0");

    expect(dungeon.wants.length).toBeGreaterThanOrEqual(1);

    const cypher = dungeonToCypher(dungeon);
    expect(cypher).toContain(`isExit: true`);
    expect(cypher).toContain(`-[:WANTS]->`);
  });

  test("checkLevelEscaped returns true only when every hero is in an isExit zone", async () => {
    let allEscaped = false;
    const mockDriver: GraphDriver = {
      async query<T>(): Promise<T[]> {
        return [{ totalHeroes: 2, escapedHeroes: allEscaped ? 2 : 0 } as unknown as T];
      },
    };

    const repo = new DungeonRepository(mockDriver, new DungeonBus());

    expect(await repo.checkLevelEscaped()).toBe(false);
    allEscaped = true;
    expect(await repo.checkLevelEscaped()).toBe(true);
  });
});
