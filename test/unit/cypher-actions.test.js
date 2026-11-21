import { describe, it, expect } from "bun:test";
import { CypherActions } from "../../src/cypher/actions.js";

describe("CypherActions Template Builder", () => {
  it("generates correct drop statement and validates parameters", () => {
    expect(() => CypherActions.drop({})).toThrow();
    const query = CypherActions.drop({ animalId: 1, itemId: 2, zoneId: 3 });
    expect(query).toBe(
      "MATCH (a:Animal)-[c:CARRIES]->(i:Item),(z:Zone) WHERE id(a)=1 AND id(i)=2 AND id(z)=3 DELETE c CREATE (i)-[:IN_ZONE]->(z);"
    );
  });

  it("generates correct escape statement", () => {
    expect(() => CypherActions.escape({})).toThrow();
    const query = CypherActions.escape({ animalId: 42 });
    expect(query).toBe("MATCH (a:Animal) WHERE id(a)=42 SET a.escaped=true, a.atGate=null;");
  });

  it("generates correct traverse statement", () => {
    const query = CypherActions.traverse({ animalId: 10, destZoneId: 20 });
    expect(query).toContain("WHERE id(a)=10");
    expect(query).toContain("WHERE id(dest)=20");
    expect(query).toContain("DELETE r CREATE (a)-[:IN_ZONE]->(dest)");
  });

  it("generates correct approachLock statement", () => {
    const query = CypherActions.approachLock({ animalId: 5, connId: 99 });
    expect(query).toBe("MATCH (a:Animal) WHERE id(a)=5 SET a.atGate=99;");
  });

  it("generates correct unlock statement", () => {
    const query = CypherActions.unlock({ connId: 88, animalId: 5 });
    expect(query).toContain("WHERE id(c)=88 AND id(a)=5");
    expect(query).toContain("SET c.locked=false, z2.locked=false, a.atGate=88;");
  });

  it("generates correct unlockContainer statement and validates parameters", () => {
    expect(() => CypherActions.unlockContainer({})).toThrow();
    const query = CypherActions.unlockContainer({ containerId: 10, zoneId: 20 });
    expect(query).toContain("MATCH (c:Container)-[r:CARRIES]->(i:Item),(z:Zone)");
    expect(query).toContain("WHERE id(c)=10 AND id(z)=20");
    expect(query).toContain("DELETE r CREATE (i)-[:IN_ZONE]->(z) SET c.locked=false;");
  });

  it("generates correct take item statement", () => {
    const query = CypherActions.take({ animalId: 1, itemId: 7 });
    expect(query).toContain("MATCH (a:Animal),(i:Item)-[r:IN_ZONE]->(z)");
    expect(query).toContain("WHERE id(a)=1 AND id(i)=7");
    expect(query).toContain("DELETE r CREATE (a)-[:CARRIES]->(i)");
  });

  it("generates correct steal from guard statement", () => {
    const query = CypherActions.steal({ animalId: 1, carryEdgeId: 55 });
    expect(query).toContain("MATCH (a:Animal),(g:Guard)-[c:CARRIES]->(i:Item)");
    expect(query).toContain("WHERE id(a)=1 AND id(c)=55 DELETE c CREATE (a)-[:CARRIES]->(i)");
  });

  it("generates correct trade statement (with and without reward item)", () => {
    const queryNoReward = CypherActions.trade({ animalId: 1, wantedItemId: 10, partnerId: 2 });
    expect(queryNoReward).toContain("WHERE id(a)=1 AND id(want)=10 AND id(p)=2 DELETE c1,w");
    expect(queryNoReward).toContain("CREATE (p)-[:CARRIES]->(want),(a)-[:ALLIED_WITH]->(p)");

    const queryWithReward = CypherActions.trade({ animalId: 1, wantedItemId: 10, partnerId: 2, rewardItemId: 20 });
    expect(queryWithReward).toContain("WHERE id(a)=1 AND id(want)=10 AND id(p)=2 AND id(rew)=20 DELETE c1,c2,w");
    expect(queryWithReward).toContain("CREATE (p)-[:CARRIES]->(want),(a)-[:CARRIES]->(rew),(a)-[:ALLIED_WITH]->(p)");
  });

  it("generates correct signalGetaway statement for multi-animal breakout", () => {
    expect(() => CypherActions.signalGetaway({})).toThrow();
    expect(() => CypherActions.signalGetaway({ escapeRoutes: [] })).toThrow();

    // With destination zone updates
    const query = CypherActions.signalGetaway({
      escapeRoutes: [
        { animalId: 101, destZoneId: 30 },
        { animalId: 102, destZoneId: 30 }
      ]
    });
    expect(query).toContain("WHERE id(a)=101 AND id(dest)=30 DELETE r CREATE (a)-[:IN_ZONE]->(dest) SET a.escaped=true, a.atGate=null;");
    expect(query).toContain("WHERE id(a)=102 AND id(dest)=30 DELETE r CREATE (a)-[:IN_ZONE]->(dest) SET a.escaped=true, a.atGate=null;");

    // With animal already at exit (no destZoneId)
    const queryDirect = CypherActions.signalGetaway({
      escapeRoutes: {
        101: { animalId: 101, destZoneId: null }
      }
    });
    expect(queryDirect).toBe("MATCH (a:Animal) WHERE id(a)=101 SET a.escaped=true, a.atGate=null;");
  });
});
