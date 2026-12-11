// src/db/relate-wasm-client.js
import init, { RelateDb } from "@relate/relate-wasm";
import { fetchFullGraphFromClient, executeStatements } from "./relate-utils.js";

/**
 * Direct in-memory RelateDb client for Bun, Node, CLI REPL, and BDD test suites.
 * Eliminates Web Worker overhead when running in server/test environments.
 */
export class RelateWasmClient {
  constructor() {
    this.db = null;
    this._initialized = false;
  }

  async init() {
    if (this._initialized) return { status: "ready" };
    // In Node/Bun (server/CLI/tests), pass wasm bytes directly to avoid WebAssembly.instantiateStreaming
    // promise stalls on file:// URLs in containerized environments.
    if (typeof process !== "undefined" && (process.versions?.node || process.versions?.bun)) {
      try {
        const fs = await import("node:fs");
        const { createRequire } = await import("node:module");
        const require = createRequire(import.meta.url);
        const wasmPath = require.resolve("@relate/relate-wasm/relate_bg.wasm");
        const wasmBytes = fs.readFileSync(wasmPath);
        await init({ module_or_path: wasmBytes });
        this.db = new RelateDb();
        this._initialized = true;
        return { status: "ready" };
      } catch {
        // Fall back to default init below
      }
    }
    await init();
    this.db = new RelateDb();
    this._initialized = true;
    return { status: "ready" };
  }

  async query(cypher, params = {}) {
    if (!this.db) {
      throw new Error("RelateWasmClient is not initialized. Call init() first.");
    }

    const statements = (cypher || "")
      .split(";")
      .map((s) => s.trim())
      .filter(Boolean);

    if (statements.length > 1) {
      return this.executeBatch(cypher);
    }

    const singleStmt = statements[0] || "";
    const start = performance.now();
    const hasParams = params && Object.keys(params).length > 0;
    const rawResult = hasParams ? this.db.execute(singleStmt, params) : this.db.execute(singleStmt);
    const durationMs = +(performance.now() - start).toFixed(2);

    const data = typeof rawResult === "string" ? JSON.parse(rawResult) : rawResult;

    if (data?.error) {
      throw new Error(`Relate Query Error: ${data.error}`);
    }

    return { data, durationMs };
  }

  async fetchFullGraph() {
    return fetchFullGraphFromClient(this);
  }

  async executeBatch(multiStatementCypher) {
    return executeStatements(this, multiStatementCypher);
  }
}
