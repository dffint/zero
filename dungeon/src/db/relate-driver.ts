import init, { RelateDb } from "@relate/relate-wasm";
import wasmUrl from "@relate/relate-wasm/relate_bg.wasm" with { type: "file" };
import type { GraphDriver } from "./queries";
import path from "path";

interface RelateWireEnvelope<T> {
  columns: string[];
  rows: T[];
  error: string | null;
}

export class RelateWasmDriver implements GraphDriver {
  private constructor(private db: RelateDb) {}

  static async create(bootstrapCypher?: string): Promise<RelateWasmDriver> {
    // Pass the bundled HTTP asset path directly so wasm-bindgen doesn't fetch file://
    const wasmPath = typeof window === "undefined"
      ? Bun.file(path.resolve(import.meta.dirname, '../../node_modules/@relate/relate-wasm/relate_bg.wasm')).path
      : wasmUrl;
    await init({ module_or_path: wasmPath });
    const db = new RelateDb();
    const driver = new RelateWasmDriver(db);

    if (bootstrapCypher) {
      driver.runScript(bootstrapCypher);
    }

    return driver;
  }

  runScript(script: string): void {
    const envelopes = this.db.executeScript(script, null);
    for (const raw of envelopes) {
      const parsed = JSON.parse(raw) as RelateWireEnvelope<unknown>;
      if (parsed.error) {
        throw new Error(`RelateDB script error: ${parsed.error}`);
      }
    }
  }

  async query<T = Record<string, unknown>>(
    cypher: string,
    params?: Record<string, unknown>
  ): Promise<T[]> {
    const paramsJson = params ? JSON.stringify(params) : null;
    const raw = this.db.execute(cypher, paramsJson);
    const parsed = JSON.parse(raw) as RelateWireEnvelope<T>;

    if (parsed.error) {
      throw new Error(`RelateDB query error: ${parsed.error}`);
    }

    return parsed.rows;
  }
}
