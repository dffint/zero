// test/mocks/mock-relate-client.js
import { extractRows } from "../../src/db/relate-utils.js";

/**
 * Mock Relate Client for ultra-fast, deterministic unit tests.
 * Records all executed queries and simulates graph snapshots without loading WebAssembly.
 */
export class MockRelateClient {
  constructor() {
    this.executedQueries = [];
    this.graphSnapshot = { nodes: [], edges: [], durationMs: 0.1 };
    this.customQueryHandler = null;
    this.isReady = false;
  }

  async init() {
    this.isReady = true;
    return { status: "ready" };
  }

  setGraphSnapshot({ nodes = [], edges = [], durationMs = 0.1 }) {
    this.graphSnapshot = { nodes, edges, durationMs };
  }

  setCustomQueryHandler(handlerFn) {
    this.customQueryHandler = handlerFn;
  }

  clearHistory() {
    this.executedQueries = [];
  }

  async query(cypher, params = {}) {
    this.executedQueries.push({ cypher, params, timestamp: Date.now() });

    if (this.customQueryHandler) {
      const res = await this.customQueryHandler(cypher, params);
      if (res !== undefined) return res;
    }

    return {
      data: {
        columns: ["status"],
        rows: [["ok"]],
        stats: {}
      },
      durationMs: 0.1
    };
  }

  async fetchFullGraph() {
    return {
      nodes: [...this.graphSnapshot.nodes],
      edges: [...this.graphSnapshot.edges],
      durationMs: this.graphSnapshot.durationMs || 0.1
    };
  }

  async executeBatch(multiStatementCypher) {
    const statements = (multiStatementCypher || "")
      .split(";")
      .map((s) => s.trim())
      .filter(Boolean);

    let lastRes = { data: [], durationMs: 0 };
    for (const stmt of statements) {
      lastRes = await this.query(stmt);
    }
    return lastRes;
  }
}
