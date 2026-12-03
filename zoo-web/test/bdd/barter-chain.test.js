import { describe, it, expect, beforeAll } from "bun:test";
import { RelateWasmClient } from "../../src/db/relate-wasm-client.js";
import { ActionResolver } from "../../src/core/action-resolver.js";
import { CypherQueries } from "../../src/cypher/queries.js";

describe("BDD Scenario: Barter Trade Invariants", () => {
  let client;

  beforeAll(async () => {
    client = new RelateWasmClient();
    await client.init();
  });

  it("Given Milo carrying Banana and Brutus wanting Banana, When Milo trades, Then inventories swap, craving is cleared, and alliance is formed", async () => {
    // GIVEN: Clear database and seed barter setup
    await client.query(CypherQueries.clearAll);

    const seed = `
      CREATE
        (plaza:Zone {name: 'Main Plaza', isExit: false}),
        (milo:Animal {name: 'Milo', emoji: '🐒', escaped: false}),
        (brutus:Animal {name: 'Brutus', emoji: '🐘', escaped: false}),
        (banana:Item {name: 'Banana', emoji: '🍌'}),
        (peanuts:Item {name: 'Peanuts', emoji: '🥜'}),
        (milo)-[:IN_ZONE]->(plaza),
        (brutus)-[:IN_ZONE]->(plaza),
        (milo)-[:CARRIES]->(banana),
        (brutus)-[:WANTS]->(banana),
        (brutus)-[:CARRIES]->(peanuts);
    `;
    await client.query(seed);

    let snapshot = await client.fetchFullGraph();
    let miloNode = snapshot.nodes.find((n) => n.props?.name === "Milo");
    let brutusNode = snapshot.nodes.find((n) => n.props?.name === "Brutus");

    // Pre-condition check: Brutus is blocked because of unmet WANTS
    let brutusStatusBefore = ActionResolver.resolve(brutusNode, snapshot);
    expect(brutusStatusBefore.isBlocked).toBe(true);
    expect(brutusStatusBefore.actions).toHaveLength(0);

    // Milo resolves actions and finds the TRADE action
    let miloStatus = ActionResolver.resolve(miloNode, snapshot);
    expect(miloStatus.isBlocked).toBe(false);
    const tradeAction = miloStatus.actions.find((a) => a.verb === "TRADE");
    expect(tradeAction).toBeDefined();

    // WHEN: Milo executes the trade
    await client.query(tradeAction.cypher);

    // THEN: Fetch fresh graph snapshot to verify real in-memory graph state
    snapshot = await client.fetchFullGraph();
    miloNode = snapshot.nodes.find((n) => n.props?.name === "Milo");
    brutusNode = snapshot.nodes.find((n) => n.props?.name === "Brutus");

    // Invariant 1: Milo now carries Peanuts
    const miloCarries = snapshot.edges
      .filter((e) => e.source === miloNode.id && e.type === "CARRIES")
      .map((e) => snapshot.nodes.find((n) => n.id === e.target)?.props?.name);
    expect(miloCarries).toEqual(["Peanuts"]);

    // Invariant 2: Brutus now carries Banana
    const brutusCarries = snapshot.edges
      .filter((e) => e.source === brutusNode.id && e.type === "CARRIES")
      .map((e) => snapshot.nodes.find((n) => n.id === e.target)?.props?.name);
    expect(brutusCarries).toEqual(["Banana"]);

    // Invariant 3: Brutus no longer has WANTS edge
    const brutusWants = snapshot.edges.filter((e) => e.source === brutusNode.id && e.type === "WANTS");
    expect(brutusWants).toHaveLength(0);

    // Invariant 4: Alliance edge formed (Milo ALLIED_WITH Brutus)
    const alliance = snapshot.edges.find(
      (e) => e.source === miloNode.id && e.target === brutusNode.id && e.type === "ALLIED_WITH"
    );
    expect(alliance).toBeDefined();

    // Invariant 5: Brutus is now unblocked
    const brutusStatusAfter = ActionResolver.resolve(brutusNode, snapshot);
    expect(brutusStatusAfter.isBlocked).toBe(false);
  });
});
