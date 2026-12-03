// src/db/relate-utils.js
import { CypherQueries } from "../cypher/queries.js";

/**
 * Normalizes Relate's result envelope into an array of plain row objects.
 */
export function extractRows(data) {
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
 * Fetches nodes and edges from any client implementing query() and returns a snapshot.
 */
export async function fetchFullGraphFromClient(client) {
  const nodesRes = await client.query(CypherQueries.fetchNodes);
  const edgesRes = await client.query(CypherQueries.fetchEdges);

  const nodes = extractRows(nodesRes.data);
  const edges = extractRows(edgesRes.data);

  return {
    nodes,
    edges,
    durationMs: +(Number(nodesRes.durationMs || 0) + Number(edgesRes.durationMs || 0)).toFixed(2)
  };
}

/**
 * Splits a multi-statement Cypher script on semicolons and executes them sequentially.
 */
export async function executeStatements(client, rawCypher) {
  const statements = (rawCypher || "")
    .split(";")
    .map((s) => s.trim())
    .filter(Boolean);

  let lastResult = { data: [], durationMs: 0 };
  for (const stmt of statements) {
    const res = await client.query(stmt);
    lastResult = {
      data: res.data,
      durationMs: +(lastResult.durationMs + (res.durationMs || 0)).toFixed(2)
    };
  }
  return lastResult;
}
