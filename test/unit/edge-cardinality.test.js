import { describe, it, expect, beforeAll } from "bun:test";
import init, { RelateDb } from "@relate/relate-wasm";
import { CypherMutations } from "../../src/cypher/mutations.js";
import { CypherQueries } from "../../src/cypher/queries.js";
import { CypherActions } from "../../src/cypher/actions.js";

describe("CypherMutations Cardinality Invariants & Transfer Semantics", () => {
  let db;

  beforeAll(async () => {
    await init();
    db = new RelateDb();
  });

  it("handles non-matching DELETE gracefully in RelateDb", () => {
    db.execute(CypherQueries.clearAll);
    const res = JSON.parse(db.execute("MATCH ()-[r:CARRIES]->(i) WHERE id(i) = 999 DELETE r;"));
    expect(res.error).toBeNull();
  });

  it("enforces item carrier transfer (Milo -> Ellie) and clears floor zone", () => {
    db.execute(CypherQueries.clearAll);
    const setup = `
      CREATE
        (milo:Animal {name: 'Milo'}),
        (ellie:Animal {name: 'Ellie'}),
        (banana:Item {name: 'Banana'}),
        (z1:Zone {name: 'Zone 1'}),
        (milo)-[:CARRIES]->(banana),
        (milo)-[:IN_ZONE]->(z1);
    `;
    db.execute(setup);

    const nodesRes = JSON.parse(db.execute("MATCH (n) RETURN id(n) AS id, n.name AS name;"));
    const miloId = nodesRes.rows.find((r) => r.name === "Milo").id;
    const ellieId = nodesRes.rows.find((r) => r.name === "Ellie").id;
    const bananaId = nodesRes.rows.find((r) => r.name === "Banana").id;

    // 1. Transfer Banana from Milo to Ellie
    const transferCypher = CypherMutations.createEdge({
      sourceId: ellieId,
      targetId: bananaId,
      relType: "CARRIES"
    });

    const stmts = transferCypher.split(";").map((s) => s.trim()).filter(Boolean);
    for (const stmt of stmts) {
      const r = JSON.parse(db.execute(stmt));
      expect(r.error).toBeNull();
    }

    // Verify: Only Ellie carries Banana now
    const carryRes = JSON.parse(db.execute("MATCH (a)-[:CARRIES]->(i) RETURN a.name AS carrier, i.name AS item;"));
    expect(carryRes.rows.length).toBe(1);
    expect(carryRes.rows[0].carrier).toBe("Ellie");
    expect(carryRes.rows[0].item).toBe("Banana");
  });

  it("enforces item floor drop (Ellie -> Zone 1) and removes CARRIES", () => {
    const nodesRes = JSON.parse(db.execute("MATCH (n) RETURN id(n) AS id, n.name AS name;"));
    const bananaId = nodesRes.rows.find((r) => r.name === "Banana").id;
    const z1Id = nodesRes.rows.find((r) => r.name === "Zone 1").id;

    // Drop banana into Zone 1
    const dropCypher = CypherMutations.createEdge({
      sourceId: bananaId,
      targetId: z1Id,
      relType: "IN_ZONE"
    });

    const stmts = dropCypher.split(";").map((s) => s.trim()).filter(Boolean);
    for (const stmt of stmts) {
      const r = JSON.parse(db.execute(stmt));
      expect(r.error).toBeNull();
    }

    // Verify: Banana is in Zone 1, nobody carries it
    const carryRes = JSON.parse(db.execute("MATCH (a)-[:CARRIES]->(i) RETURN a.name AS carrier;"));
    expect(carryRes.rows.length).toBe(0);

    const zoneRes = JSON.parse(db.execute("MATCH (i:Item)-[:IN_ZONE]->(z) RETURN i.name AS item, z.name AS zone;"));
    expect(zoneRes.rows.length).toBe(1);
    expect(zoneRes.rows[0].item).toBe("Banana");
    expect(zoneRes.rows[0].zone).toBe("Zone 1");
  });

  it("enforces singleton animal location (1 IN_ZONE per animal)", () => {
    db.execute(CypherQueries.clearAll);
    const setup = `
      CREATE
        (milo:Animal {name: 'Milo'}),
        (z1:Zone {name: 'Zone 1'}),
        (z2:Zone {name: 'Zone 2'}),
        (milo)-[:IN_ZONE]->(z1);
    `;
    db.execute(setup);

    const nodesRes = JSON.parse(db.execute("MATCH (n) RETURN id(n) AS id, n.name AS name;"));
    const miloId = nodesRes.rows.find((r) => r.name === "Milo").id;
    const z2Id = nodesRes.rows.find((r) => r.name === "Zone 2").id;

    // Move Milo to Zone 2
    const moveCypher = CypherMutations.createEdge({
      sourceId: miloId,
      targetId: z2Id,
      relType: "IN_ZONE"
    });

    const stmts = moveCypher.split(";").map((s) => s.trim()).filter(Boolean);
    for (const stmt of stmts) {
      const r = JSON.parse(db.execute(stmt));
      expect(r.error).toBeNull();
    }

    // Verify: Milo is ONLY in Zone 2
    const locRes = JSON.parse(db.execute("MATCH (a:Animal)-[:IN_ZONE]->(z) RETURN a.name AS animal, z.name AS zone;"));
    expect(locRes.rows.length).toBe(1);
    expect(locRes.rows[0].zone).toBe("Zone 2");
  });

  it("toggles bidirectional CONNECTS_TO edge", () => {
    db.execute(CypherQueries.clearAll);
    const setup = `
      CREATE
        (z1:Zone {name: 'Zone 1'}),
        (z2:Zone {name: 'Zone 2'}),
        (z1)-[:CONNECTS_TO {locked: false, icon: '➡️'}]->(z2);
    `;
    db.execute(setup);

    const nodesRes = JSON.parse(db.execute("MATCH (n) RETURN id(n) AS id, n.name AS name;"));
    const z1Id = nodesRes.rows.find((r) => r.name === "Zone 1").id;
    const z2Id = nodesRes.rows.find((r) => r.name === "Zone 2").id;

    // Toggle ON
    const onCypher = CypherMutations.toggleBidirectionalEdge({
      sourceId: z1Id,
      targetId: z2Id,
      makeBidirectional: true,
      props: { locked: false, icon: "➡️" }
    });
    db.execute(onCypher);

    const edgesRes1 = JSON.parse(db.execute("MATCH (a)-[:CONNECTS_TO]->(b) RETURN a.name AS from, b.name AS to;"));
    expect(edgesRes1.rows.length).toBe(2);

    // Toggle OFF
    const offCypher = CypherMutations.toggleBidirectionalEdge({
      sourceId: z1Id,
      targetId: z2Id,
      makeBidirectional: false
    });
    db.execute(offCypher);

    const edgesRes2 = JSON.parse(db.execute("MATCH (a)-[:CONNECTS_TO]->(b) RETURN a.name AS from, b.name AS to;"));
    expect(edgesRes2.rows.length).toBe(1);
    expect(edgesRes2.rows[0].from).toBe("Zone 1");
    expect(edgesRes2.rows[0].to).toBe("Zone 2");
  });

  it("executes container unlock transfer (Safe -> Zone 1) and clears CARRIES in RelateDb", () => {
    db.execute(CypherQueries.clearAll);
    const setup = `
      CREATE
        (safe:Container {name: 'Wall Safe', locked: true, lockType: 'safe_dial'}),
        (key:Item {name: 'Keycard'}),
        (z1:Zone {name: 'Security Office'}),
        (safe)-[:IN_ZONE]->(z1),
        (safe)-[:CARRIES]->(key);
    `;
    db.execute(setup);

    const nodesRes = JSON.parse(db.execute("MATCH (n) RETURN id(n) AS id, n.name AS name;"));
    const safeId = nodesRes.rows.find((r) => r.name === "Wall Safe").id;
    const z1Id = nodesRes.rows.find((r) => r.name === "Security Office").id;

    const unlockQuery = CypherActions.unlockContainer({ containerId: safeId, zoneId: z1Id });
    const r = JSON.parse(db.execute(unlockQuery));
    expect(r.error).toBeNull();

    // Verify: Safe is unlocked, no longer carries Keycard, Keycard is IN_ZONE z1
    const safeState = JSON.parse(db.execute(`MATCH (s:Container) WHERE id(s) = ${safeId} RETURN s.locked AS locked;`));
    expect(safeState.rows[0].locked).toBe(false);

    const carryRes = JSON.parse(db.execute("MATCH (s:Container)-[:CARRIES]->(i) RETURN i.name AS item;"));
    expect(carryRes.rows.length).toBe(0);

    const floorRes = JSON.parse(db.execute("MATCH (i:Item)-[:IN_ZONE]->(z:Zone) RETURN i.name AS item, z.name AS zone;"));
    expect(floorRes.rows.length).toBe(1);
    expect(floorRes.rows[0].item).toBe("Keycard");
    expect(floorRes.rows[0].zone).toBe("Security Office");
  });
});
