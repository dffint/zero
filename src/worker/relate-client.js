export class RelateClient {
  constructor(workerUrl = new URL("./relate.worker.js", import.meta.url)) {
    this.worker = new Worker(workerUrl, { type: "module" });
    this.pending = new Map();
    this.nextId = 1;

    this.worker.onmessage = (event) => {
      const { id, ok, payload, error } = event.data;
      const resolver = this.pending.get(id);
      if (!resolver) return;

      this.pending.delete(id);
      if (ok) {
        resolver.resolve(payload);
      } else {
        resolver.reject(new Error(error));
      }
    };

    this.worker.onerror = (err) => {
      console.error("[RelateWorker Error]", err);
    };
  }

  _send(message) {
    return new Promise((resolve, reject) => {
      const id = this.nextId++;
      this.pending.set(id, { resolve, reject });
      this.worker.postMessage({ id, ...message });
    });
  }

  async init() {
    return this._send({ type: "INIT" });
  }

  async query(cypher, params = {}) {
    return this._send({ type: "QUERY", cypher, params });
  }

  /**
   * Normalizes Relate's result envelope into a plain array of row objects.
   */
  _extractRows(data) {
    if (Array.isArray(data)) return data;
    if (!Array.isArray(data?.rows)) return [];

    const cols = Array.isArray(data.columns) ? data.columns : [];

    return data.rows.map((row) => {
      // If the row is a positional array (e.g. [0, ["Animal"], { name: "Milo" }]),
      // zip it with data.columns into a normal keyed object
      if (Array.isArray(row)) {
        const obj = {};
        cols.forEach((colName, idx) => {
          obj[colName] = row[idx];
        });
        return obj;
      }
      return row;
    });
  }

  /**
   * Helper to pull the entire current graph so our Canvas visualizer
   * can render every node and edge after any state mutation.
   */
  async fetchFullGraph() {
    const nodesRes = await this.query(`
      MATCH (n)
      RETURN id(n) AS id, labels(n) AS labels, properties(n) AS props
    `);

    const edgesRes = await this.query(`
      MATCH (a)-[r]->(b)
      RETURN id(r) AS id, id(a) AS source, id(b) AS target, type(r) AS type, properties(r) AS props
    `);

    const nodes = this._extractRows(nodesRes.data);
    const edges = this._extractRows(edgesRes.data);

    // Log once if neither standard key matched so we can see the exact envelope shape
    if (!nodes.length && nodesRes.data && !Array.isArray(nodesRes.data)) {
      console.log("Raw Relate response shape:", nodesRes.data);
    }

    return {
      nodes,
      edges,
      durationMs: +(nodesRes.durationMs + edgesRes.durationMs).toFixed(2)
    };
  }
}
