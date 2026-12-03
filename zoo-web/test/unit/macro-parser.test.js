// test/unit/macro-parser.test.js
import { describe, it, expect, beforeAll } from "bun:test";
import { parseCommand } from "../../src/cli/macro-parser.js";
import { RelateWasmClient } from "../../src/db/relate-wasm-client.js";
import level01 from "../../levels/level-01.json";
import level02 from "../../levels/level-02.json";
import level03 from "../../levels/level-03.json";

describe("CLI Macro Parser Unit Tests", () => {
  let client;
  let snapshotLvl1;
  let snapshotLvl2;
  let snapshotLvl3;

  beforeAll(async () => {
    client = new RelateWasmClient();
    await client.init();

    await client.executeBatch(level01.cypherSeed);
    snapshotLvl1 = await client.fetchFullGraph();

    await client.executeBatch(level02.cypherSeed);
    snapshotLvl2 = await client.fetchFullGraph();

    await client.executeBatch(level03.cypherSeed);
    snapshotLvl3 = await client.fetchFullGraph();
  });

  describe("Meta Commands", () => {
    it("parses help, map, status, hint, reset, exit commands", () => {
      expect(parseCommand("help", snapshotLvl1)).toEqual({ type: "meta", action: "help" });
      expect(parseCommand("map", snapshotLvl1)).toEqual({ type: "meta", action: "map" });
      expect(parseCommand("status", snapshotLvl1)).toEqual({ type: "meta", action: "status" });
      expect(parseCommand("hint", snapshotLvl1)).toEqual({ type: "meta", action: "hint" });
      expect(parseCommand("solution", snapshotLvl1)).toEqual({ type: "meta", action: "solution" });
      expect(parseCommand("reset", snapshotLvl1)).toEqual({ type: "meta", action: "reset" });
      expect(parseCommand("levels", snapshotLvl1)).toEqual({ type: "meta", action: "levels" });
      expect(parseCommand("level 4", snapshotLvl1)).toEqual({ type: "meta", action: "level", levelId: 4 });
      expect(parseCommand("quit", snapshotLvl1)).toEqual({ type: "meta", action: "exit" });
      expect(parseCommand("exit", snapshotLvl1)).toEqual({ type: "meta", action: "exit" });
    });
  });

  describe("Raw Cypher Commands", () => {
    it("parses queries prefixed with 'cypher'", () => {
      const res = parseCommand("cypher MATCH (n:Zone) RETURN n.name", snapshotLvl1);
      expect(res.type).toBe("cypher");
      expect(res.cypher).toBe("MATCH (n:Zone) RETURN n.name");
      expect(res.isInspection).toBe(true);
    });

    it("parses direct Cypher starting with MATCH / CREATE / SET / DELETE", () => {
      const res1 = parseCommand("MATCH (a:Animal) RETURN a.name", snapshotLvl1);
      expect(res1.type).toBe("cypher");
      expect(res1.cypher).toBe("MATCH (a:Animal) RETURN a.name");
      expect(res1.isInspection).toBe(true);

      const res2 = parseCommand("MATCH (a:Animal) SET a.escaped = true;", snapshotLvl1);
      expect(res2.type).toBe("cypher");
      expect(res2.cypher).toBe("MATCH (a:Animal) SET a.escaped = true");
      expect(res2.isInspection).toBe(false);
    });
  });

  describe("Macro Commands (Level 1: Inky & Milo)", () => {
    it("parses 'inky move plaza' (fuzzy match for Main Plaza)", () => {
      const res = parseCommand("inky move plaza", snapshotLvl1);
      expect(res.type).toBe("macro");
      expect(res.animal.props.name).toBe("Inky");
      expect(res.verb).toBe("TRAVERSE");
      expect(res.action.targetZoneName).toBe("Main Plaza");
      expect(res.cypher).toContain("MATCH (a:Animal");
      expect(res.cypher).toContain("CREATE (a)-[:IN_ZONE]->");
    });

    it("handles invalid move gracefully with explanation", () => {
      // Milo is in Primate Enclosure; gate to Main Plaza is locked
      const res = parseCommand("milo move plaza", snapshotLvl1);
      expect(res.type).toBe("error");
      expect(res.message).toMatch(/cannot move to.*locked|no valid pathway/i);
    });

    it("handles unknown animal gracefully", () => {
      const res = parseCommand("zeus move plaza", snapshotLvl1);
      expect(res.type).toBe("error");
      expect(res.message).toMatch(/unknown animal.*zeus/i);
    });
  });

  describe("Macro Commands (Level 2: Bandit Lockpick)", () => {
    it("parses 'bandit crack safe' to pick safe container", () => {
      const res = parseCommand("bandit crack safe", snapshotLvl2);
      expect(res.type).toBe("macro");
      expect(res.animal.props.name).toBe("Bandit");
      expect(res.verb).toBe("UNLOCK");
      expect(res.action.containerName).toBe("Wall Safe");
      expect(res.cypher).toContain("Container");
    });
  });

  describe("Macro Commands (Level 3: Trade & Drop)", () => {
    it("parses 'inky drop' when animal carries an item", async () => {
      // Inky carrying Keycard
      const testClient = new RelateWasmClient();
      await testClient.init();
      await testClient.executeBatch(level01.cypherSeed);
      await testClient.query(`
        MATCH (a:Animal {name: 'Inky'}), (i:Item {name: 'Keycard'})
        CREATE (a)-[:CARRIES]->(i)
      `);
      const customSnap = await testClient.fetchFullGraph();

      const res = parseCommand("inky drop keycard", customSnap);
      expect(res.type).toBe("macro");
      expect(res.verb).toBe("DROP");
      expect(res.action.itemName).toBe("Keycard");
      expect(res.cypher).toContain("IN_ZONE");
    });

    it("parses 'bandit trade fish waddles' when partner wants item", async () => {
      const testClient = new RelateWasmClient();
      await testClient.init();
      await testClient.executeBatch(level03.cypherSeed);
      // Put Bandit in Food Court carrying Fish
      await testClient.query(`
        MATCH (a:Animal {name: 'Bandit'})-[r:IN_ZONE]->(), (z:Zone {name: 'Food Court'}), (i:Item {name: 'Fish'})
        DELETE r
        CREATE (a)-[:IN_ZONE]->(z), (a)-[:CARRIES]->(i);
      `);
      const customSnap = await testClient.fetchFullGraph();

      const res = parseCommand("bandit trade fish waddles", customSnap);
      expect(res.type).toBe("macro");
      expect(res.verb).toBe("TRADE");
      expect(res.action.partnerName).toBe("Waddles");
      expect(res.cypher).toContain("ALLIED_WITH");
    });
  });
});
