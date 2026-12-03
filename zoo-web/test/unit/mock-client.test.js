import { describe, it, expect } from "bun:test";
import { MockRelateClient } from "../mocks/mock-relate-client.js";

describe("MockRelateClient Unit Tests", () => {
  it("initializes and records queries in history", async () => {
    const mock = new MockRelateClient();
    await mock.init();
    expect(mock.isReady).toBe(true);

    await mock.query("MATCH (n) RETURN n;");
    await mock.query("CREATE (a:Animal {name: 'Milo'});");

    expect(mock.executedQueries).toHaveLength(2);
    expect(mock.executedQueries[0].cypher).toBe("MATCH (n) RETURN n;");
    expect(mock.executedQueries[1].cypher).toBe("CREATE (a:Animal {name: 'Milo'});");
  });

  it("serves custom graph snapshots via fetchFullGraph", async () => {
    const mock = new MockRelateClient();
    mock.setGraphSnapshot({
      nodes: [{ id: 1, labels: ["Animal"], props: { name: "Milo" } }],
      edges: [{ id: 10, source: 1, target: 2, type: "IN_ZONE" }]
    });

    const snapshot = await mock.fetchFullGraph();
    expect(snapshot.nodes).toHaveLength(1);
    expect(snapshot.nodes[0].props.name).toBe("Milo");
    expect(snapshot.edges).toHaveLength(1);
  });

  it("splits batch statements and records each query", async () => {
    const mock = new MockRelateClient();
    const batch = "CREATE (n:Node); CREATE (m:Node);";
    await mock.executeBatch(batch);
    expect(mock.executedQueries).toHaveLength(2);
  });
});
