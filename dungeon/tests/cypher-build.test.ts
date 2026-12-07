import { describe, expect, test } from "bun:test";
import { existsSync, rmSync } from "node:fs";
import { generateDungeon } from "../src/gen/layout";
import { dungeonToCypher } from "../src/gen/to-cypher";
import { buildDungeonArtifact } from "../scripts/build-dungeons";

describe("Phase 2: Cypher Serialization & .rl Build", () => {
  test("serializes a DungeonLayout into valid, deterministic Cypher statements", () => {
    const layout = generateDungeon("tucson-crypt-01", 4);
    const cypher = dungeonToCypher(layout);

    // 1. Zones include spatial coordinates & dimensions
    expect(cypher).toContain(`CREATE (z0:Zone {id: 'z0', name: 'Entry Chamber', x: 0, y: 0`);
    expect(cypher).toContain(`(z3:Zone {id: 'z3'`);

    // 2. Heroes start in zones
    expect(cypher).toContain(`CREATE (h0:Hero {id: 'h0', name: 'Aric'`);
    expect(cypher).toContain(`CREATE (h0)-[:IN_ZONE {slot: 'center'}]->(z0)`);

    // 3. Connections link zone variables without hardcoded directions
    for (const conn of layout.connections) {
      expect(cypher).toContain(
        `CREATE (${conn.from})-[:CONNECTS_TO {type: '${conn.type}', locked: ${conn.locked}}]->(${conn.to})`
      );
    }

    // 4. Entities are placed in their assigned zone slots
    expect(cypher).toContain(`(n0:Entity {id: 'n0', name: 'Skeleton Guard'`);
    expect(cypher).toContain(`(n0)-[:IN_ZONE {slot: 'center'}]->(z1)`);

  });

  test("escapes single quotes in node properties", () => {
    const layout = generateDungeon("escape-test", 2);
    layout.zones[0]!.name = "King's Tomb";
    const cypher = dungeonToCypher(layout);

    expect(cypher).toContain(`name: 'King\\'s Tomb'`);
  });

  test("writes .cypher artifact to disk and invokes .rl compiler hook", async () => {
    const outDir = "tmp-test-dungeons";
    let compiledArgs: string[] = [];

    // Inject a mock compiler runner so unit tests pass even without Relate CLI installed in CI
    const result = await buildDungeonArtifact({
      seed: "mvp-seed-01",
      roomCount: 5,
      outDir,
      runCompiler: async (cypherPath, rlPath) => {
        compiledArgs = [cypherPath, rlPath];
      },
    });

    expect(existsSync(result.cypherPath)).toBe(true);
    expect(compiledArgs).toEqual([
      `${outDir}/mvp-seed-01.cypher`,
      `${outDir}/mvp-seed-01.rl`,
    ]);

    // Cleanup test artifact
    rmSync(outDir, { recursive: true, force: true });
  });
});
