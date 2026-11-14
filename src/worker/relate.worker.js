import init, * as relateMod from "/node_modules/@relate/relate-wasm/relate.js";

let db = null;

self.onmessage = async (event) => {
  const { id, type, cypher, params } = event.data;

  try {
    if (type === "INIT") {
      await init();
      db = new relateMod.RelateDb();
      // Log available methods on the prototype so we can verify the exact API
      console.log("RelateDb methods:", Object.getOwnPropertyNames(Object.getPrototypeOf(db)));
      self.postMessage({ id, ok: true, payload: { status: "ready" } });
      return;
    }

    if (type === "QUERY") {
      if (!db) throw new Error("RelateDb is not initialized yet.");

      const start = performance.now();
      // Call with 1 arg if no params are passed to avoid wasm-bindgen pointer mismatch
      const hasParams = params && Object.keys(params).length > 0;
      const rawResult = hasParams ? db.execute(cypher, params) : db.execute(cypher);
      const durationMs = +(performance.now() - start).toFixed(2);

      const data = typeof rawResult === "string" ? JSON.parse(rawResult) : rawResult;
      self.postMessage({ id, ok: true, payload: { data, durationMs } });
    }
  } catch (err) {
    self.postMessage({
      id,
      ok: false,
      error: err?.stack || err?.message || String(err)
    });
  }
};
