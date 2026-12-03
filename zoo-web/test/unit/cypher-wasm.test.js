import { describe, it, expect, beforeAll } from "bun:test";
import init, { RelateDb } from "@relate/relate-wasm";
import { CypherActions } from "../../src/cypher/actions.js";
import { CypherQueries } from "../../src/cypher/queries.js";

describe("Cypher WASM In-Memory Execution", () => {
  let db;

  beforeAll(async () => {
    await init();
    db = new RelateDb();
  });

  it("initializes and executes clearAll", () => {
    const raw = db.execute(CypherQueries.clearAll);
    const res = JSON.parse(raw);
    expect(res.error).toBeNull();
  });

  it("creates a mini scenario and executes TAKE, TRAVERSE, and ESCAPE queries cleanly", () => {
    db.execute(CypherQueries.clearAll);

    // Setup: Milo, Keycard, Zone 1, Zone 2 (Exit)
    const seed = `
      CREATE
        (m:Animal {name: 'Milo', escaped: false}),
        (z1:Zone {name: 'Start Zone', isExit: false}),
        (z2:Zone {name: 'Exit Zone', isExit: true}),
        (k:Item {name: 'Keycard'}),
        (m)-[:IN_ZONE]->(z1),
        (k)-[:IN_ZONE]->(z1),
        (z1)-[:CONNECTS_TO {locked: false}]->(z2);
    `;
    const seedRes = JSON.parse(db.execute(seed));
    expect(seedRes.error).toBeNull();

    // Query nodes to get real internal IDs
    const nodesRes = JSON.parse(db.execute("MATCH (n) RETURN id(n) AS id, n.name AS name, labels(n) AS labels;"));
    expect(nodesRes.error).toBeNull();

    const miloId = nodesRes.rows.find((r) => r.name === "Milo").id;
    const keycardId = nodesRes.rows.find((r) => r.name === "Keycard").id;
    const exitZoneId = nodesRes.rows.find((r) => r.name === "Exit Zone").id;

    // 1. Milo picks up Keycard
    const takeCypher = CypherActions.take({ animalId: miloId, itemId: keycardId });
    const takeRes = JSON.parse(db.execute(takeCypher));
    expect(takeRes.error).toBeNull();
    expect(takeRes.stats.relationships_created).toBe(1);

    // 2. Milo moves to Exit Zone
    const traverseCypher = CypherActions.traverse({ animalId: miloId, destZoneId: exitZoneId });
    const traverseRes = JSON.parse(db.execute(traverseCypher));
    expect(traverseRes.error).toBeNull();

    // 3. Milo escapes
    const escapeCypher = CypherActions.escape({ animalId: miloId });
    const escapeRes = JSON.parse(db.execute(escapeCypher));
    expect(escapeRes.error).toBeNull();

    // Verify Milo escaped: true in Relate
    const verifyRes = JSON.parse(db.execute(`MATCH (a:Animal) WHERE id(a)=${miloId} RETURN a.escaped AS escaped;`));
    expect(verifyRes.rows[0].escaped).toBe(true);
  });
});
