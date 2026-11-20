// src/cypher/queries.js

/**
 * Standard Cypher inspection and retrieval queries.
 */
export const CypherQueries = {
  fetchNodes: `
    MATCH (n)
    RETURN id(n) AS id, labels(n) AS labels, properties(n) AS props;
  `,

  fetchEdges: `
    MATCH (a)-[r]->(b)
    RETURN id(r) AS id, id(a) AS source, id(b) AS target, type(r) AS type, properties(r) AS props;
  `,

  clearAll: `
    MATCH (n) DETACH DELETE n;
  `
};
